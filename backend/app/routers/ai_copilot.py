from fastapi import APIRouter, Depends, Request
from sqlalchemy.orm import Session

from app.database import get_db
from app.models import AIAnalysisRecord, User
from app.schemas import AICopilotRequest
from app.security import get_current_user, rate_limiter, record_audit_log
from app.services.ai_service import analyze_with_ai

router = APIRouter(prefix="/api/v1/ai", tags=["AI Security Copilot"])


@router.post("/analyze")
async def analyze_security_input(
    payload: AICopilotRequest,
    request: Request,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    rate_limiter.check(f"ai:{user.id}", limit=30, window_seconds=60)
    result = await analyze_with_ai(
        task_type=payload.task_type,
        prompt=payload.prompt,
        language=payload.language,
    )

    record = AIAnalysisRecord(
        user_id=user.id,
        task_type=payload.task_type,
        language=payload.language,
        provider_status=result["provider_status"],
        input_summary=payload.prompt[:300],
        result_payload=result,
    )
    db.add(record)
    db.commit()

    record_audit_log(
        db,
        action="ai.analyze",
        resource_type="ai_analysis",
        user_id=user.id,
        resource_id=record.id,
        ip_address=request.client.host if request.client else None,
        details={"task_type": payload.task_type, "provider_status": result["provider_status"]},
    )
    return {"analysis_id": record.id, **result}


@router.get("/history")
def get_ai_history(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    records = (
        db.query(AIAnalysisRecord)
        .filter(AIAnalysisRecord.user_id == user.id)
        .order_by(AIAnalysisRecord.created_at.desc())
        .limit(25)
        .all()
    )
    return {
        "history": [
            {
                "id": r.id,
                "task_type": r.task_type,
                "language": r.language,
                "provider_status": r.provider_status,
                "input_summary": r.input_summary,
                "result_payload": r.result_payload,
                "created_at": r.created_at,
            }
            for r in records
        ]
    }
