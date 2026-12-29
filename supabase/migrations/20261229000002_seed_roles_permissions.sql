-- ============================================================================
-- Oreyo Church Admin Hub - Migration 0002: Seed roles and permissions
-- Blueprint refs: 5.1 proposed roles, 5.2 permission matrix
-- Non-personal configuration only. Role assignments are proposed system
-- defaults and are configurable by the church (see docs/decisions/0001).
-- ============================================================================

insert into public.roles (role_name, description) values
  ('Super Administrator', 'Technical configuration, security, account provisioning and system maintenance.'),
  ('General Administration Administrator', 'General Administration Office operational functions across approved modules.'),
  ('Church Leadership Viewer', 'Read-only oversight access to approved dashboards, records and reports.'),
  ('Module Administrator', 'Manages records within specifically authorised modules.'),
  ('Administrative Assistant', 'Assigned data entry, record management and task updates.'),
  ('Read-only Administrator', 'Views permitted records without editing them.')
on conflict (role_name) do nothing;

insert into public.permissions (permission_key, module, description) values
  -- System, users, audit, settings
  ('system.configure', 'system', 'Configure system settings, roles and permissions.'),
  ('users.view', 'users', 'View administrator accounts and role assignments.'),
  ('users.manage', 'users', 'Provision, edit, suspend and reactivate administrator accounts.'),
  ('audit_logs.view', 'audit_logs', 'View the audit log.'),
  ('settings.view', 'settings', 'View system settings.'),
  ('settings.manage', 'settings', 'Update system settings.'),
  -- General administration
  ('administration.view', 'administration', 'View administrative records, meetings and correspondence.'),
  ('administration.manage', 'administration', 'Create and edit administrative records, meetings and correspondence.'),
  -- People & membership
  ('people.view', 'people', 'View the central people register and person profiles.'),
  ('people.create', 'people', 'Register new people.'),
  ('people.edit', 'people', 'Edit person records.'),
  ('people.manage_categories', 'people', 'Manage person categories and category assignments.'),
  ('membership.view', 'membership', 'View membership records.'),
  ('membership.update_status', 'membership', 'Update membership status and confirmation details.'),
  -- Attendance
  ('attendance.view', 'attendance', 'View service sessions, registers and attendance reports.'),
  ('attendance.create_session', 'attendance', 'Create service sessions.'),
  ('attendance.record', 'attendance', 'Record attendance entries.'),
  ('attendance.edit', 'attendance', 'Edit attendance entries.'),
  ('attendance.verify', 'attendance', 'Verify and complete attendance registers.'),
  ('attendance.export', 'attendance', 'Export attendance data.'),
  -- Evangelism
  ('evangelism.view', 'evangelism', 'View evangelism activities, contacts and follow-ups.'),
  ('evangelism.manage', 'evangelism', 'Create and manage evangelism activities and contacts.'),
  ('evangelism.assign_followup', 'evangelism', 'Assign and manage follow-ups.'),
  -- Baptism
  ('baptism.view', 'baptism', 'View baptism candidates, sessions and records.'),
  ('baptism.manage', 'baptism', 'Manage baptism candidates, sessions and registrations.'),
  ('baptism.verify', 'baptism', 'Verify baptism records.'),
  ('baptism.complete', 'baptism', 'Record authorised baptism completion.'),
  -- Foundation School
  ('foundation_school.view', 'foundation_school', 'View Foundation School classes, students and records.'),
  ('foundation_school.manage_students', 'foundation_school', 'Register and manage Foundation School students.'),
  ('foundation_school.manage_classes', 'foundation_school', 'Create and manage classes and lessons.'),
  ('foundation_school.record_attendance', 'foundation_school', 'Record Foundation School attendance.'),
  ('foundation_school.verify_completion', 'foundation_school', 'Verify completion and graduate records.'),
  -- Programmes
  ('programmes.view', 'programmes', 'View programmes and the administrative calendar.'),
  ('programmes.manage', 'programmes', 'Create and manage programmes and assignments.'),
  -- Tasks
  ('tasks.view', 'tasks', 'View tasks.'),
  ('tasks.create', 'tasks', 'Create tasks.'),
  ('tasks.manage', 'tasks', 'Assign and manage all tasks.'),
  ('tasks.update_status', 'tasks', 'Update progress on assigned tasks.'),
  -- Documents
  ('documents.view', 'documents', 'View document metadata and history.'),
  ('documents.upload', 'documents', 'Upload documents and new versions.'),
  ('documents.manage', 'documents', 'Manage document categories and archival.'),
  ('documents.download', 'documents', 'Download documents according to access classification.'),
  -- Reports
  ('reports.view', 'reports', 'View standard reports.'),
  ('reports.generate', 'reports', 'Generate reports.'),
  ('reports.export', 'reports', 'Export reports to PDF or Excel.'),
  -- AI & notifications
  ('ai.use', 'ai', 'Use the AI administrative assistant within permitted data scope.'),
  ('notifications.view', 'notifications', 'View in-app notifications.')
on conflict (permission_key) do nothing;

