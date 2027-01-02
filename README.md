# Oreyo Church Admin Hub

Private church administration and operations management platform for **Christ Embassy Oreyo**.

Built from the approved Development Blueprint and Implementation Plan. The application now contains all seven delivery stages:

- **Stage 1 - Foundation:** application shell, brand design system, private authentication, role-based access control, PostgreSQL Row Level Security (RLS), append-only audit logs and administrator provisioning.
- **Stage 2 - Core Administration:** People & Membership and General Administration.
- **Stage 3 - Church Attendance:** service types, service sessions, attendance registers, register verification workflow, attendance reporting and export.
- **Stage 4 - Evangelism & Baptism:** outreach activities and new people met, Call/Text actions, push to Cell Ministry membership, member follow-up assignments and records, baptism candidates/sessions/registrations/records.
- **Stage 5 - Loveworld Foundation School:** classes, students, lessons, attendance, assessments, completions and graduates.
- **Stage 6 - Operations, Reporting & AI:** programmes, tasks, documents, notifications, saved reports, CSV/print exports and the permission-aware AI Administrative Assistant.
- **Stage 7 - Settings & Launch Readiness:** live System Settings workspace, service type management, attendance and Foundation School defaults, notification and AI toggles, data-retention guidance plus UAT/security/backup launch documentation.

> **Private application.** There is no public sign-up. Accounts are provisioned only by an authorised administrator.

---

## Delivered scope by stage

### Stage 7 - System Settings and launch hardening

- **Settings workspace (`/settings`)** with five tabs: Overview, Church & Defaults, Service Types, Notifications & AI, and Retention & Access.
- **Church information** (`church_information`): name, address, contact details and website, validated with Zod and audited.
- **Service types** (`service_types`): manage custom service types and edit/deactivate seeded types. Platform `system_key` values are trigger-protected and seeded types cannot be deleted; custom types used by a session cannot be deleted (deactivate instead). Names are case-insensitively unique.
- **Attendance defaults** (`attendance_settings`): default service type, start/end time and venue prefill new service session forms. Existing sessions are never changed.
- **Foundation School defaults** (`foundation_school_settings`): default class level and student status prefill new class/student forms. Existing records are never changed.
- **Notification settings** (`notification_settings`): database trigger respects the task-assignment notification toggle; existing notifications are retained when disabled.
- **AI settings** (`ai_settings`): optionally disable external AI synthesis or hide recommendations for all users; deterministic verified summaries and permissions remain unchanged.
- **Data retention and access governance** tab: explains the append-only, archive-first retention posture, shows the editable role permission matrix (requires `system.configure`; the Super Administrator role stays locked to full access) and links to user management, audit logs and membership categories.
- **Hardening migration `0013`** replaces `system.configure` settings write policies with `settings.manage` + self `updated_by`, adds service-type management policies and key protection, updates the notification trigger and adds the permission-scoped `get_ai_runtime_settings()` RPC.
- **Migration `0014`** adds `get_workspace_defaults()` so active operational users can prefill forms without read access to the whole `system_settings` table.
- **Launch documentation:** `docs/operations/uat-and-launch-checklist.md`, `docs/operations/security-and-backup.md`, ADR 0007 and a Stages 4–7 data dictionary.

### Stage 6 - Operations, Reporting and AI

- **Programmes** (`/programmes`): church programmes, calendar/status and programme assignments.
- **Tasks** (`/tasks`): assigned tasks with priority, due date, status, module links and comments; overdue visibility; task-assignment notifications.
- **Documents** (`/documents`): private `admin-documents` Storage bucket, categories, version history and short-lived signed downloads gated by `documents.download`.
- **Notifications** (`/notifications`): per-user in-app notifications with read state.
- **Reports** (`/reports`): permission-scoped standard reports, saved report definitions, CSV exports (permission-gated) and print/PDF via the browser.
- **AI Assistant** (`/ai-assistant`): permission-aware natural-language queries over allow-listed reporting tools/RPCs, verified facts with source traceability, optional OpenAI synthesis using aggregated non-PII facts only, deterministic fallback without an API key, and human-approved draft reports (`reports.generate` required for approval).

