# ADR 0002 — People, Membership and General Administration decisions

- **Status:** Accepted
- **Date:** 2026-12-30
- **Stage:** Stage 2 — Core Administration (People & Membership and General Administration)
- **Supersedes:** none (extends ADR 0001)

## Context

Stage 2 turns the two operational areas needed first into live workspaces:

- **People & Membership** — one central identity record per person, configurable categories, membership status history, and consent records.
- **General Administration** — administrative records, meetings with minutes and attendees, and correspondence tracking for the General Administration Office.

The Stage 1 foundation already provides authentication, permission keys (`people.*`, `membership.*`, `administration.*`), RLS helpers, audit triggers, the design system and guarded routes. Stage 2 builds only on those mechanisms and keeps the remaining modules as guarded placeholders. As in Stage 1, no fabricated records are left in the database.

## Decisions

### D1. One people register with seeded and custom categories

`persons` stores the single identity record per person. `person_categories` is seeded with the eight categories named in the Blueprint (first-time attendee, returning visitor, evangelism contact, interested person, confirmed member, Foundation School student, baptism candidate, Foundation School graduate). Each seeded category carries a `system_key` that identifies platform-managed categories even if a church renames one of them.

- `system_key` cannot be set by application inserts or changed afterwards (trigger `protect_person_category_system_key`).
- Custom categories can be created, renamed and deleted by holders of `people.manage_categories`; seeded categories can be renamed but not deleted.
- A category that is already assigned cannot be deleted (foreign key `ON DELETE RESTRICT`).
- Category assignments are date-stamped (`effective_date`) and removal is recorded in `audit_logs`. Re-assigning a previously removed category is allowed.

### D2. `Confirmed member` is driven by membership status, not manual assignment

Membership status is recorded in `membership_records` and the **“Confirmed member” category is platform-managed**:

- Direct API/UI assignment to or removal of the “Confirmed member” category is rejected by RLS and by server actions.
- An `AFTER INSERT` trigger on `membership_records` (`sync_confirmed_member_category()`, `SECURITY DEFINER`) adds the category when the new status is `confirmed_member` (with the confirmation date as the effective date) and removes it when the status changes to anything else.
- The trigger is not executable by application roles; it runs only as a trigger.
- Updating membership from the profile therefore keeps categories and membership history consistent without trusting the client to do both.

### D3. Membership status is append-only history

`membership_records` is an append-only log. The current membership status is the most recent record by `created_at` (tie-broken deterministically by id in the UI helper). Application sessions can `SELECT` and `INSERT` only; `UPDATE` and `DELETE` grants are revoked.

Statuses: `visitor`, `returning_visitor`, `interested_person`, `confirmed_member`, `inactive_member`, `transferred_out`.

A `confirmed_member` record requires `confirmation_date` and a non-blank `confirmation_authority`; all other statuses must leave both fields null. The UI and server action also reject a status identical to the person's current status and confirmation dates in the future, while the database check constraint enforces the structural rules for every write path.

### D4. `consent_records` lives in this migration

As planned in ADR 0001 (D2), `consent_records` is created in the People migration because it requires a `persons` foreign key. It records explicit consent events with `consent_type` (free-text purpose such as “Photo and media consent”), `consent_status` (`granted`, `declined`, `withdrawn`), `captured_at`, `captured_by` and optional `withdrawal_date` / `notes`.

- `withdrawn` requires a withdrawal date; other statuses must not carry one.
- Withdrawal updates the existing row to `withdrawn` and records the date, preserving the history. Rows are never deleted (`DELETE` revoked).
- Reading consent requires `people.view`; recording or withdrawing requires `people.edit` with the acting user as `captured_by`.

### D5. People are archived, never deleted

`persons.record_status` is `active` or `archived`. Archiving hides the person from active lists and counts while keeping the profile reachable from the **Archived** tab for history, audit and restoration. Physical `DELETE` on `persons` is revoked from `authenticated` (as are deletes on assignments, membership and consent), so people referenced by membership, consent or meeting attendance remain intact.

### D6. Duplicate detection is a server-enforced, advisory check

`find_person_duplicates(p_first_name, p_last_name, p_phone, p_email)` is a `SECURITY INVOKER` SQL function, so RLS on `persons` applies and callers without `people.view` receive no rows. Matching rules:

- **Phone:** digits are normalised and the last 10 digits are compared (so local `0801…` and `+234 801…` forms match) when at least 7 digits are supplied; score 100.
- **Email:** case-insensitive, trimmed exact match; score 80.
- **Name:** exact lowercased first + last name match; score 40.

Scores are summed and at most 10 candidates are returned, strongest first. The add-person flow always re-runs the check on the server. If matches exist and `confirmDuplicate` is not set, the action refuses and returns the candidates for review. The administrator can open an existing profile, go back to edit, or explicitly choose **Create anyway**. The check is deliberately advisory rather than a unique constraint because families and common names legitimately share details.

### D7. General Administration uses four normalised tables

