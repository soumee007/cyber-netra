import hashlib
import hmac
import json
from datetime import datetime, timedelta, timezone
from typing import Any
from uuid import uuid4

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from app.database import get_db
from app.models import (
    AuditLog,
    CriticalService,
    RecoveryApproval,
    RecoveryBackup,
    RecoveryBackupVerification,
    RecoveryEvidence,
    RecoveryPlan,
    RecoverySimulation,
    RecoveryTask,
    User,
)
from app.schemas import (
    CriticalServiceCreate,
    RecoveryBackupCreate,
    RecoveryBackupVerificationCreate,
    RecoveryPlanCreate,
    RecoveryPlanUpdate,
    RecoverySimulationCreate,
    RecoveryTaskUpdate,
)
from app.security import get_current_user, record_audit_log

router = APIRouter(prefix="/api/v1/recovery", tags=["VAJRA RecoveryOS"])

INCIDENT_ACTIONS = {
    "ransomware": [
        ("Confirm scope and preserve incident evidence", False),
        ("Keep affected systems isolated pending incident-lead approval", True),
        ("Identify the last known-good backup and review its verification record", False),
        ("Restore into an isolated environment and validate before reconnecting", True),
    ],
    "data_loss": [
        ("Confirm the affected data scope and preserve relevant audit records", False),
        ("Identify the latest backup that predates the data loss", False),
        ("Test recovery in an isolated environment before production use", True),
        ("Reconcile recovered records with the data owner", True),
    ],
    "cloud_outage": [
        ("Confirm service impact through the authorised cloud control plane", False),
        ("Review documented dependencies and provider recovery guidance", False),
        ("Obtain service-owner approval before any failover", True),
        ("Validate service health and data consistency before declaring recovery", True),
    ],
    "database_failure": [
        ("Preserve database logs and confirm the incident time window", False),
        ("Select a backup and recovery point that meets the stated RPO", False),
        ("Test restore and consistency checks in an isolated environment", True),
        ("Obtain data-owner approval before production cutover", True),
    ],
    "credential_compromise": [
        ("Preserve authentication logs and identify affected accounts", False),
        ("Use the organisation's authorised identity workflow to revoke sessions", True),
        ("Rotate affected credentials and verify MFA through approved procedures", True),
        ("Review service dependencies for use of the affected credentials", False),
    ],
    "other": [
        ("Confirm incident scope, impact, and the accountable incident lead", False),
        ("Preserve relevant evidence and identify critical dependencies", False),
        ("Review backup and continuity options with service owners", False),
        ("Obtain required approvals before carrying out recovery actions", True),
    ],
}

SIMULATION_SCENARIOS: dict[str, dict[str, Any]] = {
    "ransomware": {
        "title": "Ransomware recovery tabletop",
        "steps": [
            "Declare the synthetic incident and identify the response lead",
            "Review isolation and evidence-preservation decisions",
            "Compare backup records and select a recovery point",
            "Validate the recovery plan with service owners",
        ],
    },
    "data_loss": {
        "title": "Accidental data deletion",
        "steps": [
            "Record the synthetic deletion window and affected data",
            "Identify candidate backups without changing any source data",
            "Review isolated restore and data-owner validation steps",
        ],
    },
    "cloud_outage": {
        "title": "Cloud service outage",
        "steps": [
            "Assess synthetic service impact and dependency order",
            "Review documented provider status and continuity procedures",
            "Record human approval required before a failover decision",
        ],
    },
    "database_failure": {
        "title": "Database failure",
        "steps": [
            "Identify the synthetic database and dependent services",
            "Compare the recovery objective with candidate backup times",
            "Review isolated restore and consistency validation steps",
        ],
    },
    "credential_compromise": {
        "title": "Credential compromise",
        "steps": [
            "Identify synthetic accounts and dependent services",
            "Review the authorised session-revocation and rotation process",
            "Validate access recovery with the service owner",
        ],
    },
    "backup_failure": {
        "title": "Backup restoration failure",
        "steps": [
            "Record the synthetic failed restore and preserve verification evidence",
            "Select an alternate recorded recovery point",
            "Escalate to the backup owner and update the continuity plan",
        ],
    },
}


