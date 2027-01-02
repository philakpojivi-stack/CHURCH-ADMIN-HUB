# Architecture - Stages 1–7

This document describes how the Oreyo Church Admin Hub is put together. It reflects the code in this repository at the end of **Stage 7 - System Settings, Hardening, UAT & Launch Preparation**, built on Stages 1–6, and the hosted Supabase project it targets.

## 1. Context

The application is a private, authenticated administrative workspace for Christ Embassy Oreyo. It is built as a modular monolith:

- **Next.js 16 App Router** renders the interface, hosts server actions and route handlers, and owns session refresh via `proxy.ts`.
- **Supabase** provides PostgreSQL, Auth, Storage and PostgREST. The database is the security boundary: every internal table has Row Level Security enabled, anonymous access is revoked, and authorisation helpers evaluate the signed-in user's active status, roles and permissions.
- **Optional OpenAI synthesis** is an outbound server-only call from the AI orchestrator; when no API key is configured or synthesis is disabled in Settings, the AI Assistant returns deterministic verified summaries.

All routes in the application map are live; `/settings` is no longer a placeholder.

## 2. Container view

```text
+---------------------------- Browser ----------------------------+
| Login / recovery forms        Admin workspace (AppShell)        |
| React 19, Tailwind v4,        Dashboard, People, Administration, |
| shadcn/ui, RHF + Zod          Attendance, Evangelism, Baptism,   |
|                               Foundation School, Programmes,     |
|                               Tasks, Documents, Notifications,   |
|                               Reports, AI Assistant, Users,      |
|                               Settings, Audit Logs               |
+---------------+-------------------------------+----------------+
                | Server Actions / RSC          | (session cookies)
                v                               v
+---------------------- Next.js server -------------------------+
| proxy.ts - refreshes Supabase session, redirects anon users    |
| lib/auth/session.ts - getUser() -> profile, roles, permissions |
| server/actions/* - validate (Zod) -> authorise -> mutate       |
|           | user-scoped client (RLS enforced)                  |
|           | admin client (Auth Admin API only, server-only)    |
| lib/ai/orchestrator.ts - allow-listed queries/RPCs, optional   |
|           OpenAI synthesis using aggregated non-PII facts only |
+-----------+------------------------------+---------------------+
            v                              v
+---- Supabase PostgREST (RLS) ----+  +-- Supabase Auth Admin --+
| roles/permissions/users/settings |  | createUser, ban/unban,  |
| people/administration/attendance |  | password reset emails   |
| evangelism/baptism/Foundation    |  +-------------------------+
| programmes/tasks/documents/      |
| reports/notifications/AI/settings|
+---------------+------------------+
                v
     PostgreSQL (RLS + SECURITY DEFINER helpers/triggers)
     Supabase Storage (private admin-documents bucket)
```

## 3. Request lifecycle

### Page request

1. `proxy.ts` matches every non-static route and calls `updateSession()` in `lib/supabase/proxy.ts`.
2. `updateSession()` creates a `@supabase/ssr` server client bound to request/response cookies, calls `supabase.auth.getUser()` and:
   - redirects unauthenticated requests for non-public paths to `/login?next=<pathname>`;
   - redirects authenticated users away from `/`, `/login` and `/forgot-password` to `/dashboard`.
3. The `(dashboard)/layout.tsx` server layout calls `requireActiveUser()`:
   - `getCurrentUser()` (React `cache`d per request) verifies the auth user and loads the app profile with nested roles -> role_permissions -> permissions;
   - if no auth user or no provisioned profile exists, the session is signed out and the user is redirected to `/login`;
   - if `account_status !== 'active'`, the session is signed out and the user is redirected to `/login?error=suspended`.
4. Navigation is filtered with `filterNavForPermissions(user.permissions)`.
5. Page-level guards call `requirePermission("<key>")`, which redirects to `/unauthorized` when the permission is missing.
6. Pages fetch data with the **user-scoped** server client so RLS applies.

### Server action

1. The action calls `getActionUser("<permission>")`, which returns either the active user or a user-safe error message. It never redirects, so forms can display feedback.
2. Input is validated with Zod (`lib/validation/*`); failures map to field errors.
3. Reads/writes use the user-scoped server client. All module mutations happen under RLS and fire audit triggers with the acting user's ID. Business rules are always re-checked on the server even when the client form validated them.
4. Only operations that require the Supabase Auth Admin API and resolving the caller's own profile use the service-role client. No business read or write uses service role.

