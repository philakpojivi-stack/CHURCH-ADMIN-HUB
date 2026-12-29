import type { Metadata } from "next";

import { ModulePlaceholder } from "@/components/layout/module-placeholder";
import { requirePermission } from "@/lib/auth/session";

export const metadata: Metadata = { title: "Notifications" };

export default async function NotificationsPage() {
  await requirePermission("notifications.view");

  return (
    <ModulePlaceholder
      title="Notifications"
      description="In-app notifications for assignments, deadlines, follow-ups, programmes and verification actions."
      stage="Operations"
      permission="notifications.view"
      plannedFeatures={[
        "In-app notification centre",
        "New task and approaching deadline alerts",
        "Follow-up due and upcoming programme reminders",
        "Pending verification and report submission reminders",
        "Read / unread state per administrator",
      ]}
    />
  );
}
