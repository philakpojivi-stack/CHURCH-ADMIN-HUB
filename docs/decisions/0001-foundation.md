# ADR 0001 — Foundation architecture and scope decisions

- **Status:** Accepted
- **Date:** 2026-12-29
- **Stage:** Foundation (Stage 1 / Sprint 2)
- **Supersedes:** none

## Context

The Development Blueprint and Implementation Plan define a multi-stage church administration platform for Christ Embassy Oreyo. The first deliverable is a secure, deployable foundation: private authentication, role-based access control, PostgreSQL RLS, audit logging, user provisioning, design system and deployment pipeline — with **no ministry modules** built yet and **no fabricated data**. All work was developed locally and pushed to the `CHURCH-ADMIN-HUB` repository, against a fresh hosted Supabase project.

## Decisions

### D1. Foundation-only scope with guarded placeholders

Only the platform shell, authentication, authorisation, users, audit logs and design system are functional. Every future module has a route, sidebar entry and page gated by its blueprint view permission, but no tables, mock data or partial CRUD. This keeps the delivery honest and avoids schema churn before the People register exists.

### D2. Supabase hosted project, versioned SQL migrations

A new Supabase project (`famgobkofbzrpymcuspn`, `eu-central-1`) was created through the CLI. The schema is defined only by numbered SQL migrations in `supabase/migrations/`, applied with `supabase db push`. Applied migrations are never edited; follow-up fixes are new migrations.

Because the blueprint's `consent_records` table depends on `persons` (not yet created), its creation is deferred to the People foundation migration. The numbering was adapted: `0001_platform_identity`, `0002_seed_roles_permissions`, `0003_audit_and_settings`, plus `0004_harden_function_grants` (see D11).

### D3. Proposed roles seeded as configurable defaults

The 6 roles and 47 permission keys from Blueprint section 5 are seeded as configuration, not hard-coded in application logic. Application guards and RLS check permission keys only.

**Technical/administrative separation (Blueprint 17.4):** the Blueprint notes that system configuration should be separated from day-to-day administration. For bootstrap simplicity, the `Super Administrator` role holds all 47 permissions (including operational ones). `General Administration Administrator` holds all operational permissions but **not** `system.configure`, `users.manage` or `settings.manage`. This keeps daily administration independent from technical/account control once a church assigns General Administration staff. The grant matrix can be adjusted without code changes; a future settings UI should make this separation explicit and support multiple administrators.

### D4. Authorisation enforced in depth; RLS is the boundary

- `proxy.ts` (Next.js 16 middleware replacement) refreshes the Supabase session and redirects unauthenticated visitors. It is a coarse gate only.
- `requireActiveUser()` / `requirePermission()` protect layouts and pages; `getActionUser(permission)` protects every server action and returns safe errors instead of redirecting.
- All business reads/writes use the **user-scoped** Supabase client so PostgreSQL RLS applies.
- RLS helpers `current_app_user_id()` and `current_user_has_permission()` are `SECURITY DEFINER`, use an empty `search_path`, and require `account_status = 'active'`. Unprovisioned and suspended users resolve to no identity and no permissions.
- Table privileges are revoked from `anon` on all internal tables, so anonymous visitors cannot even probe them.
- The dashboard sidebar is filtered for usability only, never treated as security.

### D5. Service-role client kept on a short leash

`lib/supabase/admin.ts` imports `server-only` and is used only for:

1. Supabase Auth Admin API operations (create auth user, ban/unban, rollback delete);
2. resolving the **signed-in** caller's own profile/roles/permissions in `getCurrentUser()`, so that a suspended or unprovisioned profile can be detected and signed out.

Profile and role mutations during provisioning run through the administrator's user-scoped client so RLS is enforced and audit triggers attribute the actor. The service-role key is never exposed to the browser. The bootstrap script is the only place that writes with service role, because no signed-in session exists yet.

### D6. Private accounts, no public sign-up, no deletion

- There is no registration route or `signUp` call. Supabase sign-up may additionally be disabled in project settings.
- Administrators are provisioned by anyone holding `users.manage` with a temporary password; auth accounts are created with `email_confirm: true`.
- Recovery uses Supabase Auth password reset emails via `/auth/callback` (PKCE code or token hash), with `next` restricted to internal paths.
- Accounts are **suspended**, not deleted. Deletion is not exposed in the UI, preserving audit history and referential integrity; `DELETE` on `users` is revoked from `authenticated`.
- Self-modification guard: an administrator cannot change their own roles or status while signed in, preventing accidental self-lockout.
- "Forgot password" always returns the same message to avoid account enumeration. Suspended status is only revealed after valid credentials (or on the signed-in session being revoked).

