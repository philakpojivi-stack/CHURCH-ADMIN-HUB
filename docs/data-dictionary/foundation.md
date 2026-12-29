# Data Dictionary — Foundation (Stage 1)

Schema: `public` (application tables) and `auth` (Supabase-managed). Applied migrations:

| Order | File | Summary |
| --- | --- | --- |
| 0001 | `20261229000001_platform_identity.sql` | Identity tables, authorisation helpers, RLS |
| 0002 | `20261229000002_seed_roles_permissions.sql` | Roles, permissions, role-permission grants |
| 0003 | `20261229000003_audit_and_settings.sql` | Audit logs, settings, audit triggers, auth-event RPC |
| 0004 | `20261229000004_harden_function_grants.sql` | Function execution privileges hardening |

## Data-state guarantees

- No operational or fabricated records are seeded. The only rows are configuration: **6 roles**, **47 permissions** and the role-permission mappings.
- `audit_logs`, `system_settings` and the business columns of `users`/`user_roles` are populated only by real use (bootstrap administrator, sign-ins, administrative changes).
- No sample people, attendance, evangelism, baptism, programme, task or document data exists.

## Conventions

- Primary keys: `uuid` default `gen_random_uuid()` (requires `pgcrypto`).
- Timestamps: `timestamptz`, default `now()`. Display in the UI uses `Africa/Lagos` (`lib/format.ts`); values are stored in UTC-normalised form.
- `updated_at` maintained by the `set_updated_at()` trigger on `roles`, `users` and `system_settings`.
- `account_status` domain: `active` | `suspended` (check constraint).
- Internal table privileges are revoked from `anon`; RLS is enabled on all seven tables.

---

## 1. `roles`

Stores the approved administrator roles.

| Column | Type | Null | Default | Constraints / Notes |
| --- | --- | --- | --- | --- |
| `id` | `uuid` | no | `gen_random_uuid()` | Primary key |
| `role_name` | `text` | no | — | Unique; `length(btrim(role_name)) > 0` |
| `description` | `text` | yes | — | Human description shown in provisioning UI |
| `is_system_role` | `boolean` | no | `true` | Flags seeded/system roles (no deletion grant exists for authenticated users) |
| `created_at` | `timestamptz` | no | `now()` | |
| `updated_at` | `timestamptz` | no | `now()` | Maintained by `roles_set_updated_at` |

Audit: `INSERT`/`UPDATE`/`DELETE` captured by `audit_roles_changes` (module `access`).

### Seeded rows

| Role name | Description |
| --- | --- |
| Super Administrator | Technical configuration, security, account provisioning and system maintenance. |
| General Administration Administrator | General Administration Office operational functions across approved modules. |
| Church Leadership Viewer | Read-only oversight access to approved dashboards, records and reports. |
| Module Administrator | Manages records within specifically authorised modules. |
| Administrative Assistant | Assigned data entry, record management and task updates. |
| Read-only Administrator | Views permitted records without editing them. |

---

## 2. `permissions`

Catalogue of permission keys used by application guards and RLS policies.

| Column | Type | Null | Default | Constraints / Notes |
| --- | --- | --- | --- | --- |
| `id` | `uuid` | no | `gen_random_uuid()` | Primary key |
| `permission_key` | `text` | no | — | Unique; non-blank; format `<module>.<action>` |
| `module` | `text` | no | — | Non-blank; logical grouping |
| `description` | `text` | yes | — | Human description |
| `created_at` | `timestamptz` | no | `now()` | |

Audit: no dedicated audit trigger (configuration table); writes require `system.configure` via RLS.

### Permission catalogue (47 keys)