### Module flows

- **People register** (`/people`) is a server page that loads categories, filtered people, counts and a 25-record page under RLS, then hands data to client components; search, tab and page changes are URL-driven and the query uses `count: exact` with `range()`. Creating a person calls `find_person_duplicates` server-side; candidates require explicit `confirmDuplicate` confirmation. Person profile (`/people/[id]`) loads assignments, membership, consent and attendance history plus permission-filtered ministry history (evangelism contacts, follow-up assignments/outcomes, baptism candidate/session/record data and Foundation School enrolments); each ministry query is skipped unless the viewer holds the module's `.view` permission. Mutations live in dialogs and call `router.refresh()` + `revalidatePath`.
- **General Administration** (`/administration`) is a server page with a tabbed workspace: Overview, Administrative records, Meetings & minutes and Correspondence. Reference numbers are generated by PostgreSQL defaults. Meeting date/time inputs convert between Lagos local time and UTC instants (`lagosLocalToIso` / `isoToLagosLocalInput`).
- **Attendance** (`/attendance`, `/attendance/sessions`, `/attendance/register`, `/attendance/reports`) loads summary data through permission-checked reporting RPCs. Session metadata can be edited only while the register is `draft`/`submitted`; adding records uses manual inserts or `record_attendance_batch`; workflow transitions (submit/verify/return/reopen/cancel) are enforced by `enforce_service_session_workflow` and record locks by `enforce_attendance_record_lock`. Only complete verified sessions are counted by `get_attendance_overview` / `get_attendance_breakdown`.
- **Evangelism and Baptism** (`/evangelism`, `/baptism`) are tabbed client workspaces backed by server pages. Evangelism distinguishes **New People** met during outreach (`evangelism_contacts` with their own `full_name`, `phone`, `email` and optional `person_id`) from **Member Follow-up** (Cell Ministry members only). The UI offers Call/Text links (`lib/phone.ts`) and, for users with both `evangelism.manage` and `cells.register_members`, a Push to Cell Ministry action calling `push_evangelism_contact_to_cell` (creates/reuses the central person, adds the cell member and records push metadata). Baptism registrations/records are protected by database triggers (`enforce_baptism_registration_rules`, `enforce_baptism_record_rules`, `sync_baptism_candidate_on_record`).
- **Foundation School** (`/foundation-school`) loads classes, students, lessons, attendance, assessments, completions and graduates; enrolment numbers are generated by `generate_fs_enrolment_number`; completion verification and graduate promotion are trigger-synchronised and permission-gated.
- **Programmes, Tasks, Documents, Notifications and Reports** (`/programmes`, `/tasks`, `/documents`, `/notifications`, `/reports`) load data under module permissions. Task assignment triggers create notifications; document downloads use a server action that checks `documents.download` and returns a 120-second signed URL from the private bucket; reports export CSV server/client-side per module and print/PDF uses the browser.
- **AI Assistant** (`/ai-assistant`) calls `askAiAssistantAction`, which stores the user message, runs `runPermissionAwareAiQuery()`, and stores the assistant message with sources/recommendations/limitations. Draft reports are created under `ai.use` and approved/rejected only under `reports.generate`.
- **System Settings** (`/settings`) loads allow-listed `system_settings` keys, `service_types`, roles, permissions and role-permission mappings, parses them defensively and renders a client workspace. Server actions in `server/actions/settings.ts` require `settings.manage`, validate with Zod, upsert the relevant setting key with the acting user's ID, and revalidate affected pages. Attendance defaults are prefilled into new session forms via `getWorkspaceDefaults()`; Foundation School defaults are prefilled into new class/student forms; notification and AI toggles are consumed by the database trigger and AI orchestrator respectively. The retention & access tab renders the role permission matrix; `saveRolePermissionsAction` (in `server/actions/access.ts`) requires `system.configure`, validates the role/permission IDs, keeps the Super Administrator role locked to full access, blocks removing the caller's own last `system.configure` source, and applies the diff through RLS-guarded `role_permissions` grants audited by the existing trigger.
- **Audit Logs** (`/audit-logs`) is a server page gated by `audit_logs.view`. It reads module/action/actor/date filters from URL search params (validated by `lib/validation/audit.ts`), applies Lagos day boundaries, paginates with `range()` (50 per page) and `count: exact`, and renders an export button. `exportAuditLogsAction` re-checks `audit_logs.view`, fetches matching events in 500-row batches (up to 5,000) so exports are not truncated by the API's per-request cap, and returns CSV for client-side download.

