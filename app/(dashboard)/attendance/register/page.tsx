import type { Metadata } from "next";

import { AttendanceTabs } from "@/components/attendance/attendance-tabs";
import { CellMemberCumulativeAttendanceCard } from "@/components/attendance/cell-member-cumulative-attendance";
import {
  RegisterView,
  type RegisterPermissions,
} from "@/components/attendance/register-view";
import { PageHeader } from "@/components/layout/page-header";
import { isRegisterEditable } from "@/lib/attendance";
import {
  mapAttendanceGoalRow,
  mapAttendanceRecordJoin,
  mapSessionSummaryRow,
  type RawAttendanceGoalRow,
  type RawAttendanceRecordJoin,
  type RawSessionSummaryRow,
} from "@/lib/attendance-mappers";
import type {
  AttendanceBatchRow,
  AttendanceGoal,
  AttendancePersonOption,
  AttendanceRecordRow,
  AttendanceSessionSummary,
  ServiceTypeRow,
} from "@/lib/attendance-types";
import { hasPermission } from "@/lib/auth/permissions";
import { requirePermission } from "@/lib/auth/session";
import { getCellMemberCumulativeAttendance } from "@/lib/cells-data";
import { personFullName } from "@/lib/people";
import { createClient } from "@/lib/supabase/server";
import { todayDateOnly } from "@/lib/validation/common";

export const metadata: Metadata = {
  title: "Attendance register",
};

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

type RawServiceType = {
  id: string;
  name: string;
  system_key: string | null;
  description: string | null;
  is_active: boolean;
};

type RawBatch = {
  id: string;
  service_session_id: string;
  batch_name: string;
  submitted_by: string | null;
  submitted_at: string;
  verification_status: string;
};

type RawPersonOption = {
  id: string;
  first_name: string;
  middle_name: string | null;
  last_name: string;
  phone: string | null;
};

