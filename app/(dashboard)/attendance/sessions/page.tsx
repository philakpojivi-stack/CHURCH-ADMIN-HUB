import type { Metadata } from "next";

import { AttendanceTabs } from "@/components/attendance/attendance-tabs";
import { SessionsView } from "@/components/attendance/sessions-view";
import { PageHeader } from "@/components/layout/page-header";
import {
  mapSessionSummaryRow,
  type RawSessionSummaryRow,
} from "@/lib/attendance-mappers";
import type {
  AttendanceSessionSummary,
  ServiceTypeRow,
} from "@/lib/attendance-types";
import { hasPermission } from "@/lib/auth/permissions";
import { requirePermission } from "@/lib/auth/session";
import { getWorkspaceDefaults } from "@/lib/settings-runtime";
import { createClient } from "@/lib/supabase/server";
import { todayDateOnly } from "@/lib/validation/common";

export const metadata: Metadata = {
  title: "Service sessions",
};

type RawServiceType = {
  id: string;
  name: string;
  system_key: string | null;
  description: string | null;
  is_active: boolean;
};

export default async function AttendanceSessionsPage() {
  const currentUser = await requirePermission("attendance.view");
  const canCreateSession = hasPermission(currentUser, "attendance.create_session");
  const supabase = await createClient();

  const [sessionsResult, serviceTypesResult, workspaceDefaults] =
    await Promise.all([
      supabase.rpc("get_attendance_session_summaries", {
        p_date_from: null,
        p_date_to: null,
        p_service_type_id: null,
        p_status: null,
        p_limit: 500,
      }),
      supabase
        .from("service_types")
        .select("id, name, system_key, description, is_active")
        .order("name", { ascending: true }),
      getWorkspaceDefaults(supabase),
    ]);

  if (sessionsResult.error) {
    console.error(
      "Failed to load service session summaries:",
      sessionsResult.error.message,
    );
  }
  if (serviceTypesResult.error) {
    console.error(
      "Failed to load service types:",
      serviceTypesResult.error.message,
    );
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

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <PageHeader
        title="Service sessions"
        description="Create and track Sunday, Wednesday and approved special service sessions. Register status controls when counts become verified attendance."
      />
      <AttendanceTabs />
      <SessionsView
        sessions={sessions}
        serviceTypes={serviceTypes}
        defaults={workspaceDefaults.attendance}
        today={todayDateOnly()}
        canCreateSession={canCreateSession}
      />
    </div>
  );
}