### Email callback

`GET /auth/callback` handles Supabase Auth email links for password reset:

- PKCE flow: `?code=...` -> `exchangeCodeForSession(code)`.
- Token-hash flow: `?token_hash=...&type=...` -> `verifyOtp(...)`.
- `next` is sanitised by `sanitizeNextPath()` (only internal absolute paths; auth pages fall back to `/dashboard`).
- Failures redirect to `/login?error=link-invalid`.

## 4. Supabase client boundaries

| Client | File | Key | Usage rules |
| --- | --- | --- | --- |
| Browser | `lib/supabase/client.ts` | anon | Available for client components; not used for privileged operations |
| Server (user-scoped) | `lib/supabase/server.ts` | anon + cookies | All page reads, server action writes, storage signed URL creation, audit actor context |
| Admin (service role) | `lib/supabase/admin.ts` (`server-only`) | service_role | Supabase Auth Admin API (`createUser`, `updateUserById` ban, `deleteUser` rollback) and resolving the signed-in user's own profile; **never** used for general business data access |
| Proxy | `lib/supabase/proxy.ts` | anon + request/response cookies | Session refresh and coarse route gate only |

`getCurrentUser()` uses the admin client to read the caller's profile so that a **suspended or unprovisioned** profile can be detected and signed out. This read is scoped strictly to `auth_user_id = auth.getUser().id`; all other data access goes through RLS. RLS helpers themselves also require `account_status = 'active'`, so even a stale session cookie cannot read data after suspension.

## 5. Authentication and account lifecycle

- **No public sign-up.** There is no registration route or Supabase `signUp` call.
- **Provisioning:** `createUserAction` (permission `users.manage`): validates input, creates a confirmed Auth user with a temporary password via Admin API, inserts the `users` profile and `user_roles` rows via the user-scoped client (RLS + audit apply), rolling back the auth user/profile on failure.
- **Updates:** `updateUserAction` updates profile fields, account status and role assignments. Changing one's own roles or status is blocked server-side.
- **Suspension:** sets `account_status = 'suspended'` and applies a long Supabase Auth ban (`ban_duration: '876000h'`); reactivation clears the ban. RLS blocks suspended sessions immediately even before their cookie expires, and the dashboard layout signs them out.
- **Accounts are never hard-deleted from the UI**; suspension preserves audit history and referential integrity (`users` DELETE is revoked from authenticated).
- **Password recovery:** `requestPasswordReset` always returns the same generic message; `resetPassword` updates the signed-in recovery session. `signIn` rejects unknown profiles and suspended accounts, then records a `login` event; `signOut` records `logout` before signing out.
- **Signed-in password change:** The account menu (top-right) opens a Change password dialog. `changePassword` re-verifies the active user, re-authenticates with the current password via `signInWithPassword`, then updates with `supabase.auth.updateUser({ password })`. The new password must satisfy the same policy, match confirmation and differ from the current one. This lets administrators replace a temporary bootstrap password without email.
- **Password policy:** minimum 8 characters, maximum 72, with lowercase, uppercase and a digit (`passwordSchema`).

## 6. Data model

Foundation tables (`0001`–`0004`):

```text
auth.users (Supabase Auth)
   | 1           0..1
   v
users ------------------< user_roles >-------------- roles
  | id (PK)                 | user_id, role_id        | id (PK)
  | auth_user_id (UQ)       | assigned_by -> users.id | role_name (UQ)
  | full_name               + assigned_at             | description
  | email (unique lower)                             | is_system_role
  | account_status                                  + timestamps
  | last_login_at
  + timestamps                   roles >--< role_permissions >--< permissions
                                                             | permission_key (UQ)
audit_logs                                                   | module
  user_id -> users.id (nullable)                            | description
  action, module, record_type, record_id
  previous_values jsonb, new_values jsonb
  ip_address, created_at

system_settings
  setting_key (UQ), setting_value jsonb, description,
  updated_by -> users.id, created_at, updated_at
```

