# Campus Sentinel

Campus Sentinel is a UCS503 Software Engineering project at TIET Patiala. It combines a role-based complaint portal with AI-assisted analysis of recorded campus camera footage. Students can report safety concerns with different privacy options, caretakers receive eligible complaints for their assigned locations, and administrators manage incidents, staff and AI alerts.

Every AI result is treated as a possible incident that requires human verification. The system does not identify people, dispatch guards automatically or make disciplinary decisions.

- **Complaint management** - Submit signed-in or anonymous reports, attach evidence and follow status changes.
- **Privacy and routing** - Keep reporter details private, route complaints by hostel or block, and request contact only with student consent.
- **AI surveillance** - Analyse uploaded recordings for possible fighting, smoking and presence in restricted areas or after closing time.
- **Human review** - Store evidence and confidence information so an administrator can review or dismiss every AI alert.

## Team

| Member | Roll number | Primary responsibility |
|---|---:|---|
| Madhav Mahajan | 1024031003 | Smoking detection, restricted-area detection, AI integration and system architecture |
| Divyam Chopra | 1024030995 | Frontend, user experience and role-based workflows |
| Manjot Singh | 1024030218 | Backend, database, deployment and architecture diagram |

## Deliverables

- [Project proposal PDF](project-proposal/Campus_Sentinel_Project_Proposal.pdf) and [editable Word source](project-proposal/Campus_Sentinel_Project_Proposal.docx)
- [Final project report PDF](project-report-final/Campus_Sentinel_Final_Report.pdf) and [editable Word source](project-report-final/Campus_Sentinel_Final_Report.docx)
- [Final presentation](presentation/Campus_Sentinel_Final_Presentation.pptx)
- [Madhav Mahajan's journal](journals/1024031003-madhav-mahajan/index.md)
- [Divyam Chopra's journal](journals/1024030995-divyam-chopra/index.md)
- [Manjot Singh's journal](journals/1024030218-manjot-singh/index.md)

## System architecture

```mermaid
flowchart LR
    U[Students caretakers and administrators] --> F[React frontend on Vercel]
    F -->|HTTPS and session authentication| B[Express backend on Render]
    B <--> D[(MongoDB)]
    B -->|Video and analysis requests| T[Cloudflare Quick Tunnel]
    T --> A[FastAPI AI service on project laptop]
    A -->|Potential incidents and evidence| B
```

The backend is the system's source of truth. It validates access, stores complaint and incident records, protects evidence and communicates with the AI service using a separate service token.

## Technology stack

| Layer | Technologies |
|---|---|
| Frontend | React 19, Vite, React Router, Axios and plain CSS |
| Backend | Node.js, Express 5, Mongoose and Multer |
| Database | MongoDB locally or MongoDB Atlas for deployment |
| AI service | Python 3.12, FastAPI, PyTorch, torchvision, Ultralytics YOLO, OpenCV and ByteTrack |
| Deployment | Vercel frontend, Render backend and a Cloudflare Quick Tunnel for the local AI service |

## AI modules

| Module | Implementation |
|---|---|
| Fighting detection | CNN-LSTM using ResNet18 frame features and temporal clip analysis |
| Smoking detection | Custom smoking CNN combined with a fine-tuned YOLO cigarette detector |
| Restricted-area detection | Pretrained YOLO person detection, ByteTrack tracking, normalized polygons and time rules |

Model outputs can be wrong. Confidence values support review and do not prove misconduct.

## Repository structure

```text
Campus-Sentinel/
├── frontend/                 React and Vite web application
├── backend/                  Express API and MongoDB integration
├── ai-service/               FastAPI inference, training code and model files
├── Docs/                     Architecture, API, datasets and model documentation
├── journals/                 Week 1 to Week 17 individual journals
├── project-proposal/         Proposal in PDF and editable Word formats
├── project-report-final/     Final report in PDF and editable Word formats
├── presentation/             Final PowerPoint presentation
├── render.yaml               Render backend deployment configuration
└── README.md                 Repository overview
```

## Local setup

Requirements:

- Node.js 22.22 or later
- Python 3.12
- MongoDB locally or a MongoDB Atlas connection
- npm and pip

### 1. Backend

```powershell
cd backend
Copy-Item .env.example .env
npm install
npm run dev
```

The backend runs at `http://127.0.0.1:5000`. Configure real secrets only in `backend/.env`; never commit that file.

### 2. Frontend

In a second terminal:

```powershell
cd frontend
Copy-Item .env.example .env
npm install
npm run dev
```

Open `http://localhost:5173`.

### 3. AI service

Create `ai-service/.venv`, install the packages from `ai-service/requirements.txt`, and then run `Start-CampusSentinel-AI.bat` from the repository root. The local API runs at `http://127.0.0.1:8000`.

For the deployed backend, run `Start AI Tunnel.cmd` and set the generated `https://...trycloudflare.com` address as `AI_SERVICE_URL` on Render. Keep the laptop and command window running while AI analysis is required.

Detailed component instructions are available in [backend/README.md](backend/README.md), [frontend/README.md](frontend/README.md) and [ai-service/README.md](ai-service/README.md).

## Documentation

- [System architecture](Docs/architecture.md)
- [API contract](Docs/api-contract.md)
- [Dataset notes](Docs/datasets.md)
- [Model cards](Docs/model-cards/README.md)
- [Project status and test record](Docs/PROJECT_STATUS.md)

## Deployment notes

- The frontend is designed for Vercel and proxies `/api` requests to the Render backend.
- The backend uses Render's free web-service plan and may take longer to answer its first request after inactivity.
- The AI service runs on the team's laptop because the trained computer-vision models require more resources than the selected free hosting services provide.
- A Quick Tunnel URL is temporary and can change whenever the tunnel restarts.

## Current limitations

- The current project analyses uploaded recordings rather than live campus CCTV streams.
- Restricted-area polygons require calibration for each real camera position.
- Published model results are validation results; broader held-out evaluation is still required.
- The application assists campus staff and always requires a human decision.
