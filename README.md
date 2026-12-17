# JANASEVA AI — Intelligent Petition Management and Tracking System

> **Team:** TEAM YUVA • **Domain:** Smart Governance and Public Services • **Track:** Software and Artificial Intelligence • **Status:** Working Full-Stack Prototype (Fictional Demo Data)

---

## 1. Project Overview
**JANASEVA AI** is a full-stack administrative governance platform enabling government offices to register citizen petitions, digitize supporting documents via **PaddleOCR**, assist categorization using a modular **Scikit-learn TF-IDF** classifier, allocate and transfer cases across officials with immutable assignment history, track SLA pending durations accurately, and monitor office-wide operations through role-based dashboards and audit logs.

---

## 2. Problem Statement
Public administrative offices receive hundreds of citizen petitions monthly across land records, welfare schemes, civic services, and certificates. When records are maintained across disconnected registers or paper files, staff struggle to answer:
- Where a petition currently stands in the office workflow.
- Which official is currently responsible for it (and who handled it previously).
- What remarks or enquiry updates were recorded earlier.
- How many days the petition has remained pending and whether it has breached its category SLA threshold.

---

## 3. Proposed Solution
| Operational Challenge | JANASEVA AI Implementation |
|---|---|
| Locating petitions & scans | Backend-generated unique `JS-YYYY-NNNNNN` references, searchable records, private document storage |
| Limited visibility post-allocation | Real-time official assignment tracking, immutable reassignment history, and official workspace |
| Unnoticed delays | Server-side pending duration (`Current Date - Original Registration Date`) and category-configurable overdue alerts |
| Scattered action history | Transactional `status_history`, `assignments`, and `audit_events` rendered as a chronological timeline |
| Repetitive manual intake | Modular PaddleOCR text extraction + TF-IDF category suggestions requiring explicit staff verification |

---

## 4. Key Features (Implemented)
- **Role-Based Authentication & RBAC**: JWT access tokens + rotating SHA-256 refresh tokens, Argon2 password hashing (`pwdlib[argon2]`), server-side role enforcement for `Administrator`, `Office Staff`, and `Concerned Official`.
- **OCR-Assisted Petition Intake**: Upload PDF, JPG, JPEG, or PNG documents (validated by extension, MIME, magic bytes, and size), run PaddleOCR + structured field extraction, preview the original document side-by-side, correct extracted values, and register a unique petition reference.
- **Modular AI Category Suggestion**: TF-IDF + Logistic Regression classifier trained on a labeled demonstration dataset with explicit `trained_model`, `rule_based_fallback`, `uncertain`, and `unclassified` attribution. Staff retain final authority.
- **Controlled Workflow & Timeline Engine**: Database-driven `workflow_transitions`, atomic status + history transactions, and chronological timelines.
- **Assignment & Reassignment Preservation**: Reassignments close the prior assignment (`ended_at`), retain all previous officers, and never reset the original `registered_at` pending duration.
- **Dynamic Dashboards, Reports & CSV Export**: Live aggregations, Recharts analytics, category SLA monitoring, and formula-sanitized CSV export.
- **Internal Notification Centre & Audit Trail**: In-app alerts on registration, assignment, reassignment, and status changes, plus immutable audit logging.

---

## 5. System Architecture
```mermaid
flowchart TD
    U["Administrator / Office Staff / Concerned Official"] --> F["React 18 + TypeScript + Vite SPA"]
    F -->|REST /api/v1 + JWT| B["FastAPI Backend"]
    B --> A["Auth, Rate Limiting & Server-Side RBAC"]
    A --> S["Domain Services & Workflow Engine"]
    S --> O["Modular OCR (PaddleOCR + PyMuPDF)"]
    S --> AI["Modular NLP Classifier (TF-IDF + Logistic Regression)"]
    S --> ST["Private Storage Abstraction (Local / S3-ready)"]
    S --> DB[("PostgreSQL + Alembic Migrations")]
```

Further details are documented in [ARCHITECTURE.md](docs/ARCHITECTURE.md).

---