All primary keys are `uuid` with `gen_random_uuid()`. Timestamps are `timestamptz`. `users.email` has a unique index on `lower(email)`. Active status is constrained to `active` | `suspended`. See [`data-dictionary/foundation.md`](data-dictionary/foundation.md).

### 6.1 People & Administration (Stage 2, `0005`–`0006`)

```text
person_categories --< person_category_assignments >-- persons --< membership_records
  system_key (UQ)         (person_id, category_id UQ)    |
                                                         +--< consent_records
                                                         +--< meeting_attendees >-- meetings
administrative_records (standalone, reference_number)
correspondence (standalone, reference_number)
```

- `person_categories` (8 seeded + custom, protected `system_key`), `persons` (active/archived), `person_category_assignments`, append-only `membership_records`, `consent_records`.
- `administrative_records` (`ORE-ADM-YYYY-####`), `meetings`, `meeting_attendees` (unique meeting+person, attendance status), `correspondence` (`ORE-COR-YYYY-####`, deadline >= received date).
- Confirmed member category is maintained only by the membership trigger; physical deletes are revoked except meeting attendee removal.
- Detail: [`data-dictionary/people-administration.md`](data-dictionary/people-administration.md).

### 6.2 Attendance (Stage 3, `0007`–`0008`)

```text
service_types --< service_sessions --< attendance_records
                       |                    |
                       +--< attendance_batches
persons --< attendance_records (unique service_session_id + person_id)
```

- `service_types` seeded with 5 system types; readable according to attendance/settings view permissions and manageable via Settings.
- `service_sessions` metadata, workflow status (`draft` -> `submitted` -> `complete`/`cancelled`, with return/reopen), computed/verified counts and lock timestamps.
- `attendance_batches` group batch/import writes and track verification; `attendance_records` store explicit `present`/`absent`/`excused` entries with unique person/session constraint.
- Trigger-enforced workflow, batch verification sync and record edit locks. Only complete registers count toward verified attendance reports. Missing records are never counted as absence.
- Detail: [`data-dictionary/attendance.md`](data-dictionary/attendance.md).

### 6.3 Ministry, Foundation School, Operations, AI and Settings (Stages 4–7, `0009`–`0014`)

- **Stage 4 (`0009`):** `evangelism_activities`, `evangelism_contacts`, `follow_up_assignments`, `follow_up_records`, `baptism_candidates`, `baptism_sessions`, `baptism_registrations`, `baptism_records`. Triggers enforce baptism registration/record rules and synchronise candidate status on completion.
- **Stage 5 (`0010`):** `foundation_school_classes`, `foundation_school_students`, lessons, attendance, assessments, completions and graduates. Database generates enrolment numbers and synchronises completion/graduate rules.
- **Stage 6 (`0011`):** `programmes`, `programme_assignments`, `tasks`, `task_comments`, `documents`, `document_versions`, `notifications`, `saved_reports`; private Storage bucket `admin-documents` (`public = false`) with storage policies; task assignment trigger creates notifications.
- **Stage 6 AI (`0012`):** `ai_conversations`, `ai_messages`, `ai_generated_reports`; `enforce_ai_report_approval()` forces drafts on insert and requires `reports.generate` to approve/reject, stamping approver/time.
- **Stage 7 (`0013`–`0014`):** settings authority and service type management policies/trigger, notification-aware task trigger, `get_ai_runtime_settings()` and `get_workspace_defaults()` RPCs; `system_settings` JSON keys for `church_information`, `attendance_settings`, `foundation_school_settings`, `notification_settings`, `ai_settings`.

Column-level details are summarised in [`data-dictionary/ministry-operations-ai.md`](data-dictionary/ministry-operations-ai.md); the migration SQL is the source of truth.

## 7. Authorisation model

### 7.1 Permission keys

