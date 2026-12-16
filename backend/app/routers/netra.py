import secrets
from pathlib import Path
from typing import Optional
from fastapi import APIRouter, Depends, File, Form, HTTPException, UploadFile
from fastapi.responses import PlainTextResponse
from sqlalchemy.orm import Session

from app.config import get_settings
from app.database import get_db
from app.models import (
    DeepfakeScan,
    EvidenceRecord,
    ProtectionIncident,
    ScanEvidence,
    TakedownRequest,
    User,
)
from app.schemas import ProtectionIncidentCreate, TakedownDraftCreate, TakedownStatusUpdate
from app.security import encrypt_bytes, get_current_user, record_audit_log
from app.services.media_forensics import (
    analyze_image_metadata_and_screen,
    analyze_video_or_audio_screen,
    compute_sha256,
    validate_media_upload,
)
from app.services.takedown_service import generate_takedown_draft

router = APIRouter(prefix="/api/v1", tags=["Cyber NETRA — Deepfake Defence & Victim Protection"])
settings = get_settings()


async def _handle_deepfake_upload(
    media_type: str,
    file: UploadFile,
    user: User,
    db: Session,
):
    data = await file.read()
    filename = Path(file.filename or f"upload.{media_type}").name
    content_type = file.content_type or "application/octet-stream"

    valid, message = validate_media_upload(
        filename=filename,
        content_type=content_type,
        data=data,
        expected_kind=media_type,
        max_bytes=settings.max_upload_bytes,
    )
    if not valid:
        raise HTTPException(status_code=400, detail=message)

    if media_type == "image":
        analysis = analyze_image_metadata_and_screen(filename=filename, data=data)
    else:
        analysis = analyze_video_or_audio_screen(
            media_type=media_type,
            filename=filename,
            content_type=content_type,
            data=data,
        )

    scan = DeepfakeScan(
        user_id=user.id,
        media_type=media_type,
        original_filename=filename,
        content_type=content_type,
        file_size_bytes=len(data),
        sha256_hash=analysis["sha256_hash"],
        model_status=analysis["model_status"],
        confidence=analysis["confidence"],
        indicators=analysis["indicators"],
        technical_observations=analysis["technical_observations"],
        limitations=analysis["limitations"],
        recommended_next_steps=analysis["recommended_next_steps"],
    )
    db.add(scan)
    db.flush()

    db.add(
        ScanEvidence(
            scan_id=scan.id,
            evidence_type="upload_hash_and_metadata",
            summary=f"SHA-256={analysis['sha256_hash']}",
            metadata_payload=analysis["technical_observations"],
        )
    )
    db.commit()
    db.refresh(scan)

    record_audit_log(
        db,
        action=f"netra.scan_{media_type}",
        resource_type="deepfake_scan",
        user_id=user.id,
        resource_id=scan.id,
        details={"sha256": scan.sha256_hash, "model_status": scan.model_status},
    )

    return {
        "scan_id": scan.id,
        "media_type": scan.media_type,
        "original_filename": scan.original_filename,
        "file_size_bytes": scan.file_size_bytes,
        "sha256_hash": scan.sha256_hash,
        "model_status": scan.model_status,
        "confidence": scan.confidence,
        "indicators": scan.indicators,
        "technical_observations": scan.technical_observations,
        "limitations": scan.limitations,
        "recommended_next_steps": scan.recommended_next_steps,
        "created_at": scan.created_at,
    }


