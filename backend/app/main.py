from contextlib import asynccontextmanager
from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware

from app.config import get_settings
from app.database import Base, engine
from app.routers import admin, ai_copilot, auth, casebridge, cybersos, devices, lab, netra, recovery, threat_intel, vulnerabilities

settings = get_settings()


@asynccontextmanager
async def lifespan(app: FastAPI):
    Base.metadata.create_all(bind=engine)
    settings.evidence_path.mkdir(parents=True, exist_ok=True)
    yield


app = FastAPI(
    title="Cyber NETRA API",
    description="Defensive Cybersecurity, Device Guardian, Vulnerability Intelligence, AI Copilot, and Deepfake Victim Protection API",
    version="1.0.0",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origin_list,
    allow_credentials=True,
    allow_methods=["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    allow_headers=["Authorization", "Content-Type", "X-Requested-With"],
)


@app.middleware("http")
async def add_security_headers(request: Request, call_next):
    response = await call_next(request)
    response.headers["X-Content-Type-Options"] = "nosniff"
    response.headers["X-Frame-Options"] = "DENY"
    response.headers["Referrer-Policy"] = "strict-origin-when-cross-origin"
    response.headers["Permissions-Policy"] = "geolocation=(), microphone=(self), camera=(self)"
    return response


@app.get("/")
def root():
    return {
        "name": settings.app_name,
        "tagline": "See Every Threat. Secure Every Connection.",
        "status": "operational",
        "docs_url": "/docs",
    }


@app.get("/health")
def health_check():
    return {
        "status": "healthy",
        "app": settings.app_name,
        "ai_provider_configured": bool(settings.openai_api_key.strip()),
    }


app.include_router(auth.router)
app.include_router(casebridge.router)
app.include_router(devices.router)
app.include_router(vulnerabilities.router)
app.include_router(threat_intel.router)
app.include_router(ai_copilot.router)
app.include_router(netra.router)
app.include_router(lab.router)
app.include_router(recovery.router)
app.include_router(cybersos.router)
app.include_router(admin.router)
