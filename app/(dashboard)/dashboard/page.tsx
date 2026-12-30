import type { Metadata } from "next";
import Link from "next/link";
import { ArrowUpRight, ShieldCheck } from "lucide-react";

import { PageHeader } from "@/components/layout/page-header";
import { NAV_ICONS } from "@/components/layout/nav-icons";
import { Badge } from "@/components/ui/badge";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { hasPermission } from "@/lib/auth/permissions";
import { requireActiveUser } from "@/lib/auth/session";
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
import { formatDateLong, formatDateShort } from "@/lib/format";
import { NAV_GROUPS, type NavItem } from "@/lib/navigation";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = {
  title: "Dashboard",
};

const LIVE_ROUTES = new Set([
  "/people",
  "/administration",
  "/attendance",
  "/evangelism",
  "/baptism",
  "/foundation-school",
  "/programmes",
  "/tasks",
  "/documents",
  "/notifications",
  "/reports",
  "/ai-assistant",
  "/users",
  "/audit-logs",
  "/settings",
]);

function ModuleCard({ item }: { item: NavItem }) {
  const Icon = NAV_ICONS[item.icon];
  const live = LIVE_ROUTES.has(item.href);

  return (
    <Link
      href={item.href}
      className="group flex flex-col gap-3 rounded-xl border border-border/80 bg-white p-4 shadow-sm transition-all hover:-translate-y-0.5 hover:border-primary/30 hover:shadow-md"
    >
      <div className="flex items-start justify-between gap-2">
        <div className="flex size-10 items-center justify-center rounded-lg bg-brand-lavender text-brand-purple">
          <Icon className="size-4.5" />
        </div>
        <Badge
          variant="secondary"
          className={
            live
              ? "border border-emerald-200 bg-emerald-50 font-medium text-emerald-700"
              : "bg-muted font-medium text-muted-foreground"
          }
        >
          {live ? "Live" : "Planned"}
        </Badge>
      </div>
      <div className="space-y-1">
        <p className="flex items-center justify-between text-sm font-semibold text-foreground">
          {item.title}
          <ArrowUpRight className="size-3.5 text-muted-foreground transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-primary" />
        </p>
        <p className="text-xs leading-relaxed text-muted-foreground">
          {item.description}
        </p>
      </div>
    </Link>
  );
}

type AttendanceGlance = {
  overview: AttendanceOverview;
  latestSunday: AttendanceSessionSummary | null;
  latestWednesday: AttendanceSessionSummary | null;
};

