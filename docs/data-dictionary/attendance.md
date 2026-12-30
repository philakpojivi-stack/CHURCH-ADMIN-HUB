# Data Dictionary — Church Service Attendance (Stage 3)

Schema: `public`. Applied migrations covered here:

| Order | File | Summary |
| --- | --- | --- |
| 0007 | `20261230000007_church_attendance.sql` | `service_types` (5 seeded), `service_sessions`, `attendance_batches`, `attendance_records`, workflow/lock triggers, batch RPC, attendance reporting RPCs, audit triggers and RLS |
| 0008 | `20261230000008_attendance_service_role_cleanup.sql` | Allows the server-only `service_role` to delete attendance records during trusted maintenance/test cleanup without weakening the register lock for application sessions |

The Stage 1 and Stage 2 tables and functions are documented in [`foundation.md`](foundation.md) and [`people-administration.md`](people-administration.md).

## Data-state guarantees

- Five approved **service types** are seeded (configuration data, read-only to application sessions): Sunday Service, Wednesday Service, Special Church Service, Special Programme and Other approved service.
- No service sessions, attendance batches or attendance records are seeded. The database was verified empty of business records after browser verification; the temporary sessions, people, batches, records and their attendance/people audit rows were removed.
- Attendance never modifies `persons` or `membership_records`. It never marks anyone as a confirmed member.
- Unique `(service_session_id, person_id)` on `attendance_records` guarantees one entry per person per session.
- A missing attendance record is **not** absence. Absence and excused figures are reported only for complete, verified registers.

## Conventions

- Primary keys: `uuid` default `gen_random_uuid()`.
- Timestamps: `timestamptz` default `now()`; displayed in `Africa/Lagos` (WAT, UTC+1). Service dates and report filters are `date` values in the church calendar.
- `updated_at`: maintained by `set_updated_at()` triggers on `service_types`, `service_sessions` and `attendance_records`.
- Actor columns (`created_by`, `submitted_by`, `recorded_by`, `verified_by`) default to `current_app_user_id()` and reference `users(id) ON DELETE SET NULL`.
- RLS is enabled on all four tables. Table privileges are revoked from `anon`; every policy requires an active user holding the relevant `attendance.*` permission.
- Audit: every table has an `AFTER INSERT/UPDATE/DELETE` trigger using `audit_trigger_function('attendance')` (module `attendance`).

---

## 1. `service_types`

Approved configuration list of church service types. Read-only to application sessions until a Settings UI is delivered.

| Column | Type | Null | Default | Constraints / Notes |
| --- | --- | --- | --- | --- |
| `id` | `uuid` | no | `gen_random_uuid()` | Primary key |
| `name` | `text` | no | — | Unique; non-blank |
| `system_key` | `text` | yes | — | Unique when set; identifies the seeded types |
| `description` | `text` | yes | — | Human description |
| `is_active` | `boolean` | no | `true` | Inactive types remain valid for historical sessions |
| `created_at` | `timestamptz` | no | `now()` | |
| `updated_at` | `timestamptz` | no | `now()` | Maintained by `service_types_set_updated_at` |

### Seed rows

| Name | `system_key` |
| --- | --- |
| Sunday Service | `sunday_service` |
| Wednesday Service | `wednesday_service` |
| Special Church Service | `special_church_service` |
| Special Programme | `special_programme` |
| Other approved service | `other_approved_service` |

Audit trigger: `audit_service_types_changes` (module `attendance`).

Access (RLS): SELECT `attendance.view`; INSERT/UPDATE/DELETE are revoked from `authenticated` and have no policy.

---

## 2. `service_sessions`

One service gathering and its single attendance register. Status controls editability and reporting.

| Column | Type | Null | Default | Constraints / Notes |
| --- | --- | --- | --- | --- |
| `id` | `uuid` | no | `gen_random_uuid()` | Primary key |
| `service_type_id` | `uuid` | no | — | FK → `service_types(id)` ON DELETE RESTRICT |
| `service_date` | `date` | no | `current_date` | `>= 1900-01-01` |
| `service_title` | `text` | no | — | Non-blank, app requires 2–160 characters |
| `start_time` | `time` | yes | — | Optional; if both times set, `end_time > start_time` |
| `end_time` | `time` | yes | — | Optional |
| `venue` | `text` | yes | — | Optional, max 200 in app |
| `notes` | `text` | yes | — | Optional, max 2000 in app |
| `attendance_status` | `text` | no | `'draft'` | `draft`, `submitted`, `complete`, `cancelled` |
| `created_by` | `uuid` | yes | `current_app_user_id()` | FK → `users(id)` ON DELETE SET NULL |
| `verified_by` | `uuid` | yes | — | FK → `users(id)` ON DELETE SET NULL; set only by the workflow trigger |
| `verified_at` | `timestamptz` | yes | — | Set only by the workflow trigger |
| `created_at` | `timestamptz` | no | `now()` | |
| `updated_at` | `timestamptz` | no | `now()` | Maintained by `service_sessions_set_updated_at` |

