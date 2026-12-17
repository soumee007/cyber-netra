# Cyber NETRA — Project Architecture and Readiness

## Scope and trust boundaries

Cyber NETRA is an independent defensive cybersecurity prototype. It is not affiliated with any government agency. This document describes the inspected local project, not a production deployment or service-level guarantee. Integrations and sample data are identified honestly; a route or API key alone does not mean a live integration is operational.

## Architecture

| Layer | Current implementation |
|---|---|
| Web application | Next.js 15 App Router, React 18, TypeScript, Tailwind CSS |
| 3D experience | Interactive vanilla Three.js globe and assistant mascot with accessible fallback; no React Three Fiber mount |
| API | FastAPI, Pydantic, SQLAlchemy, Alembic |
| Persistence | SQLite-supported local prototype; PostgreSQL is the documented production option |
| Optional cache/rate limiting | Redis is optional; the local backend can fall back to in-memory rate limiting |
| Authentication | JWT access/refresh tokens, password hashing, TOTP MFA, role checks and session management |
| External services | Optional OpenAI-compatible AI, NVD, CISA KEV, VirusTotal, AbuseIPDB, URLhaus, and HIBP configuration |
| Evidence storage | Encrypted, account-scoped evidence vault with SHA-256 integrity hashes |

### Request flow

1. The Next.js dashboard renders client-side pages and uses the shared API helper for backend requests.
2. Authenticated requests pass the user's bearer token to FastAPI routers; route-level authorization controls private operations.
3. SQLAlchemy persists account-scoped application data. Optional external adapters are configured on the backend only.
4. The frontend displays provider/model status and uncertainty returned by the backend. Missing providers do not get represented as live results.

## Main project areas

- `frontend/app/page.tsx`: public landing experience, 3D cyber-world and safety screening views. `/?view=signals` opens the sample Community Signals view; `/?view=verify` opens request screening.
- `frontend/app/dashboard/layout.tsx`: authenticated dashboard shell, sidebar navigation, and localization.
- `frontend/app/dashboard/citizens/page.tsx`: BharatShield/GramShield citizen guidance, consent-gated message analysis, and backend-provided official resources.
- `frontend/app/dashboard/recovery/page.tsx`: account-scoped recovery plans, backup records, continuity targets, synthetic tabletop controls, and audit exports.
- `frontend/app/dashboard/casebridge/page.tsx`: account-scoped incident notes, recovery checklist, local evidence hashing, timeline, official resources, and downloadable case package.
- `frontend/app/dashboard/recovery/RecoveryTwin.tsx`: interactive CSS-perspective view of saved inventory or explicitly labelled synthetic sample assets.
- `frontend/app/dashboard/security-modules/page.tsx`: authorized configuration-snapshot checks and the 20-module implementation registry.
- `frontend/components/3d/CyberEarth.tsx`: Three.js globe, selection controls, reduced-motion handling, and WebGL fallback.
- `backend/app/main.py`: FastAPI application, health endpoint, and router registration.
- `backend/app/routers/`: authentication, devices, vulnerabilities, threat intelligence, AI, Cyber NETRA, lab, CASEBRIDGE, CyberSOS, and admin APIs.
- `backend/app/routers/recovery.py`: authenticated account-scoped RecoveryOS endpoints; the UI and API never execute infrastructure failover or restore actions.
- `backend/app/services/`: AI adapter, CVE integration, media metadata screening, and takedown-draft support.
- `backend/agent/vajra_device_guardian.ps1`: consent-based, read-only Windows device assessment script.

## Module readiness inventory

`PARTIAL` means an existing feature/route covers only a limited part of the vision. `DEMO` means sample, heuristic, or configuration-snapshot behavior; it is not a live operational service. `PLANNED` means there is no dedicated implementation/route yet. The dashboard registry is the user-facing source for these labels.

