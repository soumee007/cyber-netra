from datetime import datetime, timezone
from typing import Dict, List, Optional
import httpx
from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.config import get_settings
from app.database import get_db
from app.models import AuditLog, DeepfakeScan, Device, Incident, User
from app.security import get_current_user, require_roles
from app.services.cve_service import fetch_cisa_kev_status
from app.services.urlhaus_service import query_urlhaus_host

router = APIRouter(prefix="/api/v1/admin", tags=["Admin & API Integrations"])


def _integration_snapshot() -> List[Dict[str, str]]:
    s = get_settings()
    items = [
        ("openai", "OpenAI-Compatible AI Copilot", bool(s.openai_api_key.strip()), "OPENAI_API_KEY"),
        ("nvd", "NVD CVE 2.0 API", bool(s.nvd_api_key.strip()), "NVD_API_KEY"),
        ("cisa_kev", "CISA Known Exploited Vulnerabilities", bool(s.cisa_kev_enabled), "CISA_KEV_ENABLED"),
        ("virustotal", "VirusTotal Reputation API", bool(s.virustotal_api_key.strip()), "VIRUSTOTAL_API_KEY"),
        ("urlhaus", "URLhaus Threat Feed", bool(s.urlhaus_auth_key.strip()), "URLHAUS_AUTH_KEY"),
        ("abuseipdb", "AbuseIPDB Reputation API", bool(s.abuseipdb_api_key.strip()), "ABUSEIPDB_API_KEY"),
        ("hibp", "Have I Been Pwned Domain API", bool(s.hibp_api_key.strip()), "HIBP_API_KEY"),
    ]
    return [
        {
            "provider_key": key,
            "display_name": name,
            "env_var": env_var,
            "status": "Configured (Unverified)" if configured else "Missing",
        }
        for key, name, configured, env_var in items
    ]


async def _probe_api(
    url: str,
    headers: Dict[str, str],
    params: Optional[Dict[str, str]] = None,
) -> Dict[str, str]:
    try:
        async with httpx.AsyncClient(timeout=8.0) as client:
            response = await client.get(url, headers=headers, params=params)
    except httpx.RequestError as exc:
        return {"status": "Error", "detail": f"Provider could not be reached ({type(exc).__name__})."}
    return {
        "status": "Connected" if response.status_code == 200 else "Error",
        "detail": f"Provider returned HTTP {response.status_code}.",
    }


@router.get("/integrations")
def get_integrations_status(user: User = Depends(get_current_user)):
    """Return honest integration configuration status without exposing any secret values."""
    return {"integrations": _integration_snapshot()}