def _record_recovery_audit(
    db: Session,
    user: User,
    action: str,
    resource_id: str | None = None,
    details: dict[str, Any] | None = None,
) -> None:
    record_audit_log(
        db,
        action=f"recovery.{action}",
        resource_type="recovery",
        user_id=user.id,
        resource_id=resource_id,
        details=details or {},
    )


def _get_owned(query: Any, model: Any, resource_id: str, user_id: str, label: str) -> Any:
    record = query.filter(model.id == resource_id, model.user_id == user_id).first()
    if not record:
        raise HTTPException(status_code=404, detail=f"{label} not found.")
    return record


def _new_plan_tasks(category: str, systems: list[str]) -> list[dict[str, Any]]:
    tasks = []
    for title, requires_approval in INCIDENT_ACTIONS[category]:
        tasks.append({
            "id": str(uuid4()),
            "title": title,
            "status": "pending",
            "requires_approval": requires_approval,
            "dependencies": systems,
        })
    return tasks


def _plan_data(plan: RecoveryPlan) -> dict[str, Any]:
    return {
        "id": plan.id,
        "title": plan.title,
        "incident_category": plan.incident_category,
        "incident_reference": plan.incident_reference,
        "business_impact": plan.business_impact,
        "affected_systems": plan.affected_systems,
        "priority": plan.priority,
        "rto_minutes": plan.rto_minutes,
        "rpo_minutes": plan.rpo_minutes,
        "status": plan.status,
        "tasks": [
            {
                "id": task.id,
                "title": task.title,
                "status": task.status,
                "requires_approval": task.requires_approval,
                "approval_confirmed": task.status == "completed" and any(
                    approval.decision == "approved" for approval in task.approvals
                ),
                "dependencies": task.dependencies,
            }
            for task in plan.tasks
        ],
        "created_at": plan.created_at,
        "updated_at": plan.updated_at,
    }


def _backup_data(backup: RecoveryBackup) -> dict[str, Any]:
    return {
        "id": backup.id,
        "name": backup.name,
        "location_label": backup.location_label,
        "backup_at": backup.backup_at,
        "size_bytes": backup.size_bytes,
        "owner_team": backup.owner_team,
        "encrypted": backup.encrypted,
        "retention_days": backup.retention_days,
        "verification_status": backup.verification_status,
        "last_verification_at": backup.last_verification_at,
        "created_at": backup.created_at,
    }


def _service_data(service: CriticalService) -> dict[str, Any]:
    return {
        "id": service.id,
        "name": service.name,
        "priority": service.priority,
        "owner_team": service.owner_team,
        "rto_minutes": service.rto_minutes,
        "rpo_minutes": service.rpo_minutes,
        "dependencies": service.dependencies,
        "alternative_procedure": service.alternative_procedure,
        "review_date": service.review_date,
        "created_at": service.created_at,
    }


def _simulation_data(simulation: RecoverySimulation) -> dict[str, Any]:
    return {
        "id": simulation.id,
        "scenario_key": simulation.scenario_key,
        "title": SIMULATION_SCENARIOS[simulation.scenario_key]["title"],
        "status": simulation.status,
        "progress": simulation.progress,
        "steps": simulation.steps,
        "timeline": simulation.timeline,
        "started_at": simulation.started_at,
        "completed_at": simulation.completed_at,
        "created_at": simulation.created_at,
    }


def _record_simulation_event(
    db: Session,
    user: User,
    simulation: RecoverySimulation,
    event: str,
    audit_action: str,
) -> None:
    simulation.timeline = [
        *simulation.timeline,
        {"event": event, "occurred_at": datetime.now(timezone.utc).isoformat()},
    ]
    simulation.updated_at = datetime.now(timezone.utc)
    db.commit()
    _record_recovery_audit(db, user, f"simulation.{audit_action}", simulation.id, {"scenario": simulation.scenario_key})


