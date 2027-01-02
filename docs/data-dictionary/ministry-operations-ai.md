# Data Dictionary — Stages 4–7 (Ministry, Foundation School, Operations, AI & Settings)

This document summarises the tables, settings keys, helper functions and retention rules added by migrations:

- `20261230000009_evangelism_and_baptism.sql`
- `20261230000010_foundation_school.sql`
- `20261230000011_operations_and_reporting.sql`
- `20261230000012_ai_assistant.sql`
- `20261230000013_settings_and_hardening.sql`
- `20261230000014_workspace_defaults.sql`
- `20270109000025_evangelism_new_people.sql` (Evangelism New People, Call/Text and push to Cell Ministry; see Stage 4 below)

All tables have `uuid` primary keys (`gen_random_uuid()`), `timestamptz` audit timestamps where applicable, Row Level Security enabled, `anon` access revoked, and appropriate `authenticated` grants limited by permission-checked policies. The migration SQL remains the source of truth for column constraints and policy predicates.

## Stage 4 — Evangelism & Baptism (0009)

| Table | Purpose | Key relationships / rules |
| --- | --- | --- |
| `evangelism_activities` | Outreach activities and events | Links to programmes/outreach metadata; audited |
| `evangelism_contacts` | New people met through evangelism outreach | Own `full_name` (required), `phone`, `email`; nullable `person_id → persons.id` linked when pushed to Cell Ministry; contact method, response, interest level, status; push metadata (`pushed_to_cell_at`, `pushed_to_cell_by`, `pushed_cell_id`); legacy assigned follow-up/next follow-up columns retained |
| `follow_up_assignments` | Member follow-up work assigned to administrators | Links a church member (`person_id → persons.id`, normally a Cell Ministry member) + assignee; status (`assigned`, `in_progress`, `completed`, `cancelled`); due dates drive overdue views and dashboard counts |
| `follow_up_records` | Member follow-up outcomes | Append-style history linked to assignments/people |
| `cell_members.evangelism_contact_id` | Source outreach contact for a pushed member | Unique partial index; `push_evangelism_contact_to_cell(p_contact_id, p_cell_id)` requires `evangelism.manage`, `cells.register_members` and manageable cell, reuses/creates the central person, adds the cell member and updates the contact; deleting the member clears the contact push markers |
| `baptism_candidates` | People being prepared for baptism | `person_id → persons.id`; status and notes; no spiritual eligibility inference |
| `baptism_sessions` | Scheduled baptism services | Session date, location, status |
| `baptism_registrations` | Candidate registration for a session | Unique candidate/session registration; attendance/completion tracking |
| `baptism_records` | Completed baptism records | Completion status and verification; retained for audit |

RLS uses `evangelism.*` and `baptism.*` permission keys. Records are retained; physical deletes are not offered to application roles except where required for safe correction paths defined in the migration. Verification/completion actions are separately permission-gated.

## Stage 5 — Loveworld Foundation School (0010)

| Table | Purpose | Key relationships / rules |
| --- | --- | --- |
| `foundation_school_classes` | Class cohorts | Class name/level, facilitator (`users.id`), start/end dates, status (`planned`, `active`, `completed`, `cancelled`) |
| `foundation_school_students` | Student enrolments | `person_id → persons.id`, `class_id → foundation_school_classes.id`; database-generated enrolment number (`FS-YYYY-####`); unique person per class; student status + completion status |
| `foundation_school_lessons` | Lessons delivered to a class | Class, lesson title/date, facilitator, status, notes |
| `foundation_school_attendance` | Attendance per student per lesson | Unique student/lesson pair; status (`present`, `absent`, `excused`) |
| `foundation_school_assessments` | Assessment results | Student, class, assessment name/date, score, remarks |
| `foundation_school_completions` | Completion records awaiting verification | Verification status (`pending`, `verified`, `rejected`), approver, approval timestamp, remarks |
| `foundation_school_graduates` | Graduate records | Graduation date/status and certificate reference; linked to student/class |

RLS uses `foundation_school.*` keys. Completion verification and graduation are permission-gated and audited. Student/class forms prefill defaults from `foundation_school_settings`; existing records are unchanged when defaults change.

## Stage 6 — Operations & Reporting (0011)

| Table | Purpose | Key relationships / rules |
| --- | --- | --- |
| `programmes` | Church programmes / events | Title, dates, venue, status, owner; audited |
| `programme_assignments` | Staff assignments to programmes | Programme + user + role/responsibility |
| `tasks` | Administrative tasks and action points | Title, module, linked record, assignee, priority, due date, status; task assignment trigger creates in-app notifications (respects `notification_settings`) |
| `task_comments` | Task progress notes | Linked to task; retained |
| `documents` | Document repository metadata | Private Storage object path, category, title, description, archive status; never publicly readable |
| `document_versions` | Version history for documents | Linked document, version number, storage path, uploader, change note |
| `notifications` | In-app notifications | `user_id → users.id`, type, related module/record, read timestamp; users can read/mark their own |
| `saved_reports` | Saved report definitions/results | Module, filters, title, content; generated with `reports.generate` and exported with `reports.export` |

