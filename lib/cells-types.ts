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
  fullName: string;
  phone: string | null;
  email: string | null;
  notes: string | null;
  createdAt: string;
};

export type CellAttendanceRecord = {
  id: string;
  cellId: string;
  serviceType: CellServiceType;
  serviceDate: string;
  maleCount: number;
  femaleCount: number;
  teensCount: number;
  childrenCount: number;
  firstTimersCount: number;
  totalCount: number;
  notes: string | null;
  updatedAt: string;
};

export type CellDetail = {
  cell: CellSummary;
  members: CellMember[];
  attendance: CellAttendanceRecord[];
};
