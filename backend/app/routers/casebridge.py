from datetime import datetime, timezone
from typing import Any
from uuid import uuid4

from fastapi import APIRouter, Depends, HTTPException, status
from fastapi.encoders import jsonable_encoder
from fastapi.responses import JSONResponse
from sqlalchemy.orm import Session

from app.database import get_db
from app.models import Incident, User
from app.schemas import (
    CaseBridgeActionUpdate,
    CaseBridgeCaseCreate,
    CaseBridgeEvidenceCreate,
    CaseBridgeStatusUpdate,
)
from app.security import get_current_user, record_audit_log

router = APIRouter(prefix="/api/v1/casebridge", tags=["CASEBRIDGE Incident Recovery"])

FINANCIAL_CASE_TYPES = {"upi_fraud", "banking_fraud", "investment_fraud"}
ACCOUNT_CASE_TYPES = {"account_takeover", "phishing", "identity_impersonation"}

OFFICIAL_RESOURCES = [
    {
        "name": "National Cyber Crime Reporting Portal (India)",
        "url": "https://cybercrime.gov.in/",
        "note": "Official portal. CASEBRIDGE prepares information only and does not submit complaints.",
    },
    {
        "name": "Cyber financial fraud helpline",
        "url": "tel:1930",
        "note": "For suspected financial cyber fraud in India, contact 1930 promptly and notify your bank through a verified channel.",
    },
]


def _case_guidance(incident_type: str) -> list[dict[str, Any]]:
    actions: list[dict[str, Any]] = []
    if incident_type in FINANCIAL_CASE_TYPES:
        actions.extend(
            [
                {
                    "id": "contact_financial_provider",
                    "step": "Contact your bank or payment provider through a phone number or channel you verify independently.",
                },
                {
                    "id": "call_1930",
                    "step": "If this is financial cyber fraud in India, call 1930 promptly. CASEBRIDGE cannot freeze or recover funds.",
                },
            ]
        )
    if incident_type in ACCOUNT_CASE_TYPES:
        actions.append(
            {
                "id": "secure_account",
                "step": "From a trusted device, change the affected account password, revoke unfamiliar sessions, and enable MFA.",
            }
        )
    if incident_type == "ransomware":
        actions.append(
            {
                "id": "contain_device",
                "step": "If safe, disconnect the affected device from networks and contact qualified incident-response support; do not wipe it.",
            }
        )
    actions.extend(
        [
            {
                "id": "prepare_official_report",
                "step": "Review the official reporting options and submit directly if you choose; no report is sent by Cyber NETRA.",
            },
            {
                "id": "preserve_evidence",
                "step": "Keep original messages and files unchanged; record dates and add locally generated SHA-256 evidence references.",
            },
        ]
    )
    return [
        {"id": item["id"], "step": item["step"], "status": "pending", "completed_at": None, "note": None}
        for item in actions
    ]


def _serialize_case(case: Incident) -> dict[str, Any]:
    timeline = case.timeline or []
    first_event = timeline[0] if timeline else {}
    return {
        "id": case.id,
        "title": case.title,
        "incident_type": case.category.split(":", 1)[1] if ":" in case.category else case.category,
        "severity": case.severity,
        "status": case.status,
        "description": case.description,
        "occurred_at": first_event.get("incident_occurred_at", first_event.get("occurred_at")),
        "timeline": timeline,
        "evidence": case.evidence_refs or [],
        "actions": case.recovery_checklist or [],
        "created_at": case.created_at,
        "updated_at": case.updated_at,
        "source": "USER_REPORTED",
    }


def _get_owned_case(case_id: str, user: User, db: Session) -> Incident:
    case = (
        db.query(Incident)
        .filter(
            Incident.id == case_id,
            Incident.user_id == user.id,
            Incident.category.like("casebridge:%"),
        )
        .first()
    )
    if not case:
        raise HTTPException(status_code=404, detail="CASEBRIDGE case not found.")
    return case


@router.get("/resources")
def list_official_resources():
    return {"resources": OFFICIAL_RESOURCES}


