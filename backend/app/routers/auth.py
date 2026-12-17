import secrets
import hashlib
import smtplib
from email.message import EmailMessage
from datetime import datetime, timedelta, timezone
import httpx
from fastapi import APIRouter, Depends, HTTPException, Request, Response, status
from sqlalchemy.orm import Session

from app.config import get_settings
from app.database import get_db
from app.models import Membership, Organisation, User, UserSession
from app.schemas import (
    LoginRequest,
    MFASetupVerifyRequest,
    PasswordResetConfirm,
    PasswordResetRequest,
    RefreshRequest,
    RegisterRequest,
    UserOut,
    UserProfileUpdate,
    VerifyEmailRequest,
    GoogleLoginRequest,
    EmailOTPRequest,
    EmailOTPVerifyRequest,
)
from app.security import (
    VALID_ROLES,
    create_token,
    decode_token,
    generate_mfa_secret,
    get_current_user,
    get_totp_uri,
    hash_password,
    rate_limiter,
    record_audit_log,
    verify_password,
    verify_totp,
)

router = APIRouter(prefix="/api/v1/auth", tags=["Authentication"])
settings = get_settings()


@router.get("/methods")
def authentication_methods():
    configured = get_settings()
    return {
        "password": True,
        "mfa": True,
        "google": bool(configured.google_oauth_client_id.strip()),
        "email_otp": bool(
            configured.smtp_host.strip()
            and configured.smtp_from_email.strip()
        ),
    }


def _issue_login_session(
    user: User,
    request: Request,
    response: Response,
    db: Session,
) -> dict:
    now = datetime.now(timezone.utc)
    jti = secrets.token_hex(16)
    access_token = create_token(
        subject=user.id,
        role=user.role,
        token_type="access",
        expires_delta=timedelta(minutes=settings.access_token_expire_minutes),
        jti=jti,
    )
    refresh_token = create_token(
        subject=user.id,
        role=user.role,
        token_type="refresh",
        expires_delta=timedelta(days=settings.refresh_token_expire_days),
        jti=jti,
    )
    session = UserSession(
        user_id=user.id,
        refresh_token_jti=jti,
        user_agent=(request.headers.get("user-agent") or "")[:250],
        ip_address=request.client.host if request.client else "unknown",
        expires_at=now + timedelta(days=settings.refresh_token_expire_days),
    )
    db.add(session)
    db.commit()
    response.set_cookie(
        key="vajra_access_token",
        value=access_token,
        httponly=True,
        samesite="lax",
        secure=settings.app_env == "production",
        max_age=settings.access_token_expire_minutes * 60,
    )
    response.set_cookie(
        key="vajra_refresh_token",
        value=refresh_token,
        httponly=True,
        samesite="lax",
        secure=settings.app_env == "production",
        max_age=settings.refresh_token_expire_days * 86400,
    )
    record_audit_log(
        db,
        action="user.login",
        resource_type="session",
        user_id=user.id,
        resource_id=session.id,
        ip_address=session.ip_address,
    )
    return {
        "access_token": access_token,
        "refresh_token": refresh_token,
        "token_type": "bearer",
        "user": UserOut.model_validate(user),
    }


@router.post("/register", status_code=status.HTTP_201_CREATED)
def register(payload: RegisterRequest, request: Request, db: Session = Depends(get_db)):
    client_ip = request.client.host if request.client else "unknown"
    rate_limiter.check(f"register:{client_ip}", limit=15, window_seconds=60)

    if payload.role not in VALID_ROLES:
        raise HTTPException(status_code=400, detail=f"Invalid role. Allowed roles: {sorted(VALID_ROLES)}")

    # Prevent public self-registration as admin
    assigned_role = "individual" if payload.role == "admin" else payload.role

    existing = db.query(User).filter(User.email == payload.email.lower()).first()
    if existing:
        raise HTTPException(status_code=409, detail="An account with this email already exists.")

    verify_token = secrets.token_urlsafe(24)
    user = User(
        email=payload.email.lower(),
        full_name=payload.full_name.strip(),
        password_hash=hash_password(payload.password),
        role=assigned_role,
        preferred_language=payload.preferred_language,
        email_verification_token=verify_token,
        is_email_verified=False,
    )
    db.add(user)
    db.flush()

    if payload.organisation_name:
        slug_base = "".join(c.lower() if c.isalnum() else "-" for c in payload.organisation_name).strip("-")
        org = Organisation(
            name=payload.organisation_name.strip(),
            slug=f"{slug_base or 'org'}-{secrets.token_hex(3)}",
            sector="general",
        )
        db.add(org)
        db.flush()
        db.add(Membership(user_id=user.id, organisation_id=org.id, org_role="owner"))

    db.commit()
    db.refresh(user)

    record_audit_log(
        db,
        action="user.register",
        resource_type="user",
        user_id=user.id,
        resource_id=user.id,
        ip_address=client_ip,
        details={"role": user.role},
    )

    return {
        "user": UserOut.model_validate(user),
        "email_verification_required": True,
        # Returned only in local development/test mode so verification flow can be tested without SMTP
        "dev_verification_token": verify_token if settings.app_env != "production" else None,
        "message": "Account created. Verify your email before full access.",
    }