### Stage 5 - Discipleship Schools (formerly Loveworld Foundation School)

- **Discipleship Schools (`/foundation-school`)**: tabbed workspace for Overview, Member Backend, Cell Members, Classes, Students, Lessons, Attendance, Assessments and Completions & Graduates across **New Members School**, **Foundation School** and **School of Discipleship**.
- **Role ownership:** only the **Discipleship and Foundation School Manager** can create or edit classes and lessons, edit students, record attendance/assessments and submit completions. **Cell Leaders** can enrol their own Cell Ministry members or brand-new non-member students (creating the central person record automatically); their enrolments stay **pending** until the Discipleship and Foundation School Manager confirms them, and Cell Leaders cannot create classes/lessons or edit attendance/progress. **Super Administrators** see the full backend record for every enrolled member plus registered Cell Ministry members not yet enrolled, and verify or unverify completions and graduate records.
- **Enrolment picker:** choosing an existing student lists accessible Cell Ministry members (for restricted ministry roles only their own cell), and students who are not church members can be enrolled directly with name, phone, email and class cohort.
- **Automatic completion:** when every non-cancelled lesson in a class is completed and the student is marked present for each, the student is automatically marked complete and a completion record is generated for Super Administrator verification. Pending enrolments are excluded from progress and automatic completion until confirmed. Cell Ministry member progress derives from school records, including an overall three-school status, and newly registered members begin tracked at `not_started`.
- Database-generated enrolment numbers (`FS-YYYY-####`), unique person/class enrolment, unique student/lesson attendance, permission-gated completion verification and graduate records. Migration `0026` adds manager-only class/lesson RLS, view-only Cell Leader grants, automatic completion triggers, overall member progress and the extended Cell Ministry progress RPC. Migration `0027` adds Cell Leader enrolment permission, new non-member student enrolment RPC, pending/confirmed enrolment workflow, manager confirmation RLS/trigger and pending-safe progress sync.

### Stage 4 - Evangelism and Baptism

- **Evangelism (`/evangelism`)**: activities, **New People** met during outreach (name, phone, email and outreach details without needing an existing People record), one-tap **Call/Text** buttons (`tel:`/`sms:`), and **Push to Cell Ministry** for people who start attending. Cell Leaders with a manageable cell can push a contact into Cell Ministry: the app creates or reuses the linked central person, adds the cell member, marks the contact connected and records push metadata (cleared if the member is later removed). **Member Follow-up** is only for Cell Ministry members, with assignments, outcomes and overdue views. Migration `0025` adds these capabilities.
- **Baptism (`/baptism`)**: candidates, sessions, registrations and completion records with separate permissions for recording, verification and completion. Tracking is administrative only and does not infer spiritual eligibility.

### Stage 3 - Church Attendance

- **Attendance (`/attendance`, `/attendance/sessions`, `/attendance/register`, `/attendance/reports`)**: service sessions, register workflow (`draft` -> `submitted` -> `complete`/`cancelled`, return/reopen/cancel), manual/batch/import recording, verification locks, unique person/session attendance and reporting RPCs.
- Blueprint rules enforced: only complete/verified registers count in official reports; missing records are never treated as absence; attendance never changes membership; entries and unique attendees are counted separately; visitor registration runs duplicate checks first; reports filter by date and service type; attendance history appears on person profiles; export requires `attendance.export`; QR check-in remains deferred.
- Seeded service types: Sunday Service, Wednesday Service, Special Church Service, Special Programme and Other approved service (managed via Settings in Stage 7).
- **Cell Ministry (`/cell-ministry`)**: Cell Leaders manage their own cell (name, description, deletion), members and attendance; Cell Ministry Managers cover every cell, and Super Administrators can edit or delete any cell while confirming/verifying member entries. Phone and birthday are required for every cell member, and each member must be explicitly marked present or absent before an attendance summary is saved. Migration `0028` grants cell deletion with the same ownership rules as cell edits (cascading members, attendance and progress).

