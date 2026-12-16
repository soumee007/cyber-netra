from datetime import datetime, timezone
from typing import List, Optional


def generate_takedown_draft(
    platform_name: str,
    reported_url: str,
    template_type: str,
    incident_title: str,
    incident_description: str,
    evidence_hashes: List[str],
    requester_notes: Optional[str] = None,
) -> str:
    """Generate a structured, lawful takedown/abuse report draft for platform review or official filing."""
    timestamp = datetime.now(timezone.utc).strftime("%Y-%m-%d %H:%M:%S UTC")
    hashes_block = "\n".join(f"  - SHA-256: {h}" for h in evidence_hashes) if evidence_hashes else "  - (Attach SHA-256 hash from Evidence Vault if applicable)"

    if template_type == "dmca_copyright":
        notice_note = (
            "NOTE: Use DMCA copyright notice ONLY if you own the copyright to the original media. "
            "For non-consensual intimate or deepfake impersonation imagery, use the platform's NCII/harassment abuse channel."
        )
    else:
        notice_note = (
            "CATEGORY: Non-Consensual Intimate Imagery (NCII) / Synthetic Deepfake Impersonation Abuse Report."
        )

    return f"""====================================================================
CYBER NETRA — LAWFUL TAKEDOWN & PLATFORM ABUSE REPORT DRAFT
Generated: {timestamp}
====================================================================
IMPORTANT NOTICE:
This document is a user-prepared takedown request draft. Cyber NETRA does
NOT directly access or delete files on third-party servers. Removal must be
processed by the hosting platform or authorised law-enforcement authorities.

{notice_note}

1. TARGET PLATFORM & REPORTED LOCATION
   Platform: {platform_name}
   Reported URL: {reported_url}

2. INCIDENT SUMMARY
   Title: {incident_title}
   Description:
   {incident_description}

3. PRESERVED EVIDENCE REFERENCES (DO NOT DISTRIBUTE PUBLICLY)
{hashes_block}

4. REQUESTED PLATFORM ACTION
   - Expedited review and removal of the reported content at the URL above under
     platform policies prohibiting non-consensual intimate media, deepfake
     impersonation, and harassment.
   - Prevention of re-upload using platform hash-matching safety mechanisms.
   - Written confirmation and case/ticket reference number.

5. OFFICIAL REPORTING CHANNELS (INDIA)
   - National Cyber Crime Reporting Portal: https://cybercrime.gov.in/
   - National Cyber Crime Helpline: 1930
   - StopNCII.org (Hash-based NCII prevention): https://stopncii.org/

6. ADDITIONAL REQUESTER NOTES
   {requester_notes or "None provided."}
====================================================================
"""