47 permission keys grouped by module: `system`, `users`, `audit_logs`, `settings`, `administration`, `people`, `membership`, `attendance`, `evangelism`, `baptism`, `foundation_school`, `programmes`, `tasks`, `documents`, `reports`, `ai`, `notifications`. The seed migration is the source of truth.

### 7.2 Roles (seeded defaults)

| Role | Permissions | Intent |
| --- | --- | --- |
| Super Administrator | all 47 | Technical configuration, security, provisioning, maintenance (also holds operational permissions for bootstrap simplicity) |
| General Administration Administrator | 44 (all operational + `users.view`, `audit_logs.view`, `settings.view`) | General Administration Office operations; excluded: `system.configure`, `users.manage`, `settings.manage` |
| Module Administrator | 36 | Manage records in authorised modules; excluded: verification/completion rights, membership status updates, document manage, user/system/audit access |
| Administrative Assistant | 19 | Limited data entry, attendance recording, task progress updates, document upload and viewing |
| Church Leadership Viewer | 13 | Read-only views + `membership.view`, `ai.use`, `notifications.view` |
| Read-only Administrator | 16 | Read-only views including `users.view`, `audit_logs.view`, `settings.view` |

Only Super Administrator holds `settings.manage`, `system.configure` and `users.manage` by default. The seeded role-permission mappings are the defaults; `system.configure` holders can adjust non-Super-Administrator role grants in Settings > Retention & Access (audited via the `role_permissions` trigger). The app checks effective permission keys only, and RLS re-evaluates them on every request.

### 7.3 Database helpers and RPCs

| Function | Returns | Semantics |
| --- | --- | --- |
| `current_app_user_id()` | `uuid` | `users.id` where `auth_user_id = auth.uid()` and `account_status = 'active'`; `NULL` otherwise |
| `current_user_has_permission(p_permission text)` | `boolean` | `true` only when the caller is an **active** user and one of their roles grants the key |
| `record_auth_event(p_event text)` | `void` | Records `login`/`logout`; updates `last_login_at` on login |
| `server_time()` | `timestamptz` | Current database time |
| `set_updated_at()` | trigger | Maintains `updated_at` |
| `audit_trigger_function()` | trigger | Writes insert/update/delete audit rows; skips updates that only change `updated_at` |
| `find_person_duplicates(...)` | table | Duplicate candidates (phone last 10 digits, email, exact name); security invoker + RLS |
| `protect_person_category_system_key()` | trigger | Blocks setting/changing category `system_key` |
| `sync_confirmed_member_category()` | trigger | Maintains Confirmed member assignment from membership status |
| `enforce_service_session_workflow()` / `enforce_attendance_record_lock()` / `sync_attendance_batches_verification()` | triggers | Attendance workflow, lock and batch verification integrity |
| `record_attendance_batch(...)` | table | Batch/import attendance recording with duplicate skip counts |
| `get_attendance_session_summaries(...)`, `get_attendance_overview(...)`, `get_attendance_breakdown(...)` | table | Permission-checked attendance reporting RPCs |
| `enforce_baptism_registration_rules()`, `enforce_baptism_record_rules()`, `sync_baptism_candidate_on_record()` | triggers | Baptism workflow and candidate sync |
| `generate_fs_enrolment_number()`, `enforce_fs_completion_rules()`, `sync_fs_student_on_completion()` | triggers/functions | Foundation School enrolment numbers and completion/graduate rules |
| `notify_on_task_assignment()` | trigger (security definer) | Creates task-assignment notifications when enabled in `notification_settings` |
| `enforce_ai_report_approval()` | trigger (security definer) | Forces AI report drafts and requires `reports.generate` for approval/rejection |
| `protect_service_type_key()` | trigger (security definer) | Prevents application sessions setting or changing `service_types.system_key` |
| `get_ai_runtime_settings()` | `jsonb` | Returns `ai_settings` only when caller holds `ai.use` |
| `get_workspace_defaults()` | `jsonb` | Returns attendance and Foundation School default objects to active application users |

All helpers use `set search_path = ''` with schema-qualified identifiers. Execution is revoked from `PUBLIC` and `anon`; only the intended roles may execute.

### 7.4 RLS policy summary (selected)

Foundation tables:

| Table | `anon` | `authenticated` SELECT | INSERT | UPDATE | DELETE |
| --- | --- | --- | --- | --- | --- |
| `roles` | no grants | any active user | `system.configure` | `system.configure` | no grant |
| `permissions` | no grants | any active user | `system.configure` | `system.configure` | no grant |
| `users` | no grants | self, or `users.view`/`users.manage` | `users.manage` | `users.manage` | no grant |
| `user_roles` | no grants | self, or `users.view`/`users.manage` | `users.manage` | `users.manage` | `users.manage` |
| `role_permissions` | no grants | any active user | `system.configure` | `system.configure` | `system.configure` |
| `audit_logs` | no grants | `audit_logs.view` | no grant | no grant | no grant |
| `system_settings` | no grants | `settings.view` | `settings.manage` + self `updated_by` | `settings.manage` + self `updated_by` | no grant |

Stage 2 tables (all `anon` access revoked):

| Table | SELECT | INSERT | UPDATE | DELETE |
| --- | --- | --- | --- | --- |
| `person_categories` | `people.view` | `people.manage_categories`, `system_key IS NULL` | same | `people.manage_categories`, `system_key IS NULL` |
| `persons` | `people.view` | `people.create` + self `created_by` | `people.edit` | no grant |
| `person_category_assignments` | `people.view` | `people.manage_categories` + self `assigned_by` + non-Confirmed member | no grant | `people.manage_categories` + non-Confirmed member |
| `membership_records` | `membership.view` | `membership.update_status` + self `created_by` | no grant | no grant |
| `consent_records` | `people.view` | `people.edit` + self `captured_by` | `people.edit` | no grant |
| `administrative_records` | `administration.view` | `administration.manage` + self `created_by` | `administration.manage` | no grant |
| `meetings` | `administration.view` | `administration.manage` + self `recorded_by` | `administration.manage` | no grant |
| `meeting_attendees` | `administration.view` | `administration.manage` | `administration.manage` | `administration.manage` |
| `correspondence` | `administration.view` | `administration.manage` + self `created_by` | `administration.manage` | no grant |

Stage 3–7 policies (summarised; migration SQL is authoritative):

- **Attendance (`0007`):** `service_types` SELECT for `attendance.view` or `settings.view`, writes for `settings.manage`, DELETE only when `system_key IS NULL`. Sessions/records/batches are readable with `attendance.view`; creates/updates are permission-gated (`attendance.create_session`, recording/verification/reopen permissions) and constrained by triggers and row locks. There are no application delete grants except the trusted `service_role` cleanup allowance in `0008`.
- **Evangelism/Baptism (`0009`):** SELECT/manage policies use `evangelism.*` and `baptism.*` permission keys; verification/completion actions require their specific permissions; records are retained.
- **Foundation School (`0010`):** `foundation_school.*` permission keys separate class management, student management, attendance/assessment recording, completion verification and graduation; records retained.
- **Operations (`0011`):** `programmes.*`, `tasks.*`, `documents.*`, `notifications.*`, `reports.*` govern access. Notifications are scoped to the signed-in user; documents metadata is permission-gated and Storage policies keep `admin-documents` private. Tasks/documents/reports are retained; task comments and notifications follow their module policies.
- **AI (`0012`):** `ai_conversations`, `ai_messages` are user-scoped under `ai.use`; `ai_generated_reports` readable under `ai.use`/report permissions, inserts create drafts, updates for approval are enforced by trigger and `reports.generate`. Retained.
- **Settings (`0013`):** `system_settings` as above; `service_types` adds `settings.view` select and `settings.manage` insert/update/delete (seeded keys protected). `get_workspace_defaults()` and `get_ai_runtime_settings()` are narrow `SECURITY DEFINER` readers.

Notes:

- "Active user" means `current_app_user_id() IS NOT NULL`.
- Revoking table privileges from `anon` is deliberate: anonymous visitors cannot even probe internal tables.
- Revoking `DELETE` from `authenticated` on protected tables is deliberate: the UI offers archiving/status changes or deactivation instead of deletion.
- RLS is enabled on every table. Defence-in-depth checks in the application are additional, never a replacement.

## 8. Audit logging

