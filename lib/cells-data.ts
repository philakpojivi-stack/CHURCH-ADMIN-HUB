import "server-only";

import { createClient } from "@/lib/supabase/server";
import type {
  CellAttendanceSummary,
  CellBaptismStatus,
  CellDetail,
  CellMember,
  CellMemberAttendanceMark,
  CellMemberAttendanceStatus,
  CellMemberAttendanceTotals,
  CellMemberCategory,
  CellMemberCumulativeAttendance,
  CellMemberSex,
  CellMinistryMemberProgress,
  CellServiceType,
  CellSummary,
  CellWorkflowStatus,
} from "@/lib/cells-types";

type RawLeader = {
  full_name: string;
  email: string;
} | null;

type RawCell = {
  id: string;
  name: string;
  description: string | null;
  leader_user_id: string;
  created_at: string;
  users: RawLeader | RawLeader[] | null;
};

type RawReviewer = { full_name: string } | null;

type RawMember = {
  id: string;
  cell_id: string;
  person_id: string | null;
  full_name: string;
  phone: string | null;
  email: string | null;
  birthday: string | null;
  sex: string | null;
  category: string | null;
  occupation: string | null;
  notes: string | null;
  confirmed_at: string | null;
  verified_at: string | null;
  confirmed_by_user: RawReviewer | RawReviewer[] | null;
  verified_by_user: RawReviewer | RawReviewer[] | null;
  created_at: string;
};

type RawMemberProgress = {
  member_id: string;
  cell_id: string;
  new_members_school_status: string;
  foundation_school_status: string;
  discipleship_class_status: string;
  discipleship_schools_status: string;
  discipleship_completed_at: string | null;
  baptism_status: string;
};

type RawMinistryMemberProgress = {
  member_id: string;
  cell_id: string;
  cell_name: string;
  person_id: string | null;
  full_name: string;
  phone: string | null;
  email: string | null;
  new_members_school_status: string;
  foundation_school_status: string;
  discipleship_class_status: string;
  discipleship_schools_status: string;
  baptism_status: string;
  discipleship_completed_at: string | null;
  member_since: string;
  updated_at: string;
};

const MEMBER_SELECT =
  "id, cell_id, person_id, full_name, phone, email, birthday, sex, category, occupation, notes, confirmed_at, verified_at, confirmed_by_user:users!cell_members_confirmed_by_fkey ( full_name ), verified_by_user:users!cell_members_verified_by_fkey ( full_name ), created_at";

const MEMBER_PROGRESS_SELECT =
  "member_id, cell_id, new_members_school_status, foundation_school_status, discipleship_class_status, discipleship_schools_status, discipleship_completed_at, baptism_status";

type RawMemberAttendance = {
  cell_id: string;
  member_id: string;
  service_type: string;
  service_date: string;
  status: string;
  updated_at: string;
};

function single<T>(value: T | T[] | null | undefined): T | null {
  if (value == null) return null;
  return Array.isArray(value) ? (value[0] ?? null) : value;
}

function mapCell(
  row: RawCell,
  memberCount: number,
  attendanceCount: number,
  lastAttendanceDate: string | null,
): CellSummary {
  const leader = single(row.users);
  return {
    id: row.id,
    name: row.name,
    description: row.description,
    leaderUserId: row.leader_user_id,
    leaderName: leader?.full_name ?? "Cell Leader",
    leaderEmail: leader?.email ?? "",
    memberCount,
    attendanceCount,
    lastAttendanceDate,
    createdAt: row.created_at,
  };
}

function mapMember(
  row: RawMember,
  progress: RawMemberProgress | undefined,
  totals: CellMemberAttendanceTotals | undefined,
): CellMember {
  return {
    id: row.id,
    cellId: row.cell_id,
    personId: row.person_id,
    fullName: row.full_name,
    phone: row.phone,
    email: row.email,
    birthday: row.birthday,
    sex: (row.sex as CellMemberSex | null) ?? null,
    category: (row.category as CellMemberCategory | null) ?? null,
    occupation: row.occupation,
    notes: row.notes,
    newMembersSchoolStatus:
      (progress?.new_members_school_status as CellWorkflowStatus | undefined) ??
      "not_started",
    foundationSchoolStatus:
      (progress?.foundation_school_status as CellWorkflowStatus | undefined) ??
      "not_started",
    discipleshipClassStatus:
      (progress?.discipleship_class_status as CellWorkflowStatus | undefined) ??
      "not_started",
    discipleshipSchoolsStatus:
      (progress?.discipleship_schools_status as
        | CellWorkflowStatus
        | undefined) ?? "not_started",
    discipleshipCompletedAt: progress?.discipleship_completed_at ?? null,
    baptismStatus:
      (progress?.baptism_status as CellBaptismStatus | undefined) ??
      "not_baptised",
    attendancePresent: totals?.present ?? 0,
    attendanceAbsent: totals?.absent ?? 0,
    attendanceTracked: totals?.tracked ?? 0,
    confirmedAt: row.confirmed_at,
    confirmedByName: single(row.confirmed_by_user)?.full_name ?? null,
    verifiedAt: row.verified_at,
    verifiedByName: single(row.verified_by_user)?.full_name ?? null,
    createdAt: row.created_at,
  };
}

