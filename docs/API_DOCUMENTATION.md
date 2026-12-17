# JANASEVA AI — REST API Documentation

All endpoints are mounted under `/api/v1` (except `GET /health`).
Interactive OpenAPI / Swagger UI is served automatically by FastAPI at `/docs` and `/redoc`.

## Authentication (`/api/v1/auth`)
| Method | Path | Auth | Description |
|---|---|---|---|
| `POST` | `/auth/login` | Public (rate-limited) | Authenticate with email/password; returns JWT access & refresh tokens |
| `POST` | `/auth/refresh` | Public (rate-limited) | Rotate refresh token and issue new access token |
| `POST` | `/auth/logout` | Bearer JWT | Revoke refresh token and log audit event |
| `GET` | `/auth/me` | Bearer JWT | Return authenticated user profile |
| `POST` | `/auth/forgot-password` | Public (rate-limited) | Generate short-lived reset token for administrative verification |
| `POST` | `/auth/reset-password` | Public (rate-limited) | Reset password using valid reset token |
| `POST` | `/auth/change-password` | Bearer JWT | Change password after verifying current password |

## Users & Categories (`/api/v1/users`, `/api/v1/categories`)
| Method | Path | Roles | Description |
|---|---|---|---|
| `GET` | `/users` | Administrator | List users (filterable by `role`, `active`) |
| `POST` | `/users` | Administrator | Create new staff, official, or admin account |
| `GET` | `/users/{id}` | Administrator | Retrieve user account details |
| `PATCH` | `/users/{id}` | Administrator | Update role, department, designation, or active state |
| `PATCH` | `/users/{id}/deactivate` | Administrator | Deactivate a user account |
| `GET` | `/categories` | Any authenticated | List petition categories & SLA thresholds |
| `POST` | `/categories` | Administrator | Create a new category |
| `PATCH` | `/categories/{id}` | Administrator | Update category name, description, threshold, or active flag |

## Petitions & Workflow (`/api/v1/petitions`)
| Method | Path | Roles | Description |
|---|---|---|---|
| `POST` | `/petitions` | Admin, Office Staff | Register petition, link uploaded documents, generate unique `JS-YYYY-NNNNNN` |
| `GET` | `/petitions` | Authenticated (scoped) | Search, filter, sort, and paginate petitions (Concerned Officials see assigned only) |
| `GET` | `/petitions/{id}` | Authenticated (scoped) | Retrieve complete petition detail & allowed next workflow states |
| `PATCH` | `/petitions/{id}` | Admin, Office Staff | Edit petition particulars |
| `GET` | `/petitions/{id}/history` | Authenticated (scoped) | Retrieve chronological status & remark history |
| `GET` | `/petitions/{id}/assignments` | Authenticated (scoped) | Retrieve current and historical assignments |
| `POST` | `/petitions/{id}/assign` | Administrator | Initial assignment to an active Concerned Official |
| `POST` | `/petitions/{id}/reassign` | Administrator | Transfer to a new official while preserving history & registration age |
| `PATCH` | `/petitions/{id}/status` | Authenticated (workflow-gated) | Perform validated status transition with remarks |
| `POST` | `/petitions/{id}/remarks` | Authenticated (scoped) | Record enquiry update or remark on timeline |

## Documents & AI (`/api/v1/documents`, `/api/v1/ai`)
| Method | Path | Roles | Description |
|---|---|---|---|
| `GET` | `/documents` | Admin, Office Staff | List uploaded documents and OCR status |
| `POST` | `/documents/upload` | Admin, Office Staff | Validate magic bytes, MIME, size & checksum; store privately |
| `POST` | `/documents/{id}/extract` | Admin, Office Staff | Run PaddleOCR + field extraction (returns confidence & warnings) |
| `GET` | `/documents/{id}` | Authenticated (scoped) | Retrieve document metadata and OCR extraction |
| `GET` | `/documents/{id}/download` | Authenticated (scoped) | Stream document securely (`inline=true` or attachment) |
| `POST` | `/ai/classify` | Any authenticated | Predict category with confidence & source (`trained_model`, `rule_based_fallback`, `uncertain`, `unclassified`) |
| `GET` | `/ai/health` | Any authenticated | Report classifier and OCR engine readiness |

## Dashboard, Notifications, Reports, Audit & Settings
| Method | Path | Roles | Description |
|---|---|---|---|
| `GET` | `/dashboard/summary` | Authenticated (scoped) | 8 KPI counts, avg pending days, recent items, audit activities |
| `GET` | `/dashboard/trends` | Authenticated (scoped) | Monthly registered, resolved, and pending counts |
| `GET` | `/dashboard/category-distribution` | Authenticated (scoped) | Per-category totals, pending, resolved, and overdue counts |
| `GET` | `/dashboard/official-workload` | Authenticated (scoped) | Caseload breakdown per Concerned Official |
| `GET` | `/dashboard/overdue` | Authenticated (scoped) | Open cases exceeding category pending threshold |
| `GET` | `/notifications` | Any authenticated | List user notifications & unread count |
| `PATCH` | `/notifications/{id}/read` | Any authenticated | Mark notification as read |
| `GET` | `/reports/petitions` | Admin, Office Staff | Aggregated petition report with date/category filters |
| `GET` | `/reports/workload` | Admin, Office Staff | Official workload report |
| `GET` | `/reports/processing-time` | Admin, Office Staff | Average pending & resolution durations by category |
| `GET` | `/reports/export` | Admin, Office Staff | Formula-sanitized CSV download |
| `GET` | `/audit` | Administrator | Inspect immutable audit log |
| `GET` / `PUT` | `/settings` | Administrator | Read/update office & evaluation reference settings |
| `GET` / `PATCH` | `/settings/workflow-transitions` | Administrator | Configure permitted workflow transitions |
