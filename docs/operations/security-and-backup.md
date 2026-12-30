# Security, Secrets and Backup Guide

**Application:** Oreyo Church Admin Hub (Christ Embassy Oreyo)
**Applies to:** Stage 7 release (migrations `20261229000001` → `20261230000014`)

This guide complements the architecture document and the UAT/launch checklist. It describes the production security posture, secret handling, backup and restore expectations, and incident response basics.

---

## 1. Access control summary

- **No public sign-up.** Accounts are provisioned only through the authenticated `/users` workspace (`users.manage`) or the bootstrap script run by an operator with the service-role key.
- **Suspended accounts are blocked in three layers:** Supabase Auth ban, server session resolution (`getCurrentUser` signs out suspended/unprovisioned accounts), and PostgreSQL RLS helpers (`current_app_user_id()` and `current_user_has_permission()` require `account_status = 'active'`).
- **Authorisation in depth:** route guards (`requirePermission`), server actions (`getActionUser`), Zod validation, and PostgreSQL RLS on every table. Database triggers enforce protected rules (system keys, confirmed-member category, attendance workflow, AI draft approval, audit logging).
- **Service-role key** (`SUPABASE_SERVICE_ROLE_KEY`) is server-only and used for Supabase Auth Admin API operations (create account, ban/unban, rollback) and resolving the caller's own profile. It bypasses RLS, so it must never be exposed to the browser, logged, or committed.
- **Storage:** `admin-documents` is a private bucket. Downloads use short-lived signed URLs (120 seconds) issued only after the server checks `documents.download`. There are no public bucket policies.
- **Audit logs:** append-only for application sessions (no INSERT/UPDATE/DELETE grants to `authenticated`). Writes happen via `SECURITY DEFINER` triggers and `record_auth_event()`. Access to read requires `audit_logs.view`.

Permission keys and seeded role defaults are defined in `supabase/migrations/20261229000002_seed_roles_permissions.sql`. Only Super Administrator holds `system.configure`, `settings.manage` and `users.manage` by default.

---

## 2. Secrets and environment variables

| Variable | Exposure | Notes |
| --- | --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL` | Browser + server | Project URL; safe to expose |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Browser + server | Public anon/publishable key; safe only because RLS is enforced |
| `SUPABASE_SERVICE_ROLE_KEY` | Server only | **Sensitive.** Bypasses RLS. Restrict to server runtime env; rotate if leaked |
| `SUPABASE_DB_PASSWORD` | CLI/operator only | **Sensitive.** Used for `supabase db push`; not needed at application runtime |
| `NEXT_PUBLIC_SITE_URL` | Server/browser | Public origin used for password-reset redirect URLs |
| `OPENAI_API_KEY` | Server only | Optional. When set and AI synthesis is enabled in Settings, aggregated non-PII facts are sent to the configured provider |
| `OPENAI_MODEL` | Server only | Optional model override (default `gpt-4o-mini`) |
| `RLS_TEST_ADMIN_EMAIL` / `RLS_TEST_ADMIN_PASSWORD` | Local/CI secrets only | Used only for integration test runs; never commit |

Rules:

- `.env.local` is gitignored; never commit real keys or share screenshots containing them.
- Do not prefix secrets with `NEXT_PUBLIC_`.
- Store production secrets in Vercel environment variables (and Supabase/Vercel account recovery in the church's password manager).
- Rotate bootstrap passwords and any temporary test account credentials after UAT.
- If `OPENAI_API_KEY` is not desired, leave it unset; the AI Assistant still works in deterministic mode. Disabling `ai_settings.synthesisEnabled` in Settings prevents external synthesis even if the key is configured.

---

## 3. Backup strategy

Supabase hosted projects provide automated backups/PITR depending on plan. Before launch:

1. Confirm the project plan's backup retention and Point-in-Time Recovery (PITR) availability in the Supabase dashboard.
2. Record the backup schedule, retention window and who can restore in the church's operations notes.
3. Store a copy of the repository release tag/commit and this documentation alongside operational credentials so the application and schema can be restored together.

What to back up:

- **PostgreSQL database** (all `public` tables and Auth schema managed by Supabase) — via Supabase automated backups/PITR.
- **Storage objects** in `admin-documents` — Supabase Storage backup/export expectations should be checked against the plan; retain an independent copy of uploaded documents if they are business-critical.
- **Configuration:** `.env` variable names (not necessarily values in the repo), Vercel project settings, Supabase Auth URL/SMTP settings, and the linked Supabase project reference.
- **Code:** Git repository (GitHub) with the deployed commit; database schema is reproducible from `supabase/migrations/` (`0001` → `0014`).

---

## 4. Restore drill

Perform at least once before launch on staging:

1. Create a fresh Supabase staging project (or restore a backup into a separate project).
2. Apply migrations with `supabase db push --remote --password <pw> --yes` or restore the backup snapshot.
3. Verify migration state with `npx supabase migration list --remote`.
4. Point a staging deployment at the restored project (update env vars), bootstrap/sign in as administrator, and verify:
   - sign-in and role resolution;
   - people/attendance/operations reads;
   - creating a new record and seeing it in audit logs;
   - private document signed download;
   - RLS negative check (anonymous request denied).
5. Record restore duration and any issues; update this guide if the procedure changes.

For a production data-loss incident, prefer restoring to a separate project first to validate integrity before switching `NEXT_PUBLIC_SUPABASE_URL`, anon key and service-role key in Vercel.

---

## 5. Retention and disposal

- Application users have no delete grants on `audit_logs`, `system_settings` or the protected business tables; records are archived or status-changed instead of deleted.
- No automated retention/purge job exists. Any approved retention schedule must be implemented through a reviewed forward migration or a controlled service-role procedure with an explicit audit trail.
- Test data cleanup against a production database should be an explicit, logged operation performed with the service role; avoid running integration tests against production once real data exists.
- When decommissioning a test account, suspend it (do not reuse credentials).

---

## 6. Incident response quick steps

| Situation | Immediate action |
| --- | --- |
| Suspicious administrator account | Suspend the account in `/users` (or Supabase Auth ban), review `/audit-logs` for changes, reset credentials |
| Leaked service-role key | Rotate the key in Supabase project settings, update Vercel env vars, redeploy, review Supabase API/storage logs |
| Leaked database password | Change the database password in Supabase, update operator password manager; existing CLI sessions invalidated |
| Leaked anon key | Rotate anon/publishable key in Supabase, update Vercel env vars; RLS remains the data boundary |
| Accidental data change | Identify affected rows in `/audit-logs` (before/after JSON), correct through the UI or a reviewed forward migration; restore from PITR only if data is lost/corrupted |
| AI provider concern | Set `ai_settings.synthesisEnabled = false` in Settings immediately (stops external calls), then remove `OPENAI_API_KEY` in Vercel if desired |
| Site outage | Use Vercel rollback to previous deployment; check Supabase status; avoid destructive schema changes |

After any incident, document timeline, root cause, remediation and follow-up actions.

---

## 7. Pre-launch security verification commands

```bash
# Static checks
npm run lint
npm run typecheck
npm test
npm run build

# Migration state
npx supabase migration list --remote

# Integration checks (use a staging admin account, not production, once live data exists)
$env:RLS_TEST_ADMIN_EMAIL = "admin@example.com"
$env:RLS_TEST_ADMIN_PASSWORD = "<password>"
npm run test:integration
```

Integration tests cover anonymous denial across all tables/RPCs and authenticated Stage 1–7 workflows including settings, service type protection, notification toggles and AI approval triggers.
