# Oreyo Church Admin Hub

Private church administration and operations management platform for **Christ Embassy Oreyo**.

Built from the approved Development Blueprint and Implementation Plan. This repository currently contains **Stage 1 — Foundation** (application shell, brand design system, private authentication, role-based access control, PostgreSQL Row Level Security (RLS), append-only audit logs, administrator provisioning) and **Stage 2 — Core Administration** (People & Membership and General Administration). The remaining ministry and operations modules are permission-guarded placeholders ready for later stages.

> **Private application.** There is no public sign-up. Accounts are provisioned only by an authorised administrator.

---

## Stage 2 scope delivered — Core Administration

- **People & Membership** (`/people` and `/people/[id]`)
  - Searchable central register with tabs for all people, confirmed members, each active category and archived records, plus live counts.
  - Add-person dialog with **server-enforced duplicate detection** (normalised phone last 10 digits, email, exact name). Potential matches are shown for review and creation requires an explicit **Create anyway** confirmation.
  - Person profile with edit, archive/restore and a full category list. People are archived rather than deleted.
  - Category management: the 8 standard Blueprint categories are seeded; custom categories can be added, renamed and deleted when unused. Platform-managed `system_key` values are protected; **Confirmed member** is maintained automatically from membership status and cannot be assigned or removed manually.
  - Append-only membership history with six statuses. `Confirmed member` requires a confirmation date and confirming authority, and the database trigger syncs the category at the same time.
  - Consent records with granted / declined / withdrawn states; withdrawal keeps the row for history.
- **General Administration** (`/administration`)
  - Tabbed Overview, Administrative records, Meetings & minutes and Correspondence workspaces.
  - Administrative records with database-assigned references (`ORE-ADM-YYYY-####`), title, category, record date and description.
  - Meetings with Lagos-local date/time (WAT, UTC+1), venue, agenda, minutes, status (`scheduled` / `held` / `cancelled`) and an attendee list linked to the people register with statuses `invited`, `present`, `absent`, `excused`. Attendees can be added, updated or removed to correct a list.
  - Correspondence with database-assigned references (`ORE-COR-YYYY-####`), direction, sender/recipient, received date, optional deadline (cannot precede the received date), status and notes. Open items past their deadline show an **Overdue** badge.
  - Records, meetings and correspondence are never deleted; changes and attendee removals are captured in the append-only audit log.
- **Authorisation & data integrity** — Stage 2 server actions re-check `people.*`, `membership.*` and `administration.*` permissions; PostgreSQL RLS and audit triggers cover all nine new tables. Direct assignment of the `confirmed_member` category and deletes of people, membership, consent, records, meetings and correspondence are blocked at the database layer.
- **No fabricated data** — temporary records created during pre-release browser verification were removed after testing (including their verification audit rows) and Stage 2 reference sequences were reset; the database contains only configuration data and the bootstrap administrator.

Documentation: [People & Administration data dictionary](docs/data-dictionary/people-administration.md) and [Decision record 0002](docs/decisions/0002-people-administration.md).

---

## Tech stack

| Layer | Technology |
| --- | --- |
| Framework | Next.js 16.5 (App Router, Turbopack, React 19.3, TypeScript strict) |
| Styling / UI | Tailwind CSS v4, shadcn/ui (`radix-nova`), Lucide icons, Sonner toasts |
| Forms / validation | React Hook Form + Zod |
| Backend | Supabase (PostgreSQL, Auth, PostgREST/RLS) |
| Database | Versioned SQL migrations in `supabase/migrations/` |
| Tests | Vitest (unit) + live RLS integration checks |
| CI | GitHub Actions (`.github/workflows/ci.yml`) |

---

## Foundation scope delivered