@router.get("/dashboard")
def recovery_dashboard(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    backups = db.query(RecoveryBackup).filter(RecoveryBackup.user_id == user.id).all()
    plans_count = db.query(RecoveryPlan).filter(RecoveryPlan.user_id == user.id).count()
    services_count = db.query(CriticalService).filter(CriticalService.user_id == user.id).count()
    approval_required_task_count = (
        db.query(RecoveryTask)
        .filter(
            RecoveryTask.user_id == user.id,
            RecoveryTask.requires_approval.is_(True),
            RecoveryTask.status != "completed",
        )
        .count()
    )
    active_drills = (
        db.query(RecoverySimulation)
        .filter(RecoverySimulation.user_id == user.id, RecoverySimulation.status.in_(("running", "paused")))
        .count()
    )
    cutoff = datetime.now(timezone.utc) - timedelta(days=7)
    stale_backups = 0
    for backup in backups:
        backup_at = backup.backup_at
        if backup_at.tzinfo is None:
            backup_at = backup_at.replace(tzinfo=timezone.utc)
        if backup_at < cutoff:
            stale_backups += 1

    return {
        "readiness": "not_measured" if not backups and not services_count else "records_available",
        "backup_count": len(backups),
        "backup_hash_match_count": sum(backup.verification_status == "hashes_match" for backup in backups),
        "backup_unverified_count": sum(backup.verification_status == "unverified" for backup in backups),
        "stale_backup_count": stale_backups,
        "recovery_plan_count": plans_count,
        "critical_service_count": services_count,
        "approval_required_task_count": approval_required_task_count,
        "active_simulation_count": active_drills,
        "live_integrations_connected": False,
    }


@router.get("/plans")
def list_recovery_plans(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    plans = (
        db.query(RecoveryPlan)
        .filter(RecoveryPlan.user_id == user.id)
        .order_by(RecoveryPlan.updated_at.desc())
        .limit(100)
        .all()
    )
    return {"plans": [_plan_data(plan) for plan in plans], "planner_status": "RULES_ONLY"}


@router.post("/plans", status_code=201)
def create_recovery_plan(
    payload: RecoveryPlanCreate,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    systems = [item.strip()[:120] for item in payload.affected_systems if item.strip()]
    plan = RecoveryPlan(
        user_id=user.id,
        title=payload.title.strip(),
        incident_category=payload.incident_category,
        incident_reference=payload.incident_reference.strip() if payload.incident_reference else None,
        business_impact=payload.business_impact.strip(),
        affected_systems=systems,
        priority=payload.priority,
        rto_minutes=payload.rto_minutes,
        rpo_minutes=payload.rpo_minutes,
    )
    db.add(plan)
    db.flush()
    db.add_all(
        [
            RecoveryTask(
                id=task_data["id"],
                plan_id=plan.id,
                user_id=user.id,
                title=task_data["title"],
                requires_approval=task_data["requires_approval"],
                dependencies=task_data["dependencies"],
            )
            for task_data in _new_plan_tasks(payload.incident_category, systems)
        ]
    )
    db.commit()
    db.refresh(plan)
    _record_recovery_audit(db, user, "plan.create", plan.id, {"category": plan.incident_category})
    return {**_plan_data(plan), "planner_status": "RULES_ONLY_RECOMMENDATIONS"}


@router.patch("/plans/{plan_id}")
def update_recovery_plan(
    plan_id: str,
    payload: RecoveryPlanUpdate,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    plan = _get_owned(db.query(RecoveryPlan), RecoveryPlan, plan_id, user.id, "Recovery plan")
    changes = payload.model_dump(exclude_unset=True)
    if changes.get("status") == "completed" and any(task.status != "completed" for task in plan.tasks):
        raise HTTPException(status_code=409, detail="Complete every recovery task before closing this plan.")
    for field, value in changes.items():
        setattr(plan, field, value.strip() if isinstance(value, str) else value)
    plan.updated_at = datetime.now(timezone.utc)
    db.commit()
    _record_recovery_audit(db, user, "plan.update", plan.id, {"fields": sorted(changes)})
    return _plan_data(plan)


@router.patch("/plans/{plan_id}/tasks/{task_id}")
def update_recovery_task(
    plan_id: str,
    task_id: str,
    payload: RecoveryTaskUpdate,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    plan = _get_owned(db.query(RecoveryPlan), RecoveryPlan, plan_id, user.id, "Recovery plan")
    task = (
        db.query(RecoveryTask)
        .filter(RecoveryTask.plan_id == plan.id, RecoveryTask.user_id == user.id, RecoveryTask.id == task_id)
        .first()
    )
    if not task:
        raise HTTPException(status_code=404, detail="Recovery task not found.")
    if payload.status == "completed" and task.requires_approval and not payload.approval_confirmed:
        raise HTTPException(status_code=403, detail="Confirm the required human approval before recording this task as complete.")

    if task.requires_approval and payload.status == "completed" and task.status != "completed":
        db.add(RecoveryApproval(
            plan_id=plan.id,
            task_id=task.id,
            user_id=user.id,
            decision="approved",
        ))
    task.status = payload.status
    task.updated_at = datetime.now(timezone.utc)
    task_statuses = [item.status for item in plan.tasks]
    plan.status = "completed" if all(status == "completed" for status in task_statuses) else (
        "in_progress" if any(status != "pending" for status in task_statuses) else "draft"
    )
    plan.updated_at = datetime.now(timezone.utc)
    db.commit()
    _record_recovery_audit(db, user, "plan.task.update", plan.id, {"task_id": task_id, "status": payload.status})
    return _plan_data(plan)


@router.get("/backups")
def list_recovery_backups(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    backups = (
        db.query(RecoveryBackup)
        .filter(RecoveryBackup.user_id == user.id)
        .order_by(RecoveryBackup.backup_at.desc())
        .limit(100)
        .all()
    )
    return {"backups": [_backup_data(backup) for backup in backups]}


@router.post("/backups", status_code=201)
def create_recovery_backup(
    payload: RecoveryBackupCreate,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    backup = RecoveryBackup(
        user_id=user.id,
        name=payload.name.strip(),
        location_label=payload.location_label.strip(),
        backup_at=payload.backup_at,
        size_bytes=payload.size_bytes,
        owner_team=payload.owner_team.strip(),
        encrypted=payload.encrypted,
        retention_days=payload.retention_days,
    )
    db.add(backup)
    db.commit()
    db.refresh(backup)
    _record_recovery_audit(db, user, "backup.create", backup.id)
    return _backup_data(backup)


@router.post("/backups/{backup_id}/verify")
def record_backup_verification(
    backup_id: str,
    payload: RecoveryBackupVerificationCreate,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    backup = _get_owned(db.query(RecoveryBackup), RecoveryBackup, backup_id, user.id, "Backup record")
    hashes_match = hmac.compare_digest(payload.expected_sha256.lower(), payload.observed_sha256.lower())
    verified_at = datetime.now(timezone.utc)
    verification = RecoveryBackupVerification(
        backup_id=backup.id,
        user_id=user.id,
        result="passed" if hashes_match else "failed",
        method=payload.method.strip(),
        expected_sha256=payload.expected_sha256.lower(),
        observed_sha256=payload.observed_sha256.lower(),
        note=payload.note.strip() if payload.note else None,
        verified_at=verified_at,
    )
    backup.verification_status = "hashes_match" if hashes_match else "hash_mismatch"
    backup.last_verification_at = verified_at
    db.add(verification)
    db.commit()
    _record_recovery_audit(db, user, "backup.verify", backup.id, {"result": verification.result, "method": verification.method})
    return {
        **_backup_data(backup),
        "verification_result": verification.result,
        "verification_scope": "user_submitted_hashes_only",
        "restore_tested": False,
    }


@router.delete("/backups/{backup_id}")
def delete_recovery_backup(
    backup_id: str,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    backup = _get_owned(db.query(RecoveryBackup), RecoveryBackup, backup_id, user.id, "Backup record")
    db.delete(backup)
    db.commit()
    _record_recovery_audit(db, user, "backup.delete", backup_id, {"verification_records_deleted": True})
    return {"deleted": True, "id": backup_id}


@router.get("/services")
def list_critical_services(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    services = (
        db.query(CriticalService)
        .filter(CriticalService.user_id == user.id)
        .order_by(CriticalService.priority.asc(), CriticalService.name.asc())
        .limit(100)
        .all()
    )
    return {"services": [_service_data(service) for service in services]}


@router.post("/services", status_code=201)
def create_critical_service(
    payload: CriticalServiceCreate,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    dependencies = [item.strip()[:120] for item in payload.dependencies if item.strip()]
    service = CriticalService(
        user_id=user.id,
        name=payload.name.strip(),
        priority=payload.priority,
        owner_team=payload.owner_team.strip(),
        rto_minutes=payload.rto_minutes,
        rpo_minutes=payload.rpo_minutes,
        dependencies=dependencies,
        alternative_procedure=payload.alternative_procedure.strip(),
        review_date=payload.review_date,
    )
    db.add(service)
    db.commit()
    db.refresh(service)
    _record_recovery_audit(db, user, "service.create", service.id)
    return _service_data(service)


@router.get("/simulations/scenarios")
def list_recovery_scenarios(user: User = Depends(get_current_user)):
    return {
        "simulation_mode": "SYNTHETIC_ONLY",
        "scenarios": [
            {"key": key, "title": value["title"], "steps": value["steps"]}
            for key, value in SIMULATION_SCENARIOS.items()
        ],
    }


@router.get("/simulations")
def list_recovery_simulations(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    simulations = (
        db.query(RecoverySimulation)
        .filter(RecoverySimulation.user_id == user.id)
        .order_by(RecoverySimulation.updated_at.desc())
        .limit(50)
        .all()
    )
    return {"simulations": [_simulation_data(simulation) for simulation in simulations]}


@router.post("/simulations", status_code=201)
def create_recovery_simulation(
    payload: RecoverySimulationCreate,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    scenario = SIMULATION_SCENARIOS[payload.scenario_key]
    simulation = RecoverySimulation(
        user_id=user.id,
        scenario_key=payload.scenario_key,
        steps=scenario["steps"],
        timeline=[{"event": "Synthetic simulation created", "occurred_at": datetime.now(timezone.utc).isoformat()}],
    )
    db.add(simulation)
    db.commit()
    db.refresh(simulation)
    _record_recovery_audit(db, user, "simulation.create", simulation.id, {"scenario": simulation.scenario_key})
    return _simulation_data(simulation)


def _owned_simulation(db: Session, simulation_id: str, user: User) -> RecoverySimulation:
    return _get_owned(db.query(RecoverySimulation), RecoverySimulation, simulation_id, user.id, "Recovery simulation")


@router.post("/simulations/{simulation_id}/start")
def start_recovery_simulation(
    simulation_id: str,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    simulation = _owned_simulation(db, simulation_id, user)
    if simulation.status not in ("ready", "paused"):
        raise HTTPException(status_code=409, detail="Only a ready or paused simulation can be started.")
    if simulation.status == "ready":
        simulation.started_at = datetime.now(timezone.utc)
    simulation.status = "running"
    _record_simulation_event(db, user, simulation, "Simulation started or resumed", "start")
    return _simulation_data(simulation)


@router.post("/simulations/{simulation_id}/pause")
def pause_recovery_simulation(
    simulation_id: str,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    simulation = _owned_simulation(db, simulation_id, user)
    if simulation.status != "running":
        raise HTTPException(status_code=409, detail="Only a running simulation can be paused.")
    simulation.status = "paused"
    _record_simulation_event(db, user, simulation, "Simulation paused", "pause")
    return _simulation_data(simulation)


@router.post("/simulations/{simulation_id}/advance")
def advance_recovery_simulation(
    simulation_id: str,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    simulation = _owned_simulation(db, simulation_id, user)
    if simulation.status != "running":
        raise HTTPException(status_code=409, detail="Start the simulation before advancing it.")
    if simulation.progress >= len(simulation.steps):
        raise HTTPException(status_code=409, detail="All synthetic simulation steps are already recorded.")
    step = simulation.steps[simulation.progress]
    simulation.progress += 1
    simulation.timeline = [
        *simulation.timeline,
        {"event": step, "occurred_at": datetime.now(timezone.utc).isoformat()},
    ]
    simulation.updated_at = datetime.now(timezone.utc)
    db.commit()
    _record_recovery_audit(db, user, "simulation.advance", simulation.id, {"progress": simulation.progress})
    return _simulation_data(simulation)


@router.post("/simulations/{simulation_id}/reset")
def reset_recovery_simulation(
    simulation_id: str,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    simulation = _owned_simulation(db, simulation_id, user)
    if simulation.status == "completed":
        raise HTTPException(status_code=409, detail="Completed simulations are retained as audit records.")
    simulation.status = "ready"
    simulation.progress = 0
    simulation.started_at = None
    simulation.timeline = []
    _record_simulation_event(db, user, simulation, "Synthetic simulation reset", "reset")
    return _simulation_data(simulation)


@router.post("/simulations/{simulation_id}/finish")
def finish_recovery_simulation(
    simulation_id: str,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    simulation = _owned_simulation(db, simulation_id, user)
    if simulation.status not in ("running", "paused"):
        raise HTTPException(status_code=409, detail="Only a running or paused simulation can be finished.")
    simulation.status = "completed"
    simulation.completed_at = datetime.now(timezone.utc)
    outcome = "tabletop_steps_completed" if simulation.progress == len(simulation.steps) else "tabletop_finished_with_steps_remaining"
    simulation.timeline = [
        *simulation.timeline,
        {"event": f"Synthetic tabletop finished: {outcome}", "occurred_at": simulation.completed_at.isoformat()},
    ]
    _record_simulation_event(db, user, simulation, "Synthetic simulation finished", "finish")
    return {**_simulation_data(simulation), "outcome": outcome, "operational_recovery_performed": False}


@router.get("/audit")
def recovery_audit(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    logs = (
        db.query(AuditLog)
        .filter(AuditLog.user_id == user.id, AuditLog.resource_type == "recovery")
        .order_by(AuditLog.created_at.desc())
        .limit(100)
        .all()
    )
    return {
        "events": [
            {
                "id": log.id,
                "action": log.action,
                "resource_id": log.resource_id,
                "details": log.details,
                "created_at": log.created_at,
            }
            for log in logs
        ]
    }


@router.get("/reports")
def list_recovery_reports(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    reports = (
        db.query(RecoveryEvidence)
        .filter(RecoveryEvidence.user_id == user.id)
        .order_by(RecoveryEvidence.created_at.desc())
        .limit(50)
        .all()
    )
    return {
        "reports": [
            {"id": report.id, "sha256_hash": report.sha256_hash, "created_at": report.created_at}
            for report in reports
        ]
    }


@router.delete("/reports/{report_id}")
def delete_recovery_report(
    report_id: str,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    report = _get_owned(db.query(RecoveryEvidence), RecoveryEvidence, report_id, user.id, "Recovery report")
    report_hash = report.sha256_hash
    db.delete(report)
    db.commit()
    _record_recovery_audit(db, user, "report.delete", report_id, {"sha256": report_hash})
    return {"deleted": True, "id": report_id}


@router.post("/reports/export", status_code=201)
def create_recovery_report(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    plans = db.query(RecoveryPlan).filter(RecoveryPlan.user_id == user.id).limit(100).all()
    backups = db.query(RecoveryBackup).filter(RecoveryBackup.user_id == user.id).limit(100).all()
    services = db.query(CriticalService).filter(CriticalService.user_id == user.id).limit(100).all()
    simulations = db.query(RecoverySimulation).filter(RecoverySimulation.user_id == user.id).limit(100).all()
    report_payload = {
        "generated_at": datetime.now(timezone.utc).isoformat(),
        "scope": "Account-scoped RecoveryOS metadata only; no external infrastructure was queried.",
        "plans": [_plan_data(plan) for plan in plans],
        "backups": [_backup_data(backup) for backup in backups],
        "critical_services": [_service_data(service) for service in services],
        "simulations": [_simulation_data(simulation) for simulation in simulations],
        "approvals": [
            {
                "id": approval.id,
                "plan_id": approval.plan_id,
                "task_id": approval.task_id,
                "decision": approval.decision,
                "created_at": approval.created_at,
            }
            for approval in db.query(RecoveryApproval).filter(RecoveryApproval.user_id == user.id).limit(100).all()
        ],
    }
    canonical = json.dumps(
        report_payload,
        sort_keys=True,
        ensure_ascii=False,
        default=lambda value: value.isoformat() if isinstance(value, datetime) else str(value),
        separators=(",", ":"),
    )
    serialized_report = json.loads(canonical)
    report_hash = hashlib.sha256(canonical.encode("utf-8")).hexdigest()
    evidence = RecoveryEvidence(user_id=user.id, sha256_hash=report_hash, report_payload=serialized_report)
    db.add(evidence)
    db.commit()
    db.refresh(evidence)
    _record_recovery_audit(db, user, "report.export", evidence.id, {"sha256": report_hash})
    return {
        "id": evidence.id,
        "created_at": evidence.created_at,
        "sha256_hash": report_hash,
        "report": serialized_report,
    }