export default async function DashboardPage() {
  const user = await requireActiveUser();
  const firstName = user.fullName.trim().split(/\s+/)[0] ?? user.fullName;
  const today = formatDateLong(new Date());

  const allItems = NAV_GROUPS.flatMap((group) => group.items);
  const permitted = allItems.filter(
    (item) =>
      item.href !== "/dashboard" &&
      (!item.permission || hasPermission(user, item.permission)),
  );

  const governance = permitted.filter((item) => LIVE_ROUTES.has(item.href));
  const modules = permitted.filter((item) => !LIVE_ROUTES.has(item.href));

  let attendanceGlance: AttendanceGlance | null = null;
  if (hasPermission(user, "attendance.view")) {
    const supabase = await createClient();
    const typesResult = await supabase
      .from("service_types")
      .select("id, system_key");
    if (typesResult.error) {
      console.error(
        "Failed to load service types for dashboard:",
        typesResult.error.message,
      );
    }
    const types = (typesResult.data ?? []) as { id: string; system_key: string | null }[];
    const sundayType = types.find((type) => type.system_key === "sunday_service");
    const wednesdayType = types.find(
      (type) => type.system_key === "wednesday_service",
    );

    const [overviewResult, sundayResult, wednesdayResult] = await Promise.all([
      supabase.rpc("get_attendance_overview", {
        p_date_from: null,
        p_date_to: null,
        p_service_type_id: null,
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

    if (overviewResult.error) {
      console.error(
        "Failed to load attendance overview for dashboard:",
        overviewResult.error.message,
      );
    }
    if (sundayResult.error) {
      console.error(
        "Failed to load latest Sunday attendance:",
        sundayResult.error.message,
      );
    }
    if (wednesdayResult.error) {
      console.error(
        "Failed to load latest Wednesday attendance:",
        wednesdayResult.error.message,
      );
    }

    attendanceGlance = {
      overview: mapOverviewRow(
        ((overviewResult.data ?? []) as RawOverviewRow[])[0],
      ),
      latestSunday:
        ((sundayResult.data ?? []) as RawSessionSummaryRow[])
          .map(mapSessionSummaryRow)[0] ?? null,
      latestWednesday:
        ((wednesdayResult.data ?? []) as RawSessionSummaryRow[])
          .map(mapSessionSummaryRow)[0] ?? null,
    };
  }

  return (
    <div className="mx-auto max-w-6xl space-y-8">
      <PageHeader
        title={`Welcome back, ${firstName}`}
        description={`${today} · Signed in as ${user.roles.map((role) => role.name).join(", ") || "Administrator"}.`}
      />

      <Card className="overflow-hidden border-primary/10 border-l-4 border-l-brand-gold shadow-sm">
        <CardContent className="flex flex-col gap-4 p-6 sm:flex-row sm:items-center">
          <div className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-brand-lavender text-brand-purple">
            <ShieldCheck className="size-5" />
          </div>
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-sm font-semibold text-brand-charcoal">
                All administrative workspaces, settings and launch hardening are live
              </h2>
              <Badge
                variant="secondary"
                className="bg-brand-lavender font-medium text-brand-purple"
              >
                Stage 7 · Settings &amp; Launch Readiness
              </Badge>
            </div>
            <p className="max-w-3xl text-sm leading-relaxed text-muted-foreground">
              Church administration, ministry records, attendance, operations,
              the permission-aware AI Assistant and System Settings are live
              under role-based permissions, PostgreSQL Row Level Security and
              append-only audit logging. UAT and production launch checklists
              are documented under docs/operations.
            </p>
          </div>
        </CardContent>
      </Card>

      {attendanceGlance ? (
        <Card className="bg-white/80 shadow-sm">
          <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
            <div className="space-y-1">
              <CardTitle className="text-base">Attendance at a glance</CardTitle>
              <CardDescription>
                Verified attendance from complete, verified registers only.
                Pending registers ({attendanceGlance.overview.pendingSessions})
                are excluded.
              </CardDescription>
            </div>
            <Link
              href="/attendance"
              className="inline-flex shrink-0 items-center gap-1 text-xs font-medium text-brand-purple hover:underline"
            >
              Open attendance
              <ArrowUpRight className="size-3.5" />
            </Link>
          </CardHeader>
          <CardContent className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div className="rounded-lg border border-border/70 bg-white p-3">
              <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
                Verified entries
              </p>
              <p className="mt-1 text-2xl font-semibold text-brand-charcoal">
                {attendanceGlance.overview.verifiedEntries}
              </p>
              <p className="text-xs text-muted-foreground">
                Present attendance instances
              </p>
            </div>
            <div className="rounded-lg border border-border/70 bg-white p-3">
              <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
                Unique attendees
              </p>
              <p className="mt-1 text-2xl font-semibold text-brand-charcoal">
                {attendanceGlance.overview.uniqueAttendees}
              </p>
              <p className="text-xs text-muted-foreground">
                Distinct people present
              </p>
            </div>
            {[
              {
                label: "Latest Sunday",
                summary: attendanceGlance.latestSunday,
              },
              {
                label: "Latest Wednesday",
                summary: attendanceGlance.latestWednesday,
              },
            ].map((entry) => (
              <div
                key={entry.label}
                className="rounded-lg border border-border/70 bg-white p-3"
              >
                <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
                  {entry.label}
                </p>
                {entry.summary ? (
                  <>
                    <p className="mt-1 text-sm font-semibold text-brand-charcoal">
                      {formatDateShort(entry.summary.serviceDate)} · Present{" "}
                      {entry.summary.presentCount}
                    </p>
                    <p className="truncate text-xs text-muted-foreground">
                      {entry.summary.serviceTitle}
                      {entry.summary.status === "complete"
                        ? " · verified"
                        : entry.summary.status === "cancelled"
                          ? " · cancelled"
                          : " · provisional"}
                    </p>
                    <Link
                      href={`/attendance/register?session=${entry.summary.id}`}
                      className="mt-1 inline-flex items-center gap-1 text-xs font-medium text-brand-purple hover:underline"
                    >
                      Open register
                      <ArrowUpRight className="size-3" />
                    </Link>
                  </>
                ) : (
                  <p className="mt-1 text-sm text-muted-foreground">
                    Not recorded yet
                  </p>
                )}
              </div>
            ))}
          </CardContent>
        </Card>
      ) : null}

      {governance.length > 0 ? (
        <section className="space-y-3">
          <div>
            <h2 className="text-sm font-semibold uppercase tracking-wide text-brand-purple">
              Live workspaces
            </h2>
            <p className="text-xs text-muted-foreground">
              Available now in your permission scope.
            </p>
          </div>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {governance.map((item) => (
              <ModuleCard key={item.href} item={item} />
            ))}
          </div>
        </section>
      ) : null}

      {modules.length > 0 ? (
        <section className="space-y-3">
          <div>
            <h2 className="text-sm font-semibold uppercase tracking-wide text-brand-purple">
              Module workspace
            </h2>
            <p className="text-xs text-muted-foreground">
              Routes are protected and ready. Modules marked “Planned” will be
              implemented in later stages.
            </p>
          </div>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {modules.map((item) => (
              <ModuleCard key={item.href} item={item} />
            ))}
          </div>
        </section>
      ) : null}

      <Card className="bg-white/70 shadow-sm">
        <CardHeader>
          <CardTitle className="text-base">Your access scope</CardTitle>
          <CardDescription>
            Permissions are enforced by server-side checks and PostgreSQL Row
            Level Security — the interface is not the security boundary.
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-wrap gap-1.5">
          {user.permissions.map((permission) => (
            <code
              key={permission}
              className="rounded bg-muted px-1.5 py-0.5 font-mono text-[11px] text-muted-foreground"
            >
              {permission}
            </code>
          ))}
        </CardContent>
      </Card>
    </div>
  );
}
