# Data Dictionary — People, Membership & General Administration (Stage 2)

Schema: `public`. Applied migrations covered here:

| Order | File | Summary |
| --- | --- | --- |
| 0005 | `20261230000005_people_membership.sql` | `person_categories`, `persons`, `person_category_assignments`, `membership_records`, `consent_records`, duplicate lookup, confirmation-category sync, audit triggers, RLS |
| 0006 | `20261230000006_general_administration.sql` | `administrative_records`, `meetings`, `meeting_attendees`, `correspondence`, reference sequences, audit triggers, RLS |

The Stage 1 tables and functions are documented in [`foundation.md`](foundation.md).

## Data-state guarantees

- No person, membership, consent, administrative record, meeting, attendee or correspondence rows are seeded.
- The only seeded Stage 2 data is the eight standard person categories from the Blueprint (configuration data).
- Temporary verification fixtures used during browser testing were removed before delivery; the Stage 2 reference sequences were reset so the first genuine records begin at `0001`.
- No `document_id` column exists yet on `administrative_records` or `correspondence`; document linking is deferred until the Documents module is built.

## Conventions

- Primary keys: `uuid` default `gen_random_uuid()`.
- Timestamps: `timestamptz` default `now()`; displayed in `Africa/Lagos`.
- Date-only values: `date`, derived from the current Lagos calendar date where the app supplies defaults.
- `updated_at`: maintained by `set_updated_at()` triggers on tables that have it.
- Actor columns (`created_by`, `recorded_by`, `assigned_by`, `captured_by`) default to `current_app_user_id()` and reference `users(id) ON DELETE SET NULL`.
- RLS is enabled on all nine tables. Table privileges are revoked from `anon`; every policy requires an active user holding the relevant permission key.
- Audit: every table has an `AFTER INSERT/UPDATE/DELETE` audit trigger using `audit_trigger_function()` (modules `people`, `membership` and `administration`).

---

# People & Membership

## 1. `person_categories`

Configurable list of categories describing a person's relationship with the church. Eight standard categories are seeded; additional categories can be managed by users with `people.manage_categories`.

| Column | Type | Null | Default | Constraints / Notes |
| --- | --- | --- | --- | --- |
| `id` | `uuid` | no | `gen_random_uuid()` | Primary key |
| `category_name` | `text` | no | — | Unique; non-blank |
| `description` | `text` | yes | — | Human description |
| `system_key` | `text` | yes | — | Unique; identifies platform-managed categories; `NULL` for custom categories |
| `created_at` | `timestamptz` | no | `now()` | |
| `updated_at` | `timestamptz` | no | `now()` | Maintained by `person_categories_set_updated_at` |

### Seed rows

| Category name | `system_key` | Purpose |
| --- | --- | --- |
| First-time attendee | `first_time_attendee` | Person recorded as attending a church service or gathering for the first time. |
| Returning visitor | `returning_visitor` | Person who has attended more than once but is not yet a confirmed member. |
| Evangelism contact | `evangelism_contact` | Person reached through an evangelism activity. |
| Interested person | `interested_person` | Person who has expressed interest in the church or its programmes. |
| Confirmed member | `confirmed_member` | Person whose membership has been confirmed; maintained automatically from membership records. |
| Foundation School student | `foundation_school_student` | Person enrolled as a Foundation School student. |
| Baptism candidate | `baptism_candidate` | Person registered as a baptism candidate. |
| Foundation School graduate | `foundation_school_graduate` | Person recorded as a Foundation School graduate. |

Rules:

- `protect_person_category_system_key` (BEFORE INSERT/UPDATE trigger) rejects application inserts that set `system_key` and rejects any change to an existing `system_key`.
- System categories can be renamed but not deleted (DELETE policy requires `system_key IS NULL`). The application delete action also relies on the policy and reports a friendly message when no row is removed.
- A category referenced by `person_category_assignments` cannot be deleted (`ON DELETE RESTRICT`).

Audit trigger: `audit_person_categories_changes` (module `people`).

Access (RLS): SELECT `people.view`; INSERT/UPDATE/DELETE `people.manage_categories` (DELETE only for non-system categories; INSERT additionally requires `system_key IS NULL`).

---

## 2. `persons`

One central identity record per person.

