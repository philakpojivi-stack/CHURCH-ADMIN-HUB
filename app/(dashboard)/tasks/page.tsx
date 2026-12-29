import type { Metadata } from "next";

import { ModulePlaceholder } from "@/components/layout/module-placeholder";
import { requirePermission } from "@/lib/auth/session";

export const metadata: Metadata = { title: "Tasks" };

export default async function TasksPage() {
  await requirePermission("tasks.view");

  return (
    <ModulePlaceholder
      title="Tasks & Action Management"
      description="Assigned administrative tasks, priorities, deadlines, progress notes and completion history."
      stage="Operations"
      permission="tasks.view"
      plannedFeatures={[
        "My tasks, assigned tasks and all tasks (permission-based)",
        "Priority, deadline and status workflow",
        "Comments and progress notes",
        "Overdue task alerts",
        "Task history retained for accountability",
      ]}
    />
  );
}
