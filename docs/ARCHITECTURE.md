# JANASEVA AI — System Architecture

## 1. Architectural Style
JANASEVA AI is implemented as a **modular monolith** with strict separation between the React/TypeScript SPA frontend, the FastAPI REST backend, PostgreSQL persistence, controlled private document storage, and modular OCR/AI processing pipelines.

```mermaid
flowchart TD
    User["Administrator / Office Staff / Concerned Official"] --> Frontend["React 18 + TypeScript + Vite SPA"]
    Frontend -->|HTTPS / JSON + JWT| API["FastAPI REST API (/api/v1)"]
    API --> Auth["Auth & Server-Side RBAC Dependencies"]
    Auth --> Services["Domain Services (Petition, Assignment, Workflow, Dashboard, Reports, Audit, Notification)"]
    Services --> Repo["SQLAlchemy 2 Repositories & Transactions"]
    Repo --> DB[("PostgreSQL Database")]
    Services --> Storage["Private Document Storage Abstraction (Local / S3-ready)"]
    Services --> OCR["Modular OCR Pipeline (PaddleOCREngine)"]
    Services --> AI["Modular NLP Classifier (TF-IDF + Linear/Logistic Model + Rule Fallback)"]
```

## 2. Backend Layers (`backend/app/`)
- `core/`: Settings (`pydantic-settings`), database engine/session management, JWT + Argon2 (`pwdlib`) security, RBAC dependencies, structured logging, centralized exception handlers, rate limiting.
- `models/`: SQLAlchemy 2 ORM models with foreign keys, composite indexes, unique constraints, and `Uuid` primary keys.
- `schemas/`: Pydantic v2 request/response contracts with strict input validation.
- `repositories/`: Data-access helpers encapsulating queries, locking (`FOR UPDATE`), pagination, and aggregations.
- `services/`: Business logic executing atomic database transactions (e.g., registration + initial status history + document linking + audit event; reassignment closing prior assignment without resetting `registered_at`; workflow transition enforcement).
- `api/v1/`: FastAPI routers mounted under `/api/v1`.
- `ocr/`: `BaseOCREngine` abstraction, file validator (extension, MIME, magic-byte file signature, size, SHA-256 checksum), PDF rasterizer (`pymupdf`), `PaddleOCREngine`, and regex/heuristic field parser (no fabricated outputs).
- `ai/`: `BasePetitionClassifier` abstraction, text normalizer, TF-IDF + LogisticRegression/Calibrated model trained on curated demonstration dataset, confidence thresholds, and explicit `trained_model` / `uncertain` / `rule_based_fallback` / `unclassified` attribution.

## 3. Frontend Layers (`frontend/src/`)
- `app/`: Router with role-aware route guards, TanStack Query provider, Auth context with silent refresh & session expiry handling, Toast notifications.
- `components/`: Reusable enterprise UI primitives (`Button`, `Input`, `Select`, `Badge`, `Card`, `Modal`, `ConfirmDialog`, `DataTable`, `Pagination`, `Skeleton`, `EmptyState`, `ErrorState`, `AppShell`).
- `features/`: Feature-sliced modules (`auth`, `dashboard`, `registration`, `petitions`, `documents`, `assignments`, `officials`, `notifications`, `reports`, `settings`).
- `services/`: Typed Axios client with bearer token injection, 401 refresh queue, and domain API wrappers.

## 4. Key Engineering Guarantees
1. **Atomic Reference Generation**: `JS-YYYY-NNNNNN` generated inside the database transaction using a locked sequence counter + unique constraint on `petitions.reference_number`.
2. **Immutable Assignment & Status History**: Reassignments set `ended_at` on the prior assignment row and insert a new row; `registered_at` is never modified.
3. **Server-Side Pending & Overdue Computation**: `pending_days = max(0, (reference_date - registered_at.date()).days)` computed server-side using a consistent UTC/configured reference strategy; overdue applies only to non-terminal statuses exceeding category `pending_threshold_days`.
4. **Private Storage**: Uploaded documents are stored under SHA-256/UUID storage keys outside web roots and streamed only after backend RBAC authorization.
5. **Responsible AI**: OCR and classification outputs require explicit staff review (`ocr_reviewed`) and never trigger automated rejection, approval, or closure.
