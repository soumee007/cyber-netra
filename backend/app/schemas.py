import ipaddress
import re
from datetime import datetime
from typing import Any, Dict, List, Literal, Optional
from pydantic import BaseModel, EmailStr, Field, field_validator


def normalize_domain_name(value: str) -> str:
    candidate = value.strip().rstrip(".")
    try:
        domain = candidate.encode("idna").decode("ascii").lower()
    except UnicodeError as exc:
        raise ValueError("Enter a valid domain name, such as example.com.") from exc

    labels = domain.split(".")
    label_pattern = re.compile(r"^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$")
    valid_tld = re.fullmatch(r"[a-z]{2,63}|xn--[a-z0-9-]{2,59}", labels[-1]) if labels else None
    try:
        ipaddress.ip_address(domain)
    except ValueError:
        is_ip_address = False
    else:
        is_ip_address = True

    if (
        is_ip_address
        or len(domain) > 253
        or len(labels) < 2
        or any(not label or len(label) > 63 or not label_pattern.fullmatch(label) for label in labels)
        or not valid_tld
    ):
        raise ValueError("Enter a valid domain name such as example.com, without a URL, path, or IP address.")
    return domain


# --- Auth & User Schemas ---

class RegisterRequest(BaseModel):
    email: EmailStr
    full_name: str = Field(..., min_length=2, max_length=120)
    password: str = Field(..., min_length=10, max_length=128)
    role: str = Field(default="individual")
    preferred_language: str = Field(default="en")
    organisation_name: Optional[str] = Field(default=None, max_length=160)


class LoginRequest(BaseModel):
    email: EmailStr
    password: str = Field(..., min_length=1, max_length=128)
    mfa_code: Optional[str] = Field(default=None, max_length=12)


class RefreshRequest(BaseModel):
    refresh_token: Optional[str] = None


class VerifyEmailRequest(BaseModel):
    token: str = Field(..., min_length=8, max_length=128)


class PasswordResetRequest(BaseModel):
    email: EmailStr


class PasswordResetConfirm(BaseModel):
    token: str = Field(..., min_length=8, max_length=128)
    new_password: str = Field(..., min_length=10, max_length=128)


class MFASetupVerifyRequest(BaseModel):
    code: str = Field(..., min_length=6, max_length=10)


class GoogleLoginRequest(BaseModel):
    credential: str = Field(..., min_length=20, max_length=8192)


class EmailOTPRequest(BaseModel):
    email: EmailStr


class EmailOTPVerifyRequest(BaseModel):
    email: EmailStr
    code: str = Field(..., pattern=r"^\d{6}$")


class UserProfileUpdate(BaseModel):
    full_name: Optional[str] = Field(default=None, min_length=2, max_length=120)
    preferred_language: Optional[str] = Field(default=None, max_length=10)


class UserOut(BaseModel):
    id: str
    email: str
    full_name: str
    role: str
    preferred_language: str
    is_email_verified: bool
    mfa_enabled: bool
    created_at: datetime

    class Config:
        from_attributes = True


# --- Devices & Device Guardian ---

class DeviceCreate(BaseModel):
    device_name: str = Field(..., min_length=2, max_length=120)
    manufacturer: str = Field(default="Dell", max_length=80)
    model_name: Optional[str] = Field(default=None, max_length=120)
    os_family: str = Field(default="Windows", max_length=40)
    os_version: Optional[str] = Field(default=None, max_length=120)
    permission_granted: bool = Field(default=True)


class DeviceCheckItem(BaseModel):
    check_id: str
    title: str
    status: str  # passed, needs_attention, unsupported, unknown, informational
    detail: str
    recommendation: str
    severity: Optional[Literal["CRITICAL", "HIGH", "MEDIUM", "LOW", "INFORMATIONAL"]] = None
    confidence: Optional[float] = Field(default=None, ge=0.0, le=1.0)
    evidence: Optional[str] = None
    affected_component: Optional[str] = None
    potential_impact: Optional[str] = None
    remediation: Optional[str] = None
    verification_status: Optional[Literal["verified", "unverified", "not_applicable"]] = None
    timestamp: Optional[datetime] = None