@router.post("/verify-email")
def verify_email(payload: VerifyEmailRequest, db: Session = Depends(get_db)):
    user = db.query(User).filter(User.email_verification_token == payload.token).first()
    if not user:
        raise HTTPException(status_code=400, detail="Invalid or expired verification token.")
    user.is_email_verified = True
    user.email_verification_token = None
    db.commit()
    record_audit_log(db, action="user.verify_email", resource_type="user", user_id=user.id, resource_id=user.id)
    return {"status": "verified", "email": user.email}


@router.post("/google")
async def google_login(
    payload: GoogleLoginRequest,
    request: Request,
    response: Response,
    db: Session = Depends(get_db),
):
    client_ip = request.client.host if request.client else "unknown"
    rate_limiter.check(f"google-login:{client_ip}", limit=20, window_seconds=60)
    settings = get_settings()
    if not settings.google_oauth_client_id.strip():
        raise HTTPException(status_code=503, detail="GOOGLE_OAUTH_CLIENT_ID is not configured.")

    try:
        async with httpx.AsyncClient(timeout=10.0) as client:
            verification = await client.get(
                "https://oauth2.googleapis.com/tokeninfo",
                params={"id_token": payload.credential},
            )
    except httpx.RequestError as exc:
        raise HTTPException(status_code=502, detail="Google authentication could not be reached.") from exc
    if verification.status_code != 200:
        raise HTTPException(status_code=401, detail="Invalid Google sign-in credential.")

    identity = verification.json()
    if identity.get("aud") != settings.google_oauth_client_id:
        raise HTTPException(status_code=401, detail="Google credential belongs to a different application.")
    if identity.get("email_verified") not in {True, "true", "True"}:
        raise HTTPException(status_code=401, detail="Google has not verified this email address.")

    email = str(identity.get("email", "")).strip().lower()
    full_name = str(identity.get("name", "")).strip()
    if not email or not full_name:
        raise HTTPException(status_code=401, detail="Google did not return the required profile fields.")

    user = db.query(User).filter(User.email == email).first()
    if not user:
        user = User(
            email=email,
            full_name=full_name[:120],
            password_hash=hash_password(secrets.token_urlsafe(32)),
            role="individual",
            is_email_verified=True,
        )
        db.add(user)
        db.commit()
        db.refresh(user)
        record_audit_log(
            db,
            action="user.google_created",
            resource_type="user",
            user_id=user.id,
            ip_address=client_ip,
        )
    elif not user.is_active:
        raise HTTPException(status_code=403, detail="This account is disabled.")

    return _issue_login_session(user, request, response, db)


def _send_smtp_otp(email: str, code: str) -> None:
    settings = get_settings()
    if not settings.smtp_host.strip() or not settings.smtp_from_email.strip():
        raise HTTPException(
            status_code=503,
            detail="Email OTP delivery is not configured. Set SMTP_HOST and SMTP_FROM_EMAIL in the backend environment.",
        )
    message = EmailMessage()
    message["Subject"] = "Your Cyber NETRA sign-in code"
    message["From"] = settings.smtp_from_email
    message["To"] = email
    message.set_content(
        "Cyber NETRA sign-in verification code:\n\n"
        f"{code}\n\n"
        "This code expires in 10 minutes. Do not share it with anyone."
    )
    try:
        with smtplib.SMTP(settings.smtp_host, settings.smtp_port, timeout=10) as smtp:
            if settings.smtp_use_tls:
                smtp.starttls()
            if settings.smtp_username:
                smtp.login(settings.smtp_username, settings.smtp_password)
            smtp.send_message(message)
    except (smtplib.SMTPException, TimeoutError, OSError) as exc:
        raise HTTPException(status_code=502, detail="The email OTP could not be delivered.") from exc


