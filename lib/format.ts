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
