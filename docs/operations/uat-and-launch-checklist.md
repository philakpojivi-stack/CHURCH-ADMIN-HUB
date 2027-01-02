# UAT and Production Launch Checklist

**Application:** Oreyo Church Admin Hub (Christ Embassy Oreyo)
**Stage:** Stage 7 — System Settings, Hardening, UAT & Launch Preparation
**Status:** Code complete through migration `20261230000014`. UAT execution, production deployment, real SMTP configuration and formal sign-off are operational tasks to be completed with the church before launch.

This checklist is intended for a controlled UAT environment (a separate staging Supabase project or a freshly reset production project before real records are entered). Do not run destructive UAT scenarios against live pastoral data.

---

## 1. Environments and prerequisites

| Environment | Purpose | Notes |
| --- | --- | --- |
| Local | Development and browser verification | `.env.local`; `npm run dev`; Supabase project linked with CLI |
| Staging (recommended) | UAT and launch rehearsal | Separate Supabase project; same migrations and env vars as production; test accounts for each role |
| Production | Live church use | Real SMTP, backups/PITR enabled, restricted Supabase/Vercel access, production domain + TLS |

Pre-UAT checks:

- [ ] `supabase migration list --remote` shows migrations `20261229000001` → `20261230000014` applied with no pending local migrations.
- [ ] `npm run lint`, `npm run typecheck`, `npm test` and `npm run build` pass on the release commit.
- [ ] GitHub Actions CI is green on `main` for the release commit.
- [ ] Integration tests pass with an authorised test administrator (`npm run test:integration`); see `README.md` for required env vars.
- [ ] Test accounts exist for each seeded role (Super Administrator, General Administration Administrator, Module Administrator, Administrative Assistant, Church Leadership Viewer, Read-only Administrator) with strong temporary passwords.
- [ ] Browser test devices: desktop Chrome/Edge and one mobile viewport.

---

## 2. UAT scenarios

Record Pass/Fail and evidence (date, tester, notes) for each scenario. Expected results are the acceptance criteria.

### 2.1 Authentication, accounts and audit

- [ ] Unauthenticated visit to any dashboard route redirects to `/login?next=...`; after sign-in the user lands on the requested route (or `/dashboard`).
- [ ] No public sign-up route exists; direct navigation to a registration path returns 404.
- [ ] Forgot-password returns the same generic message for known and unknown emails; reset link opens `/reset-password` and sets a new compliant password.
- [ ] Signed-in administrator can open the account menu -> **Change password**, confirm the current password and set a new compliant password; an incorrect current password is rejected, mismatched/weak/unchanged passwords are rejected inline, and the new password works at next sign-in.
- [ ] Weak passwords are rejected (minimum 8 characters with upper, lower and a number).
- [ ] Super Administrator can create an account via `/users`, assign one or more roles, and the new user can sign in.
- [ ] Administrators cannot change their own roles or suspend themselves.
- [ ] Suspending an account blocks data access immediately (session signed out or redirected; direct API queries with a pre-existing token return no app data).
- [ ] Reactivating a suspended account restores access.
- [ ] Every sign-in/sign-out and user/role/access change appears in `/audit-logs`; no UI control allows editing or deleting audit rows.
- [ ] `/audit-logs` filters by module, action, actor name/email and date range (Lagos days), pages beyond the first 50 events, and Export CSV downloads the matching events (capped at 5,000) for holders of `audit_logs.view`.
- [ ] A user without `audit_logs.view` cannot open `/audit-logs` or call the export action.

### 2.2 People & Membership

- [ ] Creating a person with a similar name, phone (last 10 digits) or email shows duplicate candidates; creation requires explicit **Create anyway** confirmation.
- [ ] Person profile shows categories, membership history and consent history.
- [ ] Person profile ministry history shows linked evangelism contacts, follow-up assignments/outcomes, baptism candidate/session/record data and Foundation School enrolments; each section is hidden when the viewer lacks that module's `.view` permission.
- [ ] People register search, category tabs and pagination (25 per page) work together and show accurate totals; out-of-range page numbers clamp to the last page.
- [ ] Membership status update with confirmed status requires confirmation date and confirming authority, appends history and automatically maintains the **Confirmed member** category.
- [ ] Standard categories are present; custom categories can be added, renamed and deleted when unused.
- [ ] Confirmed member category cannot be manually assigned/removed; platform `system_key` values cannot be changed.
- [ ] Archiving a person removes them from active views but keeps history; restore works.
- [ ] No UI or API path deletes a person, membership record or consent history.

