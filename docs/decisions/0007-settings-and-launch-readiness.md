# ADR 0007 — System Settings and Launch Readiness

- **Status:** Accepted
- **Date:** 2026-12-30
- **Stage:** Stage 7 — System Settings, Hardening, UAT & Launch Preparation
- **Supersedes:** none (extends ADR 0001–0006)

## Context

Stages 1–6 delivered the platform foundation, people and administration, attendance, evangelism and baptism, Foundation School, operations/reporting and the permission-aware AI assistant. The remaining implementation phase in the blueprint is System Settings, hardening, UAT and production launch preparation.

`system_settings` existed since migration 0003 but only Super Administrators with `system.configure` could write it, the `/settings` route was a guarded placeholder, and `service_types` was read-only to authenticated sessions.

## Decisions

### D1. Settings writes use `settings.manage`

Migration `20261230000013_settings_and_hardening.sql` replaces the old `system.configure` write policies on `system_settings` with policies requiring `settings.manage` and also requiring `updated_by = current_app_user_id()`. Application sessions still cannot delete settings rows. Every insert/update continues to be captured by the existing `audit_logs` trigger (module `settings`).

`settings.view` continues to grant read access to `system_settings` for the Settings workspace.

### D2. Service types are manageable with protected platform keys

- Seeded service types keep their non-null `system_key` and cannot be deleted by application sessions (`service_types_delete_settings_manage` requires `system_key is null`).
- A `BEFORE INSERT OR UPDATE` trigger (`protect_service_type_key`) rejects setting a `system_key` on insert or changing it on update for application sessions.
- `settings.view` adds a select policy; `settings.manage` can create, rename, describe, activate/deactivate and delete unused custom service types.
- A case-insensitive unique index on `lower(name)` prevents duplicate names that differ only by casing.
- Custom service types referenced by existing sessions are protected by the existing `on delete restrict` foreign key; the UI tells administrators to deactivate them instead.

### D3. Operational settings are stored as allow-listed JSON keys

The Settings workspace manages five keys:

| Key | Shape | Used by |
| --- | --- | --- |
| `church_information` | `churchName`, address lines, city, state, country, phone, email, website | Settings overview / church profile |
| `attendance_settings` | `defaultServiceTypeId`, `defaultStartTime`, `defaultEndTime`, `defaultVenue` | New service session form prefill |
| `foundation_school_settings` | `defaultClassLevel`, `defaultStudentStatus` | New class and student forms prefill |
| `notification_settings` | `taskAssignmentEnabled` | Task assignment notification trigger |
| `ai_settings` | `synthesisEnabled`, `recommendationsEnabled` | AI assistant synthesis and recommendation output |

All values are validated with Zod before saving and parsed defensively when read, so malformed or missing values fall back to safe defaults.

Defaults only prefill new forms; existing sessions, classes, students, notifications and AI messages are never rewritten.

### D4. Workspace defaults are exposed through a narrow RPC

Because `system_settings` SELECT requires `settings.view` (not held by every operational role), migration `20261230000014_workspace_defaults.sql` adds `get_workspace_defaults()`, a `SECURITY DEFINER` function with an empty `search_path` that returns only the attendance and Foundation School default objects to active application users. Both keys are non-sensitive form defaults. Execution is granted only to `authenticated` and `service_role`.

AI runtime settings are read through the permission-scoped `get_ai_runtime_settings()` RPC added in 0013, which only returns data when the caller holds `ai.use`.

### D5. Notification toggle is enforced in the database

The `notify_on_task_assignment()` trigger (originally migration 0011) was replaced in 0013 to respect `notification_settings.task_assignment_enabled`. When the setting row is absent, malformed or true, notifications behave as before. When disabled, new task assignments do not create in-app notifications; existing notifications are retained.

### D6. AI settings gate optional synthesis and recommendations

`runPermissionAwareAiQuery()` reads `get_ai_runtime_settings()` before producing output:

- `synthesisEnabled = false` skips the optional OpenAI call even when `OPENAI_API_KEY` is configured and returns the deterministic verified summary. The limitations note explains that external synthesis is disabled.
- `recommendationsEnabled = false` returns an empty recommendations list while leaving verified facts, sources and limitations intact.
- Permission classification and module queries are unchanged; AI settings never broaden access or alter record counts.

### D7. Data retention remains deliberate and manual

The Settings UI documents the retention posture rather than offering destructive bulk deletion:

- Audit logs are append-only for application users.
- People are archived, not deleted; membership and consent history are retained.
- Attendance registers lock on completion and reopening is permission-gated and audited.
- Baptism, Foundation School, programme, task, document and AI records have no application delete grants (where deletion is exposed it is limited to safe cleanup cases already defined by each migration).
- Documents live in the private `admin-documents` Storage bucket with version history and signed URL downloads gated by `documents.download`.
- No automated purge job is implemented. Any future retention schedule must be applied through a reviewed migration or controlled service-role procedure with an explicit audit trail.

## Consequences

- Settings changes apply immediately where the database trigger or runtime reader consumes them (notifications, AI, form prefill). An administrator can disable task notifications or external AI synthesis without redeploying.
- `settings.manage` is now the single authority for system settings; only Super Administrator holds it by default. Role assignments can be adjusted later without schema changes.
- Service type renaming affects labels on new and existing sessions (sessions reference the type row, not a copied name); session titles for past services remain stored on the session itself.
- Launch readiness is documented in `docs/operations/uat-and-launch-checklist.md` and `docs/operations/security-and-backup.md`; UAT sign-off, real SMTP, production deployment and legal/retention approval remain operational tasks for the church and deployment owner.

## Deferred / not included

- QR check-in for attendance (explicitly deferred by blueprint).
- Large-register pagination optimisation and background report exports.
- Scheduled/automated data-retention jobs.
- Real SMTP provider configuration, production Vercel deployment and UAT sign-off (operational tasks outside the codebase).
- Fine-grained role management UI for editing permission matrices (seeded defaults remain migration-managed).
