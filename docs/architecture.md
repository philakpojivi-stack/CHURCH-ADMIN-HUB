# Architecture — Foundation and Core Administration (Stages 1–2)

This document describes how the Oreyo Church Admin Hub is put together. It reflects the code in this repository at the end of **Stage 2 — Core Administration** (People & Membership and General Administration) built on the Stage 1 foundation, and the hosted Supabase project it targets.

## 1. Context

The application is a private, authenticated administrative workspace for Christ Embassy Oreyo. It is built as a modular monolith:

- **Next.js 16 App Router** renders the interface, hosts server actions and route handlers, and owns session refresh via `proxy.ts`.
- **Supabase** provides PostgreSQL, Auth and PostgREST. The database is the security boundary: every internal table has Row Level Security enabled, anonymous access is revoked, and authorisation helpers evaluate the signed-in user's active status, roles and permissions.

Stage 1 shipped only the platform shell and guarded placeholders. Stage 2 adds the first two operational workspaces — **People & Membership** and **General Administration** — with their own tables, server actions, RLS policies and audit triggers. The remaining ministry and operations routes stay guarded placeholders so navigation and authorisation remain verifiable end to end without partial implementations.

## 2. Container view

```text
┌──────────────────────────── Browser ────────────────────────────┐
│  Login / recovery forms        Admin workspace (AppShell)       │
│  React 19, Tailwind v4,        Dashboard, People, Administration,│
│  shadcn/ui, RHF + Zod          Users, Audit Logs, placeholders  │
└───────────────┬───────────────────────────────┬─────────────────┘
                │ Server Actions / RSC          │ (session cookies)
                ▼                               ▼
┌──────────────────────── Next.js server ────────────────────────┐
│ proxy.ts ── refreshes Supabase session, redirects anon users    │
│ lib/auth/session.ts ── getUser() → profile, roles, permissions  │
│ server/actions/* ── validate (Zod) → authorise → mutate         │
│           │ user-scoped client (RLS enforced)                   │
│           │ admin client (Auth Admin API only, server-only)     │
└───────────┼──────────────────────────────┬──────────────────────┘
            ▼                              ▼
┌────── Supabase PostgREST (RLS) ──┐  ┌── Supabase Auth Admin API ──┐
│ roles, permissions, users,       │  │ createUser, ban/unban,      │
│ user_roles, role_permissions,    │  │ password reset emails       │
│ audit_logs, system_settings,     │  └─────────────────────────────┘
│ people/membership/administration │
└──────────────┬───────────────────┘
               ▼
        PostgreSQL (RLS + SECURITY DEFINER helpers/triggers)
```

## 3. Request lifecycle

### Page request

1. `proxy.ts` matches every non-static route and calls `updateSession()` in `lib/supabase/proxy.ts`.
2. `updateSession()` creates a `@supabase/ssr` server client bound to request/response cookies, calls `supabase.auth.getUser()` and:
   - redirects unauthenticated requests for non-public paths to `/login?next=<pathname>`;
   - redirects authenticated users away from `/`, `/login` and `/forgot-password` to `/dashboard`.
3. The `(dashboard)/layout.tsx` server layout calls `requireActiveUser()`:
   - `getCurrentUser()` (React `cache`d per request) verifies the auth user and loads the app profile with nested roles → role_permissions → permissions;
   - if no auth user or no provisioned profile exists, the session is signed out and the user is redirected to `/login`;
   - if `account_status !== 'active'`, the session is signed out and the user is redirected to `/login?error=suspended`.
4. Navigation is filtered with `filterNavForPermissions(user.permissions)`.
5. Page-level guards call `requirePermission("<key>")`, which redirects to `/unauthorized` when the permission is missing.
6. Pages fetch data with the **user-scoped** server client so RLS applies.

### Server action

1. The action calls `getActionUser("<permission>")`, which returns either the active user or a user-safe error message. It never redirects, so forms can display feedback.
2. Input is validated with Zod (`lib/validation/*`); failures map to field errors.
3. Reads/writes use the user-scoped server client. Role assignments, profile updates, people/membership/consent and administration mutations happen under RLS and fire audit triggers with the acting user's ID. Stage 2 actions always re-run duplicate and integrity checks on the server (for example the duplicate-person lookup and the confirmation-details/category rules) even when the client form already validated them.
4. Only operations that require the Supabase Auth Admin API use the service-role client. No Stage 2 business read or write uses service role.

