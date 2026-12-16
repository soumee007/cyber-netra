import uuid
from datetime import datetime, timezone
from sqlalchemy import (
    Boolean,
    Column,
    DateTime,
    Float,
    ForeignKey,
    Integer,
    JSON,
    String,
    Text,
    UniqueConstraint,
)
from sqlalchemy.orm import relationship

from app.database import Base


def utc_now() -> datetime:
    return datetime.now(timezone.utc)


def new_uuid() -> str:
    return str(uuid.uuid4())


class Role(Base):
    __tablename__ = "roles"

    id = Column(String(36), primary_key=True, default=new_uuid)
    name = Column(String(50), unique=True, nullable=False, index=True)
    description = Column(String(255), nullable=False)
    permissions = Column(JSON, nullable=False, default=list)
    created_at = Column(DateTime(timezone=True), default=utc_now, nullable=False)


class User(Base):
    __tablename__ = "users"

    id = Column(String(36), primary_key=True, default=new_uuid)
    email = Column(String(255), unique=True, nullable=False, index=True)
    full_name = Column(String(120), nullable=False)
    password_hash = Column(String(255), nullable=False)
    role = Column(String(50), nullable=False, default="individual")
    preferred_language = Column(String(10), nullable=False, default="en")
    is_active = Column(Boolean, default=True, nullable=False)
    is_email_verified = Column(Boolean, default=False, nullable=False)
    email_verification_token = Column(String(128), nullable=True)
    password_reset_token = Column(String(128), nullable=True)
    password_reset_expires = Column(DateTime(timezone=True), nullable=True)
    mfa_enabled = Column(Boolean, default=False, nullable=False)
    mfa_secret = Column(String(64), nullable=True)
    passkey_credentials = Column(JSON, nullable=False, default=list)
    failed_login_attempts = Column(Integer, default=0, nullable=False)
    locked_until = Column(DateTime(timezone=True), nullable=True)
    created_at = Column(DateTime(timezone=True), default=utc_now, nullable=False)
    updated_at = Column(DateTime(timezone=True), default=utc_now, onupdate=utc_now, nullable=False)

    memberships = relationship("Membership", back_populates="user", cascade="all, delete-orphan")
    sessions = relationship("UserSession", back_populates="user", cascade="all, delete-orphan")
    devices = relationship("Device", back_populates="user", cascade="all, delete-orphan")


class Organisation(Base):
    __tablename__ = "organisations"

    id = Column(String(36), primary_key=True, default=new_uuid)
    name = Column(String(160), nullable=False)
    slug = Column(String(160), unique=True, nullable=False, index=True)
    sector = Column(String(80), nullable=False, default="general")
    verified_domains = Column(JSON, nullable=False, default=list)
    created_at = Column(DateTime(timezone=True), default=utc_now, nullable=False)

    memberships = relationship("Membership", back_populates="organisation", cascade="all, delete-orphan")