### 2.3 General Administration

- [ ] Administrative record receives an `ORE-ADM-YYYY-####` reference from the database.
- [ ] Meeting can be scheduled, held or cancelled with Lagos-local time; attendees link to the people register with invited/present/absent/excused statuses; attendee corrections are audited.
- [ ] Correspondence receives an `ORE-COR-YYYY-####` reference; deadline earlier than received date is rejected; open overdue items show the Overdue badge.
- [ ] Records, meetings and correspondence cannot be deleted.

### 2.4 Attendance (blueprint-critical rules)

- [ ] Service types are seeded (5 system types) and show in Settings and session forms.
- [ ] Creating a session produces a draft register; prefill uses Settings attendance defaults for new sessions only.
- [ ] Register accepts manual entries, batch marking and import; duplicate person/session entry is prevented.
- [ ] Submitting an empty register is blocked; verifying requires an explicit register completion/verification step with the appropriate permission.
- [ ] Only **complete/verified** sessions count in official attendance overview/reports; pending/draft registers are excluded and labelled provisional.
- [ ] Missing attendance entries are **never** treated as absences; absence is recorded explicitly.
- [ ] Attendance changes never modify membership status/category.
- [ ] Entries and unique attendees are reported separately; first-time vs returning breakdown matches recorded data.
- [ ] Visitor/person registration from the register runs duplicate detection before creating a new person.
- [ ] Reports filter correctly by date range and service type; filters combine correctly.
- [ ] Attendance history appears on the person profile.
- [ ] CSV export is available only to users holding `attendance.export`; users without it do not see the export control.
- [ ] Complete/cancelled sessions are locked against metadata edits; reopening a verified register requires the appropriate permission and is audited.
- [ ] QR check-in is not present (explicitly deferred).

### 2.5 Evangelism & Baptism

- [ ] Evangelism activities and **New People** (outreach contacts) can be created with name, phone and optional email/outreach details without selecting an existing person.
- [ ] Call and Text buttons open the device phone/dialer (`tel:`) and messaging (`sms:`) apps for contacts and member follow-up records with a valid phone number.
- [ ] A Cell Leader (with a manageable cell) can Push a New Person to Cell Ministry; the person becomes a cell member with a linked central person record, the contact shows In Cell Ministry, and the push marker clears if the member is removed so they can be pushed again.
- [ ] Member Follow-up only accepts active Cell Ministry members for new/changed assignments; assignments show assignee, status and due date; overdue follow-ups are highlighted and counted.
- [ ] Follow-up outcomes capture member follow-up history; interfaces respect `evangelism.*` permissions and cell scope.
- [ ] Baptism candidates, sessions, registrations and completion records can be managed; duplicate candidate/session registration is prevented.
- [ ] Baptism completion/verification actions require the relevant permission (e.g. `baptism.verify`, `baptism.complete`); UI wording does not claim spiritual eligibility.

### 2.6 Loveworld Foundation School

- [ ] New class form prefills default class level from Settings; new student form prefills default student status; changing defaults does not alter existing records.
- [ ] Class creation, student enrolment (database-generated `FS-YYYY-####` enrolment number, one per person per class), lessons, attendance, assessments, completions, verification and graduates work end to end.
- [ ] Completion verification requires `foundation_school.verify_completion`; class/lesson management requires `foundation_school.manage_classes`; student management requires `foundation_school.manage_students`.
- [ ] Duplicate attendance for the same student/lesson is rejected.

### 2.7 Programmes, Tasks, Documents, Notifications & Reports