| Column | Type | Null | Default | Constraints / Notes |
| --- | --- | --- | --- | --- |
| `id` | `uuid` | no | `gen_random_uuid()` | Primary key |
| `first_name` | `text` | no | — | Non-blank |
| `middle_name` | `text` | yes | — | Optional |
| `last_name` | `text` | no | — | Non-blank |
| `preferred_name` | `text` | yes | — | Optional |
| `phone` | `text` | yes | — | Optional; validated characters `0-9 + ( ) - space`, max 30 |
| `email` | `text` | yes | — | Optional; stored trimmed and lower-case by the app, max 254 |
| `date_of_birth` | `date` | yes | — | If set, `>= 1900-01-01`; app validation also rejects future dates |
| `address` | `text` | yes | — | Optional, max 300 |
| `emergency_contact` | `text` | yes | — | Optional, max 200 |
| `notes` | `text` | yes | — | Optional administrative notes, max 2000 |
| `record_status` | `text` | no | `'active'` | `active` \| `archived` |
| `created_by` | `uuid` | yes | `current_app_user_id()` | FK → `users(id)` ON DELETE SET NULL |
| `created_at` | `timestamptz` | no | `now()` | |
| `updated_at` | `timestamptz` | no | `now()` | Maintained by `persons_set_updated_at` |

Indexes: `persons_name_idx` (`lower(last_name), lower(first_name)`), `persons_phone_idx`, `persons_email_idx` (`lower(email)`), `persons_record_status_idx`, `persons_created_by_idx`.

Audit trigger: `audit_persons_changes` (module `people`).

Access (RLS): SELECT `people.view`; INSERT `people.create` with `created_by = current_app_user_id()`; UPDATE `people.edit`. DELETE is revoked from `authenticated`; archiving is the supported alternative.

---

## 3. `person_category_assignments`

Links people to categories. One active assignment per person/category; removal deletes the assignment row (and is captured in `audit_logs`), after which the same category may be assigned again.

| Column | Type | Null | Default | Constraints / Notes |
| --- | --- | --- | --- | --- |
| `id` | `uuid` | no | `gen_random_uuid()` | Primary key |
| `person_id` | `uuid` | no | — | FK → `persons(id)` ON DELETE RESTRICT |
| `category_id` | `uuid` | no | — | FK → `person_categories(id)` ON DELETE RESTRICT |
| `effective_date` | `date` | no | `current_date` | App supplies today's Lagos date when not chosen |
| `assigned_by` | `uuid` | yes | `current_app_user_id()` | FK → `users(id)` ON DELETE SET NULL |
| `notes` | `text` | yes | — | Optional, max 500 |
| `created_at` | `timestamptz` | no | `now()` | |

Constraint: `person_category_assignments_unique (person_id, category_id)`.

Indexes: `category_id`, `assigned_by`.

Audit trigger: `audit_person_category_assignments_changes` (module `people`).

Access (RLS): SELECT `people.view`; INSERT `people.manage_categories` with `assigned_by = current_app_user_id()` and a category whose `system_key` is not `confirmed_member`; DELETE `people.manage_categories` and only for non-`confirmed_member` categories. UPDATE is revoked from `authenticated` (assignments are inserted or removed, never edited in place).

---

## 4. `membership_records`

Append-only membership status history. The current membership status is the most recently created row for the person.

| Column | Type | Null | Default | Constraints / Notes |
| --- | --- | --- | --- | --- |
| `id` | `uuid` | no | `gen_random_uuid()` | Primary key |
| `person_id` | `uuid` | no | — | FK → `persons(id)` ON DELETE RESTRICT |
| `membership_status` | `text` | no | — | `visitor`, `returning_visitor`, `interested_person`, `confirmed_member`, `inactive_member`, `transferred_out` |
| `confirmation_date` | `date` | yes | — | Required for `confirmed_member`; must be null for all other statuses; `>= 1900-01-01` |
| `confirmation_authority` | `text` | yes | — | Required and non-blank for `confirmed_member`; must be null for all other statuses |
| `notes` | `text` | yes | — | Optional, max 1000 |
| `created_by` | `uuid` | yes | `current_app_user_id()` | FK → `users(id)` ON DELETE SET NULL |
| `created_at` | `timestamptz` | no | `now()` | Determines current status (newest first) |
| `updated_at` | `timestamptz` | no | `now()` | Maintained by trigger (no application updates are granted) |

Constraints:

- `membership_records_status_check` — allowed status list.
- `membership_records_confirmation_check` — confirmation fields present only for `confirmed_member`.
- `membership_records_confirmation_date_reasonable` — `confirmation_date >= 1900-01-01`.