### Stage 2 page and form flows

- **People register** (`/people`) is a server page that loads categories, filtered people and counts using the user-scoped client, then hands data to client components for tabs, search, the add-person dialog and category management. Creating a person always calls `find_person_duplicates` server-side; when candidates exist the action returns `code: "possible_duplicates"` and requires `confirmDuplicate: true` before inserting.
- **Person profile** (`/people/[id]`) loads the person, assignments, membership history and consent history under RLS. Mutations live in `person-dialogs.tsx`: edit/archive/restore, update membership status, record consent and withdraw consent. After a successful action the client closes the dialog, calls `router.refresh()` and the action calls `revalidatePath` so server-rendered data stays current.
- **General Administration** (`/administration`) is a server page with a client tabbed workspace: Overview (counts and recent items), Administrative records, Meetings & minutes (meeting cards with inline attendee management) and Correspondence. Record/correspondence/meeting dialogs are mounted with explicit keys so form state resets when switching between create and edit targets.
- **Reference numbers** are generated by PostgreSQL column defaults, so the client never supplies them. **Meeting date/time** inputs are converted between Lagos local time and UTC instants on the server (`lagosLocalToIso` / `isoToLagosLocalInput`).

### Email callback

`GET /auth/callback` handles Supabase Auth email links for password reset:

- PKCE flow: `?code=...` → `exchangeCodeForSession(code)`.
- Token-hash flow: `?token_hash=...&type=...` → `verifyOtp(...)`.
- `next` is sanitised by `sanitizeNextPath()` (only internal absolute paths; auth pages fall back to `/dashboard`).
- Failures redirect to `/login?error=link-invalid`.

## 4. Supabase client boundaries

| Client | File | Key | Usage rules |
| --- | --- | --- | --- |
| Browser | `lib/supabase/client.ts` | anon | Available for future client components; not used for privileged operations |
| Server (user-scoped) | `lib/supabase/server.ts` | anon + cookies | All page reads, server action writes, audit actor context |
| Admin (service role) | `lib/supabase/admin.ts` (`server-only`) | service_role | Supabase Auth Admin API (`createUser`, `updateUserById` ban, `deleteUser` rollback) and resolving the signed-in user's own profile; **never** used for general data access |
| Proxy | `lib/supabase/proxy.ts` | anon + request/response cookies | Session refresh and coarse route gate only |

`getCurrentUser()` uses the admin client to read the caller's profile so that a **suspended or unprovisioned** profile can be detected and signed out. This read is scoped strictly to `auth_user_id = auth.getUser().id`; all other data access goes through RLS. RLS helpers themselves also require `account_status = 'active'`, so even a stale session cookie cannot read data after suspension.

## 5. Authentication and account lifecycle

- **No public sign-up.** There is no registration route or Supabase `signUp` call.
- **Provisioning:** `createUserAction` (permission `users.manage`):
  1. validates input (`createUserSchema`);
  2. checks for an existing profile by email and creates the Supabase Auth user with `email_confirm: true` and a temporary password via the Admin API;
  3. inserts the `users` profile row using the user-scoped client (so RLS and audit triggers apply);
  4. inserts `user_roles` rows using the user-scoped client with `assigned_by` set to the acting administrator;
  5. rolls back the auth user and profile if a later step fails.
- **Updates:** `updateUserAction` updates `full_name`, `phone`, `account_status` and role assignments. Changing one's own roles or status is blocked server-side.
- **Suspension:** sets `account_status = 'suspended'` and applies a long Supabase Auth ban (`ban_duration: '876000h'`); reactivation clears the ban. RLS blocks suspended sessions immediately even before their cookie expires, and the dashboard layout signs them out.
- **Accounts are never hard-deleted from the UI**; suspension preserves audit history and referential integrity (`users` DELETE is revoked from authenticated).
- **Password recovery:** `requestPasswordReset` always returns the same generic message; `resetPassword` updates the signed-in recovery session. `signIn` rejects unknown profiles and suspended accounts, then records a `login` event; `signOut` records `logout` before signing out.
- **Password policy:** minimum 8 characters, maximum 72, with lowercase, uppercase and a digit (`passwordSchema`).

## 6. Data model (foundation)

