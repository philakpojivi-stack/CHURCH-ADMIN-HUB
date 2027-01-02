export type NavIconName =
  | "dashboard"
  | "administration"
  | "people"
  | "cells"
  | "attendance"
  | "evangelism"
  | "baptism"
  | "foundation_school"
  | "programmes"
  | "tasks"
  | "reports"
  | "ai"
  | "documents"
  | "notifications"
  | "users"
  | "settings"
  | "audit_logs";

export type NavItem = {
  title: string;
  href: string;
  icon: NavIconName;
  /** Permission required to see the navigation item. Dashboard is always visible. */
  permission?: string;
  /**
   * Hides this item when the signed-in user holds the given permission.
   * Used to swap the People register for Cell Ministry once cell access exists.
   */
  hiddenByPermission?: string;
  description?: string;
};

export type NavGroup = {
  label: string;
  items: NavItem[];
};

export const NAV_GROUPS: NavGroup[] = [
  {
    label: "Overview",
    items: [
      {
        title: "Dashboard",
        href: "/dashboard",
        icon: "dashboard",
        description: "Operational overview of church administration.",
      },
    ],
  },
  {
    label: "Ministry & Records",
    items: [
      {
        title: "Administration",
        href: "/administration",
        icon: "administration",
        permission: "administration.view",
        description:
          "Administrative records, meetings, minutes, correspondence and action points.",
      },
      {
        title: "People",
        href: "/people",
        icon: "people",
        permission: "people.view",
        hiddenByPermission: "cells.view",
        description:
          "Central people register, categories, membership records and person profiles.",
      },
      {
        title: "Cell Ministry",
        href: "/cell-ministry",
        icon: "cells",
        permission: "cells.view",
        description:
          "Cell leaders, cell members and service attendance by date for Sunday, Wednesday and special programmes.",
      },
      {
        title: "Attendance",
        href: "/attendance",
        icon: "attendance",
        permission: "attendance.view",
        description:
          "Sunday, Wednesday and special service sessions, attendance registers and reports.",
      },
      {
        title: "Evangelism",
        href: "/evangelism",
        icon: "evangelism",
        permission: "evangelism.view",
        description:
          "Evangelism activities, contacts, follow-up assignments and outcomes.",
      },
      {
        title: "Baptism",
        href: "/baptism",
        icon: "baptism",
        permission: "baptism.view",
        description:
          "Baptism candidates, sessions, registrations and completion records.",
      },
      {
        title: "Discipleship Schools",
        href: "/foundation-school",
        icon: "foundation_school",
        permission: "foundation_school.view",
        description:
          "New Members School, Foundation School and School of Discipleship classes, students, lessons, attendance and graduates.",
      },
    ],
  },
  {
    label: "Operations",
    items: [
      {
        title: "Programmes",
        href: "/programmes",
        icon: "programmes",
        permission: "programmes.view",
        description: "Church programmes, calendar and programme assignments.",
      },
      {
        title: "Tasks",
        href: "/tasks",
        icon: "tasks",
        permission: "tasks.view",
        description: "Assigned administrative tasks, deadlines and progress.",
      },
      {
        title: "Reports",
        href: "/reports",
        icon: "reports",
        permission: "reports.view",
        description: "Standard reports, filters and PDF/Excel exports.",
      },
      {
        title: "AI Assistant",
        href: "/ai-assistant",
        icon: "ai",
        permission: "ai.use",
        description:
          "Permission-aware natural language queries, report drafting and recommendations.",
      },
      {
        title: "Documents",
        href: "/documents",
        icon: "documents",
        permission: "documents.view",
        description: "Private document repository with categories and version history.",
      },
      {
        title: "Notifications",
        href: "/notifications",
        icon: "notifications",
        permission: "notifications.view",
        description: "In-app notifications for deadlines, follow-ups and approvals.",
      },
    ],
  },
  {
    label: "Governance",
    items: [
      {
        title: "User Management",
        href: "/users",
        icon: "users",
        permission: "users.view",
        description: "User accounts, roles and access status.",
      },
      {
        title: "Settings",
        href: "/settings",
        icon: "settings",
        permission: "settings.view",
        description: "System configuration, service types and operational settings.",
      },
      {
        title: "Audit Logs",
        href: "/audit-logs",
        icon: "audit_logs",
        permission: "audit_logs.view",
        description: "Append-only record of important administrative activity.",
      },
    ],
  },
];

/** Filters navigation items to those the given permissions can access. */
export function filterNavForPermissions(permissions: readonly string[]): NavGroup[] {
  const permissionSet = new Set(permissions);

  return NAV_GROUPS.map((group) => ({
    ...group,
    items: group.items.filter(
      (item) =>
        (!item.permission || permissionSet.has(item.permission)) &&
        (!item.hiddenByPermission ||
          !permissionSet.has(item.hiddenByPermission)),
    ),
  })).filter((group) => group.items.length > 0);
}

/** Finds a navigation item by route across all groups (regardless of permission). */
export function findNavItem(href: string): NavItem | undefined {
  for (const group of NAV_GROUPS) {
    const item = group.items.find((entry) => entry.href === href);
    if (item) return item;
  }
  return undefined;
}
