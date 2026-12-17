import ipaddress
from datetime import datetime, timezone
from threading import Lock
from urllib.parse import quote, urlsplit

import httpx
from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from app.config import get_settings
from app.database import get_db
from app.models import ThreatIndicator, User
from app.schemas import DomainWatchRequest, UrlReputationRequest, normalize_domain_name
from app.security import get_current_user, rate_limiter, record_audit_log
from app.services.urlhaus_service import query_urlhaus_host
from app.services.cve_service import fetch_cisa_kev_status

router = APIRouter(prefix="/api/v1/threats", tags=["Threat Intelligence & Dark-Web Watch"])

DEMO_GLOBAL_EVENTS = [
    {
        "id": "demo-in-1",
        "region": "South Asia",
        "country": "India",
        "lat": 20.5937,
        "lng": 78.9629,
        "event_type": "Simulated Authority-Impersonation Phishing",
        "severity": "high",
        "status": "DEMO",
        "description": "Simulated training scenario: fake KYC/police urgency request targeting mobile payment users.",
    },
    {
        "id": "demo-us-1",
        "region": "North America",
        "country": "United States",
        "lat": 37.0902,
        "lng": -95.7129,
        "event_type": "Simulated Cloud IAM Misconfiguration",
        "severity": "medium",
        "status": "DEMO",
        "description": "Simulated training scenario: overly permissive storage policy detected in lab environment.",
    },
    {
        "id": "demo-eu-1",
        "region": "Europe",
        "country": "Germany",
        "lat": 51.1657,
        "lng": 10.4515,
        "event_type": "Simulated Credential Stuffing Probe",
        "severity": "medium",
        "status": "DEMO",
        "description": "Simulated training scenario: automated login burst blocked by rate limiter and MFA.",
    },
    {
        "id": "demo-jp-1",
        "region": "East Asia",
        "country": "Japan",
        "lat": 36.2048,
        "lng": 138.2529,
        "event_type": "Simulated Supply-Chain Dependency Alert",
        "severity": "high",
        "status": "DEMO",
        "description": "Simulated training scenario: outdated library matched against advisory feed.",
    },
]

HIBP_DOMAIN_SEARCH_URL = "https://haveibeenpwned.com/api/v3/breacheddomain"
_CISA_CACHE_LOCK = Lock()
_CISA_CACHE: dict | None = None
_CISA_CACHE_TIME: datetime | None = None
_CISA_CACHE_TTL_SECONDS = 900


def _cisa_event(item: dict, index: int) -> dict:
    cve_id = str(item.get("cveID", "")).strip()
    vendor = str(item.get("vendorProject", "")).strip()
    product = str(item.get("product", "")).strip()
    title = " - ".join(value for value in (vendor, product) if value)
    return {
        "id": f"cisa-{cve_id or index}",
        "region": "Global",
        "country": "Official CISA KEV",
        "lat": 0,
        "lng": 0,
        "event_type": cve_id or "CISA Known Exploited Vulnerability",
        "severity": "high",
        "status": "LIVE",
        "description": (
            f"{title or 'Known exploited vulnerability'} "
            f"reported in the official CISA Known Exploited Vulnerabilities catalogue"
            f"{' by ' + str(item['dateAdded']) if item.get('dateAdded') else ''}."
        ),
        "source": "CISA KEV Official Catalogue",
        "date_added": item.get("dateAdded"),
        "due_date": item.get("dueDate"),
        "vendor_project": vendor or None,
        "product": product or None,
        "cve_id": cve_id or None,
    }


def _public_hostname_from_url(value: str) -> str:
    try:
        parsed = urlsplit(value.strip())
        hostname = parsed.hostname
        parsed.port
    except ValueError as exc:
        raise HTTPException(status_code=422, detail="Enter a valid public HTTP or HTTPS URL.") from exc

    if (
        parsed.scheme.lower() not in {"http", "https"}
        or not hostname
        or parsed.username is not None
        or parsed.password is not None
    ):
        raise HTTPException(status_code=422, detail="Enter a public HTTP or HTTPS URL without embedded credentials.")

    try:
        address = ipaddress.ip_address(hostname)
    except ValueError:
        try:
            normalized = normalize_domain_name(hostname)
        except ValueError as exc:
            raise HTTPException(status_code=422, detail="The URL must contain a valid public hostname.") from exc
        if normalized.endswith((".localhost", ".local", ".internal", ".test", ".invalid", ".example")):
            raise HTTPException(status_code=422, detail="Local and reserved hostnames cannot be sent to a reputation provider.")
        return normalized

    if not address.is_global:
        raise HTTPException(status_code=422, detail="Private, local, and reserved IP addresses cannot be checked by the external provider.")
    return address.compressed