Indexes: `(person_id, created_at desc)`, `created_by`.

Audit trigger: `audit_membership_records_changes` (module `membership`).

Access (RLS): SELECT `membership.view`; INSERT `membership.update_status` with `created_by = current_app_user_id()`. UPDATE and DELETE are revoked from `authenticated`.

### Confirmation-category sync

Trigger `membership_records_sync_confirmed_category` (AFTER INSERT) executes `sync_confirmed_member_category()` (`SECURITY DEFINER`, fixed empty `search_path`):

- If the inserted status is `confirmed_member`, it inserts the `confirmed_member` system category assignment using the confirmation date (or current date) as `effective_date`, `new.created_by` as `assigned_by`, note “Maintained automatically from membership status.”, and `ON CONFLICT DO NOTHING`.
- Otherwise it deletes any existing `confirmed_member` assignment for that person.

The system write still fires the assignment audit trigger and is attributed to the acting user. Execute on the trigger function is revoked from `PUBLIC`, `anon` and `authenticated`.

---

## 5. `consent_records`

Records explicit consent events (for example photo/media consent, data use or communications). Withdrawal updates the existing row to preserve history. Rows are never deleted.

| Column | Type | Null | Default | Constraints / Notes |
| --- | --- | --- | --- | --- |
| `id` | `uuid` | no | `gen_random_uuid()` | Primary key |
| `person_id` | `uuid` | no | — | FK → `persons(id)` ON DELETE RESTRICT |
| `consent_type` | `text` | no | — | Non-blank; free-text purpose, max 120 in app |
| `consent_status` | `text` | no | — | `granted`, `declined`, `withdrawn` |
| `captured_at` | `timestamptz` | no | `now()` | When the consent was first recorded |
| `captured_by` | `uuid` | yes | `current_app_user_id()` | FK → `users(id)` ON DELETE SET NULL |
| `withdrawal_date` | `date` | yes | — | Required when `withdrawn`; must be null otherwise; app rejects future dates |
| `notes` | `text` | yes | — | Optional, max 1000 |
| `updated_at` | `timestamptz` | no | `now()` | Maintained by `consent_records_set_updated_at` |

Constraints: `consent_records_type_not_blank`, `consent_records_status_check`, `consent_records_withdrawal_check`.

Indexes: `(person_id, captured_at desc)`, `captured_by`.

Audit trigger: `audit_consent_records_changes` (module `people`).

Access (RLS): SELECT `people.view`; INSERT `people.edit` with `captured_by = current_app_user_id()`; UPDATE `people.edit`. DELETE is revoked from `authenticated`.

Application withdrawal action updates only the row matching `id`, `person_id` and `consent_status <> 'withdrawn'`, setting `consent_status = 'withdrawn'` and `withdrawal_date` to the supplied Lagos date.

---

# General Administration

## 6. `administrative_records`

Reference-numbered administrative records (policies, memoranda, reports, minutes, property/licence records, etc.).

| Column | Type | Null | Default | Constraints / Notes |
| --- | --- | --- | --- | --- |
| `id` | `uuid` | no | `gen_random_uuid()` | Primary key |
| `record_title` | `text` | no | — | Non-blank; app requires 2–200 characters |
| `record_category` | `text` | no | — | Non-blank; free text with suggested options Policy, Memorandum, Report, Minutes, Correspondence, Property, Licence, Other |
| `reference_number` | `text` | no | generated | Unique; format `ORE-ADM-YYYY-####` |
| `record_date` | `date` | no | `current_date` | `>= 1900-01-01` |
| `description` | `text` | yes | — | Optional, max 4000 |
| `created_by` | `uuid` | yes | `current_app_user_id()` | FK → `users(id)` ON DELETE SET NULL |
| `created_at` | `timestamptz` | no | `now()` | |
| `updated_at` | `timestamptz` | no | `now()` | Maintained by `administrative_records_set_updated_at` |

### Reference number generation

`reference_number` defaults to `'ORE-ADM-' || to_char(now(), 'YYYY') || '-' || lpad(nextval('administrative_records_ref_seq')::text, 4, '0')`. The year segment is the year of creation according to the database clock; the sequence increments globally across years and is padded to at least four digits. The number is assigned by the database and is never edited by the app. `USAGE` on the sequence is granted to `authenticated` and `service_role`; `anon` has no access.

Indexes: `record_date desc`, `lower(record_category)`, `created_by`.

