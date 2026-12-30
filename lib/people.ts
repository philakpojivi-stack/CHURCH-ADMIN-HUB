import {
  MEMBERSHIP_STATUS_OPTIONS,
  type MembershipRecord,
  type MembershipStatus,
} from "@/lib/people-types";

export { MEMBERSHIP_STATUS_OPTIONS };

export function personFullName(person: {
  firstName: string;
  middleName?: string | null;
  lastName: string;
}): string {
  return [person.firstName, person.middleName, person.lastName]
    .map((part) => part?.trim())
    .filter(Boolean)
    .join(" ");
}

/** Returns the most recent membership record, or null when none is recorded. */
export function getCurrentMembership(
  records: readonly MembershipRecord[],
): MembershipRecord | null {
  if (records.length === 0) return null;
  return [...records].sort((a, b) => {
    const diff = new Date(b.recordedAt).getTime() - new Date(a.recordedAt).getTime();
    return diff !== 0 ? diff : b.id.localeCompare(a.id);
  })[0];
}

export function membershipStatusLabel(status: string | null | undefined): string {
  if (!status) return "Not recorded";
  return (
    MEMBERSHIP_STATUS_OPTIONS.find((option) => option.value === status)?.label ??
    status
  );
}

export function hasSystemCategory(
  assignments: readonly { systemKey: string | null }[],
  systemKey: string,
): boolean {
  return assignments.some((assignment) => assignment.systemKey === systemKey);
}

export function isMembershipStatus(value: string): value is MembershipStatus {
  return MEMBERSHIP_STATUS_OPTIONS.some((option) => option.value === value);
}
