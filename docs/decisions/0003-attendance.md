# ADR 0003 — Church Service Attendance decisions

- **Status:** Accepted
- **Date:** 2026-12-30
- **Stage:** Stage 3 — Church Service Attendance
- **Supersedes:** none (extends ADR 0001 and ADR 0002)

## Context

Stage 3 delivers the church attendance workflow from Blueprint section C (tables 11–14), sections 4.5 and 6.2, Weeks 8–9 / WS6, build order #4 and acceptance tests AT-013–AT-020. The Blueprint requires:

- Service sessions for Sunday, Wednesday and approved special services.
- Operational attendance registers with manual entry, batch entry and approved spreadsheet/CSV import.
- Duplicate prevention: one attendance entry per person per session.
- Visitor capture only after duplicate checking against the people register.
- An explicit workflow where a register is prepared, submitted and verified/complete before absence is reported.
- Clear separation between attendance entries and unique attendees in reports.
- Attendance history on the person profile.
- Reports filterable by date and service type, with export permission `attendance.export`.
- Attendance must never change membership status, and a missing record must never imply absence.
- QR check-in is deferred by the Blueprint.

Stage 1 had already seeded the six `attendance.*` permissions and role grants, and Stage 2 had established the people register (`persons`) and the patterns for RLS, audit triggers, server actions, and tabbed workspaces. Stage 3 builds on those without altering Stage 1/Stage 2 migrations.

## Decisions

### D1. Four tables: `service_types`, `service_sessions`, `attendance_batches`, `attendance_records`

- `service_types` is seeded with the five Blueprint-approved types: Sunday Service, Wednesday Service, Special Church Service, Special Programme and Other approved service. `system_key` identifies the seeded types. It is read-only to application sessions until Settings provides a management UI.
- `service_sessions` stores the service date, approved type, title, optional times/venue/notes and the register workflow status (`draft`, `submitted`, `complete`, `cancelled`), plus `verified_by`/`verified_at`. There is exactly one register per session.
- `attendance_batches` records each batch entry or CSV import capture so a register's entries can be traced to their source group. Names are supplied by the user or generated for the session/import file.
- `attendance_records` stores one row per person per session (`UNIQUE (service_session_id, person_id)`) with status `present`, `absent` or `excused`, entry method `manual`, `batch` or `import`, optional batch reference and notes. A composite foreign key `(batch_id, service_session_id)` guarantees a record can only point at a batch of the same session.

### D2. Register workflow and locking are enforced in PostgreSQL

The database trigger `enforce_service_session_workflow()` (not just the UI/server action) enforces transitions:

- New sessions start as `draft` only.
- `draft → submitted` requires `attendance.record` and at least one attendance entry.
- `submitted → draft` (return for correction), `submitted → complete` (verify) and `complete → submitted` (reopen) require `attendance.verify`.
- `draft`/`submitted → cancelled` requires `attendance.create_session`.
- Metadata edits are allowed only while the register is open (`draft`/`submitted`) and require `attendance.create_session`.
- A status change cannot also alter session details; `id`, `created_by` and `created_at` are immutable; verification fields are set/cleared only by the trigger (`verified_by = current_app_user_id()`, `verified_at = now()` for complete).
- Complete and cancelled registers are locked. The record trigger `enforce_attendance_record_lock()` rejects inserts/updates/deletes for sessions that are not open, and makes record identity, person, recorder, entry method, batch and creation timestamp immutable even on open registers.
- A complete register can be reopened to `submitted` by a verifier for correction; it is then excluded from verified reports until verified again. Batch verification status follows the session via trigger: pending while open, verified when complete, back to pending if reopened.

Migration 0008 allows only the server-only `service_role` to delete attendance records for trusted test-fixture/maintenance cleanup, without creating any application path around the lock. Application sessions (`authenticated`) remain subject to the lock, RLS and audit triggers.

### D3. Manual, batch and CSV import entry are atomic and duplicate-safe

