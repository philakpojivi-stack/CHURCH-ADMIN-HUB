"use client";

import { useRouter } from "next/navigation";
import { useMemo, useState, useTransition } from "react";
import { MessageSquare, Pencil, Plus, Search } from "lucide-react";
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
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Textarea } from "@/components/ui/textarea";
import type { UserOption } from "@/lib/evangelism-types";
import { formatDateShort } from "@/lib/format";
import {
  isTaskOverdue,
  TASK_MODULE_LABELS,
  TASK_PRIORITY_BADGE,
  TASK_PRIORITY_LABELS,
  TASK_STATUS_BADGE,
  TASK_STATUS_LABELS,
} from "@/lib/operations";
import type {
  TaskCommentRow,
  TaskModule,
  TaskPriority,
  TaskRow,
  TaskStatus,
} from "@/lib/operations-types";
import {
  addTaskCommentAction,
  saveTaskAction,
  updateTaskStatusAction,
} from "@/server/actions/operations";

type ViewTab = "my" | "all" | "overdue" | "completed";

type Props = {
  tasks: TaskRow[];
  comments: TaskCommentRow[];
  users: UserOption[];
  currentUserId: string;
  canCreate: boolean;
  canManage: boolean;
  canUpdateStatus: boolean;
  todayIso: string;
};

