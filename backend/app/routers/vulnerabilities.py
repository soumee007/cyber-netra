from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from app.database import get_db
from app.models import User, Vulnerability
from app.schemas import VulnerabilityCreate, VulnerabilityStatusUpdate
from app.security import get_current_user, record_audit_log
from app.services.cve_service import fetch_cisa_kev_status, lookup_cve

router = APIRouter(prefix="/api/v1/vulnerabilities", tags=["Vulnerability Intelligence"])


@router.get("")
def list_vulnerabilities(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    items = db.query(Vulnerability).filter(Vulnerability.user_id == user.id).order_by(Vulnerability.created_at.desc()).all()
    return {
        "vulnerabilities": [
            {
                "id": v.id,
                "cve_id": v.cve_id,
                "affected_asset": v.affected_asset,
                "evidence": v.evidence,
                "source": v.source,
                "severity": v.severity,
                "cvss_score": v.cvss_score,
                "confidence": v.confidence,
                "recommended_fix": v.recommended_fix,
                "verification_status": v.verification_status,
                "created_at": v.created_at,
            }
            for v in items
        ]
    }


@router.post("", status_code=201)
def create_vulnerability(payload: VulnerabilityCreate, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    vuln = Vulnerability(
        user_id=user.id,
        cve_id=payload.cve_id.upper() if payload.cve_id else None,
        affected_asset=payload.affected_asset,
        evidence=payload.evidence,
        source=payload.source,
        severity=payload.severity.lower(),
        cvss_score=payload.cvss_score,
        confidence=payload.confidence,
        recommended_fix=payload.recommended_fix,
    )
    db.add(vuln)
    db.commit()
    db.refresh(vuln)
    record_audit_log(db, action="vulnerability.created", resource_type="vulnerability", user_id=user.id, resource_id=vuln.id)
    return {"id": vuln.id, "affected_asset": vuln.affected_asset, "severity": vuln.severity}


@router.patch("/{vuln_id}")
def update_vulnerability_status(
    vuln_id: str,
    payload: VulnerabilityStatusUpdate,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    vuln = db.query(Vulnerability).filter(Vulnerability.id == vuln_id, Vulnerability.user_id == user.id).first()
    if not vuln:
        raise HTTPException(status_code=404, detail="Vulnerability finding not found.")
    vuln.verification_status = payload.verification_status
    db.commit()
    return {"id": vuln.id, "verification_status": vuln.verification_status}


@router.get("/cve/{cve_id}")
async def cve_lookup_endpoint(cve_id: str, user: User = Depends(get_current_user)):
    return await lookup_cve(cve_id)


@router.get("/feeds/cisa-kev")
async def cisa_kev_endpoint(user: User = Depends(get_current_user)):
    return await fetch_cisa_kev_status()
