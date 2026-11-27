# Campus Sentinel Software Project — Integrated enhancement

This package adds campus operations to the original **CampusSentinel-Claude** application at [Am-berneal/Campus-Guard-AI](https://github.com/Am-berneal/Campus-Guard-AI).

## What is included

- New Express/Mongoose modules: role-based user accounts, student reporting, hostel/campus locations, caretaker routing, guard duty planning, incident assignment, guard progress, investigation reports, notification feeds, analytics, audit log, encrypted reporter identity and anonymous tracking.
- React dashboards for administrator, student, guard, and caretaker. Existing administrator video upload and AI alert screens remain available.
- Extended `Incident` model, retaining original AI columns and existing legacy status values.
- AI integration hook connected to the **existing Node incident-storage stage only**. Existing Python AI inference/training files are not modified.

**IMPORTANT ABOUT THIS DOWNLOAD:** The ChatGPT-generated ZIP contains the overlay and an offline merge utility, not the original model weight files, videos or training datasets. To obtain a single complete source ZIP, run `install_and_package.py --source <original project folder or zip>` on your PC. The resulting `Campus_Sentinel_Software_Project_Integrated.zip` contains the original AI application source plus these enhancements. Model checkpoints are included from your original source if present. They cannot be recovered from GitHub if they were excluded when pushed; restore any missing checkpoints into `ai-service/models` for actual inference.

## Build integrated source ZIP (no GitHub write access needed)

1. Extract this enhancement package into a folder.
2. From PowerShell in that folder, run:

```powershell
python .\install_and_package.py --source "C:\Users\amber\OneDrive\Desktop\CampusSentinel-Claude"
```

Or point `--source` to Madhav's original ZIP, so you don't need to extract a huge archive first. Then extract `Campus_Sentinel_Software_Project_Integrated.zip` and open its project folder in VS Code.

The merge tool preserves the original AI inference code exactly and includes existing trained model weights when present. It excludes bulky historical copies, datasets, recordings and installed dependencies. Use `--omit-weights` only if you want a smaller source-only package. **Do not delete Madhav's original project or trained checkpoints.**

## Start services (three terminals)

Requires Node.js >= 22.22, Python 3.12, local MongoDB running at 127.0.0.1:27017 and correctly placed original model checkpoints. Consult the original `ai-service/AI_INTEGRATION.md` for the real model checkpoint filenames and CUDA installation.

**Terminal 1: MongoDB** — start MongoDB service using your existing Windows installation.

**Terminal 2: backend:**
```powershell
cd backend
Copy-Item .env.example .env
# Add SECURITY_SESSION_SECRET and SECURITY_IDENTITY_KEY to backend/.env
# Generate strong random values:
node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
# Copy output 1 into SECURITY_SESSION_SECRET, output 2 into SECURITY_IDENTITY_KEY.
# Add SECURITY_ADMIN_EMAIL and SECURITY_ADMIN_PASSWORD to backend/.env.
npm install
node scripts/seed-security-admin.js
npm run dev
```
Remove `SECURITY_ADMIN_PASSWORD` from backend/.env after successfully seeding. Do not upload `.env` to GitHub.

**Terminal 3: AI service:**
```powershell
cd ai-service
# Use the existing Madhav Python 3.12 venv and PyTorch/CUDA setup.
python -m uvicorn api.main:app --host 127.0.0.1 --port 8000
```

**Terminal 4: frontend:**
```powershell
cd frontend
npm install
npm run dev
```

Open http://localhost:5173. Sign in using the seeded administrator account.

## First-time configuration

1. Administrator → Security management → Create Hostel A/B/C.
2. Create campus locations, including hostel-linked areas and library/gate/etc.
3. Map existing AI camera codes (`library`, `b_block`, `cos`, `kravings`) to relevant campus locations.
4. Create caretaker and guard accounts.
5. Assign caretakers to hostels (and optionally specific blocks).
6. Add primary and backup duty shifts with specific start/end timestamps; create shifts spanning midnight as separate timestamp intervals.
7. Register a student account and file a complaint.

Do not assume CCTV/live camera processing is available: the current AI flow analyzes uploaded recorded videos. The existing FastAPI detection pipeline is kept unchanged.

## REST API routes added

- `POST /api/auth/register`, `POST /api/auth/login`, `GET /api/auth/me`, `POST /api/auth/logout`
- `GET /api/reports/locations`, `POST /api/reports`, `POST /api/reports/anonymous`, `GET /api/reports/mine`, `POST /api/reports/track`
- `GET /api/admin/users`, `POST /api/admin/users`, `PATCH /api/admin/users/:id`
- `GET/POST /api/admin/hostels`, `GET/POST /api/admin/locations`, `PATCH /api/admin/locations/:id`
- `GET/POST /api/admin/caretaker-assignments`
- `GET/POST /api/admin/duties`, `PATCH /api/admin/duties/:id/cancel`
- `GET /api/admin/audit`, `GET /api/analytics`
- `GET /api/incidents`, `GET /api/incidents/stats`, `GET /api/incidents/:id`
- `PATCH /api/incidents/:id/status`, `PATCH /api/incidents/:id/review`
- `POST /api/incidents/:id/assign`, `GET /api/incidents/:id/assignments`
- `PATCH /api/incidents/:id/guard-progress`, `POST/GET /api/incidents/:id/investigations`
- `GET /api/incidents/:id/history`, `GET /api/incidents/:id/reporter`, `GET /api/incidents/:id/evidence/:index`
- `GET /api/duties/mine`, `GET /api/notifications`, `POST /api/notifications/:id/read`, `GET /api/notifications/stream`

Existing AI video endpoints remain at `/api/videos/upload` and `/api/videos/:uploadId/analyze`, now administrator-only. FastAPI endpoint filenames and model internals are untouched.

## Added MongoDB collections

`securityusers`, `securityhostels`, `securitylocations`, `securitycaretakerassignments`, `securitydutyassignments`, `securityguardassignments`, `securityreporteridentities`, `securityinvestigations`, `securitynotifications`, `securityincidenthistories`, `securityaudits`, `securityincidentevidences`.

The existing `incidents` collection is **reused** rather than replaced. Its prior documents are preserved. Existing `pending_review`, `reviewed`, `dismissed` values are retained; extended workflow statuses are used for newly submitted reports.

## Confidentiality and security notes

- Human sessions use HttpOnly cookies and server-side role checks. Passwords use per-account scrypt salts.
- Reporters for identified complaints are stored separately and encrypted with AES-256-GCM; authorized administrators must have the `canViewConfidential` permission. Viewing this identity is audited.
- Anonymous reports do not store an identity account, email or name; only a SHA-256 hash of the random tracking code is retained. Tracking codes are only shown once.
- Guard and caretaker APIs do not include reporter identities. All evidence is served through role-checked routes (not static public folders).
- Uploaded images can themselves reveal identity or GPS metadata. Advise reporters to remove metadata before submitting. Virus scanning, metadata stripping, external identity verification, distributed rate-limiting, backfills, system-wide load testing and production-grade backup/retention policies require additional deployment work.
- This software supports human investigation. AI detections are *potential* incidents, not proof of misconduct.

## Files modified compared with original

- `backend/src/models/Incident.js` (backward-compatible additional fields)
- `backend/src/routes/index.js` (centralized role-protected routes)
- `backend/src/controllers/video.controller.js` (one post-save integration hook, applied by packaging utility)
- `frontend/src/App.jsx` (real roles and navigation)

New source files are under `backend/src/security/`, `backend/scripts/seed-security-admin.js`, `backend/.env.security.example`, and `frontend/src/security/`.

## Testing

- Syntax and packaging utility can be validated without installing application dependencies.
- Production end-to-end testing requires MongoDB, frontend/backend npm install, the original Python environment and trained model checkpoints; these cannot be verified in the ZIP generation sandbox.
- Test 2 AM complaints using actual incident timestamp and duty range; ensure the assigned guard belongs to a matching location/shift and that admin receives a notification when none exists.
- Test anonymous reports with tracking code and with all existing user sessions signed out.
- Test that ordinary guard/caretaker role cannot call `/api/incidents/:id/reporter`.

## Known limitations / follow-up items

- First-party session tokens are signed JWT-like tokens validated on each API request; full token rotation and revocation across active sessions are not implemented.
- Notifications use in-process Server-Sent Events and persisted MongoDB messages, not horizontally scalable WebSockets.
- More advanced evidence review, bulk import of staff, configuration of overlapping rotating shifts, strict transactional audit status transitions, and comprehensive browser accessibility testing remain follow-up work.