- **Trigger modules:** `users` (`users`), `access` (`roles`, `user_roles`, `role_permissions`), `settings` (`system_settings`, `service_types`), `people` (`person_categories`, `persons`, `person_category_assignments`, `consent_records`), `membership` (`membership_records`), `administration` (`administrative_records`, `meetings`, `meeting_attendees`, `correspondence`), `attendance` (`service_sessions`, `attendance_records`, `attendance_batches`, `service_types`), `evangelism` (evangelism tables), `baptism` (baptism tables), `foundation_school` (Foundation School tables), `programmes`, `tasks` (`tasks`, `task_comments`), `documents` (`documents`, `document_versions`), `reports` (`saved_reports`), `ai` (`ai_conversations`, `ai_messages`, `ai_generated_reports`), and `notifications` where applicable. Migration files define exact trigger coverage.
- **Actions:** `insert`, `update`, `delete` derived from `lower(TG_OP)`.
- **Auth events:** `login` / `logout` with module `auth`, recorded through `record_auth_event()`.
- **Noise control:** updates whose only difference is `updated_at` are skipped.
- **Immutability:** no `INSERT`, `UPDATE`, `DELETE` or `TRUNCATE` grant on `audit_logs` to `authenticated`; RLS has only a SELECT policy requiring `audit_logs.view`. Triggers run as `SECURITY DEFINER` and write regardless.
- **UI:** `/audit-logs` shows the latest 100 events (newest first) with actor, action badge, module, record and a compact before -> after summary. Filtering and pagination are future work.

## 9. Application structure

| Path | Responsibility |
| --- | --- |
| `proxy.ts` | Next.js 16 request proxy entry point (matcher excludes static assets) |
| `lib/supabase/*` | Supabase browser/server/admin clients and proxy session updater |
| `lib/auth/*` | Auth types, permission helpers, session resolution, redirect sanitisation |
| `lib/navigation.ts` | Sidebar groups, items, permission filtering, lookup |
| `lib/validation/*` | Zod schemas for auth, users, common helpers, people, administration, attendance, ministry, foundation school, operations, ai, settings |
| `lib/people*.ts`, `administration*.ts`, `attendance*.ts`, `ministry*.ts`, `foundation-school*.ts`, `operations*.ts`, `ai/*`, `settings*.ts` | Module helpers, parsers, row types and display logic |
| `lib/ai/orchestrator.ts` | Permission-aware intent classification, allow-listed queries/RPCs, optional synthesis, deterministic fallback |
| `lib/settings.ts`, `settings-types.ts`, `settings-runtime.ts` | Setting key constants, defensive parsers, workspace defaults and AI runtime readers |
| `server/actions/*` | Server actions for auth, users, people, administration, attendance, evangelism, baptism, foundation-school, operations, ai and settings |
| `components/layout/app-shell.tsx` | Responsive sidebar + topbar + user menu + sign-out |
| `components/layout/module-placeholder.tsx` | Shared placeholder component (no live module currently uses it; retained for future routes) |
| `components/ui/*` | shadcn/ui primitives and shared field helpers |
| `components/people/*`, `administration/*`, `users/*`, `attendance/*`, `evangelism/*`, `baptism/*`, `foundation-school/*`, `operations/*`, `ai/*`, `settings/*` | Module workspaces and dialogs |
| `app/(auth)/*` | Split-panel authentication screens |
| `app/(dashboard)/*` | Protected layout, dashboard and all live module pages including `/settings` |
| `docs/operations/*` | UAT/launch checklist and security/backup guide |

### Design system

Brand tokens live in `app/globals.css` under `@theme inline` and `:root`:

- Deep Purple `#4B238A` -> primary buttons, active accents
- Royal Purple `#673AB7` -> focus rings, secondary emphasis
- Light Lavender `#F1ECF8` -> secondary/selected surfaces
- Gold `#D4AF37` -> sidebar active marker, brand details, section bullets
- Charcoal `#25232B` -> body text
- Soft Grey `#F5F5F7` -> app canvas
- White -> cards and content surfaces

The sidebar uses a deep purple gradient (`#2E1659`) with white text and gold accents. Geist Sans/Mono are loaded through `next/font/google`. The old template `cacheComponents` / `partialPrefetching` flags were removed from `next.config.ts` to avoid build-time constraints on cookie-based routes.

## 10. Error handling & UX