- **Private authentication** — email/password sign-in, forgot-password and reset-password flows, no sign-up route. Password recovery uses Supabase Auth email links through `/auth/callback`.
- **Authorisation in depth** — the Next.js `proxy.ts` refreshes sessions and blocks unauthenticated navigation; dashboard layouts gate routes by permission; every mutation re-checks permissions in server actions; PostgreSQL RLS is the final boundary for every query.
- **Roles & permissions** — 6 seeded roles and 47 permission keys matching the blueprint's permission matrix. Suspended accounts are denied by RLS helpers, the server session layer and Supabase Auth bans.
- **Administrator provisioning** — Super Administrators (or any role with `users.manage`) can create accounts, edit profile details, assign roles, and suspend or reactivate accounts. Administrators cannot change their own roles or status while signed in.
- **Append-only audit logs** — database triggers record changes to `users`, `roles`, `user_roles`, `role_permissions` and `system_settings`; sign-in and sign-out events are recorded through `record_auth_event`. Application sessions cannot insert, update or delete audit entries.
- **System settings table** — `system_settings` table, RLS and audit triggers are in place. The Settings workspace page is a guarded placeholder in this stage.
- **Brand design system** — Deep Purple `#4B238A`, Royal Purple `#673AB7`, Light Lavender `#F1ECF8`, Gold `#D4AF37`, Charcoal `#25232B`, Soft Grey `#F5F5F7` and white, wired through design tokens in `app/globals.css`.
- **CI & documentation** — lint, typecheck, unit tests and production build in GitHub Actions; architecture, data dictionary and decision records in `docs/`.
- **No fabricated data** — the database contains configuration data (6 roles, 47 permissions, 8 person categories) plus the bootstrap administrator you create.

The remaining modules (`Attendance`, `Evangelism`, `Baptism`, `Foundation School`, `Programmes`, `Tasks`, `Reports`, `AI Assistant`, `Documents`, `Notifications`) expose protected placeholder pages only. They are scheduled for later stages and are **not** partially implemented. `Settings` remains a guarded placeholder while its schema is ready.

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
| `SUPABASE_SERVICE_ROLE_KEY` | Server only | Used for Supabase Auth Admin API (provisioning) and resolving the signed-in profile. **Never expose to the browser.** |
| `SUPABASE_DB_PASSWORD` | CLI only (optional) | Database password for `supabase db push`; the CLI prompts for it if it is not exported in your shell |
| `NEXT_PUBLIC_SITE_URL` | Server | Public origin used in password-reset redirect links (e.g. `http://localhost:3000`) |

`.env.local` is gitignored. Never commit real keys.

### 3. Apply database migrations

```bash
supabase link --project-ref <your-project-ref>
npm run db:push
```

`npm run db:push` runs `supabase db push --remote`. The CLI prompts for your database password; press Enter, or export `SUPABASE_DB_PASSWORD` in your shell before running it. The variable in `.env.local` is for convenience and is not read by the CLI automatically.

The migrations apply in order (`0001` → `0006`):

| Migration | Purpose |
| --- | --- |
| `20261229000001_platform_identity.sql` | `roles`, `permissions`, `users`, `user_roles`, `role_permissions`, RLS helpers and policies |
| `20261229000002_seed_roles_permissions.sql` | 6 roles, 47 permissions and the blueprint permission matrix |
| `20261229000003_audit_and_settings.sql` | `audit_logs`, `system_settings`, audit triggers, `record_auth_event()`, `server_time()` |
| `20261229000004_harden_function_grants.sql` | Revokes default `PUBLIC` function execution and limits `server_time()` to authenticated sessions |
| `20261230000005_people_membership.sql` | `person_categories` (8 seeded), `persons`, `person_category_assignments`, append-only `membership_records`, `consent_records`, duplicate lookup, confirmation-category sync, audit triggers and RLS |
| `20261230000006_general_administration.sql` | `administrative_records`, `meetings`, `meeting_attendees`, `correspondence`, reference sequences, audit triggers and RLS |

### 4. Bootstrap the first Super Administrator

Accounts cannot self-register. Create the first administrator from your machine with the service-role key:

```bash
npm run admin:bootstrap -- --name "Full Name" --email "admin@example.com" --password "StrongPass1"
```

- Password must be 8–72 characters with uppercase, lowercase and a number.
- The script is safe to re-run: it reuses an existing auth user/profile and only ensures the `Super Administrator` role assignment.
- Share the temporary password securely and ask the administrator to change it via **Forgot password** (or rotate it from Supabase Auth).

### 5. Run locally

```bash
npm run dev
```