function buildAttendanceData(rows: RawMemberAttendance[]): {
  summariesByCell: Map<string, CellAttendanceSummary[]>;
  marksByCell: Map<string, CellMemberAttendanceMark[]>;
  totalsByMember: Map<string, CellMemberAttendanceTotals>;
} {
  const summaryMap = new Map<string, CellAttendanceSummary>();
  const marksByCell = new Map<string, CellMemberAttendanceMark[]>();
  const totalsByMember = new Map<string, CellMemberAttendanceTotals>();

  for (const row of rows) {
    const serviceType = row.service_type as CellServiceType;
    const status = row.status as CellMemberAttendanceStatus;
    const summaryKey = `${row.cell_id}|${serviceType}|${row.service_date}`;
    const isPresent = status === "present";

    const memberTotals = totalsByMember.get(row.member_id) ?? {
      present: 0,
      absent: 0,
      tracked: 0,
    };
    if (isPresent) memberTotals.present += 1;
    else memberTotals.absent += 1;
    memberTotals.tracked += 1;
    totalsByMember.set(row.member_id, memberTotals);

    const existing = summaryMap.get(summaryKey);
    if (existing) {
      if (isPresent) existing.presentCount += 1;
      else existing.absentCount += 1;
      existing.totalTracked += 1;
      if (row.updated_at > existing.updatedAt) {
        existing.updatedAt = row.updated_at;
      }
    } else {
      summaryMap.set(summaryKey, {
        cellId: row.cell_id,
        serviceType,
        serviceDate: row.service_date,
        presentCount: isPresent ? 1 : 0,
        absentCount: isPresent ? 0 : 1,
        totalTracked: 1,
        updatedAt: row.updated_at,
      });
    }

    const marks = marksByCell.get(row.cell_id) ?? [];
    marks.push({
      memberId: row.member_id,
      serviceType,
      serviceDate: row.service_date,
      status,
    });
    marksByCell.set(row.cell_id, marks);
  }

  const summariesByCell = new Map<string, CellAttendanceSummary[]>();
  for (const summary of summaryMap.values()) {
    const list = summariesByCell.get(summary.cellId) ?? [];
    list.push(summary);
    summariesByCell.set(summary.cellId, list);
  }
  for (const list of summariesByCell.values()) {
    list.sort(
      (a, b) =>
        b.serviceDate.localeCompare(a.serviceDate) ||
        a.serviceType.localeCompare(b.serviceType),
    );
  }

  return { summariesByCell, marksByCell, totalsByMember };
}

function latestServiceDate(summaries: CellAttendanceSummary[]): string | null {
  return summaries[0]?.serviceDate ?? null;
}

export async function getAccessibleCells(): Promise<CellSummary[]> {
  const supabase = await createClient();
  const { data: cellRows, error } = await supabase
    .from("cells")
    .select(
      `id, name, description, leader_user_id, created_at,
       users!cells_leader_user_id_fkey ( full_name, email )`,
    )
    .order("created_at", { ascending: true });

  if (error) {
    console.error("Failed to load cells:", error.message);
  }

  const rows = (cellRows ?? []) as unknown as RawCell[];
  if (rows.length === 0) return [];

  const cellIds = rows.map((row) => row.id);
  const [membersResult, attendanceResult] = await Promise.all([
    supabase.from("cell_members").select("cell_id").in("cell_id", cellIds),
    supabase
      .from("cell_member_attendance")
      .select("cell_id, member_id, service_type, service_date, status, updated_at")
      .in("cell_id", cellIds),
  ]);

  if (membersResult.error) {
    console.error("Failed to load cell member counts:", membersResult.error.message);
  }
  if (attendanceResult.error) {
    console.error(
      "Failed to load cell attendance summaries:",
      attendanceResult.error.message,
    );
  }

  const memberCounts = new Map<string, number>();
  for (const row of (membersResult.data ?? []) as { cell_id: string }[]) {
    memberCounts.set(row.cell_id, (memberCounts.get(row.cell_id) ?? 0) + 1);
  }

  const { summariesByCell } = buildAttendanceData(
    (attendanceResult.data ?? []) as RawMemberAttendance[],
  );

  return rows.map((row) => {
    const summaries = summariesByCell.get(row.id) ?? [];
    return mapCell(
      row,
      memberCounts.get(row.id) ?? 0,
      summaries.length,
      latestServiceDate(summaries),
    );
  });
}

