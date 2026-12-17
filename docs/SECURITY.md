# JANASEVA AI — Security & Privacy Architecture

## Implemented Safeguards
1. **Password Hashing**: Passwords are hashed using Argon2 via `pwdlib[argon2]`; plaintext passwords are never logged or stored.
2. **JWT Access + Rotating Refresh Tokens**: Short-lived JWT access tokens (`HS256`, 30m default) paired with SHA-256 hashed opaque refresh tokens stored in `refresh_tokens` with rotation on refresh and server-side revocation on logout.
3. **Server-Side RBAC**: FastAPI dependencies (`get_current_user`, `require_roles`) and petition-level ownership checks (`assert_petition_access`) enforce permissions on every API call. Concerned Officials cannot view or modify petitions assigned to other officials.
4. **Secure File Upload & Private Storage**:
   - Uploads restricted to `.pdf`, `.jpg`, `.jpeg`, `.png` and `<= 10 MB`.
   - Verified via magic-byte signatures (`%PDF-`, PNG header, JPEG SOI) and Pillow image verification.
   - Stored under non-guessable UUID/sharded storage keys outside public web roots; retrieved only via authenticated `GET /api/v1/documents/{id}/download` with `X-Content-Type-Options: nosniff`.
5. **SQL Injection & CSV Formula Injection Protection**: All database queries use SQLAlchemy 2 parameterized statements; CSV exports neutralize leading `=`, `+`, `-`, `@` characters.
6. **Rate Limiting & Error Sanitization**: Sensitive endpoints (`/auth/login`, `/auth/refresh`, `/auth/forgot-password`) are rate-limited via `slowapi`. Unhandled exceptions return sanitized JSON without stack traces.
7. **Audit Logging**: Login attempts, user changes, registrations, document uploads, OCR runs, assignments, reassignments, status updates, and configuration edits are recorded in `audit_events` with sensitive keys redacted.

## Prototype Disclaimer
This prototype is built for demonstration and evaluation using fictional citizen data and sample documents. Before any real government production deployment, the system requires departmental security assessment, penetration testing, privacy impact review, statutory retention policies, HTTPS/TLS termination, and external secret management.