class DeviceAssessmentSubmit(BaseModel):
    device_id: str
    data_source: str = Field(..., max_length=120)
    permission_status: str = Field(default="granted")
    os_info: Dict[str, Any] = Field(default_factory=dict)
    checks: List[DeviceCheckItem] = Field(default_factory=list)
    installed_software: List[Dict[str, Any]] = Field(default_factory=list)
    startup_apps: List[Dict[str, Any]] = Field(default_factory=list)


# --- Vulnerabilities ---

class VulnerabilityCreate(BaseModel):
    cve_id: Optional[str] = None
    affected_asset: str = Field(..., min_length=2, max_length=160)
    evidence: str = Field(..., min_length=3)
    source: str = Field(default="Local Assessment")
    severity: str = Field(default="medium")
    cvss_score: Optional[float] = Field(default=None, ge=0.0, le=10.0)
    confidence: str = Field(default="confirmed")
    recommended_fix: str = Field(..., min_length=3)


class VulnerabilityStatusUpdate(BaseModel):
    verification_status: str = Field(..., max_length=40)


# --- AI Copilot ---

class AICopilotRequest(BaseModel):
    task_type: str = Field(default="chat")  # chat, message_analysis, log_summary, cve_explain, checklist
    prompt: str = Field(..., min_length=2, max_length=6000)
    language: str = Field(default="en")


# --- VAJRA NETRA ---

class ProtectionIncidentCreate(BaseModel):
    title: str = Field(..., min_length=3, max_length=200)
    incident_type: str = Field(default="non_consensual_media")
    platform_name: Optional[str] = Field(default=None, max_length=120)
    reported_url: Optional[str] = Field(default=None, max_length=512)
    description: str = Field(..., min_length=5, max_length=4000)


class TakedownDraftCreate(BaseModel):
    incident_id: str
    platform_name: str = Field(..., min_length=2, max_length=120)
    reported_url: str = Field(..., min_length=4, max_length=512)
    template_type: str = Field(default="ncii_abuse_report")
    requester_notes: Optional[str] = Field(default=None, max_length=2000)


class TakedownStatusUpdate(BaseModel):
    user_submission_status: str = Field(..., max_length=60)


# --- CyberSOS & Consent ---

class CyberSOSIncidentCreate(BaseModel):
    title: str = Field(..., min_length=3, max_length=200)
    category: str = Field(default="social_engineering")
    severity: str = Field(default="high")
    description: str = Field(..., min_length=5, max_length=4000)
    evidence_refs: List[str] = Field(default_factory=list)


class CaseBridgeCaseCreate(BaseModel):
    title: str = Field(..., min_length=3, max_length=200)
    incident_type: Literal[
        "upi_fraud",
        "banking_fraud",
        "account_takeover",
        "phishing",
        "identity_impersonation",
        "deepfake_harassment",
        "cyberbullying",
        "job_fraud",
        "investment_fraud",
        "ransomware",
        "data_exposure",
    ]
    severity: Literal["critical", "high", "medium", "low"] = "high"
    description: str = Field(..., min_length=5, max_length=4000)
    occurred_at: Optional[datetime] = None


class CaseBridgeStatusUpdate(BaseModel):
    status: Literal["open", "in_progress", "resolved"]
    note: Optional[str] = Field(default=None, max_length=1000)


class CaseBridgeActionUpdate(BaseModel):
    status: Literal["pending", "completed"]
    note: Optional[str] = Field(default=None, max_length=1000)


class CaseBridgeEvidenceCreate(BaseModel):
    filename: str = Field(..., min_length=1, max_length=255)
    file_size_bytes: int = Field(..., ge=0, le=25 * 1024 * 1024)
    sha256_hash: str = Field(..., pattern=r"^[a-fA-F0-9]{64}$")
    note: Optional[str] = Field(default=None, max_length=1000)


class ConsentUpdateRequest(BaseModel):
    consent_key: str = Field(..., min_length=2, max_length=80)
    granted: bool
    purpose: str = Field(default="User privacy preference", max_length=255)


