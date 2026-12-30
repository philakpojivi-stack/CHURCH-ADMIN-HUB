import type { Metadata } from "next";

import { PageHeader } from "@/components/layout/page-header";
import { TasksWorkspace } from "@/components/operations/tasks-workspace";
import { hasPermission } from "@/lib/auth/permissions";
import { requirePermission } from "@/lib/auth/session";
import type { UserOption } from "@/lib/evangelism-types";
import type {
  TaskCommentRow,
  TaskModule,
  TaskPriority,
  TaskRow,
  TaskStatus,
} from "@/lib/operations-types";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Tasks" };

type NameJoin = { full_name: string } | { full_name: string }[] | null;

function single<T>(val: T | T[] | null | undefined): T | null {
  if (!val) return null;
  return Array.isArray(val) ? (val[0] ?? null) : val;
}

export default async function TasksPage() {
  const user = await requirePermission("tasks.view");
  const supabase = await createClient();
  const todayIso = new Date().toISOString().slice(0, 10);

  const [tasksRes, commentsRes, usersRes] = await Promise.all([
    supabase
      .from("tasks")
      .select(
        "id, title, description, module, assigned_to, created_by, priority, due_date, status, completed_at, created_at, assignee:users!tasks_assigned_to_fkey(full_name), creator:users!tasks_created_by_fkey(full_name)",
      )
      .order("created_at", { ascending: false })
      .limit(300),
    supabase
      .from("task_comments")
      .select(
        "id, task_id, user_id, comment, created_at, author:users!task_comments_user_id_fkey(full_name)",
      )
      .order("created_at", { ascending: false })
      .limit(500),
    supabase
      .from("users")
      .select("id, full_name, email")
      .eq("account_status", "active")
      .order("full_name", { ascending: true })
      .limit(200),
  ]);

  const tasks: TaskRow[] = (tasksRes.data ?? []).map((r) => ({
    id: r.id,
    title: r.title,
    description: r.description,
    module: r.module as TaskModule,
    assignedTo: r.assigned_to,
    assignedToName: single(r.assignee as NameJoin)?.full_name ?? null,
    createdBy: r.created_by,
    createdByName: single(r.creator as NameJoin)?.full_name ?? null,
    priority: r.priority as TaskPriority,
    dueDate: r.due_date,
    status: r.status as TaskStatus,
    completedAt: r.completed_at,
    createdAt: r.created_at,
  }));

  const comments: TaskCommentRow[] = (commentsRes.data ?? []).map((r) => ({
    id: r.id,
    taskId: r.task_id,
    userId: r.user_id,
    userName: single(r.author as NameJoin)?.full_name ?? null,
    comment: r.comment,
    createdAt: r.created_at,
  }));

  const users: UserOption[] = (usersRes.data ?? []).map((u) => ({
    id: u.id,
    fullName: u.full_name,
    email: u.email,
  }));

  return (
    <div className="space-y-6">
      <PageHeader
        title="Tasks & Action Management"
        description="Assign administrative tasks, track deadlines and record progress updates."
      />
      <TasksWorkspace
        tasks={tasks}
        comments={comments}
        users={users}
        currentUserId={user.id}
        canCreate={hasPermission(user, "tasks.create")}
        canManage={hasPermission(user, "tasks.manage")}
        canUpdateStatus={hasPermission(user, "tasks.update_status")}
        todayIso={todayIso}
      />
    </div>
  );
}
