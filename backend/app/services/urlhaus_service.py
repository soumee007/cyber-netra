from urllib.parse import urlsplit

import httpx


URLHAUS_HOST_QUERY_URL = "https://urlhaus-api.abuse.ch/v1/host/"


def _safe_match(item: dict) -> dict:
    reference = item.get("urlhaus_reference")
    safe_reference = None
    if isinstance(reference, str):
        parsed_reference = urlsplit(reference)
        if parsed_reference.scheme == "https" and parsed_reference.netloc == "urlhaus.abuse.ch" and parsed_reference.path.startswith("/url/"):
            safe_reference = reference
    tags = item.get("tags")
    return {
        "id": str(item.get("id", ""))[:40],
        "urlhaus_reference": safe_reference,
        "url_status": str(item.get("url_status", "unknown"))[:20],
        "date_added": str(item.get("date_added", ""))[:80],
        "threat": str(item.get("threat", "unknown"))[:40],
        "tags": [tag[:40] for tag in tags[:10] if isinstance(tag, str)] if isinstance(tags, list) else [],
    }


async def query_urlhaus_host(hostname: str, api_key: str) -> dict:
    try:
        async with httpx.AsyncClient(timeout=10.0) as client:
            response = await client.post(
                URLHAUS_HOST_QUERY_URL,
                data={"host": hostname},
                headers={"Auth-Key": api_key},
            )
    except httpx.RequestError as exc:
        return {
            "feed_status": "ERROR",
            "query_executed": True,
            "match_status": "UNKNOWN",
            "match_count": None,
            "matches": [],
            "message": f"URLhaus could not be reached ({type(exc).__name__}); no reputation result is available.",
        }

    if response.status_code in {401, 403}:
        message = "URLhaus rejected the API key; no reputation result is available."
    elif response.status_code == 429:
        message = "URLhaus rate limit reached; no reputation result is available."
    elif response.status_code != 200:
        message = f"URLhaus returned HTTP {response.status_code}; no reputation result is available."
    else:
        message = ""
    if message:
        return {
            "feed_status": "ERROR",
            "query_executed": True,
            "match_status": "UNKNOWN",
            "match_count": None,
            "matches": [],
            "message": message,
        }

    try:
        payload = response.json()
    except ValueError:
        payload = None
    if not isinstance(payload, dict):
        return {
            "feed_status": "ERROR",
            "query_executed": True,
            "match_status": "UNKNOWN",
            "match_count": None,
            "matches": [],
            "message": "URLhaus returned an unreadable response; no reputation result is available.",
        }

    query_status = payload.get("query_status")
    urls = payload.get("urls")
    if query_status == "no_results":
        urls = []
    elif query_status != "ok" or not isinstance(urls, list) or any(not isinstance(item, dict) for item in urls):
        return {
            "feed_status": "ERROR",
            "query_executed": True,
            "match_status": "UNKNOWN",
            "match_count": None,
            "matches": [],
            "message": "URLhaus returned an unexpected query status; no reputation result is available.",
        }

    match_count = len(urls)
    if query_status == "no_results" or match_count == 0:
        return {
            "feed_status": "CONNECTED",
            "query_executed": True,
            "match_status": "NO_HOST_MATCH",
            "match_count": 0,
            "matches": [],
            "message": "URLhaus returned no host matches. This is not proof that the supplied URL or host is safe.",
        }
    return {
        "feed_status": "CONNECTED",
        "query_executed": True,
        "match_status": "HOST_MATCH_REVIEW_REQUIRED",
        "match_count": match_count,
        "matches": [_safe_match(item) for item in urls[:100]][:10],
        "message": "URLhaus lists one or more malware-related URLs for this hostname. A hostname match does not prove the supplied URL path is malicious.",
    }