# --- Authorised Assessment Modules (Network, Web, API, Cloud) ---

class AuthorisedAssessmentRequest(BaseModel):
    module: str = Field(..., pattern="^(network|web|api|cloud)$")
    target_label: str = Field(..., min_length=2, max_length=200)
    authorisation_confirmed: bool
    headers_or_config_sample: Dict[str, Any] = Field(default_factory=dict)


# --- AdversaryMind Lab ---

class LabChallengeAttempt(BaseModel):
    challenge_id: str
    submitted_answer: str = Field(..., min_length=1, max_length=500)


# --- VAJRA RecoveryOS ---

class RecoveryPlanCreate(BaseModel):
    title: str = Field(..., min_length=3, max_length=120)
    incident_category: Literal[
        "ransomware",
        "data_loss",
        "cloud_outage",
        "database_failure",
        "credential_compromise",
        "other",
    ]
    incident_reference: Optional[str] = Field(default=None, max_length=80)
    business_impact: str = Field(..., min_length=5, max_length=2000)
    affected_systems: List[str] = Field(default_factory=list, max_length=20)
    priority: Literal["critical", "high", "medium", "low"] = "high"
    rto_minutes: int = Field(..., ge=0, le=525600)
    rpo_minutes: int = Field(..., ge=0, le=525600)


class RecoveryPlanUpdate(BaseModel):
    title: Optional[str] = Field(default=None, min_length=3, max_length=120)
    business_impact: Optional[str] = Field(default=None, min_length=5, max_length=2000)
    priority: Optional[Literal["critical", "high", "medium", "low"]] = None
    rto_minutes: Optional[int] = Field(default=None, ge=0, le=525600)
    rpo_minutes: Optional[int] = Field(default=None, ge=0, le=525600)
    status: Optional[Literal["draft", "in_progress", "completed"]] = None


class RecoveryTaskUpdate(BaseModel):
    status: Literal["pending", "in_progress", "completed"]
    approval_confirmed: bool = False


class RecoveryBackupCreate(BaseModel):
    name: str = Field(..., min_length=2, max_length=120)
    location_label: str = Field(..., min_length=2, max_length=200)
    backup_at: datetime
    size_bytes: int = Field(..., ge=0, le=10**15)
    owner_team: str = Field(..., min_length=2, max_length=120)
    encrypted: bool = False
    retention_days: int = Field(..., ge=1, le=3650)


class RecoveryBackupVerificationCreate(BaseModel):
    method: str = Field(..., min_length=3, max_length=120)
    expected_sha256: str = Field(..., pattern=r"^[a-fA-F0-9]{64}$")
    observed_sha256: str = Field(..., pattern=r"^[a-fA-F0-9]{64}$")
    note: Optional[str] = Field(default=None, max_length=500)


class CriticalServiceCreate(BaseModel):
    name: str = Field(..., min_length=2, max_length=120)
    priority: Literal["critical", "high", "medium", "low"] = "high"
    owner_team: str = Field(..., min_length=2, max_length=120)
    rto_minutes: int = Field(..., ge=0, le=525600)
    rpo_minutes: int = Field(..., ge=0, le=525600)
    dependencies: List[str] = Field(default_factory=list, max_length=20)
    alternative_procedure: str = Field(..., min_length=5, max_length=2000)
    review_date: Optional[datetime] = None


class RecoverySimulationCreate(BaseModel):
    scenario_key: Literal[
        "ransomware",
        "data_loss",
        "cloud_outage",
        "database_failure",
        "credential_compromise",
        "backup_failure",
    ]


# --- Domain Exposure Watch ---

class DomainWatchRequest(BaseModel):
    domain: str = Field(..., min_length=4, max_length=253)
    ownership_confirmed: bool

    @field_validator("domain")
    @classmethod
    def normalize_and_validate_domain(cls, value: str) -> str:
        return normalize_domain_name(value)


class UrlReputationRequest(BaseModel):
    url: str = Field(..., min_length=8, max_length=2048)
    share_hostname_confirmed: bool
