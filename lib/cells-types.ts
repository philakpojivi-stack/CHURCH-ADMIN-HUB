export const CELL_SERVICE_TYPE_VALUES = [
  "sunday_service",
  "wednesday_service",
  "special_programme",
] as const;

export type CellServiceType = (typeof CELL_SERVICE_TYPE_VALUES)[number];

export const CELL_SERVICE_TYPE_OPTIONS: {
  value: CellServiceType;
  label: string;
}[] = [
  { value: "sunday_service", label: "Sunday Service" },
  { value: "wednesday_service", label: "Wednesday Service" },
  { value: "special_programme", label: "Special Programme" },
];

export function cellServiceTypeLabel(value: string): string {
  const match = CELL_SERVICE_TYPE_OPTIONS.find((option) => option.value === value);
  return match?.label ?? "Service";
}

export const CELL_MEMBER_SEX_VALUES = ["male", "female"] as const;

export type CellMemberSex = (typeof CELL_MEMBER_SEX_VALUES)[number];

export const CELL_MEMBER_SEX_OPTIONS: {
  value: CellMemberSex;
  label: string;
}[] = [
  { value: "male", label: "Male" },
  { value: "female", label: "Female" },
];

export function cellMemberSexLabel(value: string | null | undefined): string {
  const match = CELL_MEMBER_SEX_OPTIONS.find((option) => option.value === value);
  return match?.label ?? "—";
}

export const CELL_MEMBER_CATEGORY_VALUES = [
  "children",
  "teen",
  "youth",
  "adult",
] as const;

export type CellMemberCategory = (typeof CELL_MEMBER_CATEGORY_VALUES)[number];

export const CELL_MEMBER_CATEGORY_OPTIONS: {
  value: CellMemberCategory;
  label: string;
}[] = [
  { value: "children", label: "Children" },
  { value: "teen", label: "Teen" },
  { value: "youth", label: "Youth" },
  { value: "adult", label: "Adult" },
];

export function cellMemberCategoryLabel(
  value: string | null | undefined,
): string {
  const match = CELL_MEMBER_CATEGORY_OPTIONS.find(
    (option) => option.value === value,
  );
  return match?.label ?? "—";
}

export const CELL_WORKFLOW_STATUS_VALUES = [
  "not_started",
  "in_progress",
  "completed",
] as const;

export type CellWorkflowStatus =
  (typeof CELL_WORKFLOW_STATUS_VALUES)[number];

export const CELL_BAPTISM_STATUS_VALUES = [
  "not_baptised",
  "in_progress",
  "baptised",
] as const;

export type CellBaptismStatus = (typeof CELL_BAPTISM_STATUS_VALUES)[number];

export type CellSummary = {
  id: string;
  name: string;
  description: string | null;
  leaderUserId: string;
  leaderName: string;
  leaderEmail: string;
  memberCount: number;
  attendanceCount: number;
  lastAttendanceDate: string | null;
  createdAt: string;
};

export type CellMember = {
  id: string;
  cellId: string;
  personId: string | null;
  fullName: string;
  phone: string | null;
  email: string | null;
  birthday: string | null;
  sex: CellMemberSex | null;
  category: CellMemberCategory | null;
  occupation: string | null;
  notes: string | null;
  newMembersSchoolStatus: CellWorkflowStatus;
  foundationSchoolStatus: CellWorkflowStatus;
  discipleshipClassStatus: CellWorkflowStatus;
  discipleshipSchoolsStatus: CellWorkflowStatus;
  discipleshipCompletedAt: string | null;
  baptismStatus: CellBaptismStatus;
  attendancePresent: number;
  attendanceAbsent: number;
  attendanceTracked: number;
  confirmedAt: string | null;
  confirmedByName: string | null;
  verifiedAt: string | null;
  verifiedByName: string | null;
  createdAt: string;
};

export type CellMinistryMemberProgress = {
  memberId: string;
  cellId: string;
  cellName: string;
  personId: string | null;
  fullName: string;
  phone: string | null;
  email: string | null;
  newMembersSchoolStatus: CellWorkflowStatus;
  foundationSchoolStatus: CellWorkflowStatus;
  discipleshipClassStatus: CellWorkflowStatus;
  discipleshipSchoolsStatus: CellWorkflowStatus;
  discipleshipCompletedAt: string | null;
  baptismStatus: CellBaptismStatus;
  memberSince: string;
  updatedAt: string;
};

export const CELL_MEMBER_ATTENDANCE_STATUS_VALUES = [
  "present",
  "absent",
] as const;

export type CellMemberAttendanceStatus =
  (typeof CELL_MEMBER_ATTENDANCE_STATUS_VALUES)[number];

export type CellAttendanceSummary = {
  cellId: string;
  serviceType: CellServiceType;
  serviceDate: string;
  presentCount: number;
  absentCount: number;
  totalTracked: number;
  updatedAt: string;
};

export type CellMemberAttendanceMark = {
  memberId: string;
  serviceType: CellServiceType;
  serviceDate: string;
  status: CellMemberAttendanceStatus;
};

export type CellMemberAttendanceTotals = {
  present: number;
  absent: number;
  tracked: number;
};

export type CellMemberCumulativeAttendance = {
  cellId: string;
  cellName: string;
  memberId: string;
  memberName: string;
  present: number;
  absent: number;
  tracked: number;
};

export type CellDetail = {
  cell: CellSummary;
  members: CellMember[];
  attendance: CellAttendanceSummary[];
  memberAttendance: CellMemberAttendanceMark[];
};