@router.post("/login/otp/request")
def request_login_otp(payload: EmailOTPRequest, request: Request, db: Session = Depends(get_db)):
    client_ip = request.client.host if request.client else "unknown"
    rate_limiter.check(f"otp-request:{client_ip}:{payload.email.lower()}", limit=5, window_seconds=300)
    user = db.query(User).filter(User.email == payload.email.lower()).first()
    if not user:
        return {"message": "If an account exists for that email, a sign-in code has been sent."}
    code = f"{secrets.randbelow(1_000_000):06d}"
    user.password_reset_token = hashlib.sha256(code.encode()).hexdigest()
    user.password_reset_expires = datetime.now(timezone.utc) + timedelta(minutes=10)
    db.commit()
    _send_smtp_otp(user.email, code)
    record_audit_log(
        db,
        action="user.login_otp_requested",
        resource_type="user",
        user_id=user.id,
        ip_address=client_ip,
    )
    return {"message": "If an account exists for that email, a sign-in code has been sent."}


@router.post("/login/otp/verify")
def verify_login_otp(
    payload: EmailOTPVerifyRequest,
    request: Request,
    response: Response,
    db: Session = Depends(get_db),
):
    client_ip = request.client.host if request.client else "unknown"
    rate_limiter.check(f"otp-verify:{client_ip}:{payload.email.lower()}", limit=10, window_seconds=300)
    user = db.query(User).filter(User.email == payload.email.lower()).first()
    if not user or not user.password_reset_token or not user.password_reset_expires:
        raise HTTPException(status_code=401, detail="Invalid or expired sign-in code.")
    expires = user.password_reset_expires
    if expires.tzinfo is None:
        expires = expires.replace(tzinfo=timezone.utc)
    if expires < datetime.now(timezone.utc):
        raise HTTPException(status_code=401, detail="Invalid or expired sign-in code.")
    supplied_hash = hashlib.sha256(payload.code.encode()).hexdigest()
    if not secrets.compare_digest(supplied_hash, user.password_reset_token):
        raise HTTPException(status_code=401, detail="Invalid or expired sign-in code.")
    if not user.is_active:
        raise HTTPException(status_code=403, detail="This account is disabled.")
    user.password_reset_token = None
    user.password_reset_expires = None
    user.is_email_verified = True
    db.commit()
    record_audit_log(
        db,
        action="user.login_otp_verified",
        resource_type="user",
        user_id=user.id,
        ip_address=client_ip,
    )
    return _issue_login_session(user, request, response, db)