```text
auth.users (Supabase Auth)
   │ 1           0..1
   ▼
users ──────────────< user_roles >────────────── roles
  │ id (PK)              │ user_id, role_id         │ id (PK)
  │ auth_user_id (UQ)    │ assigned_by → users.id   │ role_name (UQ)
  │ full_name            └ assigned_at              │ description
  │ email (unique lower)                            │ is_system_role
  │ account_status                                  └ timestamps
  │ last_login_at
  └ timestamps                    roles >──< role_permissions >──< permissions
                                                              │ permission_key (UQ)
audit_logs                                                    │ module
  user_id → users.id (nullable)                               │ description
  action, module, record_type, record_id
  previous_values jsonb, new_values jsonb
  ip_address, created_at

system_settings
  setting_key (UQ), setting_value jsonb, description,
  updated_by → users.id, created_at, updated_at
```

All primary keys are `uuid` with `gen_random_uuid()`. Timestamps are `timestamptz`. `users.email` has a unique index on `lower(email)`. Active status is constrained to `active` | `suspended`.

See [`data-dictionary/foundation.md`](data-dictionary/foundation.md) for column-level detail.

### 6.1 Stage 2 data model

```text
person_categories ──< person_category_assignments >── persons ──< membership_records
  system_key (UQ)         (person_id, category_id UQ)    │  │
                                                         │  └──< consent_records
                                                         │
                                                         └──< meeting_attendees >── meetings
                                                                                     │
administrative_records (standalone, reference_number)                                │
correspondence (standalone, reference_number)                                        │
                                                              (meeting_attendees also holds attendance_status)
```

- **People side:** `person_categories` (8 seeded standard categories + custom), `persons` (one identity record, `record_status` active/archived), `person_category_assignments` (many-to-many with effective date and assignee; one active row per person/category), `membership_records` (append-only status history; current status is the newest row), `consent_records` (consent events, withdrawal updates the row).
- **Administration side:** `administrative_records` (reference-numbered records), `meetings` (scheduled/held/cancelled, agenda and minutes), `meeting_attendees` (unique meeting+person with invited/present/absent/excused), `correspondence` (incoming/outgoing, open/in_progress/responded/closed, deadline on or after received date).
- **Platform-managed category:** the `confirmed_member` category is inserted or removed only by the `membership_records` AFTER INSERT trigger; RLS blocks direct application assignment/removal. `system_key` cannot be set or changed through application writes.
- **Retention:** physical deletes are revoked for persons, membership records, consent records, administrative records, meetings and correspondence. Meeting attendee rows are the only deletable administrative rows. Archiving a person is the supported alternative to deletion.

Column-level detail: [`data-dictionary/people-administration.md`](data-dictionary/people-administration.md).

## 7. Authorisation model

### 7.1 Permission keys

47 permission keys grouped by module: `system`, `users`, `audit_logs`, `settings`, `administration`, `people`, `membership`, `attendance`, `evangelism`, `baptism`, `foundation_school`, `programmes`, `tasks`, `documents`, `reports`, `ai`, `notifications`. The seed migration is the source of truth.

### 7.2 Roles (seeded defaults)

| Role | Permissions | Intent |
| --- | --- | --- |
| Super Administrator | all 47 | Technical configuration, security, provisioning, maintenance (also holds operational permissions for bootstrap simplicity) |
| General Administration Administrator | 44 (all operational + `users.view`, `audit_logs.view`, `settings.view`) | General Administration Office operations; excluded: `system.configure`, `users.manage`, `settings.manage` |
| Module Administrator | 36 | Manage records in authorised modules; excluded: verification/completion rights (`attendance.verify`, `baptism.verify`, `baptism.complete`, `foundation_school.verify_completion`), `membership.update_status`, `documents.manage`, user/system/audit access |
| Administrative Assistant | 19 | Limited data entry, attendance recording, task progress updates, document upload and viewing |
| Church Leadership Viewer | 13 | Read-only views + `membership.view`, `ai.use`, `notifications.view` |
| Read-only Administrator | 16 | Read-only views including `users.view`, `audit_logs.view`, `settings.view` |

Role assignments and role-permission mappings are configuration data, not hard-coded in application logic; the app only checks permission keys.

### 7.3 Database helpers (SECURITY DEFINER)