- Manual add/update/remove actions are available to holders of `attendance.record` (add) and `attendance.edit` (edit/remove status and notes, remove an entry while the register is open).
- Batch entry and CSV import call `record_attendance_batch()`, a `SECURITY INVOKER` (volatile) PL/pgSQL RPC. It checks `attendance.record`, an open session, a non-blank batch name, valid status, allowed method (`batch` or `import`), and non-empty distinct person list. It inserts one pending batch and inserts records with `ON CONFLICT (service_session_id, person_id) DO NOTHING`, returning `batch_id`, `inserted_count` and `skipped_count`. If zero new entries would be inserted, it raises an exception so the whole call rolls back and no empty batch is left behind.
- Because the RPC is `SECURITY INVOKER`, the caller's RLS policies (open session, self as `recorded_by`, `attendance.record`) apply to every statement.
- **Batch entry UI** lists active people not already on the register (requiring `people.view`), supports search, select-shown and clear, and assigns the chosen status to the batch.
- **CSV import** is previewed client-side and re-matched server-side before calling the RPC. Required header: a `first_name`/`last_name` pair (or name columns) plus optional `phone`/`email`; the template is `first_name,last_name,phone,email`. Rows are matched to existing people by normalised phone (last 10 digits, handling spaces/`+234`), narrowing duplicate-phone candidates by exact name, and by exact first+last name when no phone is supplied. Import never creates new people: unmatched rows are listed for manual follow-up. Rows already on the register, duplicate people within the same file, and ambiguous matches are skipped and counted separately; skipped rows are never modified. Only matched rows are submitted in one import batch.
- All record inserts/updates/deletes and batch inserts are audited (module `attendance`).

### D4. Visitor registration runs a duplicate check first

Visitors are added from the open register by holders of both `people.create` and `attendance.record`. The visitor dialog calls the Stage 2 duplicate lookup `find_person_duplicates()` (normalised phone, email, exact name) on the server before creating anything. If candidates exist, the server action returns `code: "possible_duplicates"` with the candidates and creates nothing unless `confirmDuplicate: true` is sent. The UI shows the matches with links to existing profiles and options to go back and edit or **Create separate person anyway**. On confirmation, the person is created and a `present` attendance record is inserted; if the attendance insert fails after the person is created, the action reports a partial-failure result carrying the new `personId` so the administrator can add the person manually rather than duplicate them. Visitor capture never alters membership status.

### D5. One person per session, but status can include absent/excused

The unique `(service_session_id, person_id)` constraint guarantees an attendee cannot be added twice. The register can record `present`, `absent` or `excused` explicitly. **Absence is never inferred from a missing record**: reports show absence/excused counts only from complete, verified registers, and the UI/overview text repeatedly states that missing records do not imply absence. Adding a person to a register never marks them as a confirmed member and never writes to `persons` or `membership_records` beyond creating the person in the visitor flow.

### D6. Reporting counts verified registers only and separates entries from unique attendees

Three `SECURITY INVOKER` `STABLE` RPCs provide reporting with RLS applied:

- `get_attendance_session_summaries(date_from, date_to, service_type_id, status, limit)` supplies session lists with provisional counts (present/absent/excused/total entries/batch count) and is used for overview, session list, register switch and verified-register table.
- `get_attendance_overview(date_from, date_to, service_type_id)` returns verified sessions, pending sessions, cancelled sessions, verified entries, unique attendees, first-time attendees and returning attendees.
- `get_attendance_breakdown(date_from, date_to, service_type_id)` returns verified-only rows grouped by month (`YYYY-MM`) and by service type.

Rules:

- Only sessions with `attendance_status = 'complete'` contribute to verified counts; draft/submitted are pending and cancelled are excluded (but their counts are surfaced so users understand exclusions).
- **Verified entries** count `present` records (instances). **Unique attendees** count distinct people. A person present in two services counts as two entries and one unique attendee.
- **First-time attendees** are unique attendees in the period whose earliest `present` entry across all complete registers falls within the selected date range and service-type filter; returning attendees are the remaining unique attendees in the period. This is computed against the filtered verified set so a returning person does not become "first-time" merely because the filter excludes their earlier service.
- Reports and exports are filtered only by inclusive service-date range and service type (Blueprint section 6.2 / AT-018), with report filter validation rejecting reversed dates and malformed/unknown IDs.
- The UI labels the report section "Verified attendance summary" and explains pending/cancelled exclusions and the entries-vs-unique distinction.

### D7. Attendance history on the person profile

The person profile (`/people/[id]`) loads up to 200 attendance entries for that person (joined to service sessions and service types) only when the viewer holds `attendance.view`. The new **Attendance history** card shows service date, session title/type, attendance status, entry method, register status and recorded timestamp, with links to the register. It sits above the remaining "Ministry history" placeholder (evangelism/baptism/Foundation School are still deferred). A missing record is not displayed as absence.

### D8. Permissions, RLS and audit

The seeded Stage 1 permission keys are used unchanged:

| Role | Attendance permissions |
| --- | --- |
| Super Administrator | all six (`view`, `create_session`, `record`, `edit`, `verify`, `export`) |
| General Administration Administrator | all six |
| Module Administrator | `view`, `create_session`, `record`, `edit`, `export` (no `verify`) |
| Administrative Assistant | `view`, `record` |
| Church Leadership Viewer | `view` |
| Read-only Administrator | `view` |

