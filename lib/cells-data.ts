import "server-only";

import { createClient } from "@/lib/supabase/server";
import type {
  CellAttendanceRecord,
  CellDetail,
  CellMember,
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
  created_at: string;
};

type RawAttendance = {
  id: string;
  cell_id: string;
  service_type: string;
  service_date: string;
  male_count: number;
  female_count: number;
  teens_count: number;
  children_count: number;
  first_timers_count: number;
  total_count: number;
  notes: string | null;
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
    createdAt: row.created_at,
  };
}

function mapAttendance(row: RawAttendance): CellAttendanceRecord {
  return {
    id: row.id,
    cellId: row.cell_id,
    serviceType: row.service_type as CellServiceType,
    serviceDate: row.service_date,
    maleCount: row.male_count,
    femaleCount: row.female_count,
    teensCount: row.teens_count,
    childrenCount: row.children_count,
    firstTimersCount: row.first_timers_count,
    totalCount: row.total_count,
    notes: row.notes,
    updatedAt: row.updated_at,
  };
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
      .from("cell_attendance")
      .select("cell_id, service_date")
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

  const attendanceCounts = new Map<string, number>();
  const lastDates = new Map<string, string>();
  for (const row of (attendanceResult.data ?? []) as {
    cell_id: string;
    service_date: string;
  }[]) {
    attendanceCounts.set(row.cell_id, (attendanceCounts.get(row.cell_id) ?? 0) + 1);
    const current = lastDates.get(row.cell_id);
    if (!current || row.service_date > current) {
      lastDates.set(row.cell_id, row.service_date);
    }
  }

  return rows.map((row) =>
    mapCell(
      row,
      memberCounts.get(row.id) ?? 0,
      attendanceCounts.get(row.id) ?? 0,
      lastDates.get(row.id) ?? null,
    ),
  );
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
      .select(
        "id, cell_id, full_name, phone, email, birthday, sex, category, occupation, notes, created_at",
      )
      .in("cell_id", cellIds)
      .order("created_at", { ascending: true }),
    supabase
      .from("cell_attendance")
      .select(
        `id, cell_id, service_type, service_date, male_count, female_count,
         teens_count, children_count, first_timers_count, total_count, notes, updated_at`,
      )
      .in("cell_id", cellIds)
      .order("service_date", { ascending: false })
      .order("created_at", { ascending: false }),
  ]);

  if (membersResult.error) {
    console.error("Failed to load cell members:", membersResult.error.message);
  }
  if (attendanceResult.error) {
    console.error("Failed to load cell attendance:", attendanceResult.error.message);
  }

  const membersByCell = new Map<string, CellMember[]>();
  for (const row of (membersResult.data ?? []) as RawMember[]) {
    const list = membersByCell.get(row.cell_id) ?? [];
    list.push(mapMember(row));
    membersByCell.set(row.cell_id, list);
  }

  const attendanceByCell = new Map<string, CellAttendanceRecord[]>();
  for (const row of (attendanceResult.data ?? []) as RawAttendance[]) {
    const list = attendanceByCell.get(row.cell_id) ?? [];
    list.push(mapAttendance(row));
    attendanceByCell.set(row.cell_id, list);
  }

  return rows.map((row) => {
    const members = membersByCell.get(row.id) ?? [];
    const attendance = attendanceByCell.get(row.id) ?? [];
    return {
      cell: mapCell(
        row,
        members.length,
        attendance.length,
        attendance[0]?.serviceDate ?? null,
      ),
      members,
      attendance,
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
      .select(
        "id, cell_id, full_name, phone, email, birthday, sex, category, occupation, notes, created_at",
      )
      .eq("cell_id", cellId)
      .order("created_at", { ascending: true }),
    supabase
      .from("cell_attendance")
      .select(
        `id, cell_id, service_type, service_date, male_count, female_count,
         teens_count, children_count, first_timers_count, total_count, notes, updated_at`,
      )
      .eq("cell_id", cellId)
      .order("service_date", { ascending: false })
      .order("created_at", { ascending: false }),
  ]);

  if (membersResult.error) {
    console.error("Failed to load cell members:", membersResult.error.message);
  }
  if (attendanceResult.error) {
    console.error("Failed to load cell attendance:", attendanceResult.error.message);
  }

  const memberRows = (membersResult.data ?? []) as RawMember[];
  const attendanceRows = (attendanceResult.data ?? []) as RawAttendance[];

  const members: CellMember[] = memberRows.map(mapMember);

  const attendance = attendanceRows.map(mapAttendance);
  const cell = mapCell(
    cellRow as unknown as RawCell,
    members.length,
    attendance.length,
    attendance[0]?.serviceDate ?? null,
  );

  return { cell, members, attendance };
}
