# JANASEVA AI — Testing Strategy & Commands

## 1. Backend Tests (Pytest)
Covers authentication, refresh token rotation, deactivation, server-side RBAC, unique reference generation, file upload signature validation, assignment/reassignment preservation, workflow transition enforcement, OCR error handling, TF-IDF classification, and the `JS-2026-000042` Day 9 demonstration scenario.

```bash
cd backend
.venv/Scripts/pytest -v   # Windows
# or: .venv/bin/pytest -v # Linux/macOS
```

## 2. Frontend Component Tests (Vitest + React Testing Library)
Covers login form validation, protected route redirects, petition registration validation, and UI feedback components.

```bash
cd frontend
npm test
```

## 3. End-to-End Tests (Playwright)
Covers the full multi-role workflow across Administrator, Office Staff, and Concerned Officials (including `JS-2026-000042` verification, live upload + OCR + AI suggestion + registration + assignment + status update + reassignment + unauthorized access check).

```bash
cd frontend
npx playwright test
```