The private Storage bucket `admin-documents` has `public = false`; downloads use short-lived signed URLs (120 seconds) issued only after the server checks `documents.download`.

## Stage 6 — AI Assistant (0012)

| Table | Purpose | Rules |
| --- | --- | --- |
| `ai_conversations` | User-scoped AI chat threads | Owned/readable according to `ai.use`; retained |
| `ai_messages` | User and assistant messages | Stores sources, recommendations, limitations, feedback (`helpful` / `not_helpful`) |
| `ai_generated_reports` | Draft reports generated from AI conversations | Always inserted as `draft`; trigger `enforce_ai_report_approval()` forces `approved_by`/`approved_at` null on insert and requires `reports.generate` to approve/reject; audited (module `ai`) |

`runPermissionAwareAiQuery()` only runs allow-listed user-scoped queries/RPCs after permission classification. Optional OpenAI synthesis is used only when `OPENAI_API_KEY` is configured and `ai_settings.synthesisEnabled` is true; otherwise deterministic verified summaries are returned. Only aggregated non-PII facts are sent to the provider.

## Stage 7 — Settings (0013 / 0014)

### `system_settings` keys managed by the Settings workspace

| `setting_key` | JSON shape | Enforcement |
| --- | --- | --- |
| `church_information` | `{ churchName, addressLine1, addressLine2, city, state, country, phone, email, website }` | Saved via Settings; validated by Zod |
| `attendance_settings` | `{ defaultServiceTypeId, defaultStartTime, defaultEndTime, defaultVenue }` | Prefills new service sessions via `get_workspace_defaults()` |
| `foundation_school_settings` | `{ defaultClassLevel, defaultStudentStatus }` | Prefills new classes/students via `get_workspace_defaults()` |
| `notification_settings` | `{ taskAssignmentEnabled }` | Read by `notify_on_task_assignment()` trigger |
| `ai_settings` | `{ synthesisEnabled, recommendationsEnabled }` | Read by `get_ai_runtime_settings()` / AI orchestrator |

`system_settings` RLS:

- SELECT requires `settings.view`.
- INSERT/UPDATE require `settings.manage` and `updated_by = current_app_user_id()`.
- DELETE is revoked from `authenticated` (no application deletes).
- Audit trigger module: `settings`.

### `service_types` management (0013)

| Column | Notes |
| --- | --- |
| `name` | Required, case-insensitive unique (`service_types_name_lower_unique`) |
| `system_key` | Seeded platform key; protected by `protect_service_type_key()` trigger (cannot be set on insert or changed on update) |
| `description` | Optional |
| `is_active` | Inactive types stay on existing sessions/reports but cannot be chosen for new sessions |
| `created_at`, `updated_at` | Standard timestamps |

Policies: SELECT for `attendance.view` or `settings.view`; INSERT/UPDATE for `settings.manage`; DELETE for `settings.manage` only when `system_key IS NULL` (and blocked by FK if referenced by sessions).

### Helper functions added in Stages 7

| Function | Type | Purpose / access |
| --- | --- | --- |
| `protect_service_type_key()` | trigger, `SECURITY DEFINER` | Blocks application sessions setting/changing `system_key`; execute revoked from application roles |
| `notify_on_task_assignment()` | trigger (replaced), `SECURITY DEFINER` | Creates task notifications only when `notification_settings.task_assignment_enabled` is not false; execute revoked from application roles |
| `get_ai_runtime_settings()` | `SECURITY DEFINER`, STABLE | Returns the `ai_settings` JSON object only when caller holds `ai.use`; execute granted to `authenticated`/`service_role` |
| `get_workspace_defaults()` | `SECURITY DEFINER`, STABLE | Returns `{ attendance, foundation_school }` defaults for active application users; execute granted to `authenticated`/`service_role` |

All functions use `set search_path = ''` and schema-qualified identifiers.

## Retention summary

- Audit logs: append-only; no application INSERT/UPDATE/DELETE grants.
- People: archived, never deleted; membership/consent history retained.
- Attendance: complete registers locked; reopen is permission-gated and audited; unique person/session record; missing record never implies absence.
- Baptism, Foundation School, programme, task and AI records: retained; no broad application delete grants.
- Documents: private bucket with version history; archived rather than hard-deleted through the UI.
- No automated purge jobs. Approved retention schedules must be implemented via reviewed migrations or controlled service-role procedures with audit evidence.