export async function getAccessibleCellDetails(): Promise<CellDetail[]> {
  const supabase = await createClient();
  const { data: cellRows, error } = await supabase
    .from("cells")
    .select(
      `id, name, description, leader_user_id, created_at,
       users!cells_leader_user_id_fkey ( full_name, email )`,
    )
    .order("created_at", { ascending: true });

  if (error) {
    console.error("Failed to load cells:", error.message);
  }

  const rows = (cellRows ?? []) as unknown as RawCell[];
  if (rows.length === 0) return [];

  const cellIds = rows.map((row) => row.id);
  const [membersResult, attendanceResult, progressResult] = await Promise.all([
    supabase
      .from("cell_members")
      .select(MEMBER_SELECT)
      .in("cell_id", cellIds)
      .order("created_at", { ascending: true }),
    supabase
      .from("cell_member_attendance")
      .select("cell_id, member_id, service_type, service_date, status, updated_at")
      .in("cell_id", cellIds),
    supabase
      .from("cell_member_progress")
      .select(MEMBER_PROGRESS_SELECT)
      .in("cell_id", cellIds),
  ]);

  if (membersResult.error) {
    console.error("Failed to load cell members:", membersResult.error.message);
  }
  if (attendanceResult.error) {
    console.error(
      "Failed to load cell member attendance:",
      attendanceResult.error.message,
    );
  }
  if (progressResult.error) {
    console.error(
      "Failed to load cell member progress:",
      progressResult.error.message,
    );
  }

  const progressByMember = new Map<string, RawMemberProgress>();
  for (const row of (progressResult.data ?? []) as RawMemberProgress[]) {
    progressByMember.set(row.member_id, row);
  }

  const { summariesByCell, marksByCell, totalsByMember } = buildAttendanceData(
    (attendanceResult.data ?? []) as RawMemberAttendance[],
  );

  const membersByCell = new Map<string, CellMember[]>();
  for (const row of (membersResult.data ?? []) as RawMember[]) {
    const list = membersByCell.get(row.cell_id) ?? [];
    list.push(
      mapMember(
        row,
        progressByMember.get(row.id),
        totalsByMember.get(row.id),
      ),
    );
    membersByCell.set(row.cell_id, list);
  }

  return rows.map((row) => {
    const members = membersByCell.get(row.id) ?? [];
    const attendance = summariesByCell.get(row.id) ?? [];
    return {
      cell: mapCell(
        row,
        members.length,
        attendance.length,
        latestServiceDate(attendance),
      ),
      members,
      attendance,
      memberAttendance: marksByCell.get(row.id) ?? [],
    };
  });
}

export async function getCellDetail(cellId: string): Promise<CellDetail | null> {
  const supabase = await createClient();
  const { data: cellRow, error } = await supabase
    .from("cells")
    .select(
      `id, name, description, leader_user_id, created_at,
       users!cells_leader_user_id_fkey ( full_name, email )`,
    )
    .eq("id", cellId)
    .maybeSingle();

  if (error) {
    console.error("Failed to load cell:", error.message);
    return null;
  }
  if (!cellRow) return null;

  const [membersResult, attendanceResult, progressResult] = await Promise.all([
    supabase
      .from("cell_members")
      .select(MEMBER_SELECT)
      .eq("cell_id", cellId)
      .order("created_at", { ascending: true }),
    supabase
      .from("cell_member_attendance")
      .select("cell_id, member_id, service_type, service_date, status, updated_at")
      .eq("cell_id", cellId),
    supabase
      .from("cell_member_progress")
      .select(MEMBER_PROGRESS_SELECT)
      .eq("cell_id", cellId),
  ]);

  if (membersResult.error) {
    console.error("Failed to load cell members:", membersResult.error.message);
  }
  if (attendanceResult.error) {
    console.error(
      "Failed to load cell member attendance:",
      attendanceResult.error.message,
    );
  }
  if (progressResult.error) {
    console.error(
      "Failed to load cell member progress:",
      progressResult.error.message,
    );
  }

  const progressByMember = new Map<string, RawMemberProgress>();
  for (const row of (progressResult.data ?? []) as RawMemberProgress[]) {
    progressByMember.set(row.member_id, row);
  }

  const { summariesByCell, marksByCell, totalsByMember } = buildAttendanceData(
    (attendanceResult.data ?? []) as RawMemberAttendance[],
  );
  const members: CellMember[] = ((membersResult.data ?? []) as RawMember[]).map(
    (row) =>
      mapMember(
        row,
        progressByMember.get(row.id),
        totalsByMember.get(row.id),
      ),
  );
  const attendance = summariesByCell.get(cellId) ?? [];
  const cell = mapCell(
    cellRow as unknown as RawCell,
    members.length,
    attendance.length,
    latestServiceDate(attendance),
  );

  return {
    cell,
    members,
    attendance,
    memberAttendance: marksByCell.get(cellId) ?? [],
  };
}