| Module | Permission key | Description |
| --- | --- | --- |
| `system` | `system.configure` | Configure system settings, roles and permissions. |
| `users` | `users.view` | View administrator accounts and role assignments. |
| `users` | `users.manage` | Provision, edit, suspend and reactivate administrator accounts. |
| `audit_logs` | `audit_logs.view` | View the audit log. |
| `settings` | `settings.view` | View system settings. |
| `settings` | `settings.manage` | Update system settings. |
| `administration` | `administration.view` | View administrative records, meetings and correspondence. |
| `administration` | `administration.manage` | Create and edit administrative records, meetings and correspondence. |
| `people` | `people.view` | View the central people register and person profiles. |
| `people` | `people.create` | Register new people. |
| `people` | `people.edit` | Edit person records. |
| `people` | `people.manage_categories` | Manage person categories and category assignments. |
| `membership` | `membership.view` | View membership records. |
| `membership` | `membership.update_status` | Update membership status and confirmation details. |
| `attendance` | `attendance.view` | View service sessions, registers and attendance reports. |
| `attendance` | `attendance.create_session` | Create service sessions. |
| `attendance` | `attendance.record` | Record attendance entries. |
| `attendance` | `attendance.edit` | Edit attendance entries. |
| `attendance` | `attendance.verify` | Verify and complete attendance registers. |
| `attendance` | `attendance.export` | Export attendance data. |
| `evangelism` | `evangelism.view` | View evangelism activities, contacts and follow-ups. |
| `evangelism` | `evangelism.manage` | Create and manage evangelism activities and contacts. |
| `evangelism` | `evangelism.assign_followup` | Assign and manage follow-ups. |
| `baptism` | `baptism.view` | View baptism candidates, sessions and records. |
| `baptism` | `baptism.manage` | Manage baptism candidates, sessions and registrations. |
| `baptism` | `baptism.verify` | Verify baptism records. |
| `baptism` | `baptism.complete` | Record authorised baptism completion. |
| `foundation_school` | `foundation_school.view` | View Foundation School classes, students and records. |
| `foundation_school` | `foundation_school.manage_students` | Register and manage Foundation School students. |
| `foundation_school` | `foundation_school.manage_classes` | Create and manage classes and lessons. |
| `foundation_school` | `foundation_school.record_attendance` | Record Foundation School attendance. |
| `foundation_school` | `foundation_school.verify_completion` | Verify completion and graduate records. |
| `programmes` | `programmes.view` | View programmes and the administrative calendar. |
| `programmes` | `programmes.manage` | Create and manage programmes and assignments. |
| `tasks` | `tasks.view` | View tasks. |
| `tasks` | `tasks.create` | Create tasks. |
| `tasks` | `tasks.manage` | Assign and manage all tasks. |
| `tasks` | `tasks.update_status` | Update progress on assigned tasks. |
| `documents` | `documents.view` | View document metadata and history. |
| `documents` | `documents.upload` | Upload documents and new versions. |
| `documents` | `documents.manage` | Manage document categories and archival. |
| `documents` | `documents.download` | Download documents according to access classification. |
| `reports` | `reports.view` | View standard reports. |
| `reports` | `reports.generate` | Generate reports. |
| `reports` | `reports.export` | Export reports to PDF or Excel. |
| `ai` | `ai.use` | Use the AI administrative assistant within permitted data scope. |
| `notifications` | `notifications.view` | View in-app notifications. |

---

## 3. `users`

Application administrator profile, one row per provisioned Supabase Auth user.

| Column | Type | Null | Default | Constraints / Notes |
| --- | --- | --- | --- | --- |
| `id` | `uuid` | no | `gen_random_uuid()` | Primary key; used as actor/assignee reference across the platform |
| `auth_user_id` | `uuid` | no | — | Unique; FK → `auth.users(id)` `ON DELETE CASCADE` |
| `full_name` | `text` | no | — | Non-blank |
| `email` | `text` | no | — | Non-blank; unique index on `lower(email)`; stored lower-case by provisioning |
| `phone` | `text` | yes | — | Optional contact number |
| `profile_photo` | `text` | yes | — | Reserved for profile image path/URL (not used in UI yet) |
| `account_status` | `text` | no | `'active'` | `active` \| `suspended` |
| `last_login_at` | `timestamptz` | yes | — | Updated by `record_auth_event('login')` for active users |
| `created_at` | `timestamptz` | no | `now()` | |
| `updated_at` | `timestamptz` | no | `now()` | Maintained by `users_set_updated_at` |