Constraints: `service_sessions_title_not_blank`, `service_sessions_status_check`, `service_sessions_time_check`, `service_sessions_date_reasonable`, `service_sessions_verified_fields_check` (complete requires `verified_by` and `verified_at`; any other status requires both null).

Indexes: `service_date desc`, `service_type_id`, `attendance_status`, `created_by`.

### Workflow and lock rules

Trigger `service_sessions_enforce_workflow` (BEFORE INSERT/UPDATE, `enforce_service_session_workflow()`, `SECURITY DEFINER`, fixed empty `search_path`) enforces:

| Transition | Permission | Additional rule |
| --- | --- | --- |
| New session → `draft` | `attendance.create_session` (RLS insert policy) | New rows must be `draft` with null verification fields |
| `draft` → `submitted` | `attendance.record` | At least one attendance record must exist |
| `submitted` → `draft` (return for correction) | `attendance.verify` | |
| `submitted` → `complete` (verify) | `attendance.verify` | Sets `verified_by = current_app_user_id()`, `verified_at = now()` |
| `complete` → `submitted` (reopen) | `attendance.verify` | Clears verification fields |
| `draft`/`submitted` → `cancelled` | `attendance.create_session` | Complete registers cannot be cancelled |
| Metadata edit (no status change) | `attendance.create_session` | Allowed only while `draft` or `submitted`; complete/cancelled registers are locked |
| Any other status change | blocked | — |

Status changes cannot also edit session details in the same statement. Identity and creation columns (`id`, `created_by`, `created_at`) are immutable; verification fields can only change through the trigger. `service_sessions_update_attendance` RLS allows rows to reach the trigger for holders of `attendance.create_session`, `attendance.record` or `attendance.verify`; the trigger then applies the specific permission check.

Trigger `service_sessions_sync_batch_verification` (AFTER UPDATE OF `attendance_status`) sets all batches for the session to `verified` when the session becomes `complete`, and resets them to `pending` when a complete register is reopened or otherwise leaves `complete`.

Audit trigger: `audit_service_sessions_changes` (module `attendance`).

Access (RLS): SELECT `attendance.view`; INSERT `attendance.create_session` with `created_by = current_app_user_id()`, `attendance_status = 'draft'`, null verification fields; UPDATE reachable for `attendance.create_session` / `attendance.record` / `attendance.verify` and refined by the workflow trigger; DELETE is revoked from `authenticated` and has no policy. Sessions are retained permanently.

---

## 3. `attendance_batches`

Groups records captured through **Batch entry** or **Spreadsheet import**. The register's All-time list shows each batch and its status.

| Column | Type | Null | Default | Constraints / Notes |
| --- | --- | --- | --- | --- |
| `id` | `uuid` | no | `gen_random_uuid()` | Primary key |
| `service_session_id` | `uuid` | no | — | FK → `service_sessions(id)` ON DELETE RESTRICT |
| `batch_name` | `text` | no | — | Non-blank |
| `submitted_by` | `uuid` | yes | `current_app_user_id()` | FK → `users(id)` ON DELETE SET NULL |
| `submitted_at` | `timestamptz` | no | `now()` | |
| `verification_status` | `text` | no | `'pending'` | `pending`, `verified`; changed only by the session verification trigger |

Constraint: `attendance_batches_id_session_unique (id, service_session_id)` (target of the composite FK from attendance records); `attendance_batches_name_not_blank`; `attendance_batches_status_check`.

Indexes: `service_session_id`, `submitted_by`.

Audit trigger: `audit_attendance_batches_changes` (module `attendance`).

Access (RLS): SELECT `attendance.view`; INSERT `attendance.record` with `submitted_by = current_app_user_id()`, `verification_status = 'pending'` and a session currently `draft` or `submitted`; UPDATE/DELETE are revoked from `authenticated`.

Batches are created only through `record_attendance_batch()` (SECURITY INVOKER), so batch and records are written atomically in one transaction.