| Function | Returns | Semantics |
| --- | --- | --- |
| `current_app_user_id()` | `uuid` | `users.id` where `auth_user_id = auth.uid()` and `account_status = 'active'`; `NULL` otherwise |
| `current_user_has_permission(p_permission text)` | `boolean` | `true` only when the caller is an **active** user and one of their roles grants the key |
| `record_auth_event(p_event text)` | `void` | Records `login`/`logout` in `audit_logs`; on `login` also updates `last_login_at` for active users; raises for invalid event or unprovisioned caller |
| `server_time()` | `timestamptz` | Current database time, granted to authenticated/service_role only |
| `set_updated_at()` | trigger | Maintains `updated_at` |
| `audit_trigger_function()` | trigger | Writes insert/update/delete audit rows; skips updates that only change `updated_at` |
| `find_person_duplicates(p_first_name, p_last_name, p_phone, p_email)` | `table(...)` (`SECURITY INVOKER`, STABLE) | Duplicate candidates for the people register; phone last-10-digit, email and full-name matching with scores 100/80/40; respects RLS on `persons`; execute granted to `authenticated`/`service_role` only |
| `protect_person_category_system_key()` | trigger | Rejects `system_key` on insert and any change to it on update; execute revoked from all application roles |
| `sync_confirmed_member_category()` | trigger (`SECURITY DEFINER`) | On membership insert, adds the `confirmed_member` assignment for a confirmed status or removes it otherwise; execute revoked from all application roles |

All helpers use `set search_path = ''` with schema-qualified identifiers. Execution is revoked from `PUBLIC` and `anon`; only the intended roles may execute.

### 7.4 RLS policy summary

| Table | `anon` | `authenticated` SELECT | INSERT | UPDATE | DELETE |
| --- | --- | --- | --- | --- | --- |
| `roles` | no grants | any active user | `system.configure` | `system.configure` | no grant |
| `permissions` | no grants | any active user | `system.configure` | `system.configure` | no grant |
| `users` | no grants | self, or `users.view`, or `users.manage` | `users.manage` | `users.manage` | no grant |
| `user_roles` | no grants | self, or `users.view`, or `users.manage` | `users.manage` | `users.manage` | `users.manage` |
| `role_permissions` | no grants | any active user | `system.configure` | `system.configure` | `system.configure` |
| `audit_logs` | no grants | `audit_logs.view` | no grant | no grant | no grant |
| `system_settings` | no grants | `settings.view` | `system.configure` | `system.configure` | no grant |

Stage 2 tables (all `anon` access revoked):

| Table | `authenticated` SELECT | INSERT | UPDATE | DELETE |
| --- | --- | --- | --- | --- |
| `person_categories` | `people.view` | `people.manage_categories` + `system_key IS NULL` | `people.manage_categories` | `people.manage_categories` + `system_key IS NULL` |
| `persons` | `people.view` | `people.create` + self `created_by` | `people.edit` | no grant |
| `person_category_assignments` | `people.view` | `people.manage_categories` + self `assigned_by` + non-`confirmed_member` category | no grant | `people.manage_categories` + non-`confirmed_member` category |
| `membership_records` | `membership.view` | `membership.update_status` + self `created_by` | no grant | no grant |
| `consent_records` | `people.view` | `people.edit` + self `captured_by` | `people.edit` | no grant |
| `administrative_records` | `administration.view` | `administration.manage` + self `created_by` | `administration.manage` | no grant |
| `meetings` | `administration.view` | `administration.manage` + self `recorded_by` | `administration.manage` | no grant |
| `meeting_attendees` | `administration.view` | `administration.manage` | `administration.manage` | `administration.manage` |
| `correspondence` | `administration.view` | `administration.manage` + self `created_by` | `administration.manage` | no grant |

Notes:

- "Active user" means `current_app_user_id() IS NOT NULL`.
- Revoking table privileges from `anon` is deliberate: anonymous visitors cannot even probe internal tables.
- Revoking `DELETE` from `authenticated` on protected Stage 2 tables is deliberate: the UI offers archiving/status changes instead of deletion.
- RLS is enabled on every table. Defense-in-depth checks in the application are additional, never a replacement.

## 8. Audit logging

