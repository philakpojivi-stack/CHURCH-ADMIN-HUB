import type { Metadata } from "next";

import { ModulePlaceholder } from "@/components/layout/module-placeholder";
import { requirePermission } from "@/lib/auth/session";

export const metadata: Metadata = { title: "Settings" };

export default async function SettingsPage() {
  await requirePermission("settings.view");

  return (
    <ModulePlaceholder
      title="Settings"
      description="System configuration for church information, service types, categories, attendance rules, Foundation School and AI usage."
      stage="Governance"
      permission="settings.view"
      plannedFeatures={[
        "Church information",
        "Service types and membership categories",
        "Attendance and register rules",
        "Foundation School settings",
        "Notification, AI and data-retention settings",
      ]}
    />
  );
}