@router.get("/dashboard")
def get_casebridge_dashboard(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    cases = (
        db.query(Incident)
        .filter(Incident.user_id == user.id, Incident.category.like("casebridge:%"))
        .all()
    )
    return {
        "total_cases": len(cases),
        "open_cases": sum(case.status == "open" for case in cases),
        "in_progress_cases": sum(case.status == "in_progress" for case in cases),
        "resolved_cases": sum(case.status == "resolved" for case in cases),
        "ai_classification": "NOT_CONFIGURED",
        "external_submission": False,
    }


@router.get("/cases")
def list_cases(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    cases = (
        db.query(Incident)
        .filter(Incident.user_id == user.id, Incident.category.like("casebridge:%"))
        .order_by(Incident.updated_at.desc())
        .all()
    )
    return {"cases": [_serialize_case(case) for case in cases]}


@router.post("/cases", status_code=status.HTTP_201_CREATED)
def create_case(
    payload: CaseBridgeCaseCreate,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    occurred_at = payload.occurred_at or datetime.now(timezone.utc)
    if occurred_at.tzinfo is None:
        occurred_at = occurred_at.replace(tzinfo=timezone.utc)
    now = datetime.now(timezone.utc)
    case = Incident(
        user_id=user.id,
        title=payload.title.strip(),
        category=f"casebridge:{payload.incident_type}",
        severity=payload.severity,
        status="open",
        description=payload.description.strip(),
        timeline=[
            {
                "event": "case_created",
                "occurred_at": now.isoformat(),
                "incident_occurred_at": occurred_at.isoformat(),
                "note": "User-reported information; no external report was filed.",
            }
        ],
        evidence_refs=[],
        recovery_checklist=_case_guidance(payload.incident_type),
    )
    db.add(case)
    db.commit()
    db.refresh(case)
    record_audit_log(
        db,
        action="casebridge.case_created",
        resource_type="incident",
        user_id=user.id,
        resource_id=case.id,
        details={"incident_type": payload.incident_type},
    )
    return _serialize_case(case)


@router.get("/cases/{case_id}")
def get_case(case_id: str, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    return _serialize_case(_get_owned_case(case_id, user, db))


@router.patch("/cases/{case_id}")
def update_case_status(
    case_id: str,
    payload: CaseBridgeStatusUpdate,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    case = _get_owned_case(case_id, user, db)
    now = datetime.now(timezone.utc)
    case.status = payload.status
    case.timeline = list(case.timeline or []) + [
        {
            "event": "case_status_updated",
            "occurred_at": now.isoformat(),
            "status": payload.status,
            "note": payload.note,
        }
    ]
    db.commit()
    db.refresh(case)
    record_audit_log(
        db,
        action="casebridge.case_status_updated",
        resource_type="incident",
        user_id=user.id,
        resource_id=case.id,
        details={"status": payload.status},
    )
    return _serialize_case(case)


@router.patch("/cases/{case_id}/actions/{action_id}")
def update_case_action(
    case_id: str,
    action_id: str,
    payload: CaseBridgeActionUpdate,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    case = _get_owned_case(case_id, user, db)
    actions = [dict(action) for action in case.recovery_checklist or []]
    action = next((item for item in actions if item.get("id") == action_id), None)
    if not action:
        raise HTTPException(status_code=404, detail="CASEBRIDGE action not found.")

    now = datetime.now(timezone.utc)
    action["status"] = payload.status
    action["completed_at"] = now.isoformat() if payload.status == "completed" else None
    action["note"] = payload.note
    case.recovery_checklist = actions
    case.timeline = list(case.timeline or []) + [
        {
            "event": "case_action_updated",
            "occurred_at": now.isoformat(),
            "action_id": action_id,
            "status": payload.status,
        }
    ]
    db.commit()
    db.refresh(case)
    record_audit_log(
        db,
        action="casebridge.action_updated",
        resource_type="incident",
        user_id=user.id,
        resource_id=case.id,
        details={"action_id": action_id, "status": payload.status},
    )
    return _serialize_case(case)


@router.post("/cases/{case_id}/evidence", status_code=status.HTTP_201_CREATED)
def add_evidence_reference(
    case_id: str,
    payload: CaseBridgeEvidenceCreate,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    case = _get_owned_case(case_id, user, db)
    sha256_hash = payload.sha256_hash.lower()
    references = list(case.evidence_refs or [])
    if any(item.get("sha256_hash") == sha256_hash for item in references if isinstance(item, dict)):
        raise HTTPException(status_code=409, detail="This evidence hash is already attached to the case.")

    filename = payload.filename.replace("\\", "/").rsplit("/", 1)[-1].strip()
    if not filename:
        raise HTTPException(status_code=422, detail="Evidence filename must include a name.")
    now = datetime.now(timezone.utc)
    evidence = {
        "id": str(uuid4()),
        "filename": filename,
        "file_size_bytes": payload.file_size_bytes,
        "sha256_hash": sha256_hash,
        "note": payload.note.strip() if payload.note else None,
        "added_at": now.isoformat(),
        "storage_scope": "METADATA_AND_HASH_ONLY",
    }
    case.evidence_refs = references + [evidence]
    case.timeline = list(case.timeline or []) + [
        {"event": "evidence_reference_added", "occurred_at": now.isoformat(), "evidence_id": evidence["id"]}
    ]
    db.commit()
    db.refresh(case)
    record_audit_log(
        db,
        action="casebridge.evidence_reference_added",
        resource_type="incident",
        user_id=user.id,
        resource_id=case.id,
        details={"evidence_id": evidence["id"]},
    )
    return {"evidence": evidence, "case_id": case.id}


@router.get("/cases/{case_id}/export")
def export_case(case_id: str, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    case = _get_owned_case(case_id, user, db)
    report = {
        "generated_at": datetime.now(timezone.utc).isoformat(),
        "case": _serialize_case(case),
        "official_resources": OFFICIAL_RESOURCES,
        "evidence_notice": (
            "Original files remain on the user's device. This export contains only filenames, notes, sizes, and "
            "user-generated SHA-256 references. A hash is not proof of authenticity or chain of custody."
        ),
        "submission_notice": (
            "This is a user-prepared case package. Cyber NETRA did not submit it to an authority, contact a bank, "
            "freeze a transaction, or recover funds."
        ),
    }
    record_audit_log(
        db,
        action="casebridge.case_exported",
        resource_type="incident",
        user_id=user.id,
        resource_id=case.id,
    )
    return JSONResponse(
        content=jsonable_encoder(report),
        headers={"Content-Disposition": f'attachment; filename="casebridge-{case.id}.json"'},
    )