Audit trigger: `audit_administrative_records_changes` (module `administration`).

Access (RLS): SELECT `administration.view`; INSERT/UPDATE `administration.manage` (INSERT requires `created_by = current_app_user_id()`). DELETE is revoked from `authenticated`.

**Deferred:** `document_id` / attachment link (Documents module).

---

## 7. `meetings`

Meetings, agenda and minutes.

| Column | Type | Null | Default | Constraints / Notes |
| --- | --- | --- | --- | --- |
| `id` | `uuid` | no | `gen_random_uuid()` | Primary key |
| `meeting_title` | `text` | no | — | Non-blank; app requires 2–200 characters |
| `meeting_date` | `timestamptz` | no | — | Stored as UTC instant; entered/displayed in Africa/Lagos (WAT, UTC+1) |
| `venue` | `text` | yes | — | Optional, max 200 |
| `agenda` | `text` | yes | — | Optional, max 4000 |
| `minutes` | `text` | yes | — | Optional, max 20000 |
| `recorded_by` | `uuid` | yes | `current_app_user_id()` | FK → `users(id)` ON DELETE SET NULL |
| `meeting_status` | `text` | no | `'scheduled'` | `scheduled` \| `held` \| `cancelled` |
| `created_at` | `timestamptz` | no | `now()` | |
| `updated_at` | `timestamptz` | no | `now()` | Maintained by `meetings_set_updated_at` |

Constraints: `meetings_title_not_blank`, `meetings_status_check`.

Indexes: `meeting_date desc`, `meeting_status`, `recorded_by`.

Audit trigger: `audit_meetings_changes` (module `administration`).

Access (RLS): SELECT `administration.view`; INSERT/UPDATE `administration.manage` (INSERT requires `recorded_by = current_app_user_id()`). DELETE is revoked from `authenticated`.

Time handling: the app converts `datetime-local` values with `lagosLocalToIso()` / `isoToLagosLocalInput()` in `lib/format.ts`; `Africa/Lagos` is UTC+1 year-round with no daylight saving.

---

## 8. `meeting_attendees`

Attendance list for a meeting.

| Column | Type | Null | Default | Constraints / Notes |
| --- | --- | --- | --- | --- |
| `id` | `uuid` | no | `gen_random_uuid()` | Primary key |
| `meeting_id` | `uuid` | no | — | FK → `meetings(id)` ON DELETE CASCADE |
| `person_id` | `uuid` | no | — | FK → `persons(id)` ON DELETE RESTRICT |
| `attendance_status` | `text` | no | `'invited'` | `invited`, `present`, `absent`, `excused` |
| `created_at` | `timestamptz` | no | `now()` | |

Constraint: `meeting_attendees_unique (meeting_id, person_id)` — a person appears at most once per meeting.

Index: `person_id`.

Audit trigger: `audit_meeting_attendees_changes` (module `administration`).

Access (RLS): SELECT `administration.view`; INSERT/UPDATE/DELETE `administration.manage`. This is the only Stage 2 operational table whose rows can be deleted by application users, so an incorrect attendee entry can be removed; the deletion is audited. (The `ON DELETE CASCADE` from `meetings` is not reachable by application users because deleting meetings is revoked.)

---

## 9. `correspondence`

Incoming and outgoing correspondence tracking with response deadlines.

| Column | Type | Null | Default | Constraints / Notes |
| --- | --- | --- | --- | --- |
| `id` | `uuid` | no | `gen_random_uuid()` | Primary key |
| `reference_number` | `text` | no | generated | Unique; format `ORE-COR-YYYY-####` |
| `subject` | `text` | no | — | Non-blank; app requires 2–200 characters |
| `correspondence_type` | `text` | no | — | `incoming` \| `outgoing` |
| `sender` | `text` | yes | — | Optional, max 200 |
| `recipient` | `text` | yes | — | Optional, max 200 |
| `received_date` | `date` | no | `current_date` | Date received (incoming) or sent (outgoing) |
| `response_deadline` | `date` | yes | — | If set, must be `>= received_date` |
| `status` | `text` | no | `'open'` | `open`, `in_progress`, `responded`, `closed` |
| `notes` | `text` | yes | — | Optional, max 2000 |
| `created_by` | `uuid` | yes | `current_app_user_id()` | FK → `users(id)` ON DELETE SET NULL |
| `created_at` | `timestamptz` | no | `now()` | |
| `updated_at` | `timestamptz` | no | `now()` | Maintained by `correspondence_set_updated_at` |