- `app/error.tsx` - client error boundary with reset and dashboard actions.
- `app/not-found.tsx` - branded 404.
- `app/(dashboard)/loading.tsx` - skeleton for protected routes.
- Server action results use a discriminated union `ActionResult<T>` (`{ ok: true, ... } | { ok: false, message, fieldErrors? }`).
- Toasts (Sonner) confirm mutations; form field errors are shown inline.
- Login/recovery errors are intentionally generic to avoid account enumeration (except the explicit "suspended" notice shown only after valid credentials).

## 11. Testing & CI

- **Unit tests** (`tests/unit`, 98 tests across 11 files): permission helpers, auth/user validation (including signed-in password-change schema), navigation filtering, redirect sanitisation, formatting helpers, people/administration helpers and schemas, attendance helpers/schemas, ministry schemas, Foundation School helpers, operations/reporting helpers, AI intent/permission/settings toggles, and settings parsers/validation.
- **Integration tests** (`tests/integration`, 57 tests across 2 files) run against hosted Supabase using `.env.local`:
  - `rls.test.ts` (29): anonymous denial on internal, Stage 2 and Stage 3 tables and RPCs; optional administrator session checks for identity/permissions, append-only audit logs, duplicate lookup, people protections and the Stage 3 attendance lifecycle, locking, batch/import and reporting rules.
  - `stages4-7.test.ts` (28): anonymous denial on all Stage 4–7 tables and new RPCs; authenticated reads; settings `settings.manage`/self-stamp enforcement; `get_workspace_defaults()`; custom service type lifecycle and protected keys; notification toggle behaviour; AI draft approval trigger.
- **CI** (`.github/workflows/ci.yml`): Node 24, `npm ci`, lint, typecheck, unit tests, production build with placeholder Supabase env values. Live integration tests run locally or in a staging pipeline with secrets.

## 12. Deployment and launch

Target topology: **Vercel** (Next.js) + **Supabase** (hosted Postgres/Auth/Storage).

1. Create a Supabase project per environment (staging/production); apply migrations with `supabase db push` through `0014`.
2. Configure Auth Site URL + redirect URLs (`https://<domain>/auth/callback`), custom SMTP and disable public sign-up.
3. Confirm the private `admin-documents` Storage bucket and policies exist.
4. Set Vercel env vars: `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `NEXT_PUBLIC_SITE_URL`, optional `OPENAI_API_KEY`/`OPENAI_MODEL`.
5. Bootstrap the first Super Administrator via `npm run admin:bootstrap` and rotate the temporary password.
6. Complete the UAT and launch checklist in `docs/operations/uat-and-launch-checklist.md` and verify backups using `docs/operations/security-and-backup.md`.
7. CI runs lint/typecheck/unit/build on every push and PR to `main`.

The service-role key must only be available to the server runtime (never prefixed `NEXT_PUBLIC_`). Supabase's own platform secrets are managed outside this repository.

## 13. Extension guidelines

- Add module tables via new timestamped migration files (never edit applied migrations). Include RLS, grants/revokes, constraints, audit triggers and any platform-managed trigger functions (`SECURITY DEFINER`, empty `search_path`, execute revoked from application roles) in the same migration, following the existing patterns.
- Use permission keys from the seeded catalogue; add new keys with `system.configure` role grants as needed.
- Add server actions that call `getActionUser("<permission>")`, validate with Zod, use the user-scoped client, enforce business rules server-side and call `revalidatePath`.
- Add audit triggers for new sensitive tables using `audit_trigger_function('<module>')`.
- Revoke `DELETE` from `authenticated` for records that must be retained; model history as append-only or archive/status fields.
- Store timestamps as `timestamptz`; interpret `datetime-local` input in `Africa/Lagos` via `lib/format.ts`, and derive date-only defaults with `todayDateOnly()`.
- Register new routes in `lib/navigation.ts` and gate pages with `requirePermission`; add live routes to the dashboard `LIVE_ROUTES` set.
- Add unit tests for pure helpers/schemas and extend `tests/integration/stages4-7.test.ts` (or add a file) with anonymous-denial and authenticated-success/denial probes for each new table and RPC. Document new tables in `docs/data-dictionary/` and cross-cutting choices in `docs/decisions/`.
