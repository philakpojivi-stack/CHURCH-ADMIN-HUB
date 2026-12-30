import type { Metadata } from "next";

import { PageHeader } from "@/components/layout/page-header";
import { NotificationsWorkspace } from "@/components/operations/notifications-workspace";
import { requirePermission } from "@/lib/auth/session";
import type { NotificationRow } from "@/lib/operations-types";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Notifications" };

export default async function NotificationsPage() {
  await requirePermission("notifications.view");
  const supabase = await createClient();

  const { data } = await supabase
    .from("notifications")
    .select(
      "id, title, message, notification_type, related_module, related_record_id, read_at, created_at",
    )
    .order("created_at", { ascending: false })
    .limit(100);

  const notifications: NotificationRow[] = (data ?? []).map((r) => ({
    id: r.id,
    title: r.title,
    message: r.message,
    notificationType: r.notification_type,
    relatedModule: r.related_module,
    relatedRecordId: r.related_record_id,
    readAt: r.read_at,
    createdAt: r.created_at,
  }));

  return (
    <div className="space-y-6">
      <PageHeader
        title="Notifications"
        description="In-app notifications for task assignments, deadlines and administrative updates."
      />
      <NotificationsWorkspace notifications={notifications} />
    </div>
  );
}