Constraints: `correspondence_subject_not_blank`, `correspondence_type_check`, `correspondence_status_check`, `correspondence_deadline_check`.

Indexes: `received_date desc`, `status`, `response_deadline`, `created_by`.

Reference numbers: generated like administrative records from `correspondence_ref_seq` with prefix `ORE-COR-` (year from `now()` at creation, global sequence padded to four digits).

Audit trigger: `audit_correspondence_changes` (module `administration`).

Access (RLS): SELECT `administration.view`; INSERT/UPDATE `administration.manage` (INSERT requires `created_by = current_app_user_id()`). DELETE is revoked from `authenticated`.

**Overdue rule (application):** `isCorrespondenceOverdue(status, response_deadline, today)` returns true when a deadline exists, the status is `open` or `in_progress`, and `response_deadline < today` (today's Lagos date). `responded` and `closed` items are never overdue.

**Deferred:** `document_id` / attachment link (Documents module).

---

# Functions, triggers and grants (Stage 2)

| Object | Kind | Notes |
| --- | --- | --- |
| `protect_person_category_system_key()` | trigger function (not SECURITY DEFINER) | Rejects setting `system_key` on insert or changing it on update; trigger `person_categories_protect_system_key` BEFORE INSERT/UPDATE on `person_categories`. Execute revoked from `PUBLIC`, `anon`, `authenticated`. |
| `sync_confirmed_member_category()` | PL/pgSQL trigger function, SECURITY DEFINER, empty `search_path` | Keeps the `confirmed_member` assignment aligned with the latest membership record; trigger `membership_records_sync_confirmed_category` AFTER INSERT on `membership_records`. Execute revoked from `PUBLIC`, `anon`, `authenticated`. |
| `find_person_duplicates(p_first_name, p_last_name, p_phone, p_email)` | SQL function, STABLE, SECURITY INVOKER | Returns up to 10 candidates with `match_reasons text[]` and `match_score integer`. Phone match on normalised last 10 digits (+100), email lower/trim exact (+80), exact lower first+last name (+40). RLS on `persons` applies. Execute granted to `authenticated`, `service_role` only. |
| `set_updated_at()` | shared trigger function | Attached to `person_categories`, `persons`, `membership_records`, `consent_records`, `administrative_records`, `meetings`, `correspondence`. |
| `audit_trigger_function()` | shared SECURITY DEFINER audit trigger | Attached as `audit_person_categories_changes`, `audit_persons_changes`, `audit_person_category_assignments_changes`, `audit_membership_records_changes`, `audit_consent_records_changes` (modules `people` / `membership`); `audit_administrative_records_changes`, `audit_meetings_changes`, `audit_meeting_attendees_changes`, `audit_correspondence_changes` (module `administration`). |

## RLS summary (Stage 2 tables)

| Table | `anon` | SELECT (`authenticated`) | INSERT (`authenticated`) | UPDATE (`authenticated`) | DELETE (`authenticated`) |
| --- | --- | --- | --- | --- | --- |
| `person_categories` | no access | `people.view` | `people.manage_categories` + `system_key IS NULL` | `people.manage_categories` | `people.manage_categories` + `system_key IS NULL` |
| `persons` | no access | `people.view` | `people.create` + self as `created_by` | `people.edit` | revoked |
| `person_category_assignments` | no access | `people.view` | `people.manage_categories` + self as `assigned_by` + category not `confirmed_member` | revoked | `people.manage_categories` + category not `confirmed_member` |
| `membership_records` | no access | `membership.view` | `membership.update_status` + self as `created_by` | revoked | revoked |
| `consent_records` | no access | `people.view` | `people.edit` + self as `captured_by` | `people.edit` | revoked |
| `administrative_records` | no access | `administration.view` | `administration.manage` + self as `created_by` | `administration.manage` | revoked |
| `meetings` | no access | `administration.view` | `administration.manage` + self as `recorded_by` | `administration.manage` | revoked |
| `meeting_attendees` | no access | `administration.view` | `administration.manage` | `administration.manage` | `administration.manage` |
| `correspondence` | no access | `administration.view` | `administration.manage` + self as `created_by` | `administration.manage` | revoked |

All policies target `authenticated`; helpers (`current_app_user_id()`, `current_user_has_permission()`) return null/false for suspended or unprovisioned users.