---

## 4. `attendance_records`

One person's entry on one session register.

| Column | Type | Null | Default | Constraints / Notes |
| --- | --- | --- | --- | --- |
| `id` | `uuid` | no | `gen_random_uuid()` | Primary key |
| `service_session_id` | `uuid` | no | — | FK → `service_sessions(id)` ON DELETE RESTRICT |
| `person_id` | `uuid` | no | — | FK → `persons(id)` ON DELETE RESTRICT |
| `attendance_status` | `text` | no | `'present'` | `present`, `absent`, `excused` |
| `check_in_time` | `timestamptz` | yes | — | Reserved for future QR check-in; not edited by current UI |
| `entry_method` | `text` | no | `'manual'` | `manual`, `batch`, `import` |
| `batch_id` | `uuid` | yes | — | NULL for manual entries; required for `batch`/`import` |
| `recorded_by` | `uuid` | yes | `current_app_user_id()` | FK → `users(id)` ON DELETE SET NULL |
| `notes` | `text` | yes | — | Optional, max 500 in app |
| `created_at` | `timestamptz` | no | `now()` | |
| `updated_at` | `timestamptz` | no | `now()` | Maintained by `attendance_records_set_updated_at` |

Constraints:

- `attendance_records_status_check` — allowed status list.
- `attendance_records_method_check` — allowed entry methods.
- `attendance_records_batch_check` — manual entries have `batch_id IS NULL`; batch/import entries require `batch_id IS NOT NULL`.
- `attendance_records_unique (service_session_id, person_id)` — one entry per person per session.
- `attendance_records_batch_fkey (batch_id, service_session_id)` → `attendance_batches (id, service_session_id)` ON DELETE RESTRICT — a record can only reference a batch of the same session.

Indexes: `person_id`, `batch_id`, `(service_session_id, attendance_status)`, `recorded_by`.

Trigger `attendance_records_enforce_lock` (BEFORE INSERT/UPDATE/DELETE, `enforce_attendance_record_lock()`, `SECURITY DEFINER`, fixed empty `search_path`):

- Rejects inserts, updates and deletes while the parent session is `complete` or `cancelled` (register locked).
- On update, rejects changes to `service_session_id`, `person_id`, `recorded_by`, `entry_method`, `batch_id` or `created_at` (identity, recorder and entry method are immutable). `attendance_status`, `notes` and `updated_at` may be edited while the register is open.
- Migration 0008 permits `DELETE` only for `service_role` (trusted server maintenance/cleanup); application sessions remain locked. Application deletes are additionally subject to the RLS delete policy and audit trigger.

Audit trigger: `audit_attendance_records_changes` (module `attendance`).

Access (RLS):

| Operation | Policy requirement |
| --- | --- |
| SELECT | `attendance.view` |
| INSERT | `attendance.record`, `recorded_by = current_app_user_id()`, parent session `draft`/`submitted` |
| UPDATE | `attendance.edit`, parent session `draft`/`submitted` (plus immutable-column and lock trigger) |
| DELETE | `attendance.edit`, parent session `draft`/`submitted` (plus lock trigger) |

---

# Functions and RPCs (Stage 3)