- **Triggers:** `users` (module `users`), `roles`/`user_roles`/`role_permissions` (module `access`), `system_settings` (module `settings`), `person_categories`/`persons`/`person_category_assignments`/`consent_records` (module `people`), `membership_records` (module `membership`), `administrative_records`/`meetings`/`meeting_attendees`/`correspondence` (module `administration`).
- **Actions:** `insert`, `update`, `delete` derived from `lower(TG_OP)`.
- **Stage 2 notes:** membership status changes are `insert` rows only (the table has no update/delete grant); the trigger-driven `confirmed_member` assignment write is audited as a normal assignment `insert`/`delete`; meeting attendee removals are audited deletes; reference numbers and system-managed fields are never updated by application code.
- **Auth events:** `login` / `logout` with module `auth`, recorded through `record_auth_event()`.
- **Noise control:** updates whose only difference is `updated_at` are skipped.
- **Immutability:** no `INSERT`, `UPDATE`, `DELETE` or `TRUNCATE` grant on `audit_logs` to `authenticated`; RLS has only a SELECT policy requiring `audit_logs.view`. Triggers run as `SECURITY DEFINER` and write regardless.
- **UI:** `/audit-logs` shows the latest 100 events (newest first) with actor, action badge, module, record and a compact before → after summary. Filtering and pagination are future work.

## 9. Application structure

| Path | Responsibility |
| --- | --- |
| `proxy.ts` | Next.js 16 request proxy entry point (matcher excludes static assets) |
| `lib/supabase/*` | Supabase clients and proxy session updater |
| `lib/auth/types.ts` | `AccountStatus`, `AppUser`, `AppRole` |
| `lib/auth/permissions.ts` | Pure permission helpers (`hasPermission`, `hasAnyPermission`, `hasAllPermissions`) |
| `lib/auth/session.ts` | `getCurrentUser`, `requireActiveUser`, `requirePermission`, `getActionUser` |
| `lib/auth/redirect.ts` | Post-login redirect sanitisation |
| `lib/navigation.ts` | Sidebar groups, items, permission filtering, lookup |
| `lib/validation/*` | Zod schemas for auth, user management, common date/contact helpers, people and administration |
| `lib/people.ts`, `lib/people-types.ts` | Membership/display helpers and UI row types |
| `lib/administration.ts`, `lib/administration-types.ts` | Option lists, `isCorrespondenceOverdue()`, administration row types |
| `server/actions/auth.ts` | `signIn`, `signOut`, `requestPasswordReset`, `resetPassword` |
| `server/actions/users.ts` | `createUserAction`, `updateUserAction` |
| `server/actions/people.ts` | Duplicate lookup, create/update person, category CRUD, assignment add/remove, membership status append, consent record/withdraw |
| `server/actions/administration.ts` | Record CRUD, meeting CRUD, attendee add/update/remove, correspondence CRUD |
| `components/layout/app-shell.tsx` | Responsive sidebar + topbar + user menu + sign-out |
| `components/layout/module-placeholder.tsx` | Shared placeholder for planned modules |
| `components/ui/field.tsx` | Shared inline field-error and native select classes |
| `components/people/*` | Register view, add-person dialog with duplicate warning, category manager, person profile and dialogs |
| `components/administration/*` | Tabbed administration workspace and record/meeting/correspondence dialogs |
| `components/users/users-view.tsx` | Administrator table, create/edit dialogs |
| `app/(auth)/*` | Split-panel authentication screens |
| `app/(dashboard)/people/page.tsx` | People register loader (tabs, counts, search) |
| `app/(dashboard)/people/[id]/page.tsx` | Person profile loader (UUID guard, membership/consent history) |
| `app/(dashboard)/administration/page.tsx` | Administration loader (records, meetings + attendees, correspondence, person options) |
| `app/(dashboard)/*` | Protected layout and remaining pages |

### Design system

Brand tokens live in `app/globals.css` under `@theme inline` and `:root`:

- Deep Purple `#4B238A` → primary buttons, active accents
- Royal Purple `#673AB7` → focus rings, secondary emphasis
- Light Lavender `#F1ECF8` → secondary/selected surfaces
- Gold `#D4AF37` → sidebar active marker, brand details, section bullets
- Charcoal `#25232B` → body text
- Soft Grey `#F5F5F7` → app canvas
- White → cards and content surfaces

