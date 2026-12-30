import type {
  DocumentCategory,
  DocumentClassification,
  ProgrammeAssignmentStatus,
  ProgrammeStatus,
  ProgrammeType,
  TaskModule,
  TaskPriority,
  TaskStatus,
} from "@/lib/operations-types";

export const PROGRAMME_TYPE_LABELS: Record<ProgrammeType, string> = {
  church_service: "Church service",
  conference: "Conference",
  outreach: "Outreach",
  training: "Training",
  meeting: "Meeting",
  special_programme: "Special programme",
  other: "Other",
};

export const PROGRAMME_STATUS_LABELS: Record<ProgrammeStatus, string> = {
  planned: "Planned",
  in_progress: "In progress",
  completed: "Completed",
  cancelled: "Cancelled",
};

export const PROGRAMME_STATUS_BADGE: Record<ProgrammeStatus, string> = {
  planned: "border-purple-200 bg-purple-50 text-purple-800",
  in_progress: "border-sky-200 bg-sky-50 text-sky-800",
  completed: "border-emerald-200 bg-emerald-50 text-emerald-700",
  cancelled: "border-slate-200 bg-slate-100 text-slate-600",
};

export const PROGRAMME_ASSIGNMENT_STATUS_LABELS: Record<
  ProgrammeAssignmentStatus,
  string
> = {
  assigned: "Assigned",
  in_progress: "In progress",
  completed: "Completed",
  cancelled: "Cancelled",
};

export const TASK_MODULE_LABELS: Record<TaskModule, string> = {
  general: "General",
  administration: "Administration",
  people: "People",
  attendance: "Attendance",
  evangelism: "Evangelism",
  baptism: "Baptism",
  foundation_school: "Foundation School",
  programmes: "Programmes",
  documents: "Documents",
  reports: "Reports",
};

export const TASK_PRIORITY_LABELS: Record<TaskPriority, string> = {
  low: "Low",
  medium: "Medium",
  high: "High",
  urgent: "Urgent",
};

export const TASK_PRIORITY_BADGE: Record<TaskPriority, string> = {
  low: "border-slate-200 bg-slate-50 text-slate-700",
  medium: "border-sky-200 bg-sky-50 text-sky-800",
  high: "border-amber-200 bg-amber-50 text-amber-800",
  urgent: "border-rose-200 bg-rose-50 text-rose-700",
};

export const TASK_STATUS_LABELS: Record<TaskStatus, string> = {
  not_started: "Not Started",
  in_progress: "In Progress",
  awaiting_review: "Awaiting Review",
  completed: "Completed",
  cancelled: "Cancelled",
};

export const TASK_STATUS_BADGE: Record<TaskStatus, string> = {
  not_started: "border-slate-200 bg-slate-50 text-slate-700",
  in_progress: "border-sky-200 bg-sky-50 text-sky-800",
  awaiting_review: "border-amber-200 bg-amber-50 text-amber-800",
  completed: "border-emerald-200 bg-emerald-50 text-emerald-700",
  cancelled: "border-slate-200 bg-slate-100 text-slate-500",
};

export const DOCUMENT_CATEGORY_LABELS: Record<DocumentCategory, string> = {
  minutes: "Meeting Minutes",
  correspondence: "Correspondence",
  policy: "Policy & Governance",
  report: "Report",
  programme: "Programme Material",
  form: "Form / Template",
  other: "Other",
};

export const DOCUMENT_CLASSIFICATION_LABELS: Record<
  DocumentClassification,
  string
> = {
  general_admin: "General Administration",
  restricted: "Restricted",
  leadership: "Leadership Only",
  confidential: "Confidential",
};

export function isTaskOverdue(
  dueDate: string | null,
  status: TaskStatus,
  todayIso: string,
): boolean {
  if (!dueDate) return false;
  if (status === "completed" || status === "cancelled") return false;
  return dueDate < todayIso;
}

export function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}