def _query_hibp_domain(domain: str, api_key: str, app_name: str) -> list[str]:
    try:
        response = httpx.get(
            f"{HIBP_DOMAIN_SEARCH_URL}/{quote(domain, safe='.')}",
            headers={
                "hibp-api-key": api_key,
                "user-agent": f"{app_name} authorised domain exposure check",
            },
            timeout=10.0,
        )
    except httpx.RequestError as exc:
        raise HTTPException(
            status_code=503,
            detail="HIBP could not be reached. No live exposure result was recorded; please try again later.",
        ) from exc

    if response.status_code == 404:
        return []
    if response.status_code in {401, 403}:
        raise HTTPException(
            status_code=502,
            detail="HIBP rejected the API key or domain verification. Check the HIBP account configuration; no result was recorded.",
        )
    if response.status_code == 429:
        raise HTTPException(
            status_code=503,
            detail="HIBP rate limit reached. No live exposure result was recorded; try again later.",
        )
    if response.status_code != 200:
        raise HTTPException(
            status_code=502,
            detail=f"HIBP returned HTTP {response.status_code}. No live exposure result was recorded.",
        )

    try:
        results = response.json()
    except ValueError as exc:
        raise HTTPException(status_code=502, detail="HIBP returned an unreadable response; no result was recorded.") from exc
    if not isinstance(results, dict):
        raise HTTPException(status_code=502, detail="HIBP returned an unexpected response; no result was recorded.")

    breach_names = {
        breach.get("Name")
        for account_breaches in results.values()
        if isinstance(account_breaches, list)
        for breach in account_breaches
        if isinstance(breach, dict) and isinstance(breach.get("Name"), str)
    }
    return sorted(breach_names)


@router.get("/global-map")
async def get_global_map_events():
    """Return verified official CISA KEV entries; never substitute demo events as live."""
    global _CISA_CACHE, _CISA_CACHE_TIME
    now = datetime.now(timezone.utc)

    with _CISA_CACHE_LOCK:
        cache_valid = (
            _CISA_CACHE is not None
            and _CISA_CACHE_TIME is not None
            and (now - _CISA_CACHE_TIME).total_seconds() < _CISA_CACHE_TTL_SECONDS
        )
    if cache_valid:
        return _CISA_CACHE

    result = await fetch_cisa_kev_status()
    if result.get("feed_status") == "CONNECTED":
        items = result.get("items", [])
        events = [_cisa_event(item, index) for index, item in enumerate(items) if isinstance(item, dict)]
        payload = {
            "feed_mode": "LIVE_OFFICIAL",
            "live_feed_status": "CONNECTED",
            "disclaimer": (
                "Events are derived from the official CISA Known Exploited Vulnerabilities catalogue. "
                "A catalogue listing means CISA reported active exploitation; it does not imply every network is affected."
            ),
            "last_polled_at": now.isoformat(),
            "source": "CISA KEV Official Catalogue",
            "catalog_version": result.get("catalog_version"),
            "events": events,
        }
    else:
        payload = {
            "feed_mode": "UNAVAILABLE",
            "live_feed_status": result.get("feed_status", "ERROR"),
            "disclaimer": (
                "No live threat-feed events are available. Demo scenarios are not substituted for unverified or failed provider data."
            ),
            "last_polled_at": now.isoformat(),
            "source": result.get("source", "CISA KEV Official Catalogue"),
            "events": [],
        }

    with _CISA_CACHE_LOCK:
        _CISA_CACHE = payload
        _CISA_CACHE_TIME = now
    return payload