The sidebar uses a deep purple gradient (`#2E1659`) with white text and gold accents. Geist Sans/Mono are loaded through `next/font/google`. The old template `cacheComponents` / `partialPrefetching` flags were removed from `next.config.ts` to avoid build-time constraints on cookie-based routes.

## 10. Error handling & UX

- `app/error.tsx` — client error boundary with reset and dashboard actions.
- `app/not-found.tsx` — branded 404.
- `app/(dashboard)/loading.tsx` — skeleton for protected routes.
- Server action results use a discriminated union `ActionResult<T>` (`{ ok: true, ... } | { ok: false, message, fieldErrors? }`).
- Toasts (Sonner) confirm mutations; form field errors are shown inline.
- Login/recovery errors are intentionally generic to avoid account enumeration (except the explicit "suspended" notice shown only after valid credentials).

## 11. Testing & CI

- **Unit tests** (`tests/unit`, 44 tests across 6 files): permission helpers, foundation/user/auth Zod schemas, navigation filtering and route map, redirect sanitisation, formatting helpers, plus Stage 2 people helpers, membership/category/consent validation, duplicate-free date helpers, Lagos datetime conversion, overdue rule and administration schemas.
- **Integration tests** (`tests/integration/rls.test.ts`, 22 tests): run against hosted Supabase using `.env.local`:
  - anonymous SELECT on all internal tables is denied (foundation plus Stage 2 tables), as are Stage 2 RPC calls;
  - anonymous calls to `current_app_user_id`, `current_user_has_permission`, `record_auth_event` and `server_time` fail;
  - anonymous inserts into `system_settings`, `audit_logs` and Stage 2 tables fail;
  - optional administrator session tests (set `RLS_TEST_ADMIN_EMAIL` and `RLS_TEST_ADMIN_PASSWORD`): identity and permission resolution, `server_time`, 6 seeded roles, audit log read allowed, direct audit insert/delete denied, `record_auth_event('login')` succeeds; Stage 2 probes verify the 8 seeded categories, duplicate-lookup RPC, empty reads on new tables, revoked deletes/updates, blocked direct `confirmed_member` assignment and immutable `system_key`.
- **CI** (`.github/workflows/ci.yml`): Node 24, `npm ci`, lint, typecheck, unit tests, production build with placeholder Supabase env values.

## 12. Deployment

Target topology: **Vercel** (Next.js) + **Supabase** (hosted Postgres/Auth).

1. Create a Supabase project per environment (staging/production); apply migrations with `supabase db push`.
2. Configure Auth Site URL + redirect URLs (`https://<domain>/auth/callback`) and SMTP.
3. Set Vercel env vars: `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `NEXT_PUBLIC_SITE_URL`.
4. Bootstrap the first Super Administrator via `npm run admin:bootstrap`.
5. CI runs lint/typecheck/unit/build on every push and PR to `main`.

The service-role key must only be available to the server runtime (never prefixed `NEXT_PUBLIC_`). Supabase's own platform secrets are managed outside this repository.

## 13. Extension guidelines for later stages

- Add module tables via new timestamped migration files (never edit applied migrations). Include RLS, grants/revokes, constraints, audit triggers and any platform-managed trigger functions (`SECURITY DEFINER`, empty `search_path`, execute revoked from application roles) in the same migration, following the 0005/0006 pattern.
- Use permission keys from the seeded catalogue; add new keys with `system.configure` role grants as needed.
- Add server actions that call `getActionUser("<permission>")`, validate with Zod, use the user-scoped client, enforce business rules server-side (never rely on client-side checks alone) and call `revalidatePath`.
- Add audit triggers for new sensitive tables using `audit_trigger_function('<module>')`.
- Revoke `DELETE` from `authenticated` for records that must be retained; where history matters, model append-only rows as Stage 2 does for membership.
- Store timestamps as `timestamptz`; interpret `datetime-local` input in `Africa/Lagos` via `lib/format.ts`, and derive date-only defaults with `todayDateOnly()`.
- Register new routes in `lib/navigation.ts` and gate placeholder/live pages with `requirePermission`.
- Keep all module routes inside `(dashboard)` so they inherit the shell, session check and navigation.
- Add unit tests for pure helpers/schemas and extend `tests/integration/rls.test.ts` with anonymous-denial and authenticated-success/denial probes for each new table and RPC. Document every new table in `docs/data-dictionary/` and record cross-cutting choices in `docs/decisions/`.