/**
 * Cumulative attendance for every accessible cell member, derived from the
 * member-level attendance records for every recorded service. Used by the
 * Super Administrator attendance register so service figures and per-member
 * cumulative totals are visible together.
 */
export async function getCellMemberCumulativeAttendance(): Promise<
  CellMemberCumulativeAttendance[]
> {
  const supabase = await createClient();
  const { data: cellRows, error: cellError } = await supabase
    .from("cells")
    .select("id, name")
    .order("name", { ascending: true });

  if (cellError) {
    console.error(
      "Failed to load cells for cumulative attendance:",
      cellError.message,
    );
    return [];
  }

  const cells = (cellRows ?? []) as { id: string; name: string }[];
  if (cells.length === 0) return [];

  const cellIds = cells.map((cell) => cell.id);
  const [membersResult, attendanceResult] = await Promise.all([
    supabase
      .from("cell_members")
      .select("id, cell_id, full_name")
      .in("cell_id", cellIds),
    supabase
      .from("cell_member_attendance")
      .select("cell_id, member_id, service_type, service_date, status, updated_at")
      .in("cell_id", cellIds),
  ]);

  if (membersResult.error) {
    console.error(
      "Failed to load cell members for cumulative attendance:",
      membersResult.error.message,
    );
  }
  if (attendanceResult.error) {
    console.error(
      "Failed to load member attendance for cumulative totals:",
      attendanceResult.error.message,
    );
  }

  const { totalsByMember } = buildAttendanceData(
    (attendanceResult.data ?? []) as RawMemberAttendance[],
  );
  const cellNames = new Map(cells.map((cell) => [cell.id, cell.name]));

  return (
    (membersResult.data ?? []) as {
      id: string;
      cell_id: string;
      full_name: string;
    }[]
  )
    .map((row) => {
      const totals = totalsByMember.get(row.id);
      return {
        cellId: row.cell_id,
        cellName: cellNames.get(row.cell_id) ?? "Cell",
        memberId: row.id,
        memberName: row.full_name,
        present: totals?.present ?? 0,
        absent: totals?.absent ?? 0,
        tracked: totals?.tracked ?? 0,
      };
    })
    .sort(
      (a, b) =>
        a.cellName.localeCompare(b.cellName) ||
        a.memberName.localeCompare(b.memberName),
    );
}

export async function getCellMinistryMemberProgress(): Promise<
  CellMinistryMemberProgress[]
> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc(
    "get_cell_ministry_member_progress",
  );

  if (error) {
    console.error(
      "Failed to load Cell Ministry member progress:",
      error.message,
    );
    return [];
  }

  return ((data ?? []) as RawMinistryMemberProgress[]).map((row) => ({
    memberId: row.member_id,
    cellId: row.cell_id,
    cellName: row.cell_name,
    personId: row.person_id,
    fullName: row.full_name,
    phone: row.phone,
    email: row.email,
    newMembersSchoolStatus:
      (row.new_members_school_status as CellWorkflowStatus) ?? "not_started",
    foundationSchoolStatus:
      (row.foundation_school_status as CellWorkflowStatus) ?? "not_started",
    discipleshipClassStatus:
      (row.discipleship_class_status as CellWorkflowStatus) ?? "not_started",
    discipleshipSchoolsStatus:
      (row.discipleship_schools_status as CellWorkflowStatus) ?? "not_started",
    discipleshipCompletedAt: row.discipleship_completed_at ?? null,
    baptismStatus: (row.baptism_status as CellBaptismStatus) ?? "not_baptised",
    memberSince: row.member_since,
    updatedAt: row.updated_at,
  }));
}