| Object | Kind | Notes |
| --- | --- | --- |
| `record_attendance_batch(p_service_session_id uuid, p_person_ids uuid[], p_attendance_status text, p_batch_name text, p_entry_method text)` | PL/pgSQL function, VOLATILE, SECURITY INVOKER, empty `search_path` | Requires `attendance.record`; validates status (`present`/`absent`/`excused`), method (`batch`/`import`), non-blank batch name, open (`draft`/`submitted`) session and non-empty distinct person list. Inserts one pending batch and inserts new records (`ON CONFLICT (service_session_id, person_id) DO NOTHING`). Returns `(batch_id, inserted_count, skipped_count)`. If no new record was inserted, raises an exception so the whole call rolls back and no empty batch remains. RLS policies apply because it is SECURITY INVOKER. Execute granted to `authenticated`. |
| `get_attendance_session_summaries(p_date_from date, p_date_to date, p_service_type_id uuid, p_status text, p_limit integer)` | SQL function, STABLE, SECURITY INVOKER | Returns session header fields plus `present_count`, `absent_count`, `excused_count`, `total_count`, `batch_count`. Ordered by `service_date desc, start_time desc nulls last, created_at desc`; `p_limit` optional. Counts are provisional for draft/submitted sessions; absence figures are only meaningful/reported as final when the session is `complete`. RLS on the underlying tables applies. Execute granted to `authenticated`. |
| `get_attendance_overview(p_date_from date, p_date_to date, p_service_type_id uuid)` | SQL function, STABLE, SECURITY INVOKER | Returns one row: `verified_sessions`, `pending_sessions`, `cancelled_sessions`, `verified_entries`, `unique_attendees`, `first_time_attendees`, `returning_attendees`. Only `complete` sessions contribute to verified entries/unique/first-time/returning figures. `verified_entries` counts `present` records (instances) in complete sessions in the filtered period; `unique_attendees` counts distinct people present in those sessions. `first_time_attendees` are filtered-period unique attendees whose earliest `present` record in any complete register falls inside the filtered period; `returning_attendees` are the remainder. Filtering is by `service_date` range and optional `service_type_id`. Execute granted to `authenticated`. |
| `get_attendance_breakdown(p_date_from date, p_date_to date, p_service_type_id uuid)` | SQL function, STABLE, SECURITY INVOKER | Returns verified-only breakdown rows with `breakdown_type` (`month` or `service_type`), `breakdown_key`, `breakdown_label`, `session_count`, `attendance_entries`, `unique_attendees`. Month key is `YYYY-MM` from `service_date`. Covers only `complete` sessions in the filtered period. Execute granted to `authenticated`. |
| `enforce_service_session_workflow()` | trigger function (`SECURITY DEFINER`) | Implements the status/metadata rules in section 2; execute revoked from `PUBLIC`, `anon`, `authenticated`. |
| `sync_attendance_batches_verification()` | trigger function (`SECURITY DEFINER`) | Syncs batch `verification_status` with session completeness; execute revoked from application roles. |
| `enforce_attendance_record_lock()` | trigger function (`SECURITY DEFINER`) | Implements the register lock and immutable record columns; execute revoked from application roles. |
| `audit_trigger_function()` | shared trigger function | Attached as `audit_service_types_changes`, `audit_service_sessions_changes`, `audit_attendance_batches_changes`, `audit_attendance_records_changes` (module `attendance`). |

All Stage 3 functions use `set search_path = ''` with schema-qualified identifiers.

## RLS summary (Stage 3 tables)

| Table | `anon` | SELECT (`authenticated`) | INSERT (`authenticated`) | UPDATE (`authenticated`) | DELETE (`authenticated`) |
| --- | --- | --- | --- | --- | --- |
| `service_types` | no access | `attendance.view` | revoked | revoked | revoked |
| `service_sessions` | no access | `attendance.view` | `attendance.create_session` + self as `created_by` + `draft` + null verification fields | `attendance.create_session` or `attendance.record` or `attendance.verify`; refined by workflow trigger | revoked |
| `attendance_batches` | no access | `attendance.view` | `attendance.record` + self as `submitted_by` + `pending` + open session | revoked | revoked |
| `attendance_records` | no access | `attendance.view` | `attendance.record` + self as `recorded_by` + open session | `attendance.edit` + open session + immutable columns | `attendance.edit` + open session (locked on complete/cancelled) |

All policies target `authenticated`; helpers (`current_app_user_id()`, `current_user_has_permission()`) return null/false for suspended or unprovisioned users.

## Application-level reporting definitions

- **Attendance entries** count `present` attendance records (instances) across complete, verified sessions.
- **Unique attendees** count distinct people with at least one `present` record in those sessions. One person attending two services counts as two entries but one unique attendee.
- **First-time attendee (in a period)** is a unique attendee whose earliest `present` entry across *all* complete, verified registers falls within the selected date range and service-type filter. **Returning attendees** are the remaining unique attendees in the period.
- Pending (`draft`/`submitted`) and cancelled sessions are excluded from verified counts; the overview reports how many pending/cancelled sessions fell within the period.
- Reports and exports are filtered only by date range (`from`/`to`, inclusive) and approved service type, using the church calendar date (`service_date`).
- CSV exports require `attendance.export`; CSV files are generated server-side and returned to the browser for download. Register export includes all entries for the session with a header row indicating session status; report export includes summary metadata and verified session rows.

## Deferred

- **QR check-in**: `check_in_time` exists for future use, but no check-in endpoint/UI is implemented. The Blueprint defers QR check-in.
- **Service type management UI**: service types are seeded/configuration-only in Stage 3; editing names/active state belongs to Settings.
- **Large-register scalability**: register and session pages load active people up to 1,000 and summaries up to 500; pagination/server search will be revisited as data volumes grow.
