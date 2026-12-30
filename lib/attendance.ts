import type {
  AttendanceEntryMethod,
  AttendanceEntryStatus,
  AttendanceOverview,
  ServiceSessionStatus,
  SessionWorkflowAction,
} from "@/lib/attendance-types";

export const SERVICE_SESSION_STATUS_OPTIONS: {
  value: ServiceSessionStatus;
  label: string;
}[] = [
  { value: "draft", label: "Draft" },
  { value: "submitted", label: "Submitted for verification" },
  { value: "complete", label: "Complete (verified)" },
  { value: "cancelled", label: "Cancelled" },
];

export const ATTENDANCE_STATUS_OPTIONS: {
  value: AttendanceEntryStatus;
  label: string;
}[] = [
  { value: "present", label: "Present" },
  { value: "absent", label: "Absent" },
  { value: "excused", label: "Excused" },
];

export const ENTRY_METHOD_OPTIONS: {
  value: AttendanceEntryMethod;
  label: string;
}[] = [
  { value: "manual", label: "Manual" },
  { value: "batch", label: "Batch entry" },
  { value: "import", label: "Spreadsheet import" },
];

export function attendanceOptionLabel<T extends string>(
  options: readonly { value: T; label: string }[],
  value: string | null | undefined,
): string {
  if (!value) return "—";
  return options.find((option) => option.value === value)?.label ?? value;
}

export function serviceSessionStatusLabel(status: string | null | undefined): string {
  return attendanceOptionLabel(SERVICE_SESSION_STATUS_OPTIONS, status);
}

export function attendanceStatusLabel(status: string | null | undefined): string {
  return attendanceOptionLabel(ATTENDANCE_STATUS_OPTIONS, status);
}

export function entryMethodLabel(method: string | null | undefined): string {
  return attendanceOptionLabel(ENTRY_METHOD_OPTIONS, method);
}

/** Draft and submitted registers accept attendance entries and corrections. */
export function isRegisterEditable(status: string | null | undefined): boolean {
  return status === "draft" || status === "submitted";
}

export function isSessionStatus(value: string | null | undefined): value is ServiceSessionStatus {
  return SERVICE_SESSION_STATUS_OPTIONS.some((option) => option.value === value);
}

/** Normalises a Postgres time value ("09:00:00") to an input-friendly "09:00". */
export function formatTimeInput(value: string | null | undefined): string {
  if (!value) return "";
  const match = /^(\d{2}):(\d{2})/.exec(value);
  return match ? `${match[1]}:${match[2]}` : "";
}

export function formatSessionTime(value: string | null | undefined): string {
  return formatTimeInput(value);
}

export function formatSessionTimeRange(
  start: string | null | undefined,
  end: string | null | undefined,
): string {
  const from = formatSessionTime(start);
  const to = formatSessionTime(end);
  if (from && to) return `${from} – ${to}`;
  if (from) return `From ${from}`;
  if (to) return `Until ${to}`;
  return "";
}

/** Formats a YYYY-MM key as a short month label (e.g. "Dec 2026"). */
export function formatMonthLabel(key: string): string {
  const match = /^(\d{4})-(\d{2})$/.exec(key);
  if (!match) return key;
  const year = Number(match[1]);
  const month = Number(match[2]);
  if (month < 1 || month > 12) return key;
  return new Intl.DateTimeFormat("en-GB", {
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  }).format(new Date(Date.UTC(year, month - 1, 1)));
}

export function sessionStatusTone(status: string): string {
  switch (status) {
    case "complete":
      return "border border-emerald-200 bg-emerald-50 text-emerald-700";
    case "submitted":
      return "border border-sky-200 bg-sky-50 text-sky-700";
    case "cancelled":
      return "border border-rose-200 bg-rose-50 text-rose-700";
    default:
      return "border border-brand-purple/20 bg-brand-lavender text-brand-purple";
  }
}

export function entryStatusTone(status: string): string {
  switch (status) {
    case "present":
      return "border border-emerald-200 bg-emerald-50 text-emerald-700";
    case "absent":
      return "border border-rose-200 bg-rose-50 text-rose-700";
    case "excused":
      return "border border-amber-200 bg-amber-50 text-amber-800";
    default:
      return "border border-slate-200 bg-slate-50 text-slate-600";
  }
}

export type SessionPermissions = {
  canRecord: boolean;
  canVerify: boolean;
  canCreateSession: boolean;
};

/**
 * Status transitions available to the current user. The same rules are
 * enforced in the database trigger, so this only drives the UI.
 */
export function availableSessionActions(
  status: string,
  permissions: SessionPermissions,
): SessionWorkflowAction[] {
  switch (status) {
    case "draft": {
      const actions: SessionWorkflowAction[] = [];
      if (permissions.canRecord) actions.push("submit");
      if (permissions.canCreateSession) actions.push("cancel");
      return actions;
    }
    case "submitted": {
      const actions: SessionWorkflowAction[] = [];
      if (permissions.canVerify) actions.push("verify", "return");
      if (permissions.canCreateSession) actions.push("cancel");
      return actions;
    }
    case "complete":
      return permissions.canVerify ? ["reopen"] : [];
    default:
      return [];
  }
}

export function emptyAttendanceOverview(): AttendanceOverview {
  return {
    verifiedSessions: 0,
    pendingSessions: 0,
    cancelledSessions: 0,
    verifiedEntries: 0,
    uniqueAttendees: 0,
    firstTimeAttendees: 0,
    returningAttendees: 0,
  };
}