export function TasksWorkspace({
  tasks,
  comments,
  users,
  currentUserId,
  canCreate,
  canManage,
  canUpdateStatus,
  todayIso,
}: Props) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [tab, setTab] = useState<ViewTab>(canManage ? "all" : "my");
  const [search, setSearch] = useState("");
  const [taskOpen, setTaskOpen] = useState(false);
  const [editingTask, setEditingTask] = useState<TaskRow | null>(null);
  const [commentTask, setCommentTask] = useState<TaskRow | null>(null);

  const needle = search.trim().toLowerCase();

  const filtered = useMemo(() => {
    return tasks.filter((t) => {
      if (tab === "my" && t.assignedTo !== currentUserId) return false;
      if (tab === "overdue" && !isTaskOverdue(t.dueDate, t.status, todayIso)) {
        return false;
      }
      if (tab === "completed" && t.status !== "completed") return false;
      if (!needle) return true;
      return (
        t.title.toLowerCase().includes(needle) ||
        (t.assignedToName ?? "").toLowerCase().includes(needle)
      );
    });
  }, [tasks, tab, currentUserId, todayIso, needle]);

  function handleQuickStatus(taskId: string, status: TaskStatus) {
    startTransition(async () => {
      const res = await updateTaskStatusAction({ id: taskId, status });
      if (!res.ok) {
        toast.error(res.message);
        return;
      }
      toast.success("Task status updated.");
      router.refresh();
    });
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border/80 pb-3">
        <div className="flex flex-wrap gap-1.5">
          {[
            { k: "my", l: "My Tasks" },
            { k: "all", l: "All Tasks" },
            { k: "overdue", l: "Overdue" },
            { k: "completed", l: "Completed" },
          ].map((t) => (
            <button
              key={t.k}
              type="button"
              onClick={() => setTab(t.k as ViewTab)}
              className={`rounded-lg px-3.5 py-2 text-sm font-medium transition-colors ${
                tab === t.k
                  ? "bg-primary text-primary-foreground shadow-xs"
                  : "text-muted-foreground hover:bg-muted hover:text-foreground"
              }`}
            >
              {t.l}
            </button>
          ))}
        </div>

        {(canCreate || canManage) && (
          <Button
            size="sm"
            onClick={() => {
              setEditingTask(null);
              setTaskOpen(true);
            }}
          >
            <Plus className="mr-1.5 size-4" />
            New task
          </Button>
        )}
      </div>

      <div className="relative max-w-md">
        <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
        <Input
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search tasks by title or assignee..."
          className="pl-9"
        />
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Administrative Tasks</CardTitle>
          <CardDescription>
            Assignments, deadlines and progress updates across modules.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {filtered.length === 0 ? (
            <p className="py-6 text-center text-sm text-muted-foreground">
              No matching tasks found.
            </p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Task</TableHead>
                  <TableHead>Module</TableHead>
                  <TableHead>Assignee</TableHead>
                  <TableHead>Priority</TableHead>
                  <TableHead>Due Date</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filtered.map((t) => {
                  const overdue = isTaskOverdue(t.dueDate, t.status, todayIso);
                  const canEditRow =
                    canManage ||
                    (canUpdateStatus && t.assignedTo === currentUserId);
                  return (
                    <TableRow key={t.id}>
                      <TableCell className="max-w-xs">
                        <div className="font-medium">{t.title}</div>
                        {t.description && (
                          <div className="truncate text-xs text-muted-foreground">
                            {t.description}
                          </div>
                        )}
                      </TableCell>
                      <TableCell>{TASK_MODULE_LABELS[t.module]}</TableCell>
                      <TableCell>{t.assignedToName ?? "Unassigned"}</TableCell>
                      <TableCell>
                        <Badge
                          variant="outline"
                          className={TASK_PRIORITY_BADGE[t.priority]}
                        >
                          {TASK_PRIORITY_LABELS[t.priority]}
                        </Badge>
                      </TableCell>
                      <TableCell>
                        {t.dueDate ? (
                          <span
                            className={
                              overdue ? "font-medium text-rose-600" : undefined
                            }
                          >
                            {formatDateShort(t.dueDate)}
                            {overdue ? " (Overdue)" : ""}
                          </span>
                        ) : (
                          "—"
                        )}
                      </TableCell>
                      <TableCell>
                        {canEditRow ? (
                          <Select
                            disabled={pending}
                            value={t.status}
                            onValueChange={(v) =>
                              handleQuickStatus(t.id, v as TaskStatus)
                            }
                          >
                            <SelectTrigger className="h-8 w-36 text-xs">
                              <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                              {Object.entries(TASK_STATUS_LABELS).map(
                                ([k, l]) => (
                                  <SelectItem key={k} value={k}>
                                    {l}
                                  </SelectItem>
                                ),
                              )}
                            </SelectContent>
                          </Select>
                        ) : (
                          <Badge
                            variant="outline"
                            className={TASK_STATUS_BADGE[t.status]}
                          >
                            {TASK_STATUS_LABELS[t.status]}
                          </Badge>
                        )}
                      </TableCell>
                      <TableCell className="text-right">
                        <div className="flex justify-end gap-1">
                          <Button
                            variant="ghost"
                            size="icon"
                            title="Comments"
                            onClick={() => setCommentTask(t)}
                          >
                            <MessageSquare className="size-4" />
                          </Button>
                          {canManage && (
                            <Button
                              variant="ghost"
                              size="icon"
                              title="Edit task"
                              onClick={() => {
                                setEditingTask(t);
                                setTaskOpen(true);
                              }}
                            >
                              <Pencil className="size-4" />
                            </Button>
                          )}
                        </div>
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>

      <TaskDialog
        key={editingTask?.id ?? (taskOpen ? "new-task" : "closed-task")}
        open={taskOpen}
        onOpenChange={setTaskOpen}
        task={editingTask}
        users={users}
        onSaved={() => router.refresh()}
      />

      <TaskCommentsDialog
        key={commentTask?.id ?? "closed-comments"}
        open={Boolean(commentTask)}
        onOpenChange={(v) => {
          if (!v) setCommentTask(null);
        }}
        task={commentTask}
        comments={comments.filter((c) => c.taskId === commentTask?.id)}
        canComment={canManage || canCreate || canUpdateStatus}
        onSaved={() => router.refresh()}
      />
    </div>
  );
}

function TaskDialog({
  open,
  onOpenChange,
  task,
  users,
  onSaved,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  task: TaskRow | null;
  users: UserOption[];
  onSaved: () => void;
}) {
  const [pending, startTransition] = useTransition();
  const [title, setTitle] = useState(task?.title ?? "");
  const [description, setDescription] = useState(task?.description ?? "");
  const [module, setModule] = useState<TaskModule>(task?.module ?? "general");
  const [assignedTo, setAssignedTo] = useState(task?.assignedTo ?? "");
  const [priority, setPriority] = useState<TaskPriority>(
    task?.priority ?? "medium",
  );
  const [dueDate, setDueDate] = useState(task?.dueDate ?? "");
  const [status, setStatus] = useState<TaskStatus>(
    task?.status ?? "not_started",
  );

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    startTransition(async () => {
      const res = await saveTaskAction({
        id: task?.id,
        title,
        description,
        module,
        assignedTo,
        priority,
        dueDate,
        status,
      });
      if (!res.ok) {
        toast.error(res.message);
        return;
      }
      toast.success(res.message ?? "Task saved.");
      onOpenChange(false);
      onSaved();
    });
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>{task ? "Edit task" : "Create task"}</DialogTitle>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="tk-title">Title</Label>
            <Input
              id="tk-title"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label>Module</Label>
              <Select
                value={module}
                onValueChange={(v) => setModule(v as TaskModule)}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {Object.entries(TASK_MODULE_LABELS).map(([k, l]) => (
                    <SelectItem key={k} value={k}>
                      {l}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label>Priority</Label>
              <Select
                value={priority}
                onValueChange={(v) => setPriority(v as TaskPriority)}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {Object.entries(TASK_PRIORITY_LABELS).map(([k, l]) => (
                    <SelectItem key={k} value={k}>
                      {l}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label>Assign to</Label>
              <Select
                value={assignedTo || "none"}
                onValueChange={(v) => setAssignedTo(v === "none" ? "" : v)}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">Unassigned</SelectItem>
                  {users.map((u) => (
                    <SelectItem key={u.id} value={u.id}>
                      {u.fullName}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="tk-due">Due date</Label>
              <Input
                id="tk-due"
                type="date"
                value={dueDate}
                onChange={(e) => setDueDate(e.target.value)}
              />
            </div>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="tk-desc">Description</Label>
            <Textarea
              id="tk-desc"
              rows={3}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
            />
          </div>
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
            >
              Cancel
            </Button>
            <Button type="submit" disabled={pending}>
              {pending ? "Saving..." : "Save task"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function TaskCommentsDialog({
  open,
  onOpenChange,
  task,
  comments,
  canComment,
  onSaved,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  task: TaskRow | null;
  comments: TaskCommentRow[];
  canComment: boolean;
  onSaved: () => void;
}) {
  const [pending, startTransition] = useTransition();
  const [comment, setComment] = useState("");

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!task) return;
    startTransition(async () => {
      const res = await addTaskCommentAction({ taskId: task.id, comment });
      if (!res.ok) {
        toast.error(res.message);
        return;
      }
      setComment("");
      toast.success("Comment added.");
      onSaved();
    });
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>{task?.title ?? "Task comments"}</DialogTitle>
        </DialogHeader>
        <div className="max-h-60 space-y-2 overflow-y-auto">
          {comments.length === 0 ? (
            <p className="text-sm text-muted-foreground">No comments yet.</p>
          ) : (
            comments.map((c) => (
              <div
                key={c.id}
                className="rounded-lg border border-border/70 p-2.5 text-sm"
              >
                <div className="flex justify-between text-xs text-muted-foreground">
                  <span className="font-medium text-foreground">
                    {c.userName ?? "Administrator"}
                  </span>
                  <span>{formatDateShort(c.createdAt)}</span>
                </div>
                <p className="mt-1">{c.comment}</p>
              </div>
            ))
          )}
        </div>
        {canComment && (
          <form onSubmit={handleSubmit} className="space-y-2 pt-2">
            <Textarea
              rows={2}
              required
              value={comment}
              onChange={(e) => setComment(e.target.value)}
              placeholder="Add a progress note..."
            />
            <div className="flex justify-end">
              <Button type="submit" size="sm" disabled={pending}>
                {pending ? "Posting..." : "Post note"}
              </Button>
            </div>
          </form>
        )}
      </DialogContent>
    </Dialog>
  );
}