@router.post("/login")
def login(payload: LoginRequest, request: Request, response: Response, db: Session = Depends(get_db)):
    client_ip = request.client.host if request.client else "unknown"
    rate_limiter.check(f"login:{client_ip}", limit=25, window_seconds=60)

    user = db.query(User).filter(User.email == payload.email.lower()).first()
    if not user:
        raise HTTPException(status_code=401, detail="Invalid email or password.")

    now = datetime.now(timezone.utc)
    if user.locked_until:
        locked_until = user.locked_until.replace(tzinfo=timezone.utc) if user.locked_until.tzinfo is None else user.locked_until
        if locked_until > now:
            raise HTTPException(status_code=423, detail="Account temporarily locked due to repeated failed attempts.")

    if not verify_password(payload.password, user.password_hash):
        user.failed_login_attempts += 1
        if user.failed_login_attempts >= 5:
            user.locked_until = now + timedelta(minutes=10)
        db.commit()
        record_audit_log(
            db,
            action="user.login_failed",
            resource_type="user",
            user_id=user.id,
            ip_address=client_ip,
        )
        raise HTTPException(status_code=401, detail="Invalid email or password.")

    if user.mfa_enabled:
        if not payload.mfa_code or not verify_totp(user.mfa_secret or "", payload.mfa_code):
            raise HTTPException(
                status_code=403,
                detail="MFA code required or invalid.",
                headers={"X-MFA-Required": "true"},
            )

    user.failed_login_attempts = 0
    user.locked_until = None

    jti = secrets.token_hex(16)
    access_token = create_token(
        subject=user.id,
        role=user.role,
        token_type="access",
        expires_delta=timedelta(minutes=settings.access_token_expire_minutes),
        jti=jti,
    )
    refresh_token = create_token(
        subject=user.id,
        role=user.role,
        token_type="refresh",
        expires_delta=timedelta(days=settings.refresh_token_expire_days),
        jti=jti,
    )

    session = UserSession(
        user_id=user.id,
        refresh_token_jti=jti,
        user_agent=(request.headers.get("user-agent") or "")[:250],
        ip_address=client_ip,
        expires_at=now + timedelta(days=settings.refresh_token_expire_days),
    )
    db.add(session)
    db.commit()

    response.set_cookie(
        key="vajra_access_token",
        value=access_token,
        httponly=True,
        samesite="lax",
        secure=settings.app_env == "production",
        max_age=settings.access_token_expire_minutes * 60,
    )
    response.set_cookie(
        key="vajra_refresh_token",
        value=refresh_token,
        httponly=True,
        samesite="lax",
        secure=settings.app_env == "production",
        max_age=settings.refresh_token_expire_days * 86400,
    )

    record_audit_log(
        db,
        action="user.login",
        resource_type="session",
        user_id=user.id,
        resource_id=session.id,
        ip_address=client_ip,
    )

    return {
        "access_token": access_token,
        "refresh_token": refresh_token,
        "token_type": "bearer",
        "user": UserOut.model_validate(user),
    }


@router.post("/refresh")
def refresh_session(payload: RefreshRequest, request: Request, response: Response, db: Session = Depends(get_db)):
    token = payload.refresh_token or request.cookies.get("vajra_refresh_token")
    if not token:
        raise HTTPException(status_code=401, detail="Refresh token missing.")
    decoded = decode_token(token)
    if decoded.get("type") != "refresh":
        raise HTTPException(status_code=401, detail="Invalid refresh token.")

    jti = decoded.get("jti")
    session = db.query(UserSession).filter(UserSession.refresh_token_jti == jti, UserSession.revoked.is_(False)).first()
    if not session:
        raise HTTPException(status_code=401, detail="Session revoked or expired.")

    user = db.query(User).filter(User.id == decoded.get("sub")).first()
    if not user or not user.is_active:
        raise HTTPException(status_code=401, detail="User not found.")

    access_token = create_token(
        subject=user.id,
        role=user.role,
        token_type="access",
        expires_delta=timedelta(minutes=settings.access_token_expire_minutes),
        jti=jti,
    )
    response.set_cookie(
        key="vajra_access_token",
        value=access_token,
        httponly=True,
        samesite="lax",
        secure=settings.app_env == "production",
        max_age=settings.access_token_expire_minutes * 60,
    )
    return {"access_token": access_token, "token_type": "bearer"}


