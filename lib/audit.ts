import { AUDIT_ACTIONS, AUDIT_MODULES, auditFilterSchema, type AuditFilters } from "@/lib/validation/audit";

export const AUDIT_PAGE_SIZE = 50;
export const AUDIT_EXPORT_LIMIT = 5000;

export const AUDIT_MODULE_LABELS: Record<string, string> = {
  access: "Access & roles",
  administration: "Administration",
  ai: "AI assistant",
  attendance: "Attendance",
  auth: "Authentication",
  baptism: "Baptism",
  cells: "Cell Ministry",
  documents: "Documents",
  evangelism: "Evangelism",
  foundation_school: "Foundation School",
  membership: "Membership",
  people: "People",
  programmes: "Programmes",
  reports: "Reports",
  settings: "Settings",
  tasks: "Tasks",
  users: "Users",
};

export const AUDIT_ACTION_LABELS: Record<string, string> = {
  insert: "Insert",
  update: "Update",
  delete: "Delete",
  login: "Login",
  logout: "Logout",
};

export function auditModuleLabel(module: string): string {
  return (
    AUDIT_MODULE_LABELS[module] ??
    module
      .split("_")
      .map((part) => (part ? part.charAt(0).toUpperCase() + part.slice(1) : part))
      .join(" ")
  );
}

export function auditActionLabel(action: string): string {
  if (!action) return "—";
  return (
    AUDIT_ACTION_LABELS[action] ??
    action.charAt(0).toUpperCase() + action.slice(1)
  );
}

/** Midnight in the church time zone (Africa/Lagos, UTC+1, no DST). */
export function lagosDayStart(value: string): string {
  return new Date(`${value}T00:00:00+01:00`).toISOString();
}

/** Last millisecond of the day in the church time zone (Africa/Lagos). */
export function lagosDayEnd(value: string): string {
  return new Date(`${value}T23:59:59.999+01:00`).toISOString();
}

export function parseAuditPage(value: unknown): number {
  const raw = Array.isArray(value) ? value[0] : value;
  if (typeof raw !== "string" || !/^\d+$/.test(raw.trim())) return 1;
  const parsed = Number.parseInt(raw.trim(), 10);
  if (!Number.isFinite(parsed) || parsed < 1) return 1;
  return Math.min(parsed, 100000);
}

export type RawAuditSearchParams = Record<string, string | string[] | undefined>;

function first(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

export function parseAuditSearchParams(params: RawAuditSearchParams): {
  filters: AuditFilters;
  page: number;
  errors: string[];
} {
  const raw = {
    module: first(params.module),
    action: first(params.action),
    actor: first(params.actor),
    from: first(params.from),
    to: first(params.to),
  };
  const parsed = auditFilterSchema.safeParse(raw);
  return {
    filters: parsed.success ? parsed.data : {},
    page: parseAuditPage(params.page),
    errors: parsed.success
      ? []
      : parsed.error.issues.map((issue) => issue.message),
  };
}

export function buildAuditQueryString(
  filters: AuditFilters,
  page?: number,
): string {
  const params = new URLSearchParams();
  if (filters.module) params.set("module", filters.module);
  if (filters.action) params.set("action", filters.action);
  if (filters.actor) params.set("actor", filters.actor);
  if (filters.from) params.set("from", filters.from);
  if (filters.to) params.set("to", filters.to);
  if (page && page > 1) params.set("page", String(page));
  const query = params.toString();
  return query ? `?${query}` : "";
}

export function buildAuditHref(filters: AuditFilters, page?: number): string {
  return `/audit-logs${buildAuditQueryString(filters, page)}`;
}

export type AuditCsvRow = {
  created_at: string;
  action: string;
  module: string;
  record_type: string | null;
  record_id: string | null;
  actorName: string | null;
  actorEmail: string | null;
  previous_values: unknown;
  new_values: unknown;
};

function csvCell(value: string | number | null | undefined): string {
  if (value === null || value === undefined) return "";
  let text = String(value);
  // Prevent spreadsheet formula execution when a cell begins with an operator.
  if (/^[=+\-@\t\r]/.test(text)) {
    text = `'${text}`;
  }
  if (/[",\r\n]/.test(text)) {
    return `"${text.replace(/"/g, '""')}"`;
  }
  return text;
}

function lagosTimestamp(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Africa/Lagos",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hourCycle: "h23",
  }).formatToParts(date);
  const part = (type: Intl.DateTimeFormatPartTypes) =>
    parts.find((entry) => entry.type === type)?.value ?? "";
  return `${part("year")}-${part("month")}-${part("day")} ${part("hour")}:${part("minute")}:${part("second")}`;
}

function payloadCell(value: unknown): string {
  if (value === null || value === undefined) return "";
  try {
    return JSON.stringify(value);
  } catch {
    return String(value);
  }
}

export const AUDIT_CSV_HEADERS = [
  "When (Africa/Lagos)",
  "Actor",
  "Actor email",
  "Action",
  "Module",
  "Record type",
  "Record ID",
  "Previous values",
  "New values",
] as const;

export function buildAuditCsv(rows: AuditCsvRow[]): string {
  const lines = [AUDIT_CSV_HEADERS.map(csvCell).join(",")];
  for (const row of rows) {
    lines.push(
      [
        lagosTimestamp(row.created_at),
        row.actorName ?? "System",
        row.actorEmail ?? "",
        row.action,
        row.module,
        row.record_type ?? "",
        row.record_id ?? "",
        payloadCell(row.previous_values),
        payloadCell(row.new_values),
      ]
        .map(csvCell)
        .join(","),
    );
  }
  return lines.join("\r\n");
}

export function buildAuditCsvFileName(now: Date = new Date()): string {
  const stamp = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Africa/Lagos",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(now);
  return `oreyo-audit-logs-${stamp}.csv`;
}

export const AUDIT_FILTER_OPTIONS = {
  actions: AUDIT_ACTIONS.map((value) => ({
    value,
    label: auditActionLabel(value),
  })),
  modules: AUDIT_MODULES.map((value) => ({
    value,
    label: auditModuleLabel(value),
  })),
};