| Module | Status | Current scope and boundary |
|---|---|---|
| Cyber NETRA Sentinel | PARTIAL | Read-only Windows device assessment; other operating-system support is incomplete. |
| Netra AI | PARTIAL | AI copilot and rules fallback; live model use depends on backend configuration. |
| ChakraGraph | DEMO | Fictional sample relationship view; no live attribution or relationship correlation. |
| MayaShield | PARTIAL | Shared media safety and victim-support flows; deepfake inference model is not configured. |
| DarkTrace Watch | ACTIVE | Official CISA KEV entries are queried with a 15-minute cache; URLhaus host reputation and authorized HIBP domain checks are available when configured. Provider outages and missing keys return no fake live events. |
| CloudKavach | DEMO | Evaluates user-supplied configuration snapshots; no cloud tenant is connected. |
| CodeRaksha | PLANNED | No dedicated source-code or dependency scanner. |
| Cyber NETRA RecoveryOS | PARTIAL | Account-scoped plans, services, metadata-only backup records, user-submitted hash comparisons, synthetic tabletop drills, audit events, and hashed CSV exports; no live storage, failover, or restore integration. |
| ZeroTrust Gate | PARTIAL | Authentication, MFA, roles, and sessions exist; no continuous device-trust enforcement. |
| PaymentKavach | DEMO | Heuristic citizen message screening; no bank, UPI, or transaction verification. |
| CyberSOS | PARTIAL | Incident support and official resource flows exist; external authorities are not integrated. |
| CASEBRIDGE | PARTIAL | Account-scoped user-reported incident records, recovery checklist, timeline, official links, locally computed SHA-256 evidence references, and a downloadable metadata package; no evidence files are uploaded, no AI classification or external submission occurs, and no funds are recovered. |
| BharatShield | PARTIAL | Local-language guidance and consent-gated backend message analysis; not an official service. |
| Research Astra | PARTIAL | Defensive lab challenges and authorized configuration checks; no live-target testing. |
| Cyber NETRA | PARTIAL | Media metadata screening, evidence vault, incident, and takedown-draft flows; no neural model configured. |
| GramShield | PARTIAL | Citizen guidance in low-bandwidth-friendly layouts; message analysis requires the backend. |
| Cyber Academy | PARTIAL | Student learning route exists; full curriculum and credentialing are incomplete. |
| BusinessKavach | DEMO | Sample posture checks; no business monitoring or payment integration. |
| EnterpriseKavach | PARTIAL | Admin and organisation-related surfaces exist; no complete multi-tenant SOC/SIEM/SOAR. |
| Raksha Command | PLANNED | No government or public-infrastructure connection or affiliation. |
| Cyber NETRA AI Defence Core | PARTIAL | Human-reviewed copilot with rules fallback; configured model status must be checked at runtime. |

## Configuration and integration status

Use `backend/.env.example` as the configuration reference. Keep actual environment files and secrets private; never put provider secrets in frontend variables.

- Database: the inspected local setup used SQLite successfully. PostgreSQL is recommended for deployment.
- Redis: optional and not required for local development.
- AI: `/health` reports whether the OpenAI-compatible provider key is configured. A configured key is not a substitute for checking request health and model output.
- Threat intelligence: NVD, VirusTotal, AbuseIPDB, URLhaus, and HIBP use optional backend credentials; CISA KEV has a feature flag. Admin health checks do not represent every provider as verified.
- HIBP domain exposure checks validate the submitted domain and only report `LIVE_QUERY` after a successful provider response. Missing credentials result in `NOT CONFIGURED` with no live query; account identifiers returned by HIBP are never stored or shown.
- Deepfake detection: neural model is reported as not configured; available media handling does not claim an AI authenticity verdict.
- Threat map and ChakraGraph: demo/sample data is not live threat intelligence.
- Citizen analysis: the UI requires explicit user consent, warns users to remove sensitive data, and discloses account-history retention and possible provider processing.
- RecoveryOS backup status is based on user-entered records. Matching submitted hashes do not independently verify storage or restore capability. RTO/RPO values are targets, not measured outcomes. Simulations operate on synthetic scenario steps only; reports are account-scoped metadata snapshots with a SHA-256 integrity hash.

## Local development and verification

From the project root in Windows PowerShell:

```powershell
cd backend
python -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements.txt
Copy-Item .env.example .env
alembic upgrade head
uvicorn app.main:app --reload --port 8000
```

In another terminal:

```powershell
cd frontend
npm.cmd install
Copy-Item .env.local.example .env.local
npm.cmd run dev
```

Run focused checks after frontend changes:

```powershell
cd frontend
.\node_modules\.bin\tsc.cmd --noEmit
npm.cmd run build
```

Backend tests:

```powershell
cd backend
.\.venv\Scripts\python.exe -m pytest -q
```

The backend's `/health` route reports application health and AI-key configuration; FastAPI API docs are available at `/docs` when the backend is running. Check actual process output and HTTP responses before sharing local URLs—ports and availability can differ by machine.

## Safe development sequence

1. Keep each module's scope and status explicit; do not promote a route to “live” solely because it renders.
2. Add focused tests for API behavior, consent boundaries, provider failure states, and owner-only data access before expanding integrations.
3. Implement planned modules behind authenticated, consent-based interfaces, with real provider configuration and observable failure states.
4. Before deployment, configure managed PostgreSQL, strong secrets, HTTPS, CORS, backups, retention policy, and operational monitoring; separately validate each optional integration.
