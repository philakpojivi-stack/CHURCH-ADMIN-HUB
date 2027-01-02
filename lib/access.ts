export const SUPER_ADMIN_ROLE_NAME = "Super Administrator";
export const DISCIPLESHIP_SCHOOL_MANAGER_ROLE_NAME =
  "Discipleship and Foundation School Manager";
export const SYSTEM_CONFIGURE_PERMISSION = "system.configure";

export const PERMISSION_MODULE_ORDER = [
  "system",
  "users",
  "audit_logs",
  "settings",
  "administration",
  "people",
  "cells",
  "membership",
  "attendance",
  "evangelism",
  "baptism",
  "foundation_school",
  "programmes",
  "tasks",
  "documents",
  "reports",
  "ai",
  "notifications",
] as const;

export const PERMISSION_MODULE_LABELS: Record<string, string> = {
  system: "System configuration",
  users: "User management",
  audit_logs: "Audit logs",
  settings: "System settings",
  administration: "General administration",
  people: "People",
  cells: "Cell Ministry",
  membership: "Membership",
  attendance: "Attendance",
  evangelism: "Evangelism",
  baptism: "Baptism",
  foundation_school: "Foundation School",
  programmes: "Programmes",
  tasks: "Tasks",
  documents: "Documents",
  reports: "Reports",
  ai: "AI assistant",
  notifications: "Notifications",
};

export function permissionModuleLabel(module: string): string {
  return (
    PERMISSION_MODULE_LABELS[module] ??
    module
      .split("_")
      .map((part) => (part ? part.charAt(0).toUpperCase() + part.slice(1) : part))
      .join(" ")
  );
}

export type GroupedPermission<T extends { module: string }> = {
  module: string;
  label: string;
  permissions: T[];
};

export function groupPermissionsByModule<
  T extends { module: string; key: string },
>(permissions: readonly T[]): GroupedPermission<T>[] {
  const groups = new Map<string, T[]>();
  for (const permission of permissions) {
    const list = groups.get(permission.module) ?? [];
    list.push(permission);
    groups.set(permission.module, list);
  }

  const order = PERMISSION_MODULE_ORDER as readonly string[];
  return [...groups.entries()]
    .map(([module, list]) => ({
      module,
      label: permissionModuleLabel(module),
      permissions: [...list].sort((a, b) => a.key.localeCompare(b.key)),
    }))
    .sort((a, b) => {
      const rankA = order.indexOf(a.module);
      const rankB = order.indexOf(b.module);
      const normalizedA = rankA === -1 ? order.length : rankA;
      const normalizedB = rankB === -1 ? order.length : rankB;
      return normalizedA - normalizedB || a.label.localeCompare(b.label);
    });
}