@router.post("/deepfake/image/analyze")
async def analyze_image(file: UploadFile = File(...), user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    return await _handle_deepfake_upload("image", file, user, db)


@router.post("/deepfake/video/analyze")
async def analyze_video(file: UploadFile = File(...), user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    return await _handle_deepfake_upload("video", file, user, db)


@router.post("/deepfake/audio/analyze")
async def analyze_audio(file: UploadFile = File(...), user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    return await _handle_deepfake_upload("audio", file, user, db)


@router.get("/deepfake/scans")
def list_scans(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    scans = db.query(DeepfakeScan).filter(DeepfakeScan.user_id == user.id).order_by(DeepfakeScan.created_at.desc()).all()
    return {
        "scans": [
            {
                "id": s.id,
                "media_type": s.media_type,
                "original_filename": s.original_filename,
                "sha256_hash": s.sha256_hash,
                "model_status": s.model_status,
                "confidence": s.confidence,
                "indicators": s.indicators,
                "created_at": s.created_at,
            }
            for s in scans
        ]
    }


@router.get("/deepfake/scans/{scan_id}")
def get_scan(scan_id: str, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    scan = db.query(DeepfakeScan).filter(DeepfakeScan.id == scan_id, DeepfakeScan.user_id == user.id).first()
    if not scan:
        raise HTTPException(status_code=404, detail="Deepfake scan not found.")
    return {
        "id": scan.id,
        "media_type": scan.media_type,
        "original_filename": scan.original_filename,
        "file_size_bytes": scan.file_size_bytes,
        "sha256_hash": scan.sha256_hash,
        "model_status": scan.model_status,
        "confidence": scan.confidence,
        "indicators": scan.indicators,
        "technical_observations": scan.technical_observations,
        "limitations": scan.limitations,
        "recommended_next_steps": scan.recommended_next_steps,
        "created_at": scan.created_at,
    }


# --- Victim Protection Centre, Evidence Vault & Takedown Assistant ---

@router.post("/protection/incidents", status_code=201)
def create_protection_incident(
    payload: ProtectionIncidentCreate,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    incident = ProtectionIncident(
        user_id=user.id,
        title=payload.title.strip(),
        incident_type=payload.incident_type,
        platform_name=payload.platform_name,
        reported_url=payload.reported_url,
        description=payload.description.strip(),
        timeline=[{"event": "Incident documented privately in Victim Protection Centre"}],
    )
    db.add(incident)
    db.commit()
    db.refresh(incident)
    record_audit_log(db, action="protection.incident_created", resource_type="protection_incident", user_id=user.id, resource_id=incident.id)
    return {
        "id": incident.id,
        "title": incident.title,
        "incident_type": incident.incident_type,
        "platform_name": incident.platform_name,
        "reported_url": incident.reported_url,
        "status": incident.status,
        "created_at": incident.created_at,
    }


@router.get("/protection/incidents")
def list_protection_incidents(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    incidents = (
        db.query(ProtectionIncident)
        .filter(ProtectionIncident.user_id == user.id)
        .order_by(ProtectionIncident.created_at.desc())
        .all()
    )
    vault_items = (
        db.query(EvidenceRecord)
        .filter(EvidenceRecord.user_id == user.id)
        .order_by(EvidenceRecord.created_at.desc())
        .all()
    )
    takedowns = (
        db.query(TakedownRequest)
        .filter(TakedownRequest.user_id == user.id)
        .order_by(TakedownRequest.created_at.desc())
        .all()
    )
    return {
        "incidents": [
            {
                "id": inc.id,
                "title": inc.title,
                "incident_type": inc.incident_type,
                "platform_name": inc.platform_name,
                "reported_url": inc.reported_url,
                "description": inc.description,
                "status": inc.status,
                "timeline": inc.timeline,
                "created_at": inc.created_at,
            }
            for inc in incidents
        ],
        "evidence_vault": [
            {
                "id": ev.id,
                "incident_id": ev.incident_id,
                "original_filename": ev.original_filename,
                "mime_type": ev.mime_type,
                "file_size_bytes": ev.file_size_bytes,
                "sha256_hash": ev.sha256_hash,
                "retention_days": ev.retention_days,
                "created_at": ev.created_at,
            }
            for ev in vault_items
        ],
        "takedown_requests": [
            {
                "id": tr.id,
                "incident_id": tr.incident_id,
                "platform_name": tr.platform_name,
                "reported_url": tr.reported_url,
                "template_type": tr.template_type,
                "draft_document": tr.draft_document,
                "user_submission_status": tr.user_submission_status,
                "created_at": tr.created_at,
            }
            for tr in takedowns
        ],
    }


@router.post("/protection/evidence", status_code=201)
async def upload_vault_evidence(
    file: UploadFile = File(...),
    consent_confirmed: bool = Form(...),
    incident_id: Optional[str] = Form(default=None),
    retention_days: int = Form(default=90),
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    if not consent_confirmed:
        raise HTTPException(status_code=400, detail="Explicit user consent is required to store encrypted evidence.")

    if incident_id:
        incident = db.query(ProtectionIncident).filter(
            ProtectionIncident.id == incident_id, ProtectionIncident.user_id == user.id
        ).first()
        if not incident:
            raise HTTPException(status_code=404, detail="Referenced protection incident not found.")

    data = await file.read()
    if not data or len(data) > settings.max_upload_bytes:
        raise HTTPException(status_code=400, detail="Invalid or oversized evidence file.")

    filename = Path(file.filename or "evidence.bin").name
    sha256_hash = compute_sha256(data)
    encrypted_blob = encrypt_bytes(data)
    storage_name = f"{user.id}_{secrets.token_hex(12)}.enc"
    (settings.evidence_path / storage_name).write_bytes(encrypted_blob)

    ev = EvidenceRecord(
        user_id=user.id,
        incident_id=incident_id,
        original_filename=filename,
        mime_type=file.content_type or "application/octet-stream",
        file_size_bytes=len(data),
        sha256_hash=sha256_hash,
        encrypted_storage_name=storage_name,
        retention_days=max(7, min(365, retention_days)),
        consent_confirmed=True,
    )
    db.add(ev)
    db.commit()
    db.refresh(ev)

    record_audit_log(
        db,
        action="protection.evidence_stored",
        resource_type="evidence_record",
        user_id=user.id,
        resource_id=ev.id,
        details={"sha256": sha256_hash},
    )

    return {
        "id": ev.id,
        "original_filename": ev.original_filename,
        "sha256_hash": ev.sha256_hash,
        "retention_days": ev.retention_days,
        "encrypted": True,
        "public_url": None,
        "created_at": ev.created_at,
    }


@router.delete("/protection/evidence/{evidence_id}")
def delete_vault_evidence(evidence_id: str, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    ev = db.query(EvidenceRecord).filter(EvidenceRecord.id == evidence_id, EvidenceRecord.user_id == user.id).first()
    if not ev:
        raise HTTPException(status_code=404, detail="Evidence record not found for your account.")

    file_path = settings.evidence_path / ev.encrypted_storage_name
    if file_path.exists():
        file_path.unlink()

    db.delete(ev)
    db.commit()
    record_audit_log(db, action="protection.evidence_deleted", resource_type="evidence_record", user_id=user.id, resource_id=evidence_id)
    return {"status": "deleted", "evidence_id": evidence_id}


@router.post("/protection/takedown-draft", status_code=201)
def create_takedown_draft(payload: TakedownDraftCreate, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    incident = db.query(ProtectionIncident).filter(
        ProtectionIncident.id == payload.incident_id, ProtectionIncident.user_id == user.id
    ).first()
    if not incident:
        raise HTTPException(status_code=404, detail="Protection incident not found.")

    hashes = [ev.sha256_hash for ev in incident.evidence_records]
    draft = generate_takedown_draft(
        platform_name=payload.platform_name.strip(),
        reported_url=payload.reported_url.strip(),
        template_type=payload.template_type,
        incident_title=incident.title,
        incident_description=incident.description,
        evidence_hashes=hashes,
        requester_notes=payload.requester_notes,
    )

    req = TakedownRequest(
        user_id=user.id,
        incident_id=incident.id,
        platform_name=payload.platform_name.strip(),
        reported_url=payload.reported_url.strip(),
        template_type=payload.template_type,
        draft_document=draft,
        user_submission_status="draft_ready",
    )
    db.add(req)
    db.commit()
    db.refresh(req)

    record_audit_log(db, action="protection.takedown_draft_created", resource_type="takedown_request", user_id=user.id, resource_id=req.id)
    return {
        "id": req.id,
        "incident_id": req.incident_id,
        "platform_name": req.platform_name,
        "reported_url": req.reported_url,
        "user_submission_status": req.user_submission_status,
        "draft_document": req.draft_document,
    }


@router.get("/protection/takedown-draft/{draft_id}/download", response_class=PlainTextResponse)
def download_takedown_draft(draft_id: str, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    req = db.query(TakedownRequest).filter(TakedownRequest.id == draft_id, TakedownRequest.user_id == user.id).first()
    if not req:
        raise HTTPException(status_code=404, detail="Takedown draft not found.")
    return req.draft_document


@router.patch("/protection/takedown-draft/{draft_id}")
def update_takedown_status(
    draft_id: str,
    payload: TakedownStatusUpdate,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    req = db.query(TakedownRequest).filter(TakedownRequest.id == draft_id, TakedownRequest.user_id == user.id).first()
    if not req:
        raise HTTPException(status_code=404, detail="Takedown draft not found.")
    req.user_submission_status = payload.user_submission_status
    db.commit()
    return {"id": req.id, "user_submission_status": req.user_submission_status}
