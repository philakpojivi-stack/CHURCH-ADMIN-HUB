const CHURCH_TIME_ZONE = "Africa/Lagos";

export function formatDateTime(value: string | Date | null | undefined): string {
  if (!value) return "—";
  const date = typeof value === "string" ? new Date(value) : value;
  if (Number.isNaN(date.getTime())) return "—";

  return new Intl.DateTimeFormat("en-GB", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: CHURCH_TIME_ZONE,
  }).format(date);
}

export function formatDateLong(value: string | Date): string {
  const date = typeof value === "string" ? new Date(value) : value;
  return new Intl.DateTimeFormat("en-GB", {
    dateStyle: "full",
    timeZone: CHURCH_TIME_ZONE,
  }).format(date);
}

export function formatDateShort(value: string | Date | null | undefined): string {
  if (!value) return "—";
  const date = typeof value === "string" ? new Date(value) : value;
  if (Number.isNaN(date.getTime())) return "—";

  return new Intl.DateTimeFormat("en-GB", {
    dateStyle: "medium",
    timeZone: CHURCH_TIME_ZONE,
  }).format(date);
}

/**
 * Validates a datetime-local input value (YYYY-MM-DDTHH:mm) interpreted in the
 * church time zone (Africa/Lagos, UTC+1 year-round, no daylight saving).
 */
export function isValidLagosLocalDateTime(value: string): boolean {
  const match = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/.exec(value);
  if (!match) return false;
  const [, y, m, d, h, min] = match.map(Number) as unknown as number[];
  const date = new Date(Date.UTC(y, m - 1, d));
  if (
    date.getUTCFullYear() !== y ||
    date.getUTCMonth() !== m - 1 ||
    date.getUTCDate() !== d
  ) {
    return false;
  }
  return h >= 0 && h <= 23 && min >= 0 && min <= 59;
}

export function lagosLocalToIso(value: string): string | null {
  if (!isValidLagosLocalDateTime(value)) return null;
  return new Date(`${value}:00+01:00`).toISOString();
}

export function isoToLagosLocalInput(value: string | null | undefined): string {
  if (!value) return "";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: CHURCH_TIME_ZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(date);
  const part = (type: Intl.DateTimeFormatPartTypes) =>
    parts.find((entry) => entry.type === type)?.value ?? "";
  return `${part("year")}-${part("month")}-${part("day")}T${part("hour")}:${part("minute")}`;
}

export function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "?";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

/** Converts a JSON audit payload into a compact human-readable summary. */
export function summarizeAuditPayload(value: unknown): string {
  if (value == null) return "—";
  if (typeof value === "string") return value;
  if (typeof value === "object") {
    const entries = Object.entries(value as Record<string, unknown>).filter(
      ([key]) => key !== "updated_at" && key !== "created_at",
    );
    if (entries.length === 0) return "—";
    return entries
      .map(([key, val]) => {
        const rendered =
          typeof val === "string" ? val : JSON.stringify(val);
        const clipped =
          rendered.length > 48 ? `${rendered.slice(0, 45)}…` : rendered;
        return `${key}: ${clipped}`;
      })
      .join(" · ");
  }
  return String(value);
}
