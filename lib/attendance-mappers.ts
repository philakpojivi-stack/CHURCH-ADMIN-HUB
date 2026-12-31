import type {
  AttendanceBreakdownRow,
  AttendanceEntryMethod,
  AttendanceEntryStatus,
  AttendanceGoal,
  AttendanceGoalMetric,
  AttendanceOverview,
  AttendanceSessionSummary,
  ServiceSessionStatus,
} from "@/lib/attendance-types";

export type RawSessionSummaryRow = {
  session_id: string;
  service_date: string;
  service_title: string;
  service_type_id: string;
  service_type_name: string;
  service_type_key: string | null;
  start_time: string | null;
  end_time: string | null;
  venue: string | null;
  notes: string | null;
  attendance_status: string;
  verified_at: string | null;
  created_at: string;
  present_count: number | string;
  absent_count: number | string;
  excused_count: number | string;
  total_count: number | string;
  batch_count: number | string;
  male_count: number | string | null;
  female_count: number | string | null;
  teens_count: number | string | null;
  children_count: number | string | null;
  first_timers_count: number | string | null;
  headcount_total: number | string;
  headcount_recorded: boolean;
};

export type RawAttendanceGoalRow = {
  id: string;
  service_type_id: string | null;
  metric: string;
  target_value: number | string;
  notes: string | null;
  created_at: string;
  updated_at: string;
  service_types?:
    | { name: string }
    | { name: string }[]
    | null;
};

export type RawOverviewRow = {
  verified_sessions: number | string | null;
  pending_sessions: number | string | null;
  cancelled_sessions: number | string | null;
  verified_entries: number | string | null;
  unique_attendees: number | string | null;
  first_time_attendees: number | string | null;
  returning_attendees: number | string | null;
};

export type RawBreakdownRow = {
  breakdown_type: string;
  breakdown_key: string;
  breakdown_label: string;
  session_count: number | string;
  attendance_entries: number | string;
  unique_attendees: number | string;
};

export function toInteger(value: number | string | null | undefined): number {
  const parsed = typeof value === "number" ? value : Number(value ?? 0);
  return Number.isFinite(parsed) ? parsed : 0;
}

export function toNullableInteger(
  value: number | string | null | undefined,
): number | null {
  if (value === null || value === undefined || value === "") return null;
  const parsed = typeof value === "number" ? value : Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}

export function mapSessionSummaryRow(row: RawSessionSummaryRow): AttendanceSessionSummary {
  return {
    id: row.session_id,
    serviceDate: row.service_date,
    serviceTitle: row.service_title,
    serviceTypeId: row.service_type_id,
    serviceTypeName: row.service_type_name,
    serviceTypeKey: row.service_type_key,
    startTime: row.start_time,
    endTime: row.end_time,
    venue: row.venue,
    notes: row.notes,
    status: row.attendance_status as ServiceSessionStatus,
    verifiedAt: row.verified_at,
    createdAt: row.created_at,
    presentCount: toInteger(row.present_count),
    absentCount: toInteger(row.absent_count),
    excusedCount: toInteger(row.excused_count),
    totalCount: toInteger(row.total_count),
    batchCount: toInteger(row.batch_count),
    maleCount: toNullableInteger(row.male_count),
    femaleCount: toNullableInteger(row.female_count),
    teensCount: toNullableInteger(row.teens_count),
    childrenCount: toNullableInteger(row.children_count),
    firstTimersCount: toNullableInteger(row.first_timers_count),
    headcountTotal: toInteger(row.headcount_total),
    headcountRecorded: Boolean(row.headcount_recorded),
  };
}

export function mapAttendanceGoalRow(row: RawAttendanceGoalRow): AttendanceGoal {
  const serviceType = Array.isArray(row.service_types)
    ? row.service_types[0] ?? null
    : row.service_types;
  const metric = row.metric as AttendanceGoalMetric;
  return {
    id: row.id,
    serviceTypeId: row.service_type_id,
    serviceTypeName: serviceType?.name ?? null,
    metric,
    targetValue: toInteger(row.target_value),
    notes: row.notes,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export function mapOverviewRow(row: RawOverviewRow | null | undefined): AttendanceOverview {
  return {
    verifiedSessions: toInteger(row?.verified_sessions),
    pendingSessions: toInteger(row?.pending_sessions),
    cancelledSessions: toInteger(row?.cancelled_sessions),
    verifiedEntries: toInteger(row?.verified_entries),
    uniqueAttendees: toInteger(row?.unique_attendees),
    firstTimeAttendees: toInteger(row?.first_time_attendees),
    returningAttendees: toInteger(row?.returning_attendees),
  };
}

export function mapBreakdownRow(row: RawBreakdownRow): AttendanceBreakdownRow {
  return {
    breakdownType: row.breakdown_type === "service_type" ? "service_type" : "month",
    breakdownKey: row.breakdown_key,
    breakdownLabel: row.breakdown_label,
    sessionCount: toInteger(row.session_count),
    attendanceEntries: toInteger(row.attendance_entries),
    uniqueAttendees: toInteger(row.unique_attendees),
  };
}

export type RawAttendanceRecordJoin = {
  id: string;
  service_session_id: string;
  person_id: string;
  attendance_status: string;
  entry_method: string;
  batch_id: string | null;
  notes: string | null;
  created_at: string;
  updated_at: string;
  persons:
    | {
        first_name: string;
        middle_name: string | null;
        last_name: string;
        phone: string | null;
      }
    | {
        first_name: string;
        middle_name: string | null;
        last_name: string;
        phone: string | null;
      }[]
    | null;
};

export function mapAttendanceRecordJoin(row: RawAttendanceRecordJoin): {
  id: string;
  sessionId: string;
  personId: string;
  personName: string;
  personPhone: string | null;
  attendanceStatus: AttendanceEntryStatus;
  entryMethod: AttendanceEntryMethod;
  batchId: string | null;
  notes: string | null;
  createdAt: string;
  updatedAt: string;
} {
  const person = Array.isArray(row.persons) ? row.persons[0] ?? null : row.persons;
  const personName = person
    ? [person.first_name, person.middle_name, person.last_name]
        .map((part) => part?.trim())
        .filter(Boolean)
        .join(" ")
    : "Restricted person record";
  return {
    id: row.id,
    sessionId: row.service_session_id,
    personId: row.person_id,
    personName,
    personPhone: person?.phone ?? null,
    attendanceStatus: row.attendance_status as AttendanceEntryStatus,
    entryMethod: row.entry_method as AttendanceEntryMethod,
    batchId: row.batch_id,
    notes: row.notes,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}
