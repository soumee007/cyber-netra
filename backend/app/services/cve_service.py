from typing import Any, Dict
import httpx

from app.config import get_settings


async def lookup_cve(cve_id: str) -> Dict[str, Any]:
    """Query NVD API v2 when configured/reachable, otherwise return honest NOT YET CONNECTED status."""
    settings = get_settings()
    clean_cve = cve_id.strip().upper()
    if not settings.nvd_api_key.strip():
        return {
            "cve_id": clean_cve,
            "feed_status": "NOT YET CONNECTED",
            "source": "NVD API Adapter",
            "message": "NVD_API_KEY is not configured. Configure NVD_API_KEY in backend .env to enable authenticated live CVE queries.",
            "cvss_score": None,
            "severity": "unknown",
            "description": None,
            "applicability_note": "Never mark an asset vulnerable by software name alone without confirming exact installed version.",
        }

    try:
        async with httpx.AsyncClient(timeout=12.0) as client:
            resp = await client.get(
                "https://services.nvd.nist.gov/rest/json/cves/2.0",
                params={"cveId": clean_cve},
                headers={"apiKey": settings.nvd_api_key},
            )
            resp.raise_for_status()
            payload = resp.json()
            vulns = payload.get("vulnerabilities", [])
            if not vulns:
                return {
                    "cve_id": clean_cve,
                    "feed_status": "CONNECTED",
                    "source": "NVD API v2",
                    "message": "CVE not found in NVD response.",
                    "cvss_score": None,
                    "severity": "unknown",
                    "description": None,
                }
            cve_obj = vulns[0].get("cve", {})
            descriptions = cve_obj.get("descriptions", [])
            en_desc = next((d["value"] for d in descriptions if d.get("lang") == "en"), "")
            metrics = cve_obj.get("metrics", {})
            score = None
            severity = "unknown"
            for key in ("cvssMetricV40", "cvssMetricV31", "cvssMetricV30"):
                if key in metrics and metrics[key]:
                    cvss_data = metrics[key][0].get("cvssData", {})
                    score = cvss_data.get("baseScore")
                    severity = str(cvss_data.get("baseSeverity", "unknown")).lower()
                    break
            return {
                "cve_id": clean_cve,
                "feed_status": "CONNECTED",
                "source": "NVD API v2",
                "cvss_score": score,
                "severity": severity,
                "description": en_desc,
                "applicability_note": "Confirm exact software version and enabled configuration before classifying asset as affected.",
            }
    except Exception as exc:
        return {
            "cve_id": clean_cve,
            "feed_status": "ERROR",
            "source": "NVD API Adapter",
            "message": f"NVD lookup failed: {type(exc).__name__}",
            "cvss_score": None,
            "severity": "unknown",
            "description": None,
        }


async def fetch_cisa_kev_status() -> Dict[str, Any]:
    """Return CISA KEV adapter status; fetches only when CISA_KEV_ENABLED=true."""
    settings = get_settings()
    if not settings.cisa_kev_enabled:
        return {
            "feed_status": "NOT CONFIGURED",
            "source": "CISA Known Exploited Vulnerabilities Adapter",
            "message": "Set CISA_KEV_ENABLED=true in backend .env to enable live CISA KEV catalogue checks.",
            "items": [],
        }

    try:
        async with httpx.AsyncClient(timeout=12.0) as client:
            resp = await client.get("https://www.cisa.gov/sites/default/files/feeds/known_exploited_vulnerabilities.json")
            resp.raise_for_status()
            data = resp.json()
            vulns = data.get("vulnerabilities", [])[:15]
            return {
                "feed_status": "CONNECTED",
                "source": "CISA KEV Official Catalogue",
                "catalog_version": data.get("catalogVersion"),
                "items": vulns,
            }
    except Exception as exc:
        return {
            "feed_status": "ERROR",
            "source": "CISA KEV Official Catalogue",
            "message": f"Feed request failed: {type(exc).__name__}",
            "items": [],
        }
