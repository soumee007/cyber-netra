from datetime import datetime, timezone
from pathlib import Path
from fastapi import APIRouter, Depends, HTTPException
from fastapi.responses import PlainTextResponse
from sqlalchemy.orm import Session

from app.database import get_db
from app.models import Device, DeviceAssessment, User
from app.schemas import DeviceAssessmentSubmit, DeviceCreate
from app.security import get_current_user, record_audit_log

router = APIRouter(prefix="/api/v1/devices", tags=["Universal Device Guardian"])


@router.get("")
def list_devices(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    devices = db.query(Device).filter(Device.user_id == user.id).order_by(Device.created_at.desc()).all()
    results = []
    for d in devices:
        latest = (
            db.query(DeviceAssessment)
            .filter(DeviceAssessment.device_id == d.id)
            .order_by(DeviceAssessment.scanned_at.desc())
            .first()
        )
        results.append(
            {
                "id": d.id,
                "device_name": d.device_name,
                "manufacturer": d.manufacturer,
                "model_name": d.model_name,
                "os_family": d.os_family,
                "os_version": d.os_version,
                "agent_id": d.agent_id,
                "permission_granted": d.permission_granted,
                "last_seen_at": d.last_seen_at,
                "latest_assessment": {
                    "id": latest.id,
                    "data_source": latest.data_source,
                    "permission_status": latest.permission_status,
                    "summary_passed": latest.summary_passed,
                    "summary_attention": latest.summary_attention,
                    "summary_unsupported": latest.summary_unsupported,
                    "checks": latest.checks,
                    "scanned_at": latest.scanned_at,
                }
                if latest
                else None,
            }
        )
    return {"devices": results}


@router.post("", status_code=201)
def register_device(payload: DeviceCreate, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    device = Device(
        user_id=user.id,
        device_name=payload.device_name.strip(),
        manufacturer=payload.manufacturer.strip(),
        model_name=payload.model_name,
        os_family=payload.os_family,
        os_version=payload.os_version,
        permission_granted=payload.permission_granted,
    )
    db.add(device)
    db.commit()
    db.refresh(device)
    record_audit_log(db, action="device.register", resource_type="device", user_id=user.id, resource_id=device.id)
    return {
        "id": device.id,
        "device_name": device.device_name,
        "manufacturer": device.manufacturer,
        "os_family": device.os_family,
        "agent_id": device.agent_id,
        "permission_granted": device.permission_granted,
    }


@router.post("/assessments", status_code=201)
def submit_device_assessment(
    payload: DeviceAssessmentSubmit,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    device = db.query(Device).filter(Device.id == payload.device_id, Device.user_id == user.id).first()
    if not device:
        raise HTTPException(status_code=404, detail="Device not found for this account.")
    if payload.permission_status != "granted" or not device.permission_granted:
        raise HTTPException(status_code=403, detail="Explicit device assessment permission is required.")

    # Enforce honest OS adapter boundaries
    checks_dicts = [c.model_dump(mode="json", exclude_none=True) for c in payload.checks]
    if device.os_family.lower() in {"macos", "linux"} and not checks_dicts:
        checks_dicts = [
            {
                "check_id": "os_adapter_status",
                "title": f"{device.os_family} Read-Only Local Agent",
                "status": "unsupported",
                "detail": f"{device.os_family} local collector adapter is future-ready; Windows 10/11 agent is currently active.",
                "recommendation": "Use the Windows PowerShell agent on Windows devices or submit compatible JSON checks.",
            }
        ]

    passed = sum(1 for c in checks_dicts if c.get("status") == "passed")
    attention = sum(1 for c in checks_dicts if c.get("status") == "needs_attention")
    unsupported = sum(1 for c in checks_dicts if c.get("status") in {"unsupported", "unknown"})

    assessment = DeviceAssessment(
        device_id=device.id,
        user_id=user.id,
        data_source=payload.data_source,
        permission_status=payload.permission_status,
        os_info=payload.os_info,
        checks=checks_dicts,
        installed_software=payload.installed_software[:100],
        startup_apps=payload.startup_apps[:50],
        summary_passed=passed,
        summary_attention=attention,
        summary_unsupported=unsupported,
    )
    device.last_seen_at = datetime.now(timezone.utc)
    if payload.os_info.get("caption"):
        device.os_version = str(payload.os_info.get("caption"))[:120]
    db.add(assessment)
    db.commit()
    db.refresh(assessment)

    record_audit_log(
        db,
        action="device.assessment_submitted",
        resource_type="device_assessment",
        user_id=user.id,
        resource_id=assessment.id,
        details={"device_id": device.id, "passed": passed, "attention": attention},
    )

    return {
        "id": assessment.id,
        "device_id": device.id,
        "data_source": assessment.data_source,
        "permission_status": assessment.permission_status,
        "summary_passed": passed,
        "summary_attention": attention,
        "summary_unsupported": unsupported,
        "checks": checks_dicts,
        "scanned_at": assessment.scanned_at,
    }


@router.get("/agent/windows-script", response_class=PlainTextResponse)
def download_windows_agent(user: User = Depends(get_current_user)):
    script_path = Path(__file__).resolve().parents[2] / "agent" / "vajra_device_guardian.ps1"
    if not script_path.exists():
        raise HTTPException(status_code=404, detail="Windows agent script not found.")
    return script_path.read_text(encoding="utf-8")
