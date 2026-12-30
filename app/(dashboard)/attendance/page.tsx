import type { Metadata } from "next";
import Link from "next/link";
import {
  ArrowRight,
  BarChart3,
  CalendarDays,
  CheckCircle2,
  ClipboardList,
  Plus,
  Users,
} from "lucide-react";

import { AttendanceTabs } from "@/components/attendance/attendance-tabs";
import { PageHeader } from "@/components/layout/page-header";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  formatSessionTimeRange,
  serviceSessionStatusLabel,
  sessionStatusTone,
} from "@/lib/attendance";
import {
  mapOverviewRow,
  mapSessionSummaryRow,
  type RawOverviewRow,
  type RawSessionSummaryRow,
} from "@/lib/attendance-mappers";
import type {
  AttendanceOverview,
  AttendanceSessionSummary,
} from "@/lib/attendance-types";
import { hasPermission } from "@/lib/auth/permissions";
import { requirePermission } from "@/lib/auth/session";
import { formatDateShort, formatDateTime } from "@/lib/format";
import { createClient } from "@/lib/supabase/server";
import { cn } from "@/lib/utils";

export const metadata: Metadata = {
  title: "Attendance",
};

type RawServiceType = {
  id: string;
  name: string;
  system_key: string | null;
  description: string | null;
  is_active: boolean;
};

function StatCard({
  label,
  value,
  hint,
}: {
  label: string;
  value: number;
  hint: string;
}) {
  return (
    <Card className="shadow-sm">
      <CardContent className="p-4">
        <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
          {label}
        </p>
        <p className="mt-1 text-2xl font-semibold text-brand-charcoal">
          {value.toLocaleString("en-GB")}
        </p>
        <p className="mt-1 text-xs text-muted-foreground">{hint}</p>
      </CardContent>
    </Card>
  );
}

function LatestServiceCard({
  title,
  summary,
  emptyText,
}: {
  title: string;
  summary: AttendanceSessionSummary | null;
  emptyText: string;
}) {
  return (
    <Card className="shadow-sm">
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-base">
          <CalendarDays className="size-4 text-brand-purple" />
          {title}
        </CardTitle>
        <CardDescription>
          Most recent session of this type and its register status.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-3">
        {!summary ? (
          <p className="rounded-lg border border-dashed border-border p-4 text-center text-sm text-muted-foreground">
            {emptyText}
          </p>
        ) : (
          <>
            <div className="flex flex-wrap items-center gap-2">
              <Badge
                variant="secondary"
                className={cn(
                  "font-medium",
                  sessionStatusTone(summary.status),
                )}
              >
                {serviceSessionStatusLabel(summary.status)}
              </Badge>
              <span className="text-xs text-muted-foreground">
                {formatDateShort(summary.serviceDate)}
              </span>
            </div>
            <div>
              <h3 className="text-sm font-semibold text-brand-charcoal">
                {summary.serviceTitle}
              </h3>
              <p className="mt-0.5 text-xs text-muted-foreground">
                {[
                  formatSessionTimeRange(summary.startTime, summary.endTime),
                  summary.venue,
                ]
                  .filter(Boolean)
                  .join(" · ") || "No time or venue recorded"}
              </p>
            </div>
            <div className="grid grid-cols-3 gap-2">
              <div className="rounded-lg border border-border/70 bg-white p-2.5">
                <p className="text-[11px] uppercase tracking-wide text-muted-foreground">
                  Present
                </p>
                <p className="text-lg font-semibold text-emerald-700">
                  {summary.presentCount}
                </p>
              </div>
              <div className="rounded-lg border border-border/70 bg-white p-2.5">
                <p className="text-[11px] uppercase tracking-wide text-muted-foreground">
                  Absent
                </p>
                <p className="text-lg font-semibold text-rose-700">
                  {summary.status === "complete" ? summary.absentCount : "—"}
                </p>
              </div>
              <div className="rounded-lg border border-border/70 bg-white p-2.5">
                <p className="text-[11px] uppercase tracking-wide text-muted-foreground">
                  Excused
                </p>
                <p className="text-lg font-semibold text-amber-700">
                  {summary.status === "complete" ? summary.excusedCount : "—"}
                </p>
              </div>
            </div>
            <p className="text-xs text-muted-foreground">
              {summary.status === "complete"
                ? "Verified register — included in attendance reports."
                : summary.status === "cancelled"
                  ? "Cancelled session — excluded from attendance reports."
                  : "Register not yet verified — figures are provisional and absence is not reported until verification."}
            </p>
            <Button asChild size="sm" variant="outline">
              <Link href={`/attendance/register?session=${summary.id}`}>
                Open register
                <ArrowRight className="size-3.5" />
              </Link>
            </Button>
          </>
        )}
      </CardContent>
    </Card>
  );
}