### Stage 2 - Core Administration

- **People & Membership** (`/people`, `/people/[id]`): searchable, paginated register (25 records per page) with category tabs, duplicate-detected person creation, profile, archive/restore, custom category management, append-only membership history with automatic Confirmed member category sync, and consent records. Person profiles include permission-filtered **Ministry history**: evangelism contacts, follow-up assignments/outcomes, baptism candidate/session records and Foundation School enrolments (alongside attendance history).
- **General Administration** (`/administration`): administrative records (`ORE-ADM-YYYY-####`), meetings and minutes with Lagos-local time and attendee lists, and correspondence (`ORE-COR-YYYY-####`) with deadlines/overdue badges.
- People, membership, consent, records, meetings and correspondence are retained (no application delete grants except meeting attendee removal for corrections and cell deletion in Cell Ministry).

### Stage 1 - Foundation

- **Private authentication:** email/password sign-in, forgot-password and reset-password flows, no sign-up route. Password recovery uses Supabase Auth email links through `/auth/callback`. Signed-in administrators can change their own password from the account menu (top-right) by confirming their current password — useful for replacing a temporary bootstrap password without email.
- **Authorisation in depth:** `proxy.ts` refreshes sessions and blocks unauthenticated navigation; dashboard layouts and pages gate routes by permission; server actions re-check permissions; PostgreSQL RLS is the final boundary for every query.
- **Roles & permissions:** 6 seeded roles and 47 permission keys matching the blueprint permission matrix. `system.configure` holders can edit role grants in Settings > Retention & Access (audited; Super Administrator locked; self-lockout guard). Suspended accounts are denied by RLS helpers, the server session layer and Supabase Auth bans.
- **Administrator provisioning:** Super Administrators (or any role with `users.manage`) create accounts, edit profiles, assign roles and suspend/reactivate accounts. Administrators cannot change their own roles/status.
- **Append-only audit logs:** triggers record changes across all modules; sign-in/sign-out events use `record_auth_event()`. Application sessions cannot write audit rows. `/audit-logs` supports module/action/actor/date filters, server-side pagination (50 per page) and batched CSV export (up to 5,000 matching events) for `audit_logs.view` holders.
- **Brand design system:** Deep Purple `#4B238A`, Royal Purple `#673AB7`, Light Lavender `#F1ECF8`, Gold `#D4AF37`, Charcoal `#25232B`, Soft Grey `#F5F5F7` and white, wired through tokens in `app/globals.css`.
- **No fabricated data:** the hosted database contains only seeded configuration (roles, permissions, categories, service types) and the bootstrap administrator. Test/browser artifacts are cleaned after verification.

---

## Tech stack

| Layer | Technology |
| --- | --- |
| Framework | Next.js 16.5 (App Router, Turbopack, React 19.3, TypeScript strict) |
| Styling / UI | Tailwind CSS v4, shadcn/ui (`radix-nova`), Lucide icons, Sonner toasts |
| Forms / validation | React Hook Form + Zod |
| Backend | Supabase (PostgreSQL, Auth, Storage, PostgREST/RLS) |
| Database | Versioned SQL migrations in `supabase/migrations/` |
| Tests | Vitest unit tests + live RLS/workflow integration checks |
| CI | GitHub Actions (`.github/workflows/ci.yml`) |

---

## Quick start

### Prerequisites

- Node.js 24+ and npm 11+
- A Supabase project (hosted) and the Supabase CLI logged in (`supabase login`)
- Git

### 1. Install dependencies

```bash
npm install
```

### 2. Configure environment variables

Copy `.env.example` to `.env.local` and fill in the values from your Supabase project:

```bash
cp .env.example .env.local
```

