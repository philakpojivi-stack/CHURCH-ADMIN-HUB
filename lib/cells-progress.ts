import type {
  CellBaptismStatus,
  CellWorkflowStatus,
} from "@/lib/cells-types";

export const CELL_WORKFLOW_STATUS_LABELS: Record<CellWorkflowStatus, string> = {
  not_started: "Not started",
  in_progress: "In progress",
  completed: "Completed",
};

export const CELL_WORKFLOW_STATUS_BADGE: Record<CellWorkflowStatus, string> = {
  not_started: "border-slate-200 bg-slate-50 text-slate-600",
  in_progress: "border-amber-200 bg-amber-50 text-amber-800",
  completed: "border-emerald-200 bg-emerald-50 text-emerald-700",
};

export const CELL_BAPTISM_STATUS_LABELS: Record<CellBaptismStatus, string> = {
  not_baptised: "Not baptised",
  in_progress: "In progress",
  baptised: "Baptised",
};

export const CELL_BAPTISM_STATUS_BADGE: Record<CellBaptismStatus, string> = {
  not_baptised: "border-slate-200 bg-slate-50 text-slate-600",
  in_progress: "border-amber-200 bg-amber-50 text-amber-800",
  baptised: "border-emerald-200 bg-emerald-50 text-emerald-700",
};

export const CELL_WORKFLOW_STATUS_OPTIONS: {
  value: CellWorkflowStatus;
  label: string;
}[] = [
  { value: "not_started", label: "Not started" },
  { value: "in_progress", label: "In progress" },
  { value: "completed", label: "Completed" },
];

export const CELL_BAPTISM_STATUS_OPTIONS: {
  value: CellBaptismStatus;
  label: string;
}[] = [
  { value: "not_baptised", label: "Not baptised" },
  { value: "in_progress", label: "In progress" },
  { value: "baptised", label: "Baptised" },
];

export function cellWorkflowStatusLabel(value: string): string {
  return (
    CELL_WORKFLOW_STATUS_LABELS[value as CellWorkflowStatus] ?? "Not started"
  );
}

export function cellBaptismStatusLabel(value: string): string {
  return (
    CELL_BAPTISM_STATUS_LABELS[value as CellBaptismStatus] ?? "Not baptised"
  );
}
