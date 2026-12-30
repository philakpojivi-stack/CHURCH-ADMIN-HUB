import type { Metadata } from "next";

import { AttendanceTabs } from "@/components/attendance/attendance-tabs";
import {
  ReportsView,
  type ReportFilters,
} from "@/components/attendance/reports-view";
import { PageHeader } from "@/components/layout/page-header";
import {
  mapBreakdownRow,
  mapOverviewRow,
  mapSessionSummaryRow,
  type RawBreakdownRow,
  type RawOverviewRow,
  type RawSessionSummaryRow,
} from "@/lib/attendance-mappers";
import type {
  AttendanceBreakdownRow,
  AttendanceOverview,
  AttendanceSessionSummary,
  ServiceTypeRow,
} from "@/lib/attendance-types";
import { hasPermission } from "@/lib/auth/permissions";
import { requirePermission } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { attendanceReportFiltersSchema } from "@/lib/validation/attendance";

export const metadata: Metadata = {
  title: "Attendance reports",
};

type RawServiceType = {
  id: string;
  name: string;
  system_key: string | null;
  description: string | null;
  is_active: boolean;
};

function clean(value: string | undefined | null): string {
  return (value ?? "").trim();
}

export default async function AttendanceReportsPage({
  searchParams,
}: {
  searchParams: Promise<{ from?: string; to?: string; type?: string }>;
}) {
  const currentUser = await requirePermission("attendance.view");
  const canExport = hasPermission(currentUser, "attendance.export");
  const params = await searchParams;
  const supabase = await createClient();

  const rawFilters = {
    dateFrom: clean(params.from),
    dateTo: clean(params.to),
    serviceTypeId: clean(params.type),
  };
  const parsed = attendanceReportFiltersSchema.safeParse(rawFilters);
  const filterError = parsed.success
    ? null
    : parsed.error.issues[0]?.message ?? "Check the report filters.";

  const applied: ReportFilters = parsed.success
    ? {
        dateFrom: clean(parsed.data.dateFrom),
        dateTo: clean(parsed.data.dateTo),
        serviceTypeId: clean(parsed.data.serviceTypeId),
      }
    : { dateFrom: "", dateTo: "", serviceTypeId: "" };

  const dateFrom = applied.dateFrom || null;
  const dateTo = applied.dateTo || null;
  const serviceTypeId = applied.serviceTypeId || null;

  const [typesResult, overviewResult, breakdownResult, sessionsResult] =
    await Promise.all([
      supabase
        .from("service_types")
        .select("id, name, system_key, description, is_active")
        .order("name", { ascending: true }),
      supabase.rpc("get_attendance_overview", {
        p_date_from: dateFrom,
        p_date_to: dateTo,
        p_service_type_id: serviceTypeId,
      }),
      supabase.rpc("get_attendance_breakdown", {
        p_date_from: dateFrom,
        p_date_to: dateTo,
        p_service_type_id: serviceTypeId,
      }),
      supabase.rpc("get_attendance_session_summaries", {
        p_date_from: dateFrom,
        p_date_to: dateTo,
        p_service_type_id: serviceTypeId,
        p_status: "complete",
        p_limit: null,
      }),
    ]);

  if (typesResult.error) {
    console.error("Failed to load service types:", typesResult.error.message);
  }
  if (overviewResult.error) {
    console.error("Failed to load attendance overview:", overviewResult.error.message);
  }
  if (breakdownResult.error) {
    console.error("Failed to load attendance breakdown:", breakdownResult.error.message);
  }
  if (sessionsResult.error) {
    console.error("Failed to load verified sessions:", sessionsResult.error.message);
  }

  const serviceTypes: ServiceTypeRow[] = (
    (typesResult.data ?? []) as RawServiceType[]
  ).map((row) => ({
    id: row.id,
    name: row.name,
    systemKey: row.system_key,
    description: row.description,
    isActive: row.is_active,
  }));

  const overview: AttendanceOverview = mapOverviewRow(
    ((overviewResult.data ?? []) as RawOverviewRow[])[0],
  );
  const breakdown: AttendanceBreakdownRow[] = (
    (breakdownResult.data ?? []) as RawBreakdownRow[]
  ).map(mapBreakdownRow);
  const sessions: AttendanceSessionSummary[] = (
    (sessionsResult.data ?? []) as RawSessionSummaryRow[]
  ).map(mapSessionSummaryRow);

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <PageHeader
        title="Attendance reports"
        description="Verified attendance summaries, monthly trends, service-type breakdowns and per-session registers. Counts include only complete, verified registers."
      />
      <AttendanceTabs />
      <ReportsView
        key={`${applied.dateFrom}|${applied.dateTo}|${applied.serviceTypeId}`}
        filters={applied}
        filterError={filterError}
        serviceTypes={serviceTypes}
        overview={overview}
        breakdown={breakdown}
        sessions={sessions}
        canExport={canExport}
      />
    </div>
  );
}