Open [http://localhost:3000](http://localhost:3000). You will be redirected to `/login`.

---

## Supabase Auth configuration

In the Supabase dashboard (Authentication → URL Configuration):

- **Site URL**: `http://localhost:3000` locally, or your production URL.
- **Redirect URLs**: add `<NEXT_PUBLIC_SITE_URL>/auth/callback` for each environment (e.g. `http://localhost:3000/auth/callback`, `https://your-domain.com/auth/callback`).
- Email delivery: password reset uses Supabase Auth's email service. Configure custom SMTP in production for reliable delivery.
- Public sign-up is not used by the application; you may also disable "Allow new users to sign up" in Supabase Auth settings as an extra safeguard.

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
| `npm run test:integration` | Live RLS integration tests against the linked Supabase project |
| `npm run test:watch` | Vitest watch mode |
| `npm run db:push` | Apply migrations to the linked remote Supabase project |
| `npm run admin:bootstrap -- ...` | Create/reuse the bootstrap Super Administrator |

### Integration tests

`npm run test:integration` reads `.env.local` and always runs the anonymous-access checks against the hosted project. To also verify an authenticated session:

```powershell
$env:RLS_TEST_ADMIN_EMAIL = "admin@example.com"
$env:RLS_TEST_ADMIN_PASSWORD = "<password>"
npm run test:integration
```

The authenticated checks confirm permission resolution, role visibility, server time access and audit-log restrictions; Stage 2 checks also verify that Stage 2 tables reject anonymous access, direct writes to append-only history and deletion of protected records, that the duplicate lookup RPC works for the signed-in administrator, and that `confirmed_member` category assignment and `system_key` changes are blocked.

CI intentionally runs only unit tests and the production build (no live project secrets). Run integration tests locally or in a staging pipeline with secrets.

---

## Application map

| Route | Access | Status |
| --- | --- | --- |
| `/login`, `/forgot-password`, `/reset-password` | Public (recovery/auth only) | Live |
| `/auth/callback` | Public route handler | Live |
| `/dashboard` | Any active administrator | Live |
| `/users` | `users.view` (manage requires `users.manage`) | Live |
| `/audit-logs` | `audit_logs.view` | Live (latest 100 events) |
| `/settings` | `settings.view` | Placeholder |
| `/administration` | `administration.view` (manage requires `administration.manage`) | Live — records, meetings & minutes, correspondence |
| `/people` | `people.view` (manage categories requires `people.manage_categories`) | Live — register, categories, profiles |
| `/people/[id]` | `people.view` (edit requires `people.edit`; membership requires `membership.view`/`membership.update_status`) | Live — profile, membership history, consent |
| `/attendance` | `attendance.view` | Placeholder |
| `/evangelism` | `evangelism.view` | Placeholder |
| `/baptism` | `baptism.view` | Placeholder |
| `/foundation-school` | `foundation_school.view` | Placeholder |
| `/programmes` | `programmes.view` | Placeholder |
| `/tasks` | `tasks.view` | Placeholder |
| `/reports` | `reports.view` | Placeholder |
| `/ai-assistant` | `ai.use` | Placeholder |
| `/documents` | `documents.view` | Placeholder |
| `/notifications` | `notifications.view` | Placeholder |
| `/unauthorized` | Any active administrator | Access-denied screen |

Sidebar groups: **Overview**, **Ministry & Records**, **Operations**, **Governance**. Items are filtered by the signed-in user's effective permissions; visiting an unpermitted route server-side redirects to `/unauthorized`.

---

## Seeded roles

| Role | Summary |
| --- | --- |
| Super Administrator | All 47 permissions — technical configuration, security, provisioning and system maintenance |
| General Administration Administrator | All operational module permissions; cannot configure the system, manage users or change settings |
| Church Leadership Viewer | Read-only oversight across modules and reports (`*view`, `membership.view`, `ai.use`, `notifications.view`) |
| Module Administrator | Manage records in authorised modules; verification/completion and membership status updates are excluded |
| Administrative Assistant | Limited data entry, attendance recording, task progress updates, document upload and viewing |
| Read-only Administrator | View-only across all modules including users, audit logs and settings |

Role grants are **proposed system defaults** that the church can adjust. See `docs/decisions/0001-foundation.md` for the rationale and future configurability notes.

---

## Security model (summary)

1. **Proxy (`proxy.ts`)** refreshes the Supabase session cookie and redirects unauthenticated visitors to `/login`.
2. **Server session (`lib/auth/session.ts`)** resolves the auth user into an active app profile with roles and permissions. Missing or suspended profiles are signed out immediately.
3. **Route guards** call `requirePermission()` in dashboards; **server actions** call `getActionUser()` before validating input and mutating data.
4. **User-scoped Supabase client** performs all business reads/writes, so PostgreSQL RLS is always enforced. Suspended or unprovisioned sessions resolve to no app user in RLS helpers.
5. **Service-role client** (`lib/supabase/admin.ts`, `server-only`) is used only for Supabase Auth Admin API calls (create account, set ban state) and for resolving the signed-in user's own profile. Profile and role writes during provisioning use the administrator's user-scoped client so RLS applies and audit triggers capture the actor.
6. **Suspension** sets `account_status = 'suspended'`, applies a Supabase Auth ban, and immediately cuts off data access because `current_app_user_id()` and `current_user_has_permission()` require `active` status.
7. **Audit logs** are append-only: authenticated sessions have no `INSERT`/`UPDATE`/`DELETE` grants; rows are written by `SECURITY DEFINER` triggers and `record_auth_event()`, including the Stage 2 audit triggers on all nine people/membership/administration tables.
8. **Stage 2 data protections** — people are archived (never deleted); membership records are append-only; consent rows can be withdrawn but not deleted; administrative records, meetings and correspondence cannot be deleted; only meeting attendees can be removed. The `Confirmed member` category is set only by the membership trigger, never by direct assignment, and duplicate detection re-runs on the server even when the client has already checked.

Full details: [`docs/architecture.md`](docs/architecture.md).

---

## Project structure

```text
oreyo-admin-hub/
├─ app/
│  ├─ (auth)/                 # Login, forgot password, reset password
│  ├─ (dashboard)/            # Protected shell, dashboard, people, people/[id], administration, users, audit logs, module placeholders
│  ├─ auth/callback/route.ts  # Supabase email-link callback
│  ├─ layout.tsx, globals.css, error.tsx, not-found.tsx
├─ components/
│  ├─ auth/                   # Sign-in and password recovery forms
│  ├─ brand/                  # Brand mark / logo
│  ├─ layout/                 # App shell, sidebar, topbar, page header, module placeholder
│  ├─ people/                 # Register, create dialog, category manager, profile, person dialogs
│  ├─ administration/         # Tabbed admin workspace and record/meeting/correspondence dialogs
│  ├─ ui/                     # shadcn/ui primitives (radix-nova) and shared field helpers
│  └─ users/                  # Administrator provisioning UI
├─ lib/
│  ├─ auth/                   # Types, permissions, session, redirect helpers
│  ├─ supabase/               # Browser, server, admin, proxy clients
│  ├─ validation/             # Zod schemas (auth, users, common, people, administration)
│  ├─ navigation.ts           # Sidebar model + permission filtering
│  ├─ people.ts, people-types.ts, administration.ts, administration-types.ts
│  ├─ format.ts, action-result.ts, env.ts, users-types.ts, utils.ts
├─ server/actions/            # Server actions (auth, users, people, administration)
├─ supabase/migrations/       # Versioned SQL migrations
├─ scripts/create-super-admin.mjs
├─ tests/unit, tests/integration
├─ docs/                      # Architecture, data dictionaries, decision records
├─ proxy.ts                   # Next.js 16 request proxy (session refresh + coarse gate)
└─ .github/workflows/ci.yml
```

---

## Documentation

- [Architecture](docs/architecture.md)
- [Foundation data dictionary](docs/data-dictionary/foundation.md)
- [People, Membership & General Administration data dictionary](docs/data-dictionary/people-administration.md)
- [Decision record 0001 — Foundation](docs/decisions/0001-foundation.md)
- [Decision record 0002 — People, Membership & General Administration](docs/decisions/0002-people-administration.md)

---

## Out of scope for Stage 2

- Remaining ministry and operations modules: Attendance, Evangelism, Baptism, Foundation School, Programmes, Tasks, Documents, Reports, AI Assistant and Notifications.
- Settings management UI (schema, RLS and audit triggers are ready).
- Document storage buckets, uploads, PDF/Excel exports and AI integrations. `document_id` links on administrative records/correspondence are deferred until the Documents module exists.
- Account deletion / anonymisation (preserve audit trail; suspend accounts instead).
- Pagination and advanced filtering for the people and administration lists.

Next stage: the remaining ministry modules in the order defined by the Implementation Plan.