@router.get("/indicators")
def list_indicators(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    items = (
        db.query(ThreatIndicator)
        .filter(
            ThreatIndicator.user_id == user.id,
            ThreatIndicator.indicator_type == "domain_exposure_check",
        )
        .order_by(ThreatIndicator.created_at.desc())
        .all()
    )
    indicators = []
    for item in items:
        try:
            domain = normalize_domain_name(item.indicator_value)
        except ValueError:
            continue
        source_status = item.source_status
        if source_status in {"CONNECTED", "NOT YET CONNECTED"}:
            source_status = "LEGACY_UNVERIFIED"
        indicators.append(
            {
                "id": item.id,
                "indicator_type": item.indicator_type,
                "indicator_value": domain,
                "region": item.region,
                "severity": item.severity,
                "source_status": source_status,
                "confidence": item.confidence,
                "summary": item.summary,
                "created_at": item.created_at,
            }
        )
    return {
        "indicators": indicators
    }


@router.post("/darkweb/domain-watch")
def check_domain_exposure(payload: DomainWatchRequest, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    if not payload.ownership_confirmed:
        raise HTTPException(
            status_code=403,
            detail="Verified domain ownership or explicit authorisation is required before running exposure monitoring.",
        )

    settings = get_settings()
    domain = payload.domain
    hibp_api_key = settings.hibp_api_key.strip()
    query_executed = bool(hibp_api_key)
    breach_names = _query_hibp_domain(domain, hibp_api_key, settings.app_name) if query_executed else []
    feed_status = "LIVE_QUERY" if query_executed else "NOT CONFIGURED"
    summary = (
        f"Live HIBP domain search completed for {domain}; {len(breach_names)} breach name(s) returned. "
        "Individual account identifiers are not displayed."
        if query_executed
        else f"Authorised exposure check saved for {domain}. HIBP_API_KEY is not configured; no live breach query was executed."
    )

    indicator = ThreatIndicator(
        user_id=user.id,
        indicator_type="domain_exposure_check",
        indicator_value=domain,
        region="Global",
        severity="info",
        source_status=feed_status,
        confidence=1.0 if query_executed else 0.0,
        summary=summary,
    )
    db.add(indicator)
    db.commit()
    record_audit_log(
        db,
        action="darkweb.domain_watch",
        resource_type="threat_indicator",
        user_id=user.id,
        resource_id=indicator.id,
        details={"provider": "HIBP" if query_executed else None, "query_executed": query_executed},
    )

    return {
        "domain": domain,
        "feed_status": feed_status,
        "query_executed": query_executed,
        "breach_count": len(breach_names) if query_executed else None,
        "breach_names": breach_names,
        "web_layer_distinction": {
            "public_web": "Indexed sites and public paste/advisory disclosures.",
            "deep_web": "Ordinary login-protected portals, private databases, and internal enterprise systems (not inherently malicious).",
            "dark_web": "Overlay networks requiring specialised software; monitored lawfully only via approved breach-intelligence APIs without accessing illegal markets.",
        },
        "exposed_credentials_displayed": False,
        "message": summary,
    }


@router.post("/url-reputation")
async def check_url_host_reputation(
    payload: UrlReputationRequest,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    if not payload.share_hostname_confirmed:
        raise HTTPException(
            status_code=403,
            detail="Explicit consent to send the hostname to URLhaus is required before checking reputation.",
        )

    hostname = _public_hostname_from_url(payload.url)
    api_key = get_settings().urlhaus_auth_key.strip()
    if not api_key:
        return {
            "hostname": hostname,
            "provider": "URLhaus",
            "feed_status": "NOT CONFIGURED",
            "query_executed": False,
            "match_status": "NOT_CHECKED",
            "match_count": None,
            "matches": [],
            "message": "URLHAUS_AUTH_KEY is not configured. No URL or hostname was sent to an external provider.",
        }

    rate_limiter.check(f"urlhaus-host:{user.id}", limit=10, window_seconds=60)
    result = await query_urlhaus_host(hostname, api_key)
    record_audit_log(
        db,
        action="threat.urlhaus_host_check",
        resource_type="threat_intelligence_check",
        user_id=user.id,
        details={
            "provider": "URLhaus",
            "hostname": hostname,
            "query_executed": result["query_executed"],
            "match_status": result["match_status"],
        },
    )
    return {"hostname": hostname, "provider": "URLhaus", **result}
