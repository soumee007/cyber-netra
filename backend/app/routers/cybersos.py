from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from app.database import get_db
from app.models import (
    AIAnalysisRecord,
    DeepfakeScan,
    Device,
    Incident,
    ProtectionIncident,
    Report,
    User,
    UserConsent,
    Vulnerability,
)
from app.schemas import ConsentUpdateRequest, CyberSOSIncidentCreate
from app.security import get_current_user, record_audit_log

router = APIRouter(prefix="/api/v1/cybersos", tags=["CyberSOS, Overview & Privacy"])

OFFICIAL_RESOURCES = [
    {
        "name": "National Cyber Crime Reporting Portal (India)",
        "url": "https://cybercrime.gov.in/",
        "note": "Official Government of India portal for reporting cybercrime, financial fraud, and online harassment.",
    },
    {
        "name": "Cyber Financial Fraud Helpline: 1930",
        "url": "tel:1930",
        "note": "Call 1930 immediately if financial fraud or unauthorised UPI/bank transfer has occurred, and notify your bank directly.",
    },
    {
        "name": "CERT-In Advisories",
        "url": "https://www.cert-in.org.in/",
        "note": "Indian Computer Emergency Response Team security advisories.",
    },
    {
        "name": "StopNCII.org",
        "url": "https://stopncii.org/",
        "note": "Hash-based prevention for non-consensual intimate imagery without uploading the image externally.",
    },
]


@router.get("/dashboard-overview")
def get_dashboard_overview(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    devices_count = db.query(Device).filter(Device.user_id == user.id).count()
    vulns_open = db.query(Vulnerability).filter(Vulnerability.user_id == user.id, Vulnerability.verification_status == "open").count()
    incidents_count = db.query(Incident).filter(Incident.user_id == user.id).count()
    netra_scans = db.query(DeepfakeScan).filter(DeepfakeScan.user_id == user.id).count()
    protection_cases = db.query(ProtectionIncident).filter(ProtectionIncident.user_id == user.id).count()
    ai_runs = db.query(AIAnalysisRecord).filter(AIAnalysisRecord.user_id == user.id).count()

    recent_incidents = (
        db.query(Incident).filter(Incident.user_id == user.id).order_by(Incident.created_at.desc()).limit(5).all()
    )

    return {
        "metrics": {
            "registered_devices": devices_count,
            "open_vulnerabilities": vulns_open,
            "cybersos_incidents": incidents_count,
            "netra_media_scans": netra_scans,
            "protection_cases": protection_cases,
            "ai_analyses": ai_runs,
        },
        "recent_activity": [
            {
                "id": inc.id,
                "title": inc.title,
                "severity": inc.severity,
                "status": inc.status,
                "created_at": inc.created_at,
            }
            for inc in recent_incidents
        ],
        "empty_state_note": "All counts reflect real database records for your account. No fabricated statistics are shown.",
    }


@router.get("/resources")
def get_official_resources():
    return {"resources": OFFICIAL_RESOURCES}


@router.get("/incidents")
def list_cybersos_incidents(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    items = db.query(Incident).filter(Incident.user_id == user.id).order_by(Incident.created_at.desc()).all()
    return {
        "incidents": [
            {
                "id": i.id,
                "title": i.title,
                "category": i.category,
                "severity": i.severity,
                "status": i.status,
                "description": i.description,
                "timeline": i.timeline,
                "evidence_refs": i.evidence_refs,
                "recovery_checklist": i.recovery_checklist,
                "created_at": i.created_at,
            }
            for i in items
        ]
    }


@router.post("/incidents", status_code=201)
def create_cybersos_incident(payload: CyberSOSIncidentCreate, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    checklist = [
        {"step": "Disconnect compromised device from untrusted networks if active malware suspected.", "done": False},
        {"step": "If financial fraud occurred, call 1930 and alert your bank immediately.", "done": False},
        {"step": "Rotate passwords and enable authenticator MFA from a clean device.", "done": False},
        {"step": "Preserve screenshots, URLs, transaction IDs, and SHA-256 hashes.", "done": False},
        {"step": "Submit official complaint on https://cybercrime.gov.in/.", "done": False},
    ]
    inc = Incident(
        user_id=user.id,
        title=payload.title.strip(),
        category=payload.category,
        severity=payload.severity.lower(),
        status="open",
        description=payload.description.strip(),
        timeline=[{"event": "Incident logged in CyberSOS", "note": "No automated banking or government actions are taken."}],
        evidence_refs=payload.evidence_refs,
        recovery_checklist=checklist,
    )
    db.add(inc)
    db.commit()
    db.refresh(inc)
    record_audit_log(db, action="cybersos.incident_created", resource_type="incident", user_id=user.id, resource_id=inc.id)
    return {
        "id": inc.id,
        "title": inc.title,
        "severity": inc.severity,
        "status": inc.status,
        "recovery_checklist": inc.recovery_checklist,
    }


@router.post("/reports/generate", status_code=201)
def generate_security_report(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    overview = get_dashboard_overview(user=user, db=db)
    rep = Report(
        user_id=user.id,
        title=f"Cyber NETRA Security Posture Summary ({user.full_name})",
        report_type="account_security_summary",
        content={
            "user_email": user.email,
            "mfa_enabled": user.mfa_enabled,
            "metrics": overview["metrics"],
            "standards_alignment": ["NIST CSF 2.0", "OWASP Top 10:2025", "CVSS 4.0", "MITRE ATT&CK"],
        },
    )
    db.add(rep)
    db.commit()
    db.refresh(rep)
    return {"id": rep.id, "title": rep.title, "content": rep.content, "created_at": rep.created_at}


@router.get("/reports")
def list_reports(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    reps = db.query(Report).filter(Report.user_id == user.id).order_by(Report.created_at.desc()).all()
    return {
        "reports": [
            {"id": r.id, "title": r.title, "report_type": r.report_type, "content": r.content, "created_at": r.created_at}
            for r in reps
        ]
    }


@router.get("/consents")
def get_consents(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    rows = db.query(UserConsent).filter(UserConsent.user_id == user.id).all()
    defaults = {
        "device_guardian_readonly": False,
        "voice_microphone_input": False,
        "camera_evidence_capture": False,
        "anonymous_threat_signals": False,
    }
    for r in rows:
        defaults[r.consent_key] = r.granted
    return {"consents": defaults}


@router.put("/consents")
def update_consent(payload: ConsentUpdateRequest, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    existing = (
        db.query(UserConsent)
        .filter(UserConsent.user_id == user.id, UserConsent.consent_key == payload.consent_key)
        .first()
    )
    if existing:
        existing.granted = payload.granted
    else:
        db.add(UserConsent(user_id=user.id, consent_key=payload.consent_key, granted=payload.granted))
    db.commit()
    record_audit_log(
        db,
        action="privacy.consent_updated",
        resource_type="user_consent",
        user_id=user.id,
        details={"key": payload.consent_key, "granted": payload.granted},
    )
    return {"consent_key": payload.consent_key, "granted": payload.granted}