Indexes: `users_email_lower_idx` (unique on `lower(email)`), `users_account_status_idx`.

Audit: `INSERT`/`UPDATE`/`DELETE` captured by `audit_users_changes` (module `users`). Updates that change only `updated_at` are skipped; a `last_login_at` change is captured as an `update` event in addition to the explicit `login` event.

Access: self or `users.view`/`users.manage` to SELECT; `users.manage` to INSERT/UPDATE; no DELETE grant.

---

## 4. `user_roles`

Join table assigning roles to administrators.

| Column | Type | Null | Default | Constraints / Notes |
| --- | --- | --- | --- | --- |
| `id` | `uuid` | no | `gen_random_uuid()` | Primary key |
| `user_id` | `uuid` | no | — | FK → `users(id)` `ON DELETE CASCADE` |
| `role_id` | `uuid` | no | — | FK → `roles(id)` `ON DELETE CASCADE` |
| `assigned_by` | `uuid` | yes | — | FK → `users(id)` `ON DELETE SET NULL`; acting administrator |
| `assigned_at` | `timestamptz` | no | `now()` | |

Constraints/indexes: unique `(user_id, role_id)`; indexes on `role_id`, `assigned_by`.

Audit: `audit_user_roles_changes` (module `access`). Access: SELECT self or `users.view`/`users.manage`; INSERT/UPDATE/DELETE require `users.manage`.

---

## 5. `role_permissions`

Maps permissions to roles (the configurable permission matrix).

| Column | Type | Null | Default | Constraints / Notes |
| --- | --- | --- | --- | --- |
| `id` | `uuid` | no | `gen_random_uuid()` | Primary key |
| `role_id` | `uuid` | no | — | FK → `roles(id)` `ON DELETE CASCADE` |
| `permission_id` | `uuid` | no | — | FK → `permissions(id)` `ON DELETE CASCADE` |

Constraints/indexes: unique `(role_id, permission_id)`; index on `permission_id`.

Audit: `audit_role_permissions_changes` (module `access`). Access: SELECT any active user; INSERT/UPDATE/DELETE require `system.configure`.

### Seeded grant counts

| Role | Grants | Notes |
| --- | --- | --- |
| Super Administrator | 47 | All permissions |
| General Administration Administrator | 44 | All operational keys + `users.view`, `audit_logs.view`, `settings.view`; excludes `system.configure`, `users.manage`, `settings.manage` |
| Module Administrator | 36 | Excludes `documents.manage`, verification/completion keys, `membership.update_status`, and all user/system/audit keys |
| Administrative Assistant | 19 | Data entry, recording, task progress, uploads, view-only keys |
| Read-only Administrator | 16 | View-only across all modules including `users.view`, `audit_logs.view`, `settings.view` |
| Church Leadership Viewer | 13 | Read-only across operational modules + `membership.view`, `ai.use`, `notifications.view` |

The seed migration is the source of truth for the exact key list per role.

---

## 6. `audit_logs`

Append-only record of important administrative events.

| Column | Type | Null | Default | Constraints / Notes |
| --- | --- | --- | --- | --- |
| `id` | `uuid` | no | `gen_random_uuid()` | Primary key |
| `user_id` | `uuid` | yes | — | FK → `users(id)` `ON DELETE SET NULL`; `NULL` when written by a service/system context with no app actor |
| `action` | `text` | no | — | `insert`, `update`, `delete`, `login`, `logout` today |
| `module` | `text` | no | — | `users`, `access`, `settings`, `auth` today |
| `record_type` | `text` | yes | — | Source table name (e.g. `users`, `roles`, `system_settings`) or `user` for auth events |
| `record_id` | `text` | yes | — | Target record UUID as text |
| `previous_values` | `jsonb` | yes | — | Row snapshot before change (NULL on insert/login/logout) |
| `new_values` | `jsonb` | yes | — | Row snapshot after change (NULL on delete/logout) |
| `ip_address` | `text` | yes | — | Reserved (not populated by current database triggers) |
| `created_at` | `timestamptz` | no | `now()` | |