## 6. Technology Stack
- **Frontend**: React 18, TypeScript, Vite, Tailwind CSS, React Router, TanStack Query, React Hook Form, Zod, Recharts, Lucide React, Axios, Framer Motion
- **Backend**: Python 3.12, FastAPI, Pydantic v2, SQLAlchemy 2, Alembic, PyJWT, `pwdlib[argon2]`, `slowapi`, Pytest
- **Database**: PostgreSQL 16 (primary production/Docker target; SQLite supported for isolated test execution)
- **AI & Document Processing**: PaddleOCR, PaddlePaddle, PyMuPDF, Pillow, Scikit-learn, Pandas, NumPy
- **Testing & Deployment**: Pytest, Vitest + React Testing Library, Playwright, Docker, Docker Compose

---

## 7. Module Descriptions
1. **Authentication & RBAC** (`backend/app/api/v1/auth.py`, `users.py`): Login, token rotation, logout, password reset/change, user provisioning & deactivation.
2. **Main Dashboard & Reports** (`dashboard.py`, `reports.py`): Live KPI cards, monthly trends, category/status/workload charts, overdue alerts, and CSV export.
3. **Petition Registration** (`petitions.py`, `RegisterPetitionPage.tsx`): Guided upload -> OCR review -> AI suggestion -> verified submission.
4. **OCR Document Intelligence** (`backend/app/ocr/`): `BaseOCREngine`, `PaddleOCREngine`, magic-byte validator, structured regex field extractor, failure-safe manual fallback.
5. **AI Classification** (`backend/app/ai/`): `BasePetitionClassifier`, text normalizer, `TfidfPetitionClassifier` with confidence thresholds and transparent fallback modes.
6. **Petition Management & Details** (`PetitionListPage.tsx`, `PetitionDetailsPage.tsx`): Debounced search, multi-filter table, inline document preview, timeline, and role-gated actions.
7. **Assignment & Official Workspace** (`assignments`, `OfficialDashboardPage.tsx`): Allocation, transfer with history preservation, and official-scoped caseload views.
8. **Workflow, Notifications, Audit & Settings** (`workflow_service.py`, `notifications.py`, `audit.py`, `settings.py`): Configurable transitions, internal alerts, audit logs, and evaluation reference controls.

---

## 8. Database Design
The normalized relational schema (`users`, `categories`, `petitions`, `petition_sequences`, `documents`, `assignments`, `status_history`, `workflow_transitions`, `audit_events`, `notifications`, `refresh_tokens`, `password_reset_tokens`, `system_settings`) is defined in `backend/app/models/` and versioned with Alembic (`backend/migrations/`). See [DATABASE_SCHEMA.md](docs/DATABASE_SCHEMA.md).

---

## 9. Application Workflow
1. **Intake**: Staff uploads a petition scan/PDF, triggers OCR, reviews and edits extracted fields, and reviews the AI-suggested category.
2. **Registration**: Backend atomically generates `JS-YYYY-NNNNNN` and writes initial `status_history` (`Registered`) and `audit_events`.
3. **Allocation**: Administrator assigns an active Concerned Official (`Assigned`).
4. **Enquiry & Reassignment**: If transferred, prior `assignments.ended_at` is timestamped and a new assignment row is created without altering `registered_at`.
5. **Progress & Disposal**: Concerned Official records enquiry updates (`Under Enquiry`, `Awaiting Documents`, `Ready for Closure`) and authorized staff/officials record closure (`Resolved` / `Rejected`).

---

## 10. AI and OCR Architecture
- **OCR**: `PaddleOCREngine` rasterizes PDFs with PyMuPDF and processes images via PaddleOCR. If OCR models are unavailable or an image is unreadable, it never fabricates text—it preserves the uploaded file and notifies staff to enter fields manually.
- **Classification**: `TfidfPetitionClassifier` trains on `backend/app/ai/data/training_petitions.csv` (80 labeled fictional samples across 8 categories). Predictions explicitly report `trained_model`, `rule_based_fallback`, `uncertain`, or `unclassified`. No production accuracy is claimed without field evaluation.

---

## 11. Security Considerations
- Server-side RBAC on every endpoint; Concerned Officials are scoped strictly to currently assigned petitions.
- Private document storage outside public web roots; streaming requires authenticated authorization.
- Environment secrets excluded from version control (`.env.example` provides placeholders only).
- **Prototype Disclaimer**: Not certified for live government deployment without formal security audit, privacy approval, retention rules, and TLS infrastructure. See [SECURITY.md](docs/SECURITY.md).

