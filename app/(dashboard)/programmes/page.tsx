import type { Metadata } from "next";

import { PageHeader } from "@/components/layout/page-header";
import { ProgrammesWorkspace } from "@/components/operations/programmes-workspace";
import { hasPermission } from "@/lib/auth/permissions";
import { requirePermission } from "@/lib/auth/session";
import type { UserOption } from "@/lib/evangelism-types";
import type {
  ProgrammeAssignmentRow,
  ProgrammeAssignmentStatus,
  ProgrammeRow,
  ProgrammeStatus,
  ProgrammeType,
} from "@/lib/operations-types";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Programmes" };

type NameJoin = { full_name: string } | { full_name: string }[] | null;
type ProgJoin =
  | { programme_name: string }
  | { programme_name: string }[]
  | null;

function single<T>(val: T | T[] | null | undefined): T | null {
  if (!val) return null;
  return Array.isArray(val) ? (val[0] ?? null) : val;
}

export default async function ProgrammesPage() {
  const user = await requirePermission("programmes.view");
  const supabase = await createClient();
  const todayIso = new Date().toISOString().slice(0, 10);

  const [programmesRes, assignmentsRes, usersRes] = await Promise.all([
    supabase
      .from("programmes")
      .select(
        "id, programme_name, description, programme_type, start_date, end_date, venue, programme_status, coordinating_office, coordinator_id, notes, created_at, coordinator:users!programmes_coordinator_id_fkey(full_name)",
      )
      .order("start_date", { ascending: false })
      .limit(200),
    supabase
      .from("programme_assignments")
      .select(
        "id, programme_id, assigned_user_id, responsibility, status, created_at, programme:programmes(programme_name), assignee:users!programme_assignments_assigned_user_id_fkey(full_name)",
      )
      .order("created_at", { ascending: false })
      .limit(200),
    supabase
      .from("users")
      .select("id, full_name, email")
      .eq("account_status", "active")
      .order("full_name", { ascending: true })
      .limit(200),
  ]);

  const programmes: ProgrammeRow[] = (programmesRes.data ?? []).map((r) => ({
    id: r.id,
    programmeName: r.programme_name,
    description: r.description,
    programmeType: r.programme_type as ProgrammeType,
    startDate: r.start_date,
    endDate: r.end_date,
    venue: r.venue,
    programmeStatus: r.programme_status as ProgrammeStatus,
    coordinatingOffice: r.coordinating_office,
    coordinatorId: r.coordinator_id,
    coordinatorName: single(r.coordinator as NameJoin)?.full_name ?? null,
    notes: r.notes,
    createdAt: r.created_at,
  }));

  const assignments: ProgrammeAssignmentRow[] = (assignmentsRes.data ?? []).map(
    (r) => ({
      id: r.id,
      programmeId: r.programme_id,
      programmeName:
        single(r.programme as ProgJoin)?.programme_name ?? "Programme",
      assignedUserId: r.assigned_user_id,
      assignedUserName: single(r.assignee as NameJoin)?.full_name ?? null,
      responsibility: r.responsibility,
      status: r.status as ProgrammeAssignmentStatus,
      createdAt: r.created_at,
    }),
  );

  const users: UserOption[] = (usersRes.data ?? []).map((u) => ({
    id: u.id,
    fullName: u.full_name,
    email: u.email,
  }));

  return (
    <div className="space-y-6">
      <PageHeader
        title="Programmes & Calendar"
        description="Coordinate church programmes, calendar schedules, venues and administrator responsibilities."
      />
      <ProgrammesWorkspace
        programmes={programmes}
        assignments={assignments}
        users={users}
        canManage={hasPermission(user, "programmes.manage")}
        todayIso={todayIso}
      />
    </div>
  );
}