export default async function AttendancePage() {
  const currentUser = await requirePermission("attendance.view");
  const canCreateSession = hasPermission(currentUser, "attendance.create_session");
  const canExport = hasPermission(currentUser, "attendance.export");
  const supabase = await createClient();

  const serviceTypesResult = await supabase
    .from("service_types")
    .select("id, name, system_key, description, is_active")
    .order("name", { ascending: true });

  if (serviceTypesResult.error) {
    console.error(
      "Failed to load service types:",
      serviceTypesResult.error.message,
    );
  }
  const serviceTypes = (serviceTypesResult.data ?? []) as RawServiceType[];
  const sundayType = serviceTypes.find((type) => type.system_key === "sunday_service");
  const wednesdayType = serviceTypes.find(
    (type) => type.system_key === "wednesday_service",
  );

  const [overviewResult, recentResult, sundayResult, wednesdayResult] =
    await Promise.all([
      supabase.rpc("get_attendance_overview", {
        p_date_from: null,
        p_date_to: null,
        p_service_type_id: null,
      }),
      supabase.rpc("get_attendance_session_summaries", {
        p_date_from: null,
        p_date_to: null,
        p_service_type_id: null,
        p_status: null,
        p_limit: 6,
      }),
      sundayType
        ? supabase.rpc("get_attendance_session_summaries", {
            p_date_from: null,
            p_date_to: null,
            p_service_type_id: sundayType.id,
            p_status: null,
            p_limit: 1,
          })
        : Promise.resolve({ data: [], error: null }),
      wednesdayType
        ? supabase.rpc("get_attendance_session_summaries", {
            p_date_from: null,
            p_date_to: null,
            p_service_type_id: wednesdayType.id,
            p_status: null,
            p_limit: 1,
          })
        : Promise.resolve({ data: [], error: null }),
    ]);

  for (const [label, result] of [
    ["overview", overviewResult],
    ["recent sessions", recentResult],
    ["latest Sunday", sundayResult],
    ["latest Wednesday", wednesdayResult],
  ] as const) {
    if (result.error) {
      console.error(`Failed to load attendance ${label}:`, result.error.message);
    }
  }

  const overview: AttendanceOverview = mapOverviewRow(
    ((overviewResult.data ?? []) as RawOverviewRow[])[0],
  );
  const recentSessions = ((recentResult.data ?? []) as RawSessionSummaryRow[]).map(
    mapSessionSummaryRow,
  );
  const latestSunday = ((sundayResult.data ?? []) as RawSessionSummaryRow[]).map(
    mapSessionSummaryRow,
  )[0] ?? null;
  const latestWednesday = (
    (wednesdayResult.data ?? []) as RawSessionSummaryRow[]
  ).map(mapSessionSummaryRow)[0] ?? null;

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <PageHeader
        title="Church Service Attendance"
        description="Record Sunday, Wednesday and approved special service sessions against explicit registers. Verified attendance counts only complete, verified registers."
      />
      <AttendanceTabs />

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard
          label="Verified registers"
          value={overview.verifiedSessions}
          hint="Complete and included in reports"
        />
        <StatCard
          label="Verified attendance entries"
          value={overview.verifiedEntries}
          hint="Present instances across verified sessions"
        />
        <StatCard
          label="Unique attendees"
          value={overview.uniqueAttendees}
          hint="Distinct people present in verified sessions"
        />
        <StatCard
          label="Pending registers"
          value={overview.pendingSessions}
          hint="Draft or submitted — not yet verified"
        />
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <LatestServiceCard
          title="Latest Sunday Service"
          summary={latestSunday}
          emptyText="No Sunday service session has been recorded yet."
        />
        <LatestServiceCard
          title="Latest Wednesday Service"
          summary={latestWednesday}
          emptyText="No Wednesday service session has been recorded yet."
        />
      </div>

      <div className="grid gap-6 lg:grid-cols-[1fr_320px]">
        <Card className="shadow-sm">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <ClipboardList className="size-4 text-brand-purple" />
              Recent service sessions
            </CardTitle>
            <CardDescription>
              The latest sessions across all service types.
            </CardDescription>
          </CardHeader>
          <CardContent>
            {recentSessions.length === 0 ? (
              <p className="rounded-lg border border-dashed border-border p-6 text-center text-sm text-muted-foreground">
                No service sessions have been created yet. Start from the Sessions
                tab to create one and open its register.
              </p>
            ) : (
              <ul className="divide-y divide-border/70">
                {recentSessions.map((session) => (
                  <li
                    key={session.id}
                    className="flex flex-col gap-2 py-3 first:pt-0 last:pb-0 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="text-sm font-medium text-brand-charcoal">
                          {session.serviceTitle}
                        </p>
                        <Badge
                          variant="secondary"
                          className={cn(
                            "font-medium",
                            sessionStatusTone(session.status),
                          )}
                        >
                          {serviceSessionStatusLabel(session.status)}
                        </Badge>
                      </div>
                      <p className="text-xs text-muted-foreground">
                        {formatDateShort(session.serviceDate)} ·{" "}
                        {session.serviceTypeName} · Present{" "}
                        {session.presentCount} · Entries {session.totalCount}
                        {session.status === "complete" && session.verifiedAt
                          ? ` · Verified ${formatDateTime(session.verifiedAt)}`
                          : ""}
                      </p>
                    </div>
                    <Button asChild size="sm" variant="outline" className="shrink-0">
                      <Link href={`/attendance/register?session=${session.id}`}>
                        Open
                      </Link>
                    </Button>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>

        <div className="space-y-6">
          <Card className="shadow-sm">
            <CardHeader>
              <CardTitle className="text-base">Quick actions</CardTitle>
              <CardDescription>
                Move between sessions, registers and reports.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-2">
              <Button asChild variant="outline" className="w-full justify-start">
                <Link href="/attendance/sessions">
                  <CalendarDays className="size-4" />
                  Service sessions
                </Link>
              </Button>
              {canCreateSession ? (
                <Button asChild variant="outline" className="w-full justify-start">
                  <Link href="/attendance/sessions">
                    <Plus className="size-4" />
                    New service session
                  </Link>
                </Button>
              ) : null}
              <Button asChild variant="outline" className="w-full justify-start">
                <Link href="/attendance/register">
                  <Users className="size-4" />
                  Open an attendance register
                </Link>
              </Button>
              <Button asChild variant="outline" className="w-full justify-start">
                <Link href="/attendance/reports">
                  <BarChart3 className="size-4" />
                  Attendance reports
                </Link>
              </Button>
              {canExport ? (
                <p className="pt-1 text-xs text-muted-foreground">
                  CSV export is available on the register and reports tabs with
                  your role.
                </p>
              ) : null}
            </CardContent>
          </Card>

          <Card className="shadow-sm">
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base">
                <CheckCircle2 className="size-4 text-brand-purple" />
                How verified attendance works
              </CardTitle>
            </CardHeader>
            <CardContent>
              <ul className="space-y-2 text-xs leading-relaxed text-muted-foreground">
                <li>
                  • Each session holds one register; each person appears at most
                  once per session.
                </li>
                <li>
                  • Draft and submitted registers are provisional. A verifier
                  completes the register after checking entries.
                </li>
                <li>
                  • Absence and excused totals appear in reports only from
                  complete registers; a missing record never implies absence.
                </li>
                <li>
                  • Attendance entries and unique attendees are counted
                  separately.
                </li>
                <li>
                  • Recording attendance never marks anyone as a confirmed
                  member.
                </li>
              </ul>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