class Membership(Base):
    __tablename__ = "memberships"
    __table_args__ = (UniqueConstraint("user_id", "organisation_id", name="uq_user_org"),)

    id = Column(String(36), primary_key=True, default=new_uuid)
    user_id = Column(String(36), ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    organisation_id = Column(String(36), ForeignKey("organisations.id", ondelete="CASCADE"), nullable=False, index=True)
    org_role = Column(String(50), nullable=False, default="member")
    created_at = Column(DateTime(timezone=True), default=utc_now, nullable=False)

    user = relationship("User", back_populates="memberships")
    organisation = relationship("Organisation", back_populates="memberships")


class UserSession(Base):
    __tablename__ = "sessions"

    id = Column(String(36), primary_key=True, default=new_uuid)
    user_id = Column(String(36), ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    refresh_token_jti = Column(String(64), unique=True, nullable=False, index=True)
    user_agent = Column(String(255), nullable=True)
    ip_address = Column(String(64), nullable=True)
    revoked = Column(Boolean, default=False, nullable=False)
    expires_at = Column(DateTime(timezone=True), nullable=False)
    created_at = Column(DateTime(timezone=True), default=utc_now, nullable=False)

    user = relationship("User", back_populates="sessions")


class Device(Base):
    __tablename__ = "devices"

    id = Column(String(36), primary_key=True, default=new_uuid)
    user_id = Column(String(36), ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    organisation_id = Column(String(36), ForeignKey("organisations.id", ondelete="SET NULL"), nullable=True, index=True)
    device_name = Column(String(120), nullable=False)
    manufacturer = Column(String(80), nullable=False, default="Generic")
    model_name = Column(String(120), nullable=True)
    os_family = Column(String(40), nullable=False, default="Windows")
    os_version = Column(String(120), nullable=True)
    agent_id = Column(String(64), unique=True, nullable=False, default=new_uuid)
    permission_granted = Column(Boolean, default=False, nullable=False)
    last_seen_at = Column(DateTime(timezone=True), nullable=True)
    created_at = Column(DateTime(timezone=True), default=utc_now, nullable=False)

    user = relationship("User", back_populates="devices")
    assessments = relationship("DeviceAssessment", back_populates="device", cascade="all, delete-orphan")


class DeviceAssessment(Base):
    __tablename__ = "device_assessments"

    id = Column(String(36), primary_key=True, default=new_uuid)
    device_id = Column(String(36), ForeignKey("devices.id", ondelete="CASCADE"), nullable=False, index=True)
    user_id = Column(String(36), ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    data_source = Column(String(120), nullable=False)
    permission_status = Column(String(40), nullable=False, default="granted")
    os_info = Column(JSON, nullable=False, default=dict)
    checks = Column(JSON, nullable=False, default=list)
    installed_software = Column(JSON, nullable=False, default=list)
    startup_apps = Column(JSON, nullable=False, default=list)
    summary_passed = Column(Integer, default=0, nullable=False)
    summary_attention = Column(Integer, default=0, nullable=False)
    summary_unsupported = Column(Integer, default=0, nullable=False)
    scanned_at = Column(DateTime(timezone=True), default=utc_now, nullable=False)

    device = relationship("Device", back_populates="assessments")


class Vulnerability(Base):
    __tablename__ = "vulnerabilities"

    id = Column(String(36), primary_key=True, default=new_uuid)
    user_id = Column(String(36), ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    organisation_id = Column(String(36), ForeignKey("organisations.id", ondelete="SET NULL"), nullable=True, index=True)
    cve_id = Column(String(40), nullable=True, index=True)
    affected_asset = Column(String(160), nullable=False)
    evidence = Column(Text, nullable=False)
    source = Column(String(120), nullable=False)
    severity = Column(String(20), nullable=False, default="medium")
    cvss_score = Column(Float, nullable=True)
    confidence = Column(String(30), nullable=False, default="confirmed")
    recommended_fix = Column(Text, nullable=False)
    verification_status = Column(String(40), nullable=False, default="open")
    created_at = Column(DateTime(timezone=True), default=utc_now, nullable=False)


class ThreatIndicator(Base):
    __tablename__ = "threat_indicators"

    id = Column(String(36), primary_key=True, default=new_uuid)
    user_id = Column(String(36), ForeignKey("users.id", ondelete="SET NULL"), nullable=True, index=True)
    organisation_id = Column(String(36), ForeignKey("organisations.id", ondelete="SET NULL"), nullable=True, index=True)
    indicator_type = Column(String(40), nullable=False)
    indicator_value = Column(String(255), nullable=False, index=True)
    region = Column(String(80), nullable=False, default="India")
    severity = Column(String(20), nullable=False, default="medium")
    source_status = Column(String(40), nullable=False, default="DEMO")
    confidence = Column(Float, nullable=False, default=0.5)
    summary = Column(Text, nullable=False)
    created_at = Column(DateTime(timezone=True), default=utc_now, nullable=False)


class Incident(Base):
    __tablename__ = "incidents"

    id = Column(String(36), primary_key=True, default=new_uuid)
    user_id = Column(String(36), ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    organisation_id = Column(String(36), ForeignKey("organisations.id", ondelete="SET NULL"), nullable=True, index=True)
    title = Column(String(200), nullable=False)
    category = Column(String(80), nullable=False)
    severity = Column(String(20), nullable=False, default="high")
    status = Column(String(40), nullable=False, default="open")
    description = Column(Text, nullable=False)
    timeline = Column(JSON, nullable=False, default=list)
    evidence_refs = Column(JSON, nullable=False, default=list)
    recovery_checklist = Column(JSON, nullable=False, default=list)
    created_at = Column(DateTime(timezone=True), default=utc_now, nullable=False)
    updated_at = Column(DateTime(timezone=True), default=utc_now, onupdate=utc_now, nullable=False)


class AIAnalysisRecord(Base):
    __tablename__ = "ai_analysis_records"

    id = Column(String(36), primary_key=True, default=new_uuid)
    user_id = Column(String(36), ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    task_type = Column(String(60), nullable=False)
    language = Column(String(10), nullable=False, default="en")
    provider_status = Column(String(60), nullable=False)
    input_summary = Column(Text, nullable=False)
    result_payload = Column(JSON, nullable=False, default=dict)
    created_at = Column(DateTime(timezone=True), default=utc_now, nullable=False)


class Report(Base):
    __tablename__ = "reports"

    id = Column(String(36), primary_key=True, default=new_uuid)
    user_id = Column(String(36), ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    organisation_id = Column(String(36), ForeignKey("organisations.id", ondelete="SET NULL"), nullable=True, index=True)
    title = Column(String(200), nullable=False)
    report_type = Column(String(60), nullable=False)
    content = Column(JSON, nullable=False, default=dict)
    created_at = Column(DateTime(timezone=True), default=utc_now, nullable=False)


class ConsentRecord(Base):
    __tablename__ = "consent_records"

    id = Column(String(36), primary_key=True, default=new_uuid)
    user_id = Column(String(36), ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    scope = Column(String(80), nullable=False)
    granted = Column(Boolean, nullable=False)
    purpose = Column(String(255), nullable=False)
    created_at = Column(DateTime(timezone=True), default=utc_now, nullable=False)


class UserConsent(Base):
    __tablename__ = "user_consents"
    __table_args__ = (UniqueConstraint("user_id", "consent_key", name="uq_user_consent_key"),)

    id = Column(String(36), primary_key=True, default=new_uuid)
    user_id = Column(String(36), ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    consent_key = Column(String(80), nullable=False)
    granted = Column(Boolean, default=False, nullable=False)
    updated_at = Column(DateTime(timezone=True), default=utc_now, onupdate=utc_now, nullable=False)


class AuditLog(Base):
    __tablename__ = "audit_logs"

    id = Column(String(36), primary_key=True, default=new_uuid)
    user_id = Column(String(36), ForeignKey("users.id", ondelete="SET NULL"), nullable=True, index=True)
    organisation_id = Column(String(36), ForeignKey("organisations.id", ondelete="SET NULL"), nullable=True, index=True)
    action = Column(String(120), nullable=False, index=True)
    resource_type = Column(String(80), nullable=False)
    resource_id = Column(String(80), nullable=True)
    ip_address = Column(String(64), nullable=True)
    details = Column(JSON, nullable=False, default=dict)
    created_at = Column(DateTime(timezone=True), default=utc_now, nullable=False)


class APIIntegration(Base):
    __tablename__ = "api_integrations"

    id = Column(String(36), primary_key=True, default=new_uuid)
    provider_key = Column(String(60), unique=True, nullable=False, index=True)
    display_name = Column(String(120), nullable=False)
    status = Column(String(40), nullable=False, default="Not Configured")
    last_checked_at = Column(DateTime(timezone=True), nullable=True)
    last_message = Column(String(255), nullable=True)


# --- VAJRA NETRA: Deepfake Defence & Victim Protection Models ---

class DetectionModel(Base):
    __tablename__ = "detection_models"

    id = Column(String(36), primary_key=True, default=new_uuid)
    modality = Column(String(30), nullable=False)  # image, video, audio
    model_name = Column(String(120), nullable=False)
    status = Column(String(40), nullable=False, default="MODEL NOT CONFIGURED")
    notes = Column(Text, nullable=True)
    updated_at = Column(DateTime(timezone=True), default=utc_now, onupdate=utc_now, nullable=False)


class DeepfakeScan(Base):
    __tablename__ = "deepfake_scans"

    id = Column(String(36), primary_key=True, default=new_uuid)
    user_id = Column(String(36), ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    media_type = Column(String(20), nullable=False)  # image, video, audio
    original_filename = Column(String(255), nullable=False)
    content_type = Column(String(100), nullable=False)
    file_size_bytes = Column(Integer, nullable=False)
    sha256_hash = Column(String(64), nullable=False, index=True)
    model_status = Column(String(60), nullable=False, default="MODEL NOT CONFIGURED")
    confidence = Column(Float, nullable=True)
    indicators = Column(JSON, nullable=False, default=list)
    technical_observations = Column(JSON, nullable=False, default=dict)
    limitations = Column(Text, nullable=False)
    recommended_next_steps = Column(JSON, nullable=False, default=list)
    created_at = Column(DateTime(timezone=True), default=utc_now, nullable=False)

    evidences = relationship("ScanEvidence", back_populates="scan", cascade="all, delete-orphan")


class ScanEvidence(Base):
    __tablename__ = "scan_evidences"

    id = Column(String(36), primary_key=True, default=new_uuid)
    scan_id = Column(String(36), ForeignKey("deepfake_scans.id", ondelete="CASCADE"), nullable=False, index=True)
    evidence_type = Column(String(60), nullable=False)
    summary = Column(Text, nullable=False)
    metadata_payload = Column(JSON, nullable=False, default=dict)
    created_at = Column(DateTime(timezone=True), default=utc_now, nullable=False)

    scan = relationship("DeepfakeScan", back_populates="evidences")


class ProtectionIncident(Base):
    __tablename__ = "protection_incidents"

    id = Column(String(36), primary_key=True, default=new_uuid)
    user_id = Column(String(36), ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    title = Column(String(200), nullable=False)
    incident_type = Column(String(80), nullable=False, default="non_consensual_media")
    platform_name = Column(String(120), nullable=True)
    reported_url = Column(String(512), nullable=True)
    description = Column(Text, nullable=False)
    status = Column(String(40), nullable=False, default="documented")
    timeline = Column(JSON, nullable=False, default=list)
    created_at = Column(DateTime(timezone=True), default=utc_now, nullable=False)
    updated_at = Column(DateTime(timezone=True), default=utc_now, onupdate=utc_now, nullable=False)

    evidence_records = relationship("EvidenceRecord", back_populates="incident", cascade="all, delete-orphan")
    takedown_requests = relationship("TakedownRequest", back_populates="incident", cascade="all, delete-orphan")


class EvidenceRecord(Base):
    __tablename__ = "evidence_records"

    id = Column(String(36), primary_key=True, default=new_uuid)
    user_id = Column(String(36), ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    incident_id = Column(String(36), ForeignKey("protection_incidents.id", ondelete="SET NULL"), nullable=True, index=True)
    original_filename = Column(String(255), nullable=False)
    mime_type = Column(String(100), nullable=False)
    file_size_bytes = Column(Integer, nullable=False)
    sha256_hash = Column(String(64), nullable=False, index=True)
    encrypted_storage_name = Column(String(255), nullable=False)
    retention_days = Column(Integer, nullable=False, default=90)
    consent_confirmed = Column(Boolean, nullable=False, default=True)
    created_at = Column(DateTime(timezone=True), default=utc_now, nullable=False)

    incident = relationship("ProtectionIncident", back_populates="evidence_records")


class TakedownRequest(Base):
    __tablename__ = "takedown_requests"

    id = Column(String(36), primary_key=True, default=new_uuid)
    user_id = Column(String(36), ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    incident_id = Column(String(36), ForeignKey("protection_incidents.id", ondelete="CASCADE"), nullable=False, index=True)
    platform_name = Column(String(120), nullable=False)
    reported_url = Column(String(512), nullable=False)
    template_type = Column(String(60), nullable=False, default="ncii_abuse_report")
    draft_document = Column(Text, nullable=False)
    user_submission_status = Column(String(60), nullable=False, default="draft_ready")
    created_at = Column(DateTime(timezone=True), default=utc_now, nullable=False)
    updated_at = Column(DateTime(timezone=True), default=utc_now, onupdate=utc_now, nullable=False)

    incident = relationship("ProtectionIncident", back_populates="takedown_requests")


class LabSubmission(Base):
    __tablename__ = "lab_submissions"

    id = Column(String(36), primary_key=True, default=new_uuid)
    user_id = Column(String(36), ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    challenge_id = Column(String(80), nullable=False, index=True)
    solved = Column(Boolean, default=False, nullable=False)
    detection_report = Column(JSON, nullable=False, default=dict)
    created_at = Column(DateTime(timezone=True), default=utc_now, nullable=False)


class RecoveryPlan(Base):
    __tablename__ = "recovery_plans"

    id = Column(String(36), primary_key=True, default=new_uuid)
    user_id = Column(String(36), ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    title = Column(String(120), nullable=False)
    incident_category = Column(String(40), nullable=False)
    incident_reference = Column(String(80), nullable=True)
    business_impact = Column(Text, nullable=False)
    affected_systems = Column(JSON, nullable=False, default=list)
    priority = Column(String(20), nullable=False, default="high")
    rto_minutes = Column(Integer, nullable=False)
    rpo_minutes = Column(Integer, nullable=False)
    status = Column(String(20), nullable=False, default="draft")
    created_at = Column(DateTime(timezone=True), default=utc_now, nullable=False)
    updated_at = Column(DateTime(timezone=True), default=utc_now, onupdate=utc_now, nullable=False)

    tasks = relationship(
        "RecoveryTask",
        back_populates="plan",
        cascade="all, delete-orphan",
        order_by="RecoveryTask.created_at",
    )
    approvals = relationship("RecoveryApproval", back_populates="plan", cascade="all, delete-orphan")


class RecoveryTask(Base):
    __tablename__ = "recovery_tasks"

    id = Column(String(36), primary_key=True, default=new_uuid)
    plan_id = Column(String(36), ForeignKey("recovery_plans.id", ondelete="CASCADE"), nullable=False, index=True)
    user_id = Column(String(36), ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    title = Column(String(240), nullable=False)
    status = Column(String(20), nullable=False, default="pending")
    requires_approval = Column(Boolean, nullable=False, default=False)
    dependencies = Column(JSON, nullable=False, default=list)
    created_at = Column(DateTime(timezone=True), default=utc_now, nullable=False)
    updated_at = Column(DateTime(timezone=True), default=utc_now, onupdate=utc_now, nullable=False)

    plan = relationship("RecoveryPlan", back_populates="tasks")
    approvals = relationship("RecoveryApproval", back_populates="task", cascade="all, delete-orphan")


class RecoveryApproval(Base):
    __tablename__ = "recovery_approvals"

    id = Column(String(36), primary_key=True, default=new_uuid)
    plan_id = Column(String(36), ForeignKey("recovery_plans.id", ondelete="CASCADE"), nullable=False, index=True)
    task_id = Column(String(36), ForeignKey("recovery_tasks.id", ondelete="CASCADE"), nullable=False, index=True)
    user_id = Column(String(36), ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    decision = Column(String(20), nullable=False)
    created_at = Column(DateTime(timezone=True), default=utc_now, nullable=False)

    plan = relationship("RecoveryPlan", back_populates="approvals")
    task = relationship("RecoveryTask", back_populates="approvals")


class RecoveryBackup(Base):
    __tablename__ = "recovery_backups"

    id = Column(String(36), primary_key=True, default=new_uuid)
    user_id = Column(String(36), ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    name = Column(String(120), nullable=False)
    location_label = Column(String(200), nullable=False)
    backup_at = Column(DateTime(timezone=True), nullable=False)
    size_bytes = Column(Integer, nullable=False)
    owner_team = Column(String(120), nullable=False)
    encrypted = Column(Boolean, nullable=False, default=False)
    retention_days = Column(Integer, nullable=False)
    verification_status = Column(String(20), nullable=False, default="unverified")
    last_verification_at = Column(DateTime(timezone=True), nullable=True)
    created_at = Column(DateTime(timezone=True), default=utc_now, nullable=False)

    verifications = relationship("RecoveryBackupVerification", back_populates="backup", cascade="all, delete-orphan")


class RecoveryBackupVerification(Base):
    __tablename__ = "recovery_backup_verifications"

    id = Column(String(36), primary_key=True, default=new_uuid)
    backup_id = Column(String(36), ForeignKey("recovery_backups.id", ondelete="CASCADE"), nullable=False, index=True)
    user_id = Column(String(36), ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    result = Column(String(10), nullable=False)
    method = Column(String(120), nullable=False)
    expected_sha256 = Column(String(64), nullable=False)
    observed_sha256 = Column(String(64), nullable=False)
    note = Column(String(500), nullable=True)
    verified_at = Column(DateTime(timezone=True), default=utc_now, nullable=False)

    backup = relationship("RecoveryBackup", back_populates="verifications")


class CriticalService(Base):
    __tablename__ = "recovery_critical_services"

    id = Column(String(36), primary_key=True, default=new_uuid)
    user_id = Column(String(36), ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    name = Column(String(120), nullable=False)
    priority = Column(String(20), nullable=False, default="high")
    owner_team = Column(String(120), nullable=False)
    rto_minutes = Column(Integer, nullable=False)
    rpo_minutes = Column(Integer, nullable=False)
    dependencies = Column(JSON, nullable=False, default=list)
    alternative_procedure = Column(Text, nullable=False)
    review_date = Column(DateTime(timezone=True), nullable=True)
    created_at = Column(DateTime(timezone=True), default=utc_now, nullable=False)
    updated_at = Column(DateTime(timezone=True), default=utc_now, onupdate=utc_now, nullable=False)


class RecoverySimulation(Base):
    __tablename__ = "recovery_simulations"

    id = Column(String(36), primary_key=True, default=new_uuid)
    user_id = Column(String(36), ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    scenario_key = Column(String(40), nullable=False)
    status = Column(String(20), nullable=False, default="ready")
    progress = Column(Integer, nullable=False, default=0)
    steps = Column(JSON, nullable=False, default=list)
    timeline = Column(JSON, nullable=False, default=list)
    started_at = Column(DateTime(timezone=True), nullable=True)
    completed_at = Column(DateTime(timezone=True), nullable=True)
    created_at = Column(DateTime(timezone=True), default=utc_now, nullable=False)
    updated_at = Column(DateTime(timezone=True), default=utc_now, onupdate=utc_now, nullable=False)


class RecoveryEvidence(Base):
    __tablename__ = "recovery_evidence"

    id = Column(String(36), primary_key=True, default=new_uuid)
    user_id = Column(String(36), ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    sha256_hash = Column(String(64), nullable=False, index=True)
    report_payload = Column(JSON, nullable=False)
    created_at = Column(DateTime(timezone=True), default=utc_now, nullable=False)