### D7. Suspension blocks at three layers

Suspending sets `users.account_status = 'suspended'` (audited, enforced immediately by RLS helpers), applies a long Supabase Auth ban (`876000h`) as defence in depth, and the next protected page request detects the non-active status and signs the session out with a clear login message. Reactivation clears the ban and restores access.

### D8. Append-only audit logging in the database

Audit rows are written by `SECURITY DEFINER` triggers on `users`, `roles`, `user_roles`, `role_permissions` and `system_settings`, and by `record_auth_event()` for `login`/`logout`. Selection requires `audit_logs.view`; `INSERT`/`UPDATE`/`DELETE`/`TRUNCATE` are revoked from `authenticated`, and there are no RLS write policies. Updates touching only `updated_at` are skipped to reduce noise. Table snapshots (`previous_values`/`new_values`) are JSONB for flexibility across future modules.

Deferred: `ip_address` exists but is not yet populated by triggers; partitioning/retention beyond latest-100 UI pagination is future work.

### D9. Password and input policy

Password policy: 8–72 characters with lowercase, uppercase and a digit (`lib/validation/auth.ts`). Input is validated on the client with React Hook Form + Zod and re-validated in server actions with the shared schemas. Phone numbers are optional and limited to digits, spaces, `+`, `-`, `()`.

### D10. UI stack and design tokens

- Next.js 16.5 App Router with `proxy.ts`, React 19, Tailwind v4, shadcn/ui `radix-nova` (Radix primitives, `cn` package), Lucide icons, Sonner.
- The scaffold's `cacheComponents` and `partialPrefetching` flags were removed from `next.config.ts` because cookie-based dynamic routes and session refresh are not a good fit for partial prerendering at this stage.
- Brand palette from Blueprint 9.1 is exposed as CSS variables and Tailwind theme colours in `app/globals.css`; the sidebar uses a deep purple background with white text and gold accents. Geist Sans/Mono via `next/font/google`.
- Display times use `Africa/Lagos`; timestamps remain `timestamptz`.

### D11. Function execution privileges hardened

The integration suite revealed that PostgreSQL's default `EXECUTE` grant to `PUBLIC` left `server_time()` callable by `anon`. Migration `0004_harden_function_grants.sql` revokes execution on helper/trigger functions from `PUBLIC`/`anon` and limits `server_time()` and the authorisation helpers to `authenticated` and `service_role`. Even though `server_time()` is non-sensitive, explicit grants are preferred.

### D12. Testing and CI split

- Unit tests cover pure logic (permissions, Zod schemas, navigation filtering, redirect sanitisation, formatting) and run in CI.
- Integration tests run against hosted Supabase and verify anonymous denial across all tables/RPCs and (optionally) a provisioned administrator's session, including append-only audit behaviour. They read `.env.local` and skip gracefully when credentials are absent; they are not run in CI because no live project secrets are stored in GitHub at this stage.
- CI uses placeholder Supabase environment values for the build so no real secrets are required.

### D13. Settings page is a guarded placeholder

The `system_settings` table, RLS and audit triggers are in place, and `settings.view`/`settings.manage` are seeded, but no settings-management UI or setting keys were invented. A dedicated settings UI and church-confirmed defaults will follow when the business values are agreed. `system.configure` currently governs writes to settings/roles/role permissions at the database layer; wiring `settings.manage` to an application settings screen is part of that follow-up.

### D14. No fabricated data

The database contains only role/permission configuration and the single bootstrap Super Administrator created on request. No sample people, sessions, tasks, documents, settings values or audit entries were seeded.

## Consequences

- The app is immediately usable as a secure private admin shell with working account provisioning, roles, suspension and audit trail.
- Ministry modules can be added as new migrations + guarded routes without reworking authentication, authorisation, shell or design system.
- Operational staff need explicit role assignments; the bootstrap Super Administrator currently holds both technical and operational permissions until more administrators are provisioned.
- Password reset emails depend on Supabase Auth email delivery/SMTP configuration and the correct `/auth/callback` redirect URL per environment.
- Integration tests require manual env setup and a live project; a staging pipeline with secrets is a recommended follow-up.
- Before production: configure custom SMTP, restrict Supabase sign-up at project level, add audit log filtering/pagination, and implement the settings management UI with `settings.manage`.

## Follow-ups

1. People & Membership foundation migration (including `consent_records`).
2. Settings management UI and confirmed setting keys.
3. Audit log filters, pagination and date-range search.
4. Per-module permission-scoped dashboards in place of placeholders.
5. Staging Supabase project + integration tests in CI with secrets.
6. Deployment pipeline to Vercel (or chosen host) with environment-specific redirect URLs.
