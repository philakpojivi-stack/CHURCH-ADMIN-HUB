"use client";

import { useRouter } from "next/navigation";
import { useTransition } from "react";
import { Bell, CheckCheck } from "lucide-react";
import { toast } from "sonner";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { formatDateTime } from "@/lib/format";
import type { NotificationRow } from "@/lib/operations-types";
import {
  markAllNotificationsReadAction,
  markNotificationReadAction,
} from "@/server/actions/operations";

export function NotificationsWorkspace({
  notifications,
}: {
  notifications: NotificationRow[];
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();

  const unreadCount = notifications.filter((n) => !n.readAt).length;

  function handleMarkRead(id: string) {
    startTransition(async () => {
      const res = await markNotificationReadAction(id);
      if (!res.ok) {
        toast.error(res.message);
        return;
      }
      router.refresh();
    });
  }

  function handleMarkAll() {
    startTransition(async () => {
      const res = await markAllNotificationsReadAction();
      if (!res.ok) {
        toast.error(res.message);
        return;
      }
      toast.success(res.message ?? "All marked as read.");
      router.refresh();
    });
  }

  return (
    <Card>
      <CardHeader className="flex flex-row items-center justify-between gap-2">
        <div>
          <CardTitle className="flex items-center gap-2 text-base">
            <Bell className="size-4 text-brand-purple" />
            In-app Notifications
            {unreadCount > 0 && (
              <Badge variant="secondary">{unreadCount} unread</Badge>
            )}
          </CardTitle>
          <CardDescription>
            Task assignments, deadline reminders and administrative alerts.
          </CardDescription>
        </div>
        {unreadCount > 0 && (
          <Button
            variant="outline"
            size="sm"
            disabled={pending}
            onClick={handleMarkAll}
          >
            <CheckCheck className="mr-1.5 size-4" />
            Mark all read
          </Button>
        )}
      </CardHeader>
      <CardContent className="space-y-2">
        {notifications.length === 0 ? (
          <p className="py-8 text-center text-sm text-muted-foreground">
            You have no notifications yet.
          </p>
        ) : (
          notifications.map((n) => (
            <div
              key={n.id}
              className={`flex flex-wrap items-center justify-between gap-3 rounded-lg border p-3 ${
                n.readAt
                  ? "border-border/60 bg-white"
                  : "border-primary/30 bg-brand-lavender/30"
              }`}
            >
              <div className="space-y-0.5">
                <div className="flex items-center gap-2">
                  <span className="text-sm font-medium">{n.title}</span>
                  {!n.readAt && (
                    <Badge className="bg-primary text-[10px]">New</Badge>
                  )}
                </div>
                <p className="text-xs text-muted-foreground">{n.message}</p>
                <p className="text-[11px] text-muted-foreground">
                  {formatDateTime(n.createdAt)}
                </p>
              </div>
              {!n.readAt && (
                <Button
                  size="sm"
                  variant="outline"
                  disabled={pending}
                  onClick={() => handleMarkRead(n.id)}
                >
                  Mark read
                </Button>
              )}
            </div>
          ))
        )}
      </CardContent>
    </Card>
  );
}