- `attendance.view` gates the attendance pages, person-profile attendance history and report reads.
- `attendance.create_session` gates session creation and metadata edits; cancel also needs it.
- `attendance.record` gates manual add, visitor add (with `people.create`), batch/import RPC, submit draft and opening a register for record insertion.
- `attendance.edit` gates status/note updates and entry removal in open registers.
- `attendance.verify` gates return to draft, verify/complete and reopening complete registers.
- `attendance.export` gates both register CSV export and report CSV export; server actions re-check it.
- Every server action calls `getActionUser(...)` before validation/mutation; all pages call `requirePermission("attendance.view")`. RLS on the four tables and the workflow/lock triggers provide the database boundary. Export CSVs are generated server-side from user-scoped queries (so RLS applies) and returned to the client for download with a UTF-8 BOM; export actions are audited? (CSV export is a read-only download; access is gated but no audit row is written for exports.) No service-role client is used by attendance business operations.
- **Audit**: triggers on all four tables write to `audit_logs` with module `attendance`; audit rows are append-only for application sessions. Migration 0007's triggers are attached after the `service_types` seed so no seed audit rows exist.

### D9. Overview and dashboard integration

- `/attendance` is an overview page with verified stat cards, latest Sunday and latest Wednesday cards (most recent session of that type, verified or provisional, clearly labelled), recent sessions, quick actions and workflow rules.
- The main dashboard now lists Attendance as a live workspace, updates the stage banner to Stage 3, and (for users with `attendance.view`) shows an "Attendance at a glance" card with verified entries, unique attendees, pending count and latest Sunday/Wednesday sessions. The overview excludes pending registers and states this on the card.
- Attendance navigation already existed in the Stage 1 sidebar; `/attendance` moved from placeholder to live and the nested routes `/attendance/sessions`, `/attendance/register` and `/attendance/reports` share an `AttendanceTabs` navigation.

### D10. Verification fixtures were removed

Before release, every flow was exercised in the browser against the hosted database:

- Created Sunday and Wednesday sessions; added manual attendees, batch entries and CSV import (with matched, already-on-register, duplicate-in-file and unmatched rows previewed and skipped correctly); captured new visitors with duplicate warning and "Create separate person anyway"; edited and removed records in an open register; submitted, verified/complete, confirmed complete lock (no add/edit actions), reopened to submitted, re-verified; exported register and report CSVs; filtered reports by date and service type (including first-time vs returning and invalid filter error); viewed overview cards, dashboard glance, and person-profile attendance history.
- Temporary people, sessions, batches, records and their attendance/people audit rows were removed by operator SQL cleanup, leaving only the five seeded service types, the bootstrap administrator and earlier auth audit events. No fabricated business data remains.

### D11. Deferred items

- **QR check-in** is deferred as specified by the Blueprint; `check_in_time` is reserved and unused.
- **Service type management UI** is deferred to Settings; the five types are fixed configuration for Stage 3.
- **Large-register scalability/pagination**: session switch loads up to 300 summaries, sessions list up to 500, active people options up to 1,000; this is appropriate for initial congregation size and is a documented follow-up.
- **Export history auditing**: export actions re-check `attendance.export` and use user-scoped RLS; they do not write audit rows.
- **PDF/Excel exports, document attachments, advanced analytics** remain for the Reports/Documents stages.

## Consequences

- Attendance now has an explicit, database-enforced register lifecycle: counts are provisional until a verifier completes the register; completed registers are locked and included in verified reports; reopening is deliberate and audited.
- Duplicate attendance is impossible at the database constraint level, and CSV/batch entry can never leave an empty batch or partially-written batch.
- Reporting cannot accidentally treat a missing record as absence, and clearly separates entries from unique attendees.
- The five seeded service types are configuration-only until Settings tooling exists; changes require a migration or a future admin UI.
- Register editing is limited to open sessions; corrections after verification require `attendance.verify` to reopen first, preserving accountability.
- Browser verification and integration cleanup rely on migration 0008's `service_role` delete exception for `attendance_records`; application users still cannot delete records from complete/cancelled registers.

## Follow-ups

1. QR check-in for attendance (deferred in Blueprint; `check_in_time` reserved).
2. Service type management UI in Settings (rename/add/deactivate types, with `system_key` protection for weekly types).
3. Server-side pagination/search for active people options and session summaries as the congregation grows.
4. Optional audit logging for exports if the church requires export traceability.
5. Later ministry modules: Evangelism, Baptism, Foundation School, Programmes, Tasks, Documents, Reports, AI Assistant and Notifications.
