import "server-only";

import { createClient } from "@/lib/supabase/server";
import type {
  CellAttendanceSummary,
  CellDetail,
  CellMember,
  CellMemberAttendanceMark,
  CellMemberAttendanceStatus,
  CellMemberCategory,
  CellMemberSex,
  CellServiceType,
  CellSummary,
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

const MEMBER_SELECT =
  "id, cell_id, full_name, phone, email, birthday, sex, category, occupation, notes, confirmed_at, verified_at, confirmed_by_user:users!cell_members_confirmed_by_fkey ( full_name ), verified_by_user:users!cell_members_verified_by_fkey ( full_name ), created_at";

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

function mapMember(row: RawMember): CellMember {
  return {
    id: row.id,
    cellId: row.cell_id,
    fullName: row.full_name,
    phone: row.phone,
    email: row.email,
    birthday: row.birthday,
    sex: (row.sex as CellMemberSex | null) ?? null,
    category: (row.category as CellMemberCategory | null) ?? null,
    occupation: row.occupation,
    notes: row.notes,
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
} {
  const summaryMap = new Map<string, CellAttendanceSummary>();
  const marksByCell = new Map<string, CellMemberAttendanceMark[]>();

  for (const row of rows) {
    const serviceType = row.service_type as CellServiceType;
    const status = row.status as CellMemberAttendanceStatus;
    const summaryKey = `${row.cell_id}|${serviceType}|${row.service_date}`;
    const isPresent = status === "present";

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

  return { summariesByCell, marksByCell };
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
  const [membersResult, attendanceResult] = await Promise.all([
    supabase
      .from("cell_members")
      .select(MEMBER_SELECT)
      .in("cell_id", cellIds)
      .order("created_at", { ascending: true }),
    supabase
      .from("cell_member_attendance")
      .select("cell_id, member_id, service_type, service_date, status, updated_at")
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

  const membersByCell = new Map<string, CellMember[]>();
  for (const row of (membersResult.data ?? []) as RawMember[]) {
    const list = membersByCell.get(row.cell_id) ?? [];
    list.push(mapMember(row));
    membersByCell.set(row.cell_id, list);
  }

  const { summariesByCell, marksByCell } = buildAttendanceData(
    (attendanceResult.data ?? []) as RawMemberAttendance[],
  );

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

  const [membersResult, attendanceResult] = await Promise.all([
    supabase
      .from("cell_members")
      .select(MEMBER_SELECT)
      .eq("cell_id", cellId)
      .order("created_at", { ascending: true }),
    supabase
      .from("cell_member_attendance")
      .select("cell_id, member_id, service_type, service_date, status, updated_at")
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

  const members: CellMember[] = ((membersResult.data ?? []) as RawMember[]).map(
    mapMember,
  );
  const { summariesByCell, marksByCell } = buildAttendanceData(
    (attendanceResult.data ?? []) as RawMemberAttendance[],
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