| Variable | Where it is used | Notes |
| --- | --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL` | Browser + server | Project URL, e.g. `https://<ref>.supabase.co` |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Browser + server | Public anon/publishable key |
| `SUPABASE_SERVICE_ROLE_KEY` | Server only | Used for Supabase Auth Admin API provisioning and resolving the signed-in profile. **Never expose to the browser.** |
| `SUPABASE_DB_PASSWORD` | CLI only (optional) | Database password for `supabase db push`; the CLI prompts if not exported |
| `NEXT_PUBLIC_SITE_URL` | Server | Public origin used in password-reset redirect links (e.g. `http://localhost:3000`) |
| `OPENAI_API_KEY` | Server only (optional) | Enables optional OpenAI synthesis for the AI Assistant when `ai_settings.synthesisEnabled` is true; otherwise deterministic mode |
| `OPENAI_MODEL` | Server only (optional) | Model override for OpenAI synthesis (default `gpt-4o-mini`) |

`.env.local` is gitignored. Never commit real keys.

### 3. Apply database migrations

```bash
supabase link --project-ref <your-project-ref>
npm run db:push
```

`npm run db:push` runs `supabase db push --remote`. The CLI prompts for your database password; press Enter, or export `SUPABASE_DB_PASSWORD` before running it.

Migrations apply in order (`0001` -> `0014`):

| Migration | Purpose |
| --- | --- |
| `20261229000001_platform_identity.sql` | `roles`, `permissions`, `users`, `user_roles`, `role_permissions`, RLS helpers and policies |
| `20261229000002_seed_roles_permissions.sql` | 6 roles, 47 permissions and the blueprint permission matrix |
| `20261229000003_audit_and_settings.sql` | `audit_logs`, `system_settings`, audit triggers, `record_auth_event()`, `server_time()` |
| `20261229000004_harden_function_grants.sql` | Revokes default `PUBLIC` function execution and limits `server_time()` to authenticated sessions |
| `20261230000005_people_membership.sql` | `person_categories` (8 seeded), `persons`, assignments, membership history, consent, duplicate lookup, confirmation-category sync, audit and RLS |
| `20261230000006_general_administration.sql` | `administrative_records`, `meetings`, `meeting_attendees`, `correspondence`, reference sequences, audit and RLS |
| `20261230000007_church_attendance.sql` | `service_types` (5 seeded), `service_sessions`, `attendance_batches`, `attendance_records`, register workflow/locks, batch RPC, reporting RPCs, audit and RLS |
| `20261230000008_attendance_service_role_cleanup.sql` | Allows attendance cleanup deletes only for trusted `service_role` |
| `20261230000009_evangelism_and_baptism.sql` | Evangelism activities/contacts, follow-up assignments/records, baptism candidates/sessions/registrations/records, audit and RLS |
| `20261230000010_foundation_school.sql` | Foundation School classes/students/lessons/attendance/assessments/completions/graduates, enrolment numbers, audit and RLS |
| `20261230000011_operations_and_reporting.sql` | Programmes/assignments, tasks/comments, documents/versions, notifications, saved reports, task-notification trigger, audit and RLS |
| `20261230000012_ai_assistant.sql` | AI conversations/messages/generated reports, approval enforcement trigger, audit and RLS |
| `20261230000013_settings_and_hardening.sql` | `settings.manage` authority over `system_settings`, service type management with protected system keys, notification-aware task trigger, `get_ai_runtime_settings()` |
| `20261230000014_workspace_defaults.sql` | `get_workspace_defaults()` RPC exposing only attendance and Foundation School defaults to active users |

Never edit an applied migration; add a new timestamped migration instead.

### 4. Bootstrap the first Super Administrator

Accounts cannot self-register. Create the first administrator from your machine with the service-role key:

```bash
npm run admin:bootstrap -- --name "Full Name" --email "admin@example.com" --password "StrongPass1"
```