`administrative_records`, `meetings`, `meeting_attendees` and `correspondence` implement Blueprint section 3.2 G (tables 30–33).

- Administrative records and correspondence receive human-readable, unique reference numbers from sequences: `ORE-ADM-YYYY-####` and `ORE-COR-YYYY-####`. The year is the creation year in database time (`now()`); the numeric part increases globally and is padded to four digits. The reference is assigned by the database default and is never edited from the UI.
- A meeting stores title, Lagos-local date/time, venue, optional agenda/minutes and a status (`scheduled`, `held`, `cancelled`). `meeting_attendees` links a meeting to a person from the people register with a unique `(meeting_id, person_id)` constraint and an attendance status (`invited`, `present`, `absent`, `excused`).
- Correspondence stores subject, direction (`incoming`/`outgoing`), optional sender/recipient, received date, optional response deadline, status (`open`, `in_progress`, `responded`, `closed`) and notes. A database check constraint and Zod refinement both require `response_deadline >= received_date`.
- Administrative records, meetings and correspondence are never deleted from the application (`DELETE` revoked). Meeting attendee rows are the one exception: they can be removed to correct a meeting list, and each change is audited.

### D8. `document_id` is deferred

The Blueprint's logical administrative schema includes document attachments. The Documents module does not exist yet, so no `document_id` column is created (avoiding a dangling FK or unvalidated free-text ID). The UI states that official document attachments will be linked once the Documents module is delivered; a later migration can add the column and FK cleanly.

### D9. Lagos time is the single timezone for input and display

- Timestamps are stored as `timestamptz` (UTC-normalised).
- Meeting date/time fields use a native `datetime-local` input whose value is interpreted in **Africa/Lagos (WAT, UTC+1, no daylight saving)**. `lagosLocalToIso()` converts the input to an ISO instant for storage; `isoToLagosLocalInput()` renders a stored instant back into the form.
- Date-only values (`todayDateOnly()`, record dates, confirmation/withdrawal dates, effective dates) use the current calendar date in Africa/Lagos, not the browser's local timezone.
- Validation rejects malformed or non-existent local datetimes (for example `2026-02-30T10:30` or `24:00`).

### D10. Correspondence overdue rule

Correspondence is flagged **Overdue** when it has a response deadline earlier than today's Lagos date and its status is still `open` or `in_progress`. Recording a response or closing the item clears the overdue flag. This rule is implemented once in `isCorrespondenceOverdue()` and covered by unit tests.

### D11. Permissions, RLS and audit remain the boundary

Stage 2 reuses the seeded permission keys from Stage 1:

| Area | Read | Create / edit | Special |
| --- | --- | --- | --- |
| People | `people.view` | `people.create` (register), `people.edit` (edit, consent) | `people.manage_categories` for categories and assignments |
| Membership | `membership.view` | — | `membership.update_status` to append a status |
| General Administration | `administration.view` | `administration.manage` for records, meetings, attendees and correspondence | — |

Every Stage 2 table has RLS enabled, `anon` privileges are revoked, and every server action calls `getActionUser(<permission>)` before validating and mutating. Audit triggers (`audit_trigger_function`) are attached to all nine Stage 2 tables: module `people` for categories, persons, assignments and consent; `membership` for membership records; `administration` for records, meetings, attendees and correspondence.

### D12. Verification fixtures were removed

Before release, each flow was exercised in the browser against the hosted database (person registration, duplicate warning, profile edit/archive/restore, category assign/remove and custom category add/delete, membership confirmation and trigger-driven category sync, consent record and withdrawal, administrative record create/edit, meeting create/edit with attendee add/status change/remove, correspondence create/edit with deadline validation and overdue badge, and the overview counts). The temporary verification person, record, meeting, attendee and correspondence rows were then deleted by an operator SQL cleanup, along with their verification audit entries; the reference sequences were reset so the first genuine records begin at `0001`. The database is left with only configuration data and the bootstrap administrator, consistent with ADR 0001 D14.

## Consequences

- The church can start using the people register and General Administration workspace immediately, with server-enforced data quality and a complete audit trail.
- The “Confirmed member” category and membership status can never drift apart through application writes.
- Because there is no pagination yet, the people list and Stage 2 tables load all matching active/archived rows for the current filters; this is appropriate for the initial congregation size and should be revisited when data volumes grow.
- Deferred items (documents, tasks, calendar/programmes, notifications, attendance, evangelism, baptism, Foundation School, reports, AI assistant, settings UI) remain guarded placeholders and will bring their own tables, RLS and audit triggers.

## Follow-ups

1. Attendance, Evangelism, Baptism, Foundation School and other remaining modules per the Implementation Plan.
2. Documents module, then add `document_id` to `administrative_records` (and any other required attachment links) via a new migration.
3. Server-side pagination/filtering and export for the people register and administration lists as volumes grow.
4. Settings UI and church-confirmed category/reference settings if the defaults need to be configurable.
5. Staging Supabase project and integration tests in CI with secrets.