@router.post("/integrations/{provider_key}/health-check")
async def verify_integration_health(provider_key: str, user: User = Depends(require_roles("admin", "enterprise_analyst"))):
    """Safely verify an integration only if configured; requires admin or enterprise_analyst role."""
    s = get_settings()
    checked_at = datetime.now(timezone.utc).isoformat()

    if provider_key == "cisa_kev":
        result = await fetch_cisa_kev_status()
        feed_status = result.get("feed_status")
        status = {
            "CONNECTED": "Connected",
            "ERROR": "Error",
            "NOT CONFIGURED": "Not Configured",
        }.get(feed_status, "Error")
        if feed_status == "CONNECTED":
            detail = (
                f"Official catalogue verified; {len(result.get('items', []))} entries returned"
                + (f"; version {result['catalog_version']}" if result.get("catalog_version") else ".")
            )
        else:
            detail = result.get("message", "The CISA catalogue returned an unexpected status.")
        return {
            "provider_key": provider_key,
            "status": status,
            "checked_at": checked_at,
            "detail": detail,
        }

    if provider_key == "nvd":
        if not s.nvd_api_key.strip():
            return {"provider_key": provider_key, "status": "Missing", "checked_at": checked_at, "detail": "NVD_API_KEY is not set."}
        result = await _probe_api(
            "https://services.nvd.nist.gov/rest/json/cves/2.0",
            {"apiKey": s.nvd_api_key},
            {"cveId": "CVE-1999-0095"},
        )
        return {"provider_key": provider_key, **result, "checked_at": checked_at}

    if provider_key == "virustotal":
        if not s.virustotal_api_key.strip():
            return {"provider_key": provider_key, "status": "Missing", "checked_at": checked_at, "detail": "VIRUSTOTAL_API_KEY is not set."}
        result = await _probe_api(
            "https://www.virustotal.com/api/v3/users/current",
            {"x-apikey": s.virustotal_api_key},
        )
        return {"provider_key": provider_key, **result, "checked_at": checked_at}

    if provider_key == "abuseipdb":
        if not s.abuseipdb_api_key.strip():
            return {"provider_key": provider_key, "status": "Missing", "checked_at": checked_at, "detail": "ABUSEIPDB_API_KEY is not set."}
        result = await _probe_api(
            "https://api.abuseipdb.com/api/v2/check",
            {"Key": s.abuseipdb_api_key, "Accept": "application/json"},
            {"ipAddress": "8.8.8.8", "maxAgeInDays": "1"},
        )
        return {
            "provider_key": provider_key,
            **result,
            "checked_at": checked_at,
            "detail": result["detail"] + " The probe used the public test IP 8.8.8.8.",
        }

    if provider_key == "urlhaus":
        if not s.urlhaus_auth_key.strip():
            return {"provider_key": provider_key, "status": "Missing", "checked_at": checked_at, "detail": "URLHAUS_AUTH_KEY is not set."}
        result = await query_urlhaus_host("example.com", s.urlhaus_auth_key)
        status = "Connected" if result["feed_status"] == "CONNECTED" else "Error"
        detail = (
            "URLhaus accepted the key using a host-only lookup for example.com; no user URL was sent or stored."
            if status == "Connected"
            else result["message"]
        )
        return {"provider_key": provider_key, "status": status, "checked_at": checked_at, "detail": detail}

    if provider_key == "hibp":
        if not s.hibp_api_key.strip():
            return {"provider_key": provider_key, "status": "Missing", "checked_at": checked_at, "detail": "HIBP_API_KEY is not set."}
        return {
            "provider_key": provider_key,
            "status": "Configured (Unverified)",
            "checked_at": checked_at,
            "detail": "A live check requires a user-authorised domain that HIBP has verified; no sample or unowned domain was queried.",
        }

    if provider_key == "openai":
        if not s.openai_api_key.strip():
            return {"provider_key": provider_key, "status": "Missing", "checked_at": checked_at, "detail": "OPENAI_API_KEY is not set."}
        try:
            async with httpx.AsyncClient(timeout=8.0) as client:
                r = await client.get(
                    f"{s.openai_base_url.rstrip('/')}/models",
                    headers={"Authorization": f"Bearer {s.openai_api_key}"},
                )
                return {
                    "provider_key": provider_key,
                    "status": "Connected" if r.status_code == 200 else "Error",
                    "checked_at": checked_at,
                    "detail": f"HTTP {r.status_code}",
                }
        except Exception as exc:
            return {"provider_key": provider_key, "status": "Error", "checked_at": checked_at, "detail": type(exc).__name__}

    return {
        "provider_key": provider_key,
        "status": "Not Configured",
        "checked_at": checked_at,
        "detail": "Configure the provider API key in backend .env and verify connectivity.",
    }


@router.get("/overview")
def get_admin_overview(
    user: User = Depends(require_roles("admin", "enterprise_analyst")),
    db: Session = Depends(get_db),
):
    return {
        "platform_counts": {
            "total_users": db.query(User).count(),
            "registered_devices": db.query(Device).count(),
            "total_incidents": db.query(Incident).count(),
            "deepfake_scans": db.query(DeepfakeScan).count(),
        },
        "integrations": _integration_snapshot(),
    }


@router.get("/audit-logs")
def get_audit_logs(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    """Admins see platform audit logs; non-admins see only their own account audit trail."""
    query = db.query(AuditLog)
    if user.role not in {"admin", "enterprise_analyst"}:
        query = query.filter(AuditLog.user_id == user.id)
    logs = query.order_by(AuditLog.created_at.desc()).limit(50).all()
    return {
        "audit_logs": [
            {
                "id": lg.id,
                "user_id": lg.user_id,
                "action": lg.action,
                "resource_type": lg.resource_type,
                "resource_id": lg.resource_id,
                "details": lg.details,
                "created_at": lg.created_at,
            }
            for lg in logs
        ]
    }