- [ ] Programmes and programme assignments can be created/updated/listed by permission.
- [ ] Tasks support statuses, priorities, due dates, assignees, linked modules and comments; overdue tasks are visible.
- [ ] With `notification_settings.taskAssignmentEnabled = true`, assigning a task creates exactly one in-app notification for the assignee (no notification when unassigned or unchanged); reassignment notifies the new assignee.
- [ ] With `taskAssignmentEnabled = false`, new task assignments do not create notifications; previously created notifications remain.
- [ ] Notification list shows the signed-in user's notifications; marking read works; users cannot read other users' notifications.
- [ ] Document upload to the private `admin-documents` bucket works with version history; objects are not publicly accessible; download uses a short-lived signed URL gated by `documents.download`; archiving replaces hard deletion.
- [ ] Reports workspace respects each module's `.view` permission; saving a report requires `reports.generate`; CSV export requires `reports.export`; print/PDF uses browser print.

### 2.8 AI Assistant

- [ ] User without `ai.use` cannot open `/ai-assistant` or call AI actions.
- [ ] A query about a module the user cannot view (for example a viewer without `attendance.view` asking for Sunday attendance) is refused with a clear permission message and no data.
- [ ] Permitted questions return verified facts, clickable source links with periods/counts, and preserve blueprint rules (no invented numbers; missing attendance is not absence).
- [ ] Without `OPENAI_API_KEY`, answers are deterministic verified summaries.
- [ ] With `ai_settings.synthesisEnabled = false`, no external provider call is made even if `OPENAI_API_KEY` is set; the limitations note states synthesis is disabled.
- [ ] With `ai_settings.recommendationsEnabled = false`, no recommendations are shown; verified facts remain.
- [ ] Draft reports are saved with status `draft`; only a user with `reports.generate` can approve/reject; approval records approver and timestamp.
- [ ] User feedback (helpful / not helpful) is stored on messages.

### 2.9 System Settings

- [ ] Read-only Administrator / user with `settings.view` can open `/settings`, view every tab and sees the view-only notice; all save/create/delete controls are disabled or hidden.
- [ ] User with `settings.manage` can save church information; invalid website/email/phone values show inline errors.
- [ ] Attendance defaults save only with an active service type and end time after start time; new service session dialog prefills defaults; existing sessions are unchanged.
- [ ] Foundation School defaults save; new class/student dialogs prefill defaults; existing classes/students unchanged.
- [ ] Service Types tab lists 5 seeded types and any custom types. Seeded types show **Seeded**, system key is read-only, and no Delete button is shown. Renaming/editing/deactivating a seeded type works; deactivation removes it from new-session choices.
- [ ] Custom service type can be created, edited, deactivated and deleted while unused. Attempting to delete one referenced by a session is blocked with guidance to deactivate.
- [ ] Direct API attempt to set/change a `system_key`, insert a seeded-style key, or delete a seeded type is rejected/no-ops as designed.
- [ ] Retention & Access tab displays retention policy, links to `/users`, `/audit-logs` and `/people`, and the roles & permission matrix.
- [ ] A user without `system.configure` sees the permission matrix read-only (checkboxes and save controls disabled/hidden); one with `system.configure` can edit a non-Super-Administrator role, save, and see the change in the count and audit log (`module = access`, `record_type = role_permissions`).
- [ ] The Super Administrator role stays locked at all 47 permissions; removing `system.configure` from the editor's own last role that holds it is rejected.
- [ ] Every settings change appears in Audit Logs (module `settings`) and service type changes are audited.
- [ ] Dashboard lists all workspaces as **Live** (including Settings) and no placeholder banner remains.

### 2.10 Permissions and suspension matrix spot-checks

For at least one account per seeded role, verify sidebar items and direct URL access match the seeded permission matrix. Attempt direct server actions or Supabase REST calls beyond the role's permissions and confirm they fail (RLS or server action rejection). Suspend one test account and repeat a read/write to confirm denial.

---

## 3. Launch hardening checklist

### 3.1 Configuration and secrets

