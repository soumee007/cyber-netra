# Cyber NETRA

**Tagline:** *"See Every Threat. Secure Every Connection."*

Cyber NETRA is a full-stack defensive cybersecurity and digital-trust prototype built with **Next.js (TypeScript, React, Three.js, GSAP, Framer Motion, Tailwind CSS)** and **FastAPI (Python, SQLAlchemy, Alembic, PostgreSQL/SQLite, Redis-optional rate limiting)**. The interactive globe and hero emblem use vanilla Three.js; React Three Fiber and Drei remain dependencies but are not required by those scenes.

> **Important Independence & Honesty Notice:**
> This is an independent defensive research prototype. It is **not** affiliated with Google, Microsoft, NASA, ISRO, DRDO, or any government agency.
> Simulated threat map events are labelled `DEMO`. Unconfigured external AI/CVE/deepfake models report `NOT YET CONNECTED`, `FALLBACK_RULES`, or `MODEL NOT CONFIGURED`—never fabricated scores or fake live metrics.

---

## Core Modules

1. **3D Command Landing Experience (`frontend/app/page.tsx`, `frontend/components/3d/CyberEarth.tsx`)**
   - Interactive Three.js Earth with colored ocean/land, draggable rotation, selectable environment beacons, and a reduced-motion mode.
   - A 12-environment global-to-grassroots explorer with an accessible 2D location list; existing authenticated module routes are distinguished from concept-only environments.
   - ChakraGraph sample relationship view for incidents, identities, assets, and indicators; every sample node is explicitly marked as fictional.
   - Backend health and threat-map polling, with manual refresh and clear `LIVE_OFFICIAL`, `UNAVAILABLE`, and offline states. API keys alone are not presented as a live feed.
2. **Authentication, MFA & RBAC (`backend/app/routers/auth.py`)**
   - Registration, email verification flow, login with account lockout, password recovery, bcrypt hashing, JWT access/refresh tokens + HttpOnly cookies, TOTP MFA setup/verification, session listing, and logout-all.
3. **Universal Device Guardian (`backend/agent/vajra_device_guardian.ps1`, `backend/app/routers/devices.py`)**
   - Strictly read-only Windows 10/11 PowerShell assessment script for Dell, HP, Lenovo, ASUS, Acer, MSI, and compatible hardware.
   - Checks OS info, Windows Defender real-time protection, Firewall profiles, BitLocker status, startup inventory, and installed software metadata only with explicit consent.
4. **Cyber NETRA — Deepfake Defence & Victim Protection (`backend/app/routers/netra.py`)**
   - Image/video/audio upload validation, SHA-256 hashing, and Pillow EXIF metadata screening (honestly reporting `MODEL NOT CONFIGURED` for neural deepfake inference).
   - Optional browser `getUserMedia` Privacy Camera with explicit consent checkbox, visible active indicator, and Stop Camera button.
   - Encrypted Evidence Vault (Fernet encryption, SHA-256 hash, owner-only deletion, no public URLs).
   - Victim Protection Incidents & Legal Takedown Assistant generating downloadable drafts referencing official India reporting channels (`https://cybercrime.gov.in/`, helpline `1930`, `https://stopncii.org/`).
5. **Vulnerability Centre, AI Copilot, AdversaryMind Lab & CyberSOS**
   - NVD CVE 2.0 & CISA KEV adapters (`backend/app/services/cve_service.py`).
   - OpenAI-compatible AI Copilot (`backend/app/services/ai_service.py`) with prompt-injection blocking and multilingual (`en`, `hi`, `bn`) rules fallback.
   - Authorised Network/Web/API/Cloud posture evaluation and defensive CTF challenges (`backend/app/routers/lab.py`).
6. **BharatShield & GramShield Citizen Safety (`frontend/app/dashboard/citizens/page.tsx`)**
   - English, Hindi, and Bengali safety guidance, privacy/consent-gated message analysis through the existing authenticated API, and official help resources loaded from the backend.
   - Submitted text can be retained in account analysis history and may be sent to a configured AI provider. The screen is guidance, not proof of fraud or an official government service.
7. **Platform Module Registry (`frontend/app/dashboard/security-modules/page.tsx`)**
   - Lists all 20 requested ecosystem modules and links to existing routes where available.
   - `PARTIAL`, `DEMO`, and `PLANNED` labels distinguish limited working features, simulated/rules-only scope, and modules without a dedicated route. See [docs/PROJECT_ARCHITECTURE.md](./docs/PROJECT_ARCHITECTURE.md) for the architecture and current boundaries.
8. **Cyber NETRA RecoveryOS (`frontend/app/dashboard/recovery/page.tsx`, `backend/app/routers/recovery.py`)**
   - Account-scoped recovery plans, critical-service RTO/RPO targets, backup metadata and user-submitted SHA-256 comparisons, synthetic tabletop simulations, audit history, and hashed CSV exports.
   - Recommendations are deterministic rules, not AI. Hash matching does not verify external storage or prove a restore. No failover, backup access, or production restoration is executed.
   - Its 3D inventory twin and honest recovery counters are embedded on the signed-in dashboard overview (`frontend/app/dashboard/page.tsx`) as well as available in the dedicated module.