export default async function AttendanceRegisterPage({
  searchParams,
}: {
  searchParams: Promise<{ session?: string }>;
}) {
  const currentUser = await requirePermission("attendance.view");
  const params = await searchParams;
  const requestedSessionId = params.session?.trim() ?? "";
  const supabase = await createClient();

  const canViewPeople = hasPermission(currentUser, "people.view");
  const canViewCellMemberAttendance = hasPermission(
    currentUser,
    "cells.view_all",
  );
  const permissions: RegisterPermissions = {
    canRecord: hasPermission(currentUser, "attendance.record"),
    canEdit: hasPermission(currentUser, "attendance.edit"),
    canCreateSession: hasPermission(currentUser, "attendance.create_session"),
    canVerify: hasPermission(currentUser, "attendance.verify"),
    canExport: hasPermission(currentUser, "attendance.export"),
    canViewPeople,
    canCreatePerson: hasPermission(currentUser, "people.create"),
    canManageGoals: hasPermission(currentUser, "attendance.manage_goals"),
  };

  const [
    sessionsResult,
    serviceTypesResult,
    peopleResult,
    goalsResult,
    cumulativeMemberAttendance,
  ] = await Promise.all([
    supabase.rpc("get_attendance_session_summaries", {
      p_date_from: null,
      p_date_to: null,
      p_service_type_id: null,
      p_status: null,
      p_limit: 300,
    }),
    supabase
      .from("service_types")
      .select("id, name, system_key, description, is_active")
      .order("name", { ascending: true }),
    canViewPeople
      ? supabase
          .from("persons")
          .select("id, first_name, middle_name, last_name, phone")
          .eq("record_status", "active")
          .order("last_name", { ascending: true })
          .order("first_name", { ascending: true })
          .limit(1000)
      : Promise.resolve({ data: [], error: null }),
    supabase
      .from("attendance_goals")
      .select(
        "id, service_type_id, metric, target_value, notes, created_at, updated_at, service_types ( name )",
      )
      .order("created_at", { ascending: true }),
    canViewCellMemberAttendance
      ? getCellMemberCumulativeAttendance()
      : Promise.resolve([]),
  ]);

  if (sessionsResult.error) {
    console.error(
      "Failed to load session summaries:",
      sessionsResult.error.message,
    );
  }
  if (serviceTypesResult.error) {
    console.error("Failed to load service types:", serviceTypesResult.error.message);
  }
  if (peopleResult.error) {
    console.error("Failed to load people options:", peopleResult.error.message);
  }
  if (goalsResult.error) {
    console.error("Failed to load attendance goals:", goalsResult.error.message);
  }

  const sessions: AttendanceSessionSummary[] = (
    (sessionsResult.data ?? []) as RawSessionSummaryRow[]
  ).map(mapSessionSummaryRow);

  const serviceTypes: ServiceTypeRow[] = (
    (serviceTypesResult.data ?? []) as RawServiceType[]
  ).map((row) => ({
    id: row.id,
    name: row.name,
    systemKey: row.system_key,
    description: row.description,
    isActive: row.is_active,
  }));

  const people: AttendancePersonOption[] = (
    (peopleResult.data ?? []) as RawPersonOption[]
  ).map((row) => ({
    id: row.id,
    firstName: row.first_name,
    middleName: row.middle_name,
    lastName: row.last_name,
    fullName: personFullName({
      firstName: row.first_name,
      middleName: row.middle_name,
      lastName: row.last_name,
    }),
    phone: row.phone,
  }));

  const goals: AttendanceGoal[] = (
    (goalsResult.data ?? []) as unknown as RawAttendanceGoalRow[]
  ).map(mapAttendanceGoalRow);

  let selectedSession: AttendanceSessionSummary | null = null;
  let invalidSession = false;

  if (requestedSessionId) {
    if (!UUID_PATTERN.test(requestedSessionId)) {
      invalidSession = true;
    } else {
      selectedSession = sessions.find((session) => session.id === requestedSessionId) ?? null;
      if (!selectedSession) invalidSession = true;
    }
  } else {
    selectedSession =
      sessions.find((session) => isRegisterEditable(session.status)) ??
      sessions[0] ??
      null;
  }

  let records: AttendanceRecordRow[] = [];
  let batches: AttendanceBatchRow[] = [];

  if (selectedSession) {
    const [recordsResult, batchesResult] = await Promise.all([
      supabase
        .from("attendance_records")
        .select(
          `id, service_session_id, person_id, attendance_status, entry_method,
           batch_id, notes, created_at, updated_at,
           persons!attendance_records_person_id_fkey ( first_name, middle_name, last_name, phone )`,
        )
        .eq("service_session_id", selectedSession.id)
        .order("created_at", { ascending: true }),
      supabase
        .from("attendance_batches")
        .select(
          "id, service_session_id, batch_name, submitted_by, submitted_at, verification_status",
        )
        .eq("service_session_id", selectedSession.id)
        .order("submitted_at", { ascending: false }),
    ]);

    if (recordsResult.error) {
      console.error("Failed to load attendance records:", recordsResult.error.message);
    }
    if (batchesResult.error) {
      console.error("Failed to load attendance batches:", batchesResult.error.message);
    }

    records = ((recordsResult.data ?? []) as unknown as RawAttendanceRecordJoin[])
      .map(mapAttendanceRecordJoin)
      .sort((a, b) => a.personName.localeCompare(b.personName));

    const batchCounts = new Map<string, number>();
    for (const record of records) {
      if (!record.batchId) continue;
      batchCounts.set(record.batchId, (batchCounts.get(record.batchId) ?? 0) + 1);
    }

    batches = ((batchesResult.data ?? []) as RawBatch[]).map((row) => ({
      id: row.id,
      sessionId: row.service_session_id,
      batchName: row.batch_name,
      verificationStatus:
        row.verification_status === "verified" ? "verified" : "pending",
      submittedAt: row.submitted_at,
      recordCount: batchCounts.get(row.id) ?? 0,
    }));
  }

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <PageHeader
        title="Attendance register"
        description="Record entries, capture the session headcount and set attendance goals, add new visitors after duplicate checks, capture batches or approved CSV imports, then submit and verify the register. Complete registers are locked and used for reporting."
      />
      <AttendanceTabs />
      <RegisterView
        sessions={sessions}
        selectedSession={selectedSession}
        records={records}
        batches={batches}
        people={people}
        goals={goals}
        permissions={permissions}
        serviceTypes={serviceTypes}
        today={todayDateOnly()}
        invalidSession={invalidSession}
      />
      {canViewCellMemberAttendance ? (
        <CellMemberCumulativeAttendanceCard
          rows={cumulativeMemberAttendance}
        />
      ) : null}
    </div>
  );
}