Indexes: `created_at DESC`, `user_id`, `module`, `(record_type, record_id)`.

Access: SELECT requires `audit_logs.view`; no INSERT/UPDATE/DELETE/TRUNCATE grants for `authenticated`. Rows are written only by `SECURITY DEFINER` trigger/RPC code. UI shows the latest 100 rows ordered newest first.

---

## 7. `system_settings`

Keyed JSON configuration store for church-level settings (to be surfaced in a later release).

| Column | Type | Null | Default | Constraints / Notes |
| --- | --- | --- | --- | --- |
| `id` | `uuid` | no | `gen_random_uuid()` | Primary key |
| `setting_key` | `text` | no | — | Unique; non-blank |
| `setting_value` | `jsonb` | no | `'{}'::jsonb` | Structured setting value |
| `description` | `text` | yes | — | Human description |
| `updated_by` | `uuid` | yes | — | FK → `users(id)` `ON DELETE SET NULL` |
| `created_at` | `timestamptz` | no | `now()` | |
| `updated_at` | `timestamptz` | no | `now()` | Maintained by `system_settings_set_updated_at` |

Audit: `audit_system_settings_changes` (module `settings`). Access: SELECT requires `settings.view`; INSERT/UPDATE require `system.configure`; no DELETE grant. **Currently empty** — no settings keys are seeded.

---

## 8. Functions and triggers

| Object | Kind | Notes |
| --- | --- | --- |
| `set_updated_at()` | trigger function | Sets `NEW.updated_at = now()`. Execute revoked from `PUBLIC`, `anon`, `authenticated`. |
| `current_app_user_id()` | SQL function, stable, SECURITY DEFINER | Active profile id for `auth.uid()`; execute: `authenticated`, `service_role` |
| `current_user_has_permission(p_permission text)` | SQL function, stable, SECURITY DEFINER | Active-profile permission check; execute: `authenticated`, `service_role` |
| `audit_trigger_function()` | trigger function, SECURITY DEFINER | Writes `audit_logs` rows; module passed as trigger argument; execute revoked from `PUBLIC`, `anon`, `authenticated` |
| `record_auth_event(p_event text)` | PL/pgSQL, SECURITY DEFINER | Validates `login`/`logout`; inserts audit event; updates `last_login_at` on login; raises for unprovisioned caller; execute: `authenticated`, `service_role` |
| `server_time()` | SQL function, stable | Current database time for UI/diagnostics; execute: `authenticated`, `service_role` only (hardened in migration 0004) |
| `roles_set_updated_at` | trigger | BEFORE UPDATE on `roles` |
| `users_set_updated_at` | trigger | BEFORE UPDATE on `users` |
| `system_settings_set_updated_at` | trigger | BEFORE UPDATE on `system_settings` |
| `audit_users_changes` | trigger | AFTER INSERT/UPDATE/DELETE on `users` → module `users` |
| `audit_roles_changes` | trigger | AFTER INSERT/UPDATE/DELETE on `roles` → module `access` |
| `audit_user_roles_changes` | trigger | AFTER INSERT/UPDATE/DELETE on `user_roles` → module `access` |
| `audit_role_permissions_changes` | trigger | AFTER INSERT/UPDATE/DELETE on `role_permissions` → module `access` |
| `audit_system_settings_changes` | trigger | AFTER INSERT/UPDATE/DELETE on `system_settings` → module `settings` |

---

## 9. Deferred / reserved

| Blueprint object | Status | Reason |
| --- | --- | --- |
| `consent_records` | Not created yet | Blueprint table 7; requires a `persons` foreign key from the People module. Deferred to the People foundation migration (see decision log). |
| `persons`, `person_categories`, `membership_records` | Out of scope | People module (next stage). |
| Service sessions, attendance, evangelism, baptism, Foundation School, programmes, tasks, documents, reports, notifications, AI tables | Out of scope | Later stages per Implementation Plan. |
| `system_settings` seed keys | Not seeded | Requires church-confirmed values (church name, service types, categories); no fabricated settings. |
| Profile photo storage bucket | Not created | Documents/storage stage. |
