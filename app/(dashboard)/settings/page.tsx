import type { Metadata } from "next";

import { PageHeader } from "@/components/layout/page-header";
import { SettingsWorkspace } from "@/components/settings/settings-workspace";
import { hasPermission } from "@/lib/auth/permissions";
import { requirePermission } from "@/lib/auth/session";
import {
  parseAiSettings,
  parseAttendanceSettings,
  parseChurchInformation,
  parseFoundationSchoolSettings,
  parseNotificationSettings,
} from "@/lib/settings";
import type {
  ServiceTypeSettingRow,
  SettingKey,
  SettingUpdatedAt,
} from "@/lib/settings-types";
import type {
  PermissionOption,
  RolePermissionMatrix,
} from "@/lib/users-types";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Settings" };

type RawSettingRow = {
  setting_key: string;
  setting_value: unknown;
  updated_at: string;
};

type RawServiceType = {
  id: string;
  name: string;
  system_key: string | null;
  description: string | null;
  is_active: boolean;
  created_at: string;
  updated_at: string;
};

const KNOWN_KEYS: SettingKey[] = [
  "church_information",
  "attendance_settings",
  "foundation_school_settings",
  "notification_settings",
  "ai_settings",
];

type RawRole = {
  id: string;
  role_name: string;
  description: string | null;
  is_system_role: boolean;
};

type RawPermission = {
  id: string;
  permission_key: string;
  module: string;
  description: string | null;
};

export default async function SettingsPage() {
  const user = await requirePermission("settings.view");
  const canManage = hasPermission(user, "settings.manage");
  const canConfigure = hasPermission(user, "system.configure");
  const supabase = await createClient();

  const [
    settingsRes,
    serviceTypesRes,
    rolesRes,
    permissionsRes,
    rolePermissionsRes,
  ] = await Promise.all([
    supabase
      .from("system_settings")
      .select("setting_key, setting_value, updated_at")
      .in("setting_key", KNOWN_KEYS),
    supabase
      .from("service_types")
      .select("id, name, system_key, description, is_active, created_at, updated_at")
      .order("name", { ascending: true }),
    supabase
      .from("roles")
      .select("id, role_name, description, is_system_role")
      .order("role_name", { ascending: true }),
    supabase
      .from("permissions")
      .select("id, permission_key, module, description")
      .order("permission_key", { ascending: true }),
    supabase.from("role_permissions").select("role_id, permission_id"),
  ]);

  if (settingsRes.error) {
    console.error("Failed to load system settings:", settingsRes.error.message);
  }
  if (serviceTypesRes.error) {
    console.error(
      "Failed to load service types for settings:",
      serviceTypesRes.error.message,
    );
  }
  if (rolesRes.error) {
    console.error("Failed to load roles for settings:", rolesRes.error.message);
  }
  if (permissionsRes.error) {
    console.error(
      "Failed to load permissions for settings:",
      permissionsRes.error.message,
    );
  }
  if (rolePermissionsRes.error) {
    console.error(
      "Failed to load role permissions for settings:",
      rolePermissionsRes.error.message,
    );
  }

  const rolePermissionRows = (rolePermissionsRes.data ?? []) as {
    role_id: string;
    permission_id: string;
  }[];
  const permissionsByRole = new Map<string, string[]>();
  for (const row of rolePermissionRows) {
    const list = permissionsByRole.get(row.role_id) ?? [];
    list.push(row.permission_id);
    permissionsByRole.set(row.role_id, list);
  }

  const roles: RolePermissionMatrix[] = (
    (rolesRes.data ?? []) as RawRole[]
  ).map((row) => ({
    id: row.id,
    name: row.role_name,
    description: row.description,
    isSystemRole: row.is_system_role,
    permissionIds: permissionsByRole.get(row.id) ?? [],
  }));

  const permissions: PermissionOption[] = (
    (permissionsRes.data ?? []) as RawPermission[]
  ).map((row) => ({
    id: row.id,
    key: row.permission_key,
    module: row.module,
    description: row.description,
  }));

  const settingRows = (settingsRes.data ?? []) as RawSettingRow[];
  const values = new Map(settingRows.map((row) => [row.setting_key, row.setting_value]));
  const updatedAt: SettingUpdatedAt = {};
  for (const row of settingRows) {
    if ((KNOWN_KEYS as string[]).includes(row.setting_key)) {
      updatedAt[row.setting_key as SettingKey] = row.updated_at;
    }
  }

  const serviceTypes: ServiceTypeSettingRow[] = (
    (serviceTypesRes.data ?? []) as RawServiceType[]
  ).map((row) => ({
    id: row.id,
    name: row.name,
    systemKey: row.system_key,
    description: row.description,
    isActive: row.is_active,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  }));

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <PageHeader
        title="System settings"
        description="Church information, service types, attendance and Foundation School defaults, notifications, AI controls, retention policy and access governance."
      />
      <SettingsWorkspace
        churchInformation={parseChurchInformation(values.get("church_information"))}
        attendanceSettings={parseAttendanceSettings(values.get("attendance_settings"))}
        foundationSettings={parseFoundationSchoolSettings(
          values.get("foundation_school_settings"),
        )}
        notificationSettings={parseNotificationSettings(
          values.get("notification_settings"),
        )}
        aiSettings={parseAiSettings(values.get("ai_settings"))}
        serviceTypes={serviceTypes}
        updatedAt={updatedAt}
        canManage={canManage}
        canConfigure={canConfigure}
        roles={roles}
        permissions={permissions}
      />
    </div>
  );
}