-- ---------------------------------------------------------------------------
-- Super Administrator: full permission matrix
-- ---------------------------------------------------------------------------
insert into public.role_permissions (role_id, permission_id)
select r.id, p.id
from public.roles r
cross join public.permissions p
where r.role_name = 'Super Administrator'
on conflict (role_id, permission_id) do nothing;

-- ---------------------------------------------------------------------------
-- General Administration Administrator
-- ---------------------------------------------------------------------------
insert into public.role_permissions (role_id, permission_id)
select r.id, p.id
from public.roles r
join public.permissions p on p.permission_key = any (array[
  'users.view', 'audit_logs.view', 'settings.view',
  'administration.view', 'administration.manage',
  'people.view', 'people.create', 'people.edit', 'people.manage_categories',
  'membership.view', 'membership.update_status',
  'attendance.view', 'attendance.create_session', 'attendance.record',
  'attendance.edit', 'attendance.verify', 'attendance.export',
  'evangelism.view', 'evangelism.manage', 'evangelism.assign_followup',
  'baptism.view', 'baptism.manage', 'baptism.verify', 'baptism.complete',
  'foundation_school.view', 'foundation_school.manage_students',
  'foundation_school.manage_classes', 'foundation_school.record_attendance',
  'foundation_school.verify_completion',
  'programmes.view', 'programmes.manage',
  'tasks.view', 'tasks.create', 'tasks.manage', 'tasks.update_status',
  'documents.view', 'documents.upload', 'documents.manage', 'documents.download',
  'reports.view', 'reports.generate', 'reports.export',
  'ai.use', 'notifications.view'
])
where r.role_name = 'General Administration Administrator'
on conflict (role_id, permission_id) do nothing;

-- ---------------------------------------------------------------------------
-- Module Administrator (assigned module scope; verification/approval rights
-- are intentionally excluded and remain with General Administration/Super Admin)
-- ---------------------------------------------------------------------------
insert into public.role_permissions (role_id, permission_id)
select r.id, p.id
from public.roles r
join public.permissions p on p.permission_key = any (array[
  'settings.view',
  'administration.view', 'administration.manage',
  'people.view', 'people.create', 'people.edit', 'people.manage_categories',
  'membership.view',
  'attendance.view', 'attendance.create_session', 'attendance.record',
  'attendance.edit', 'attendance.export',
  'evangelism.view', 'evangelism.manage', 'evangelism.assign_followup',
  'baptism.view', 'baptism.manage',
  'foundation_school.view', 'foundation_school.manage_students',
  'foundation_school.manage_classes', 'foundation_school.record_attendance',
  'programmes.view', 'programmes.manage',
  'tasks.view', 'tasks.create', 'tasks.manage', 'tasks.update_status',
  'documents.view', 'documents.upload', 'documents.download',
  'reports.view', 'reports.generate', 'reports.export',
  'ai.use', 'notifications.view'
])
where r.role_name = 'Module Administrator'
on conflict (role_id, permission_id) do nothing;

-- ---------------------------------------------------------------------------
-- Administrative Assistant (limited data entry and task updates)
-- ---------------------------------------------------------------------------
insert into public.role_permissions (role_id, permission_id)
select r.id, p.id
from public.roles r
join public.permissions p on p.permission_key = any (array[
  'administration.view',
  'people.view', 'people.create', 'membership.view',
  'attendance.view', 'attendance.record',
  'evangelism.view', 'baptism.view',
  'foundation_school.view', 'foundation_school.record_attendance',
  'programmes.view',
  'tasks.view', 'tasks.update_status',
  'documents.view', 'documents.upload', 'documents.download',
  'reports.view',
  'ai.use', 'notifications.view'
])
where r.role_name = 'Administrative Assistant'
on conflict (role_id, permission_id) do nothing;

-- ---------------------------------------------------------------------------
-- Church Leadership Viewer (approved read-only view and reports)
-- ---------------------------------------------------------------------------
insert into public.role_permissions (role_id, permission_id)
select r.id, p.id
from public.roles r
join public.permissions p on p.permission_key = any (array[
  'administration.view', 'people.view', 'membership.view',
  'attendance.view', 'evangelism.view', 'baptism.view',
  'foundation_school.view', 'programmes.view', 'tasks.view',
  'documents.view', 'reports.view',
  'ai.use', 'notifications.view'
])
where r.role_name = 'Church Leadership Viewer'
on conflict (role_id, permission_id) do nothing;

-- ---------------------------------------------------------------------------
-- Read-only Administrator (view permitted records, no edits)
-- ---------------------------------------------------------------------------
insert into public.role_permissions (role_id, permission_id)
select r.id, p.id
from public.roles r
join public.permissions p on p.permission_key = any (array[
  'users.view', 'audit_logs.view', 'settings.view',
  'administration.view', 'people.view', 'membership.view',
  'attendance.view', 'evangelism.view', 'baptism.view',
  'foundation_school.view', 'programmes.view', 'tasks.view',
  'documents.view', 'reports.view',
  'ai.use', 'notifications.view'
])
where r.role_name = 'Read-only Administrator'
on conflict (role_id, permission_id) do nothing;