---

## Windows VS Code Setup

### 1. Backend (Terminal 1)
```powershell
cd backend
python -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements.txt
Copy-Item .env.example .env
alembic upgrade head
uvicorn app.main:app --reload --port 8000
```
Open API docs at `http://127.0.0.1:8000/docs`.

### 2. Frontend (Terminal 2)
```powershell
cd frontend
npm.cmd install
Copy-Item .env.local.example .env.local
npm.cmd run dev
```
Open `http://localhost:3000`.

### 3. Run Automated Backend Tests
```powershell
cd backend
.\.venv\Scripts\python.exe -m pytest -v
```

---

## Integration & API Key Configuration

Configure secrets **only** in `backend/.env` (never in frontend code):
- `OPENAI_API_KEY`, `OPENAI_BASE_URL`, `OPENAI_MODEL` — AI Security Copilot
- `NVD_API_KEY` — NVD CVE 2.0 Lookup
- `CISA_KEV_ENABLED=true` — CISA Known Exploited Vulnerabilities Catalogue
- `VIRUSTOTAL_API_KEY`, `ABUSEIPDB_API_KEY`, `URLHAUS_AUTH_KEY`, `HIBP_API_KEY` — Threat & Domain Exposure adapters

Check live status in **Dashboard → Admin & Integrations** (`/dashboard/admin`).

---

## Production Deployment (GitHub Pages + Render)

GitHub Pages only hosts the static frontend; it cannot run the FastAPI backend. A temporary tunnel or a backend on a personal computer is not a production API host.

1. In Render, create a Blueprint from this repository: [Deploy Cyber NETRA](https://render.com/deploy?repo=https://github.com/soumee007/cyber-netra). Review the paid always-on web-service, managed PostgreSQL, and persistent evidence disk plans before confirming. The Blueprint generates the JWT and encryption secrets, configures GitHub Pages CORS, and runs database migrations at startup.
2. The API service is named `cyber-netra-api-soumee007`, so its default HTTPS URL is `https://cyber-netra-api-soumee007.onrender.com`. If Render assigns a different URL, set the repository Actions variable `NEXT_PUBLIC_API_BASE_URL` to that URL.
3. Wait until `https://cyber-netra-api-soumee007.onrender.com/health` reports a healthy response, then rerun the **Deploy Cyber NETRA to GitHub Pages** workflow. Future Pages deployments check the API health endpoint first and stop instead of publishing a frontend build with an unreachable backend.
4. Configure optional Google OAuth and SMTP values in the Render service environment only when those providers are set up. Never put provider credentials in GitHub source files.
5. Keep the Render web service and database active, and configure database backups/retention in Render. GitHub Pages deployment alone does not provision or pay for backend hosting.

---

## Security Operations & Capability Status

- **Verified provider actions:** Cyber NETRA uses official CISA KEV data for live threat-map entries and makes explicit-consent URLhaus and HIBP queries when configured. It never substitutes demo records for a failed provider check.
- **External-service removal:** Cyber NETRA prepares incident evidence and authorised takedown workflows. Actual deletion or account removal remains an action of the third-party platform or authorised provider and requires the provider's supported workflow and the user's approval.
- **Consent-based scanning:** Web, API, cloud, network, device, and domain checks require an ownership or written-authorisation confirmation. Cyber NETRA never performs silent or unauthorised scans.
- **Unavailable integrations:** Missing API keys, provider failures, and unconfigured AI or deepfake models are reported as `NOT CONFIGURED`, `ERROR`, `FALLBACK_RULES`, or `MODEL NOT CONFIGURED`. The UI does not fabricate live results or falsely claim a model verdict.

## Authentication Provider Setup

### Google sign-in

1. Create a Google OAuth 2.0 Web application in Google Cloud Console.
2. Add `https://soumee007.github.io` to authorized JavaScript origins.
3. Set the public client ID in the GitHub Pages build secret `NEXT_PUBLIC_GOOGLE_OAUTH_CLIENT_ID`.
4. Set the same public client ID on the backend as `GOOGLE_OAUTH_CLIENT_ID`.
5. Redeploy both the frontend and backend. The sign-in page verifies Google ID tokens server-side before creating a session.

### Gmail / SMTP Email OTP

Set these values only in `backend/.env` or the backend host's secret environment:

```env
SMTP_HOST=smtp.gmail.com
SMTP_PORT=587
SMTP_USERNAME=your-account@gmail.com
SMTP_PASSWORD=your-gmail-app-password
SMTP_FROM_EMAIL=your-account@gmail.com
SMTP_USE_TLS=true
```

Use a Gmail App Password, not the normal account password. The backend stores a SHA-256 OTP hash and expires codes after 10 minutes.