@router.post("/logout")
def logout(request: Request, response: Response, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    token = None
    auth_header = request.headers.get("authorization")
    if auth_header and auth_header.lower().startswith("bearer "):
        token = auth_header.split(" ", 1)[1]
    elif "vajra_access_token" in request.cookies:
        token = request.cookies.get("vajra_access_token")

    if token:
        decoded = decode_token(token)
        jti = decoded.get("jti")
        db.query(UserSession).filter(UserSession.user_id == user.id, UserSession.refresh_token_jti == jti).update(
            {"revoked": True}
        )
        db.commit()

    response.delete_cookie("vajra_access_token")
    response.delete_cookie("vajra_refresh_token")
    record_audit_log(db, action="user.logout", resource_type="session", user_id=user.id)
    return {"status": "logged_out"}


@router.post("/logout-all")
def logout_all_sessions(response: Response, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    db.query(UserSession).filter(UserSession.user_id == user.id).update({"revoked": True})
    db.commit()
    response.delete_cookie("vajra_access_token")
    response.delete_cookie("vajra_refresh_token")
    record_audit_log(db, action="user.logout_all", resource_type="session", user_id=user.id)
    return {"status": "all_sessions_revoked"}


@router.post("/password-reset/request")
def request_password_reset(payload: PasswordResetRequest, db: Session = Depends(get_db)):
    user = db.query(User).filter(User.email == payload.email.lower()).first()
    token = None
    if user:
        token = secrets.token_urlsafe(24)
        user.password_reset_token = token
        user.password_reset_expires = datetime.now(timezone.utc) + timedelta(minutes=30)
        db.commit()
        record_audit_log(db, action="user.password_reset_requested", resource_type="user", user_id=user.id)
    return {
        "message": "If an account exists for that email, recovery instructions have been generated.",
        "dev_reset_token": token if (token and settings.app_env != "production") else None,
    }


@router.post("/password-reset/confirm")
def confirm_password_reset(payload: PasswordResetConfirm, db: Session = Depends(get_db)):
    user = db.query(User).filter(User.password_reset_token == payload.token).first()
    now = datetime.now(timezone.utc)
    if not user or not user.password_reset_expires:
        raise HTTPException(status_code=400, detail="Invalid or expired reset token.")
    exp = user.password_reset_expires.replace(tzinfo=timezone.utc) if user.password_reset_expires.tzinfo is None else user.password_reset_expires
    if exp < now:
        raise HTTPException(status_code=400, detail="Reset token has expired.")

    user.password_hash = hash_password(payload.new_password)
    user.password_reset_token = None
    user.password_reset_expires = None
    db.query(UserSession).filter(UserSession.user_id == user.id).update({"revoked": True})
    db.commit()
    record_audit_log(db, action="user.password_reset_completed", resource_type="user", user_id=user.id)
    return {"status": "password_updated"}


@router.post("/mfa/setup")
def mfa_setup(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    secret = generate_mfa_secret()
    user.mfa_secret = secret
    db.commit()
    return {
        "secret": secret,
        "otpauth_uri": get_totp_uri(secret, user.email),
        "mfa_enabled": user.mfa_enabled,
        "note": "Scan the URI in an authenticator app and confirm with /mfa/verify.",
    }


@router.post("/mfa/verify")
def mfa_verify(payload: MFASetupVerifyRequest, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    if not user.mfa_secret:
        raise HTTPException(status_code=400, detail="Initialize MFA setup first.")
    if not verify_totp(user.mfa_secret, payload.code):
        raise HTTPException(status_code=400, detail="Invalid authenticator code.")
    user.mfa_enabled = True
    db.commit()
    record_audit_log(db, action="user.mfa_enabled", resource_type="user", user_id=user.id)
    return {"mfa_enabled": True}


@router.post("/mfa/disable")
def mfa_disable(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    if not user.mfa_enabled:
        return {"mfa_enabled": False, "message": "MFA is already disabled."}
    user.mfa_enabled = False
    user.mfa_secret = None
    db.commit()
    record_audit_log(db, action="user.mfa_disabled", resource_type="user", user_id=user.id)
    return {"mfa_enabled": False, "message": "TOTP MFA disabled. Re-enable it to require a second factor on password login."}


@router.get("/me", response_model=UserOut)
def get_profile(user: User = Depends(get_current_user)):
    return UserOut.model_validate(user)


@router.patch("/me", response_model=UserOut)
def update_profile(payload: UserProfileUpdate, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    if payload.full_name is not None:
        user.full_name = payload.full_name.strip()
    if payload.preferred_language is not None:
        user.preferred_language = payload.preferred_language
    db.commit()
    db.refresh(user)
    record_audit_log(db, action="user.profile_updated", resource_type="user", user_id=user.id)
    return UserOut.model_validate(user)


@router.get("/sessions")
def list_sessions(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    sessions = (
        db.query(UserSession)
        .filter(UserSession.user_id == user.id)
        .order_by(UserSession.created_at.desc())
        .limit(20)
        .all()
    )
    return {
        "sessions": [
            {
                "id": s.id,
                "user_agent": s.user_agent,
                "ip_address": s.ip_address,
                "revoked": s.revoked,
                "created_at": s.created_at,
                "expires_at": s.expires_at,
            }
            for s in sessions
        ]
    }