- Password must be 8–72 characters with uppercase, lowercase and a number.
- The script is safe to re-run: it reuses an existing auth user/profile and only ensures the `Super Administrator` role assignment.
- Share the temporary password securely and ask the administrator to change it via the account menu -> **Change password** (or via **Forgot password** / Supabase Auth).

### 5. Run locally

```bash
npm run dev
```

Open [http://localhost:3000](http://localhost:3000). You will be redirected to `/login`.

---

## Supabase Auth and Storage configuration

In the Supabase dashboard:

- **Authentication -> URL Configuration**: set **Site URL** to your production URL (or `http://localhost:3000` locally) and add `<NEXT_PUBLIC_SITE_URL>/auth/callback` to **Redirect URLs** for each environment.
- **Email delivery**: password reset uses Supabase Auth email. Configure custom SMTP in production for reliable delivery.
- **Public sign-up**: not used by the application; disable "Allow new users to sign up" in Supabase Auth settings as an extra safeguard.
- **Storage**: migration `0011` creates the private `admin-documents` bucket (`public = false`). Confirm it exists after migrations and keep it private; downloads use short-lived signed URLs after `documents.download` checks.

---

## Scripts

| Command | Description |
| --- | --- |
| `npm run dev` | Start the development server |
| `npm run build` | Production build |
| `npm run start` | Start the production server |
| `npm run lint` | ESLint (Next.js + TypeScript rules) |
| `npm run typecheck` | `tsc --noEmit` |
| `npm test` | Vitest unit tests |
| `npm run test:integration` | Live RLS/workflow integration tests against the linked Supabase project |
| `npm run test:watch` | Vitest watch mode |
| `npm run db:push` | Apply migrations to the linked remote Supabase project |
| `npm run admin:bootstrap -- ...` | Create/reuse the bootstrap Super Administrator |

### Tests

**Unit tests:** `npm test` runs 107 tests across 12 files covering permissions, navigation, auth/user validation (including signed-in password changes), people/administration, attendance, ministry (evangelism/baptism), Foundation School, operations/reporting, AI assistant, settings helpers/schemas, audit filters/CSV export and permission-matrix helpers.

**Integration tests:** `npm run test:integration` reads `.env.local` and runs two files:

- `tests/integration/rls.test.ts` (29 tests): anonymous denial on internal/Stage 2/Stage 3 tables and RPCs, plus optional authenticated administrator Session tests for identity/permissions, append-only audit logs, duplicate lookup, people protections and the Stage 3 attendance lifecycle/locking/reporting rules.
- `tests/integration/stages4-7.test.ts` (28 tests): anonymous denial across all Stage 4–7 tables and new RPCs, authenticated reads, settings authority/self-stamp, service-type key protection and custom CRUD, notification toggle behaviour, and AI draft report approval enforcement.

To enable authenticated checks:

```powershell
$env:RLS_TEST_ADMIN_EMAIL = "admin@example.com"
$env:RLS_TEST_ADMIN_PASSWORD = "<password>"
npm run test:integration
```

The hosted Supabase endpoint can be slow; if requests time out due to network latency, re-run with a longer timeout and optionally one file at a time:

```powershell
npx vitest run tests/integration/rls.test.ts --testTimeout=120000
npx vitest run tests/integration/stages4-7.test.ts --testTimeout=120000
```

CI intentionally runs only lint, typecheck, unit tests and the production build (no live project secrets).

---

## Application map

| Route | Access | Status |
| --- | --- | --- |
| `/login`, `/forgot-password`, `/reset-password` | Public (recovery/auth only) | Live |
| `/auth/callback` | Public route handler | Live |
| `/dashboard` | Any active administrator | Live |
| `/users` | `users.view` (manage requires `users.manage`) | Live |
| `/audit-logs` | `audit_logs.view` | Live (latest 100 events) |
| `/settings` | `settings.view` (manage requires `settings.manage`) | Live - church info, service types, defaults, notifications/AI, retention |
| `/administration` | `administration.view` (manage requires `administration.manage`) | Live |
| `/people` | `people.view` (categories require `people.manage_categories`) | Live |
| `/people/[id]` | `people.view` (edit `people.edit`; membership `membership.*`) | Live |
| `/attendance` | `attendance.view` | Live - overview, tabs to sessions/register/reports |
| `/attendance/sessions` | `attendance.view` (create requires `attendance.create_session`) | Live |
| `/attendance/register` | `attendance.view` (record/verify/reopen per permission) | Live |
| `/attendance/reports` | `attendance.view` (export requires `attendance.export`) | Live |
| `/evangelism` | `evangelism.view` | Live |
| `/baptism` | `baptism.view` | Live |
| `/foundation-school` | `foundation_school.view` | Live |
| `/programmes` | `programmes.view` | Live |
| `/tasks` | `tasks.view` | Live |
| `/documents` | `documents.view` | Live |
| `/notifications` | `notifications.view` | Live |
| `/reports` | module `.view`; save requires `reports.generate`; export `reports.export` | Live |
| `/ai-assistant` | `ai.use` | Live |
| `/unauthorized` | Any active administrator | Access-denied screen |

Sidebar groups: **Overview**, **Ministry & Records**, **Operations**, **Governance**. Items are filtered by effective permissions; visiting an unpermitted route server-side redirects to `/unauthorized`.

---

## Seeded roles

| Role | Summary |
| --- | --- |
| Super Administrator | All 47 permissions - technical configuration, security, provisioning and maintenance |
| General Administration Administrator | All operational module permissions; cannot configure the system, manage users or change settings |
| Church Leadership Viewer | Read-only oversight across modules and reports (`*view`, `membership.view`, `ai.use`, `notifications.view`) |
| Module Administrator | Manage records in authorised modules; verification/completion and membership status updates excluded |
| Administrative Assistant | Limited data entry, attendance recording, task progress updates, document upload and viewing |
| Read-only Administrator | View-only across modules including users, audit logs and settings |

Role grants are **proposed system defaults** that the church can adjust. Only Super Administrator holds `settings.manage` and `system.configure` by default. Role/permission mappings remain migration-managed configuration; the app checks permission keys only. See `docs/decisions/0001-foundation.md`.

---

## Security model (summary)

1. **Proxy (`proxy.ts`)** refreshes the Supabase session cookie and redirects unauthenticated visitors to `/login`.
2. **Server session (`lib/auth/session.ts`)** resolves the auth user into an active app profile with roles/permissions. Missing or suspended profiles are signed out immediately.
3. **Route guards** call `requirePermission()` in pages; **server actions** call `getActionUser()` before validating input and mutating data.
4. **User-scoped Supabase client** performs all business reads/writes, so RLS is always enforced. Suspended/unprovisioned sessions resolve to no app user in RLS helpers.
5. **Service-role client** (`lib/supabase/admin.ts`, `server-only`) is used only for Supabase Auth Admin API calls and resolving the signed-in user's own profile. It is never used for general business data access.
6. **Suspension** sets `account_status = 'suspended'`, applies a Supabase Auth ban and immediately cuts off data access because RLS helpers require `active` status.
7. **Settings authority** requires `settings.manage` and self `updated_by`; settings rows cannot be deleted by application sessions; seeded service type `system_key` values cannot be created or changed by application sessions.
8. **Audit logs** are append-only: authenticated sessions have no INSERT/UPDATE/DELETE grants; rows are written by `SECURITY DEFINER` triggers and `record_auth_event()`, including all module tables from Stages 2–7.
9. **Blueprint data protections:** missing attendance is never absence; only complete/verified registers count; attendance never changes membership; confirmed-member category is trigger-managed; people are archived; membership history is append-only; AI draft reports always start as drafts and require `reports.generate` to approve; documents are private with signed, permission-gated downloads.

Full details: [`docs/architecture.md`](docs/architecture.md).

---

## Project structure

```text
oreyo-admin-hub/
├─ app/
│  ├─ (auth)/                 # Login, forgot password, reset password
│  ├─ (dashboard)/            # Protected shell, dashboard, all module workspaces and settings
│  ├─ auth/callback/route.ts  # Supabase email-link callback
│  ├─ layout.tsx, globals.css, error.tsx, not-found.tsx
├─ components/
│  ├─ auth/, brand/, layout/, ui/
│  ├─ people/, administration/, users/
│  ├─ attendance/, evangelism/, baptism/, foundation-school/
│  ├─ operations/, ai/, settings/
├─ lib/
│  ├─ auth/, supabase/, validation/
│  ├─ ai/                     # Orchestrator, types, permission-aware query tools
│  ├─ settings.ts, settings-types.ts, settings-runtime.ts
│  ├─ attendance*.ts, ministry*.ts, foundation-school*.ts, operations*.ts
│  ├─ navigation.ts, format.ts, action-result.ts, env.ts, utils.ts
├─ server/actions/            # Server actions per module (auth, users, people, administration, attendance, evangelism, baptism, foundation-school, operations, ai, settings)
├─ supabase/migrations/       # Versioned SQL migrations 0001 -> 0014
├─ scripts/create-super-admin.mjs
├─ tests/unit, tests/integration
├─ docs/
│  ├─ architecture.md
│  ├─ data-dictionary/
│  ├─ decisions/
│  └─ operations/             # UAT/launch checklist, security & backup guide
├─ proxy.ts
└─ .github/workflows/ci.yml
```

---

## Documentation

- [Architecture](docs/architecture.md)
- [Foundation data dictionary](docs/data-dictionary/foundation.md)
- [People, Membership & General Administration data dictionary](docs/data-dictionary/people-administration.md)
- [Attendance data dictionary](docs/data-dictionary/attendance.md)
- [Stages 4–7 data dictionary (Ministry, Foundation School, Operations, AI & Settings)](docs/data-dictionary/ministry-operations-ai.md)
- [Decision record 0001 - Foundation](docs/decisions/0001-foundation.md)
- [Decision record 0002 - People, Membership & General Administration](docs/decisions/0002-people-administration.md)
- [Decision record 0003 - Attendance](docs/decisions/0003-attendance.md)
- [Decision record 0004 - Ministry Administration](docs/decisions/0004-ministry-administration.md)
- [Decision record 0005 - Operations and Reporting](docs/decisions/0005-operations-and-reporting.md)
- [Decision record 0006 - AI Assistant](docs/decisions/0006-ai-assistant.md)
- [Decision record 0007 - Settings and Launch Readiness](docs/decisions/0007-settings-and-launch-readiness.md)
- [UAT and production launch checklist](docs/operations/uat-and-launch-checklist.md)
- [Security, secrets and backup guide](docs/operations/security-and-backup.md)

---

## Deferred scope and operational launch tasks

The application code through Stage 7 is complete. The following items are intentionally deferred or remain operational launch tasks:

- **Operational before live use:** UAT execution and sign-off, production Vercel deployment/domain/TLS, production Supabase project with backups/PITR, real SMTP, bootstrap password rotation, final privacy/data-retention approval. See `docs/operations/uat-and-launch-checklist.md`.
- **Deferred features:** QR check-in for attendance; pagination/virtualisation for very large attendance registers and session summaries plus background report exports at scale (the people register is paginated and audit logs support filtering, pagination and batched CSV export); automated retention/purge jobs (intentionally disabled pending an approved schedule); native mobile/offline mode.
- **Post-Stage-7 enhancements delivered:** self-service password change; person-profile ministry history (evangelism, baptism, Foundation School); audit log filtering, pagination and CSV export; editable role permission matrix; people register pagination.
- No fabricated data is shipped; the database starts with seeded configuration and only the bootstrap administrator.