---

## 12. Installation & Local Development Setup

### Prerequisites
- Python 3.12+ (`uv` recommended)
- Node.js 20+ and npm
- PostgreSQL 16 (or Docker Desktop with Docker Compose)

### Environment Configuration
```bash
cp .env.example .env
# Edit .env with strong database passwords and a 64+ char JWT_SECRET_KEY
```

### Option A: Docker Compose (Recommended Full Stack with PostgreSQL)
```bash
docker compose up --build -d
# Apply seed data inside the running backend container:
docker compose exec backend python /app/scripts/seed_demo.py
```
- Frontend: `http://localhost:5173`
- Backend API & Swagger Docs: `http://localhost:8000/docs`

### Option B: Local Development Setup
**Backend:**
```bash
cd backend
uv venv .venv --python 3.12
uv pip install --python .venv/Scripts/python.exe -r requirements.txt
# Ensure DATABASE_URL in .env points to your PostgreSQL instance
.venv/Scripts/alembic upgrade head
.venv/Scripts/python ../scripts/seed_demo.py
.venv/Scripts/uvicorn app.main:app --reload --port 8000
```

**Frontend:**
```bash
cd frontend
npm install
npm run dev
```

---

## 13. Demo Data & Scenario (`JS-2026-000042`)
Run `python scripts/seed_demo.py` (use `--reset` to re-seed cleanly) to create 7 fictional accounts, 8 categories, and 42 fictional petitions including the required Day 9 scenario **`JS-2026-000042`** (*Land Record Correction*):
- **Status**: `Under Enquiry` • **Current Official**: Officer B • **Elapsed Pending**: `8 days` (via controlled `demo_reference_date`) • **Assignment History**: Officer A (Day 2 → Day 6) and Officer B (Day 6 → active).

### Local Development Demo Accounts (Fictional Only)
| Role | Email | Password |
|---|---|---|
| Administrator | `admin@janaseva.demo` | `Janaseva@2026!` |
| Office Staff 1 | `staff1@janaseva.demo` | `Janaseva@2026!` |
| Office Staff 2 | `staff2@janaseva.demo` | `Janaseva@2026!` |
| Concerned Official A | `official.a@janaseva.demo` | `Janaseva@2026!` |
| Concerned Official B | `official.b@janaseva.demo` | `Janaseva@2026!` |
| Concerned Official C | `official.c@janaseva.demo` | `Janaseva@2026!` |
| Concerned Official D | `official.d@janaseva.demo` | `Janaseva@2026!` |

---

## 14. Testing Instructions
See [TESTING.md](docs/TESTING.md):
- **Backend (Pytest)**: `cd backend && .venv/Scripts/pytest -v`
- **Frontend (Vitest)**: `cd frontend && npm test`
- **E2E (Playwright)**: `cd frontend && npx playwright test`

---

## 15. API Documentation
Full endpoint reference in [API_DOCUMENTATION.md](docs/API_DOCUMENTATION.md) and interactive OpenAPI docs at `http://localhost:8000/docs`.

---

## 16. Screenshots
Screenshots of the running application (Login, Administrator Dashboard, Petition List, `JS-2026-000042` Petition Details, Registration with AI Suggestion, and Official Workspace) are captured during E2E verification.

---

## 17. Known Limitations & Future Enhancements
### Known Limitations (Current Prototype)
- OCR accuracy on heavily degraded handwritten scans depends on local PaddleOCR model weights and scan quality; manual verification is always required.
- Classification is trained on an 80-sample demonstration dataset and is strictly advisory.
- External SMS/email citizen notification gateways are intentionally deferred until approved departmental provider credentials are configured.

### Proposed Future Enhancements
- S3-compatible private object storage backend implementation (`S3StorageBackend`).
- Multilingual transformer-based petition classification (e.g., Tamil and regional languages).
- Asynchronous task queue (Celery / Redis) for bulk multi-page OCR batch ingestion.
- Citizen self-service status lookup portal with OTP-verified SMS updates.

---

## 18. Team Information
**TEAM YUVA**
- **Santhosh M** — Team Leader
- **Yuvathilagan K** — Member 1
- **Jennifer G** — Member 2
- **Dineshkumar K** — Member 3
- **Vinotha B** — Member 4
