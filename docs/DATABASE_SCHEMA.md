# JANASEVA AI — Database Schema

The relational schema is managed via SQLAlchemy 2 models and Alembic migrations (`backend/migrations/`).

## Entity Relationship Overview

```mermaid
erDiagram
    users ||--o{ petitions : creates
    users ||--o{ assignments : "assigned_to / assigned_by"
    users ||--o{ status_history : changes
    users ||--o{ audit_events : triggers
    users ||--o{ notifications : receives
    users ||--o{ refresh_tokens : owns
    categories ||--o{ petitions : categorizes
    petitions ||--o{ documents : attaches
    petitions ||--o{ assignments : tracks
    petitions ||--o{ status_history : logs
    petitions ||--o{ notifications : references
```

## Tables & Constraints

| Table | Key Columns | Constraints & Indexes |
|---|---|---|
| `users` | `id` (UUID PK), `name`, `email`, `password_hash`, `role`, `department`, `designation`, `active`, `created_at`, `updated_at` | `UNIQUE(email)`, index on `(role, active)` |
| `categories` | `id` (UUID PK), `name`, `description`, `pending_threshold_days`, `active`, `created_at`, `updated_at` | `UNIQUE(name)`, `CHECK(pending_threshold_days > 0)` |
| `petitions` | `id` (UUID PK), `reference_number`, `petitioner_name`, `contact_information`, `address`, `district`, `taluk`, `village`, `subject`, `description`, `category_id` (FK), `status`, `priority`, `registration_remarks`, `ai_suggested_category`, `ai_confidence`, `ai_prediction_source`, `ocr_reviewed`, `registered_at`, `resolved_at`, `created_by` (FK), `updated_at` | `UNIQUE(reference_number)`, indexes on `status`, `category_id`, `registered_at`, `district`, `priority` |
| `petition_sequences` | `year` (INT PK), `last_number` (INT) | Ensures atomic monotonic `JS-YYYY-NNNNNN` generation |
| `documents` | `id` (UUID PK), `petition_id` (FK nullable), `original_filename`, `storage_key`, `file_type`, `mime_type`, `file_size`, `checksum`, `ocr_status`, `ocr_raw_text`, `ocr_extracted_fields`, `ocr_confidence`, `ocr_engine`, `ocr_error`, `uploaded_by` (FK), `uploaded_at` | `UNIQUE(storage_key)`, indexes on `petition_id`, `checksum` |
| `assignments` | `id` (UUID PK), `petition_id` (FK), `official_id` (FK), `assigned_by` (FK), `assignment_reason`, `assigned_at`, `ended_at` | Indexes on `(petition_id, ended_at)`, `(official_id, ended_at)` |
| `status_history` | `id` (UUID PK), `petition_id` (FK), `previous_status`, `new_status`, `remarks`, `changed_by` (FK), `changed_at` | Index on `(petition_id, changed_at)` |
| `workflow_transitions` | `id` (UUID PK), `from_status`, `to_status`, `allowed_roles`, `requires_remark`, `active` | `UNIQUE(from_status, to_status)` |
| `audit_events` | `id` (UUID PK), `actor_id` (FK nullable), `action`, `entity_type`, `entity_id`, `metadata_json`, `ip_address`, `occurred_at` | Indexes on `actor_id`, `(entity_type, entity_id)`, `occurred_at` |
| `notifications` | `id` (UUID PK), `recipient_id` (FK), `title`, `message`, `notification_type`, `related_petition_id` (FK nullable), `is_read`, `read_at`, `created_at` | Index on `(recipient_id, is_read, created_at)` |
| `refresh_tokens` | `id` (UUID PK), `user_id` (FK), `token_hash`, `expires_at`, `revoked_at`, `created_at` | `UNIQUE(token_hash)`, index on `user_id` |
| `password_reset_tokens` | `id` (UUID PK), `user_id` (FK), `token_hash`, `expires_at`, `used_at`, `created_at` | `UNIQUE(token_hash)`, index on `user_id` |
| `system_settings` | `key` (VARCHAR PK), `value_json`, `description`, `updated_by` (FK nullable), `updated_at` | Primary key on `key` |

## Transaction Rules
- Petition creation locks `petition_sequences` for the registration year, inserts the petition, links uploaded documents, writes the initial `status_history` record, and writes an `audit_events` entry in one transaction.
- Reassignment closes the active `assignments` row (`ended_at = now`), inserts the new `assignments` row, updates `petitions.status` (if needed) + `status_history`, creates notifications, and logs an `audit_events` record atomically.
- Failed operations roll back completely without leaving orphaned history or partial updates.