- [ ] Production Supabase project created; `supabase link` points to it; migrations `0001` → `0014` applied and verified with `migration list`.
- [ ] `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `NEXT_PUBLIC_SITE_URL` set in Vercel for Production (and Preview/Development as appropriate). Never expose `SUPABASE_SERVICE_ROLE_KEY`, `SUPABASE_DB_PASSWORD` or `OPENAI_API_KEY` with a `NEXT_PUBLIC_` prefix.
- [ ] `OPENAI_API_KEY` and `OPENAI_MODEL` are optional; if omitted, AI returns deterministic summaries. If set, confirm provider billing/usage limits and data-processing terms.
- [ ] Supabase Auth Site URL and redirect URLs set to the production domain (`https://<domain>/auth/callback`); localhost URLs removed from production.
- [ ] Public sign-up disabled in Supabase Auth settings.
- [ ] Custom SMTP configured and password-reset email tested to an external inbox (not just Supabase's rate-limited default).
- [ ] Bootstrap administrator password rotated from the initial temporary password and stored in the church's password manager; other test accounts removed or suspended.
- [ ] `.env.local` and any password files are not committed (verify `git status` and `git log`).
- [ ] Supabase project API keys reviewed; legacy anon/service keys rotated if ever exposed.

### 3.2 Database and storage

- [ ] Backups/PITR enabled on the production Supabase plan; backup retention documented and a restore drill performed (see `security-and-backup.md`).
- [ ] `admin-documents` Storage bucket exists with `public = false`; no public storage policies; upload size/type limits verified.
- [ ] RLS enabled on every table; integration tests pass against production-like staging with the production migration state.
- [ ] `system_settings` starts clean or with approved values (church info, defaults, notification/AI toggles).
- [ ] No fabricated/test rows remain (check persons, service_sessions, tasks, ai_* etc.; clean probe audit rows only with a documented service-role cleanup if tests were run against production before launch).
- [ ] Database password stored securely; Supabase CLI access limited to authorised maintainers.

### 3.3 Application and observability

- [ ] Production build succeeds; deployment accessible over HTTPS with valid TLS certificate.
- [ ] Security headers reviewed (Next.js defaults plus any reverse-proxy/Vercel headers); no directory listing or source maps exposing secrets.
- [ ] Rate limiting / abuse controls considered at Vercel or Supabase Auth level for login and password reset.
- [ ] Error monitoring / log drain configured (Vercel logs at minimum); server errors do not leak secrets to users.
- [ ] Timezone expectations confirmed: date-only fields use local date helpers; meeting times use `Africa/Lagos`.
- [ ] Browser smoke test on production after deployment using the real administrator account and a non-admin test account.
- [ ] Rollback path understood: Vercel instant rollback to previous deployment; database migrations are append-only and not auto-reversed (forward-fix migrations preferred).

### 3.4 Data protection and operations

- [ ] Church privacy notice / internal data-handling approval covers personal contact details, consent records, pastoral notes and AI processing.
- [ ] Documented data-retention schedule approved (or explicit decision to retain indefinitely with periodic review). No automated purge is enabled in code.
- [ ] Administrator onboarding guide shared (sign-in, password reset, roles, safe data handling, how to request support).
- [ ] Support/incident contacts and escalation path agreed.

---

## 4. Known deferred scope (not launch blockers unless the church requires them)

- QR check-in for attendance.
- Pagination/virtualisation for very large attendance registers and session summaries, and background report exports at scale (the people register is paginated; audit logs support filters, pagination and batched CSV export).
- Automated data-retention/purge jobs (intentionally disabled pending an approved retention schedule).
- Native mobile app / offline mode.
- Production deployment itself, real SMTP procurement, UAT sign-off and legal/privacy approval (operational tasks).

---

## 5. Sign-off record

| Item | Name | Role | Date | Signature / Evidence link |
| --- | --- | --- | --- | --- |
| UAT completed (all scenarios passed or exceptions approved) | | | | |
| Security & backup checklist completed | | | | |
| Production deployment verified | | | | |
| Church leadership launch approval | | | | |

Exceptions / follow-up actions:

| # | Description | Owner | Target date | Status |
| --- | --- | --- | --- | --- |
| 1 | | | | |
