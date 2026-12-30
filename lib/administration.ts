export const ADMIN_RECORD_CATEGORIES = [
  "Policy",
  "Memorandum",
  "Report",
  "Minutes",
  "Correspondence",
  "Property",
  "Licence",
  "Other",
] as const;

export const MEETING_STATUS_OPTIONS = [
  { value: "scheduled", label: "Scheduled" },
  { value: "held", label: "Held" },
  { value: "cancelled", label: "Cancelled" },
] as const;

export const MEETING_ATTENDANCE_OPTIONS = [
  { value: "invited", label: "Invited" },
  { value: "present", label: "Present" },
  { value: "absent", label: "Absent" },
  { value: "excused", label: "Excused" },
] as const;

export const CORRESPONDENCE_TYPE_OPTIONS = [
  { value: "incoming", label: "Incoming" },
  { value: "outgoing", label: "Outgoing" },
] as const;

export const CORRESPONDENCE_STATUS_OPTIONS = [
  { value: "open", label: "Open" },
  { value: "in_progress", label: "In progress" },
  { value: "responded", label: "Responded" },
  { value: "closed", label: "Closed" },
] as const;

export function optionLabel(
  options: readonly { value: string; label: string }[],
  value: string,
): string {
  return options.find((option) => option.value === value)?.label ?? value;
}

/** Correspondence is overdue when a response deadline has passed and no
 * response has been recorded (statuses "open" and "in_progress"). */
export function isCorrespondenceOverdue(
  status: string,
  responseDeadline: string | null | undefined,
  today: string,
): boolean {
  if (!responseDeadline) return false;
  if (status === "responded" || status === "closed") return false;
  return responseDeadline < today;
}
