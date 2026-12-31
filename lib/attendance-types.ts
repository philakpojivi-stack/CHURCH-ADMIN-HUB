import type { DuplicateCandidate } from "@/lib/people-types";

export type ServiceSessionStatus = "draft" | "submitted" | "complete" | "cancelled";
export type AttendanceEntryStatus = "present" | "absent" | "excused";
export type AttendanceEntryMethod = "manual" | "batch" | "import";
export type SessionWorkflowAction = "submit" | "verify" | "return" | "reopen" | "cancel";

export type ServiceTypeRow = {
  id: string;
  name: string;
  systemKey: string | null;
  description: string | null;
  isActive: boolean;
};

export type AttendanceSessionSummary = {
  id: string;
  serviceDate: string;
  serviceTitle: string;
  serviceTypeId: string;
  serviceTypeName: string;
  serviceTypeKey: string | null;
  startTime: string | null;
  endTime: string | null;
  venue: string | null;
  notes: string | null;
  status: ServiceSessionStatus;
  verifiedAt: string | null;
  createdAt: string;
  presentCount: number;
  absentCount: number;
  excusedCount: number;
  totalCount: number;
  batchCount: number;
  maleCount: number | null;
  femaleCount: number | null;
  teensCount: number | null;
  childrenCount: number | null;
  firstTimersCount: number | null;
  headcountTotal: number;
  headcountRecorded: boolean;
};

export type AttendanceGoalMetric =
  | "total"
  | "male"
  | "female"
  | "teens"
  | "children"
  | "first_timers";

export type AttendanceGoal = {
  id: string;
  serviceTypeId: string | null;
  serviceTypeName: string | null;
  metric: AttendanceGoalMetric;
  targetValue: number;
  notes: string | null;
  createdAt: string;
  updatedAt: string;
};

export type AttendanceRecordRow = {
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
};

export type AttendanceBatchRow = {
  id: string;
  sessionId: string;
  batchName: string;
  verificationStatus: "pending" | "verified";
  submittedAt: string;
  recordCount: number;
};

export type AttendancePersonOption = {
  id: string;
  firstName: string;
  middleName: string | null;
  lastName: string;
  fullName: string;
  phone: string | null;
};

export type AttendanceOverview = {
  verifiedSessions: number;
  pendingSessions: number;
  cancelledSessions: number;
  verifiedEntries: number;
  uniqueAttendees: number;
  firstTimeAttendees: number;
  returningAttendees: number;
};

export type AttendanceBreakdownRow = {
  breakdownType: "month" | "service_type";
  breakdownKey: string;
  breakdownLabel: string;
  sessionCount: number;
  attendanceEntries: number;
  uniqueAttendees: number;
};

export type PersonAttendanceHistoryItem = {
  recordId: string;
  sessionId: string;
  serviceDate: string;
  serviceTitle: string;
  serviceTypeName: string;
  sessionStatus: ServiceSessionStatus;
  attendanceStatus: AttendanceEntryStatus;
  entryMethod: AttendanceEntryMethod;
  recordedAt: string;
};

export type AttendanceExportResult =
  | { ok: true; fileName: string; csv: string }
  | { ok: false; message: string };

export type AddVisitorAttendanceResult =
  | { ok: true; message: string; personId: string; warning?: string }
  | {
      ok: false;
      code?: "possible_duplicates" | "partial";
      message: string;
      personId?: string;
      fieldErrors?: Record<string, string>;
      duplicates?: DuplicateCandidate[];
    };
