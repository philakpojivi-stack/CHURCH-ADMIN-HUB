import type { Metadata } from "next";

import { PageHeader } from "@/components/layout/page-header";
import {
  ReportsWorkspace,
  type ModuleReportSummary,
} from "@/components/operations/reports-workspace";
import { mapOverviewRow, type RawOverviewRow } from "@/lib/attendance-mappers";
import { hasPermission } from "@/lib/auth/permissions";
import { requirePermission } from "@/lib/auth/session";
import type { SavedReportRow } from "@/lib/operations-types";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Reports" };

type NameJoin = { full_name: string } | { full_name: string }[] | null;

function single<T>(val: T | T[] | null | undefined): T | null {
  if (!val) return null;
  return Array.isArray(val) ? (val[0] ?? null) : val;
}

export default async function ReportsPage({
  searchParams,
}: {
  searchParams: Promise<{ from?: string; to?: string }>;
}) {
  const user = await requirePermission("reports.view");
  const params = await searchParams;
  const dateFrom =
    params.from && /^\d{4}-\d{2}-\d{2}$/.test(params.from) ? params.from : "";
  const dateTo =
    params.to && /^\d{4}-\d{2}-\d{2}$/.test(params.to) ? params.to : "";

  const supabase = await createClient();

  const canPeople = hasPermission(user, "people.view");
  const canAttendance = hasPermission(user, "attendance.view");
  const canEvangelism = hasPermission(user, "evangelism.view");
  const canBaptism = hasPermission(user, "baptism.view");
  const canFs = hasPermission(user, "foundation_school.view");
  const canProgrammes = hasPermission(user, "programmes.view");
  const canTasks = hasPermission(user, "tasks.view");

  const [
    peopleCountRes,
    attOverviewRes,
    evContactsRes,
    evFollowUpsRes,
    bapCandidatesRes,
    bapRecordsRes,
    fsStudentsRes,
    fsGraduatesRes,
    progRes,
    tasksRes,
    savedRes,
  ] = await Promise.all([
    canPeople
      ? supabase
          .from("persons")
          .select("id", { count: "exact", head: true })
          .eq("record_status", "active")
      : Promise.resolve({ count: 0 }),
    canAttendance
      ? supabase.rpc("get_attendance_overview", {
          p_date_from: dateFrom || null,
          p_date_to: dateTo || null,
          p_service_type_id: null,
        })
      : Promise.resolve({ data: [] }),
    canEvangelism
      ? supabase
          .from("evangelism_contacts")
          .select("id", { count: "exact", head: true })
      : Promise.resolve({ count: 0 }),
    canEvangelism
      ? supabase
          .from("follow_up_assignments")
          .select("id", { count: "exact", head: true })
          .in("status", ["assigned", "in_progress"])
      : Promise.resolve({ count: 0 }),
    canBaptism
      ? supabase
          .from("baptism_candidates")
          .select("id", { count: "exact", head: true })
      : Promise.resolve({ count: 0 }),
    canBaptism
      ? supabase
          .from("baptism_records")
          .select("id", { count: "exact", head: true })
          .eq("completion_status", "completed")
      : Promise.resolve({ count: 0 }),
    canFs
      ? supabase
          .from("foundation_school_students")
          .select("id", { count: "exact", head: true })
      : Promise.resolve({ count: 0 }),
    canFs
      ? supabase
          .from("foundation_school_graduates")
          .select("id", { count: "exact", head: true })
          .eq("graduation_status", "graduated")
      : Promise.resolve({ count: 0 }),
    canProgrammes
      ? supabase
          .from("programmes")
          .select("id", { count: "exact", head: true })
      : Promise.resolve({ count: 0 }),
    canTasks
      ? supabase
          .from("tasks")
          .select("id", { count: "exact", head: true })
          .neq("status", "completed")
          .neq("status", "cancelled")
      : Promise.resolve({ count: 0 }),
    supabase
      .from("saved_reports")
      .select(
        "id, report_title, report_module, date_from, date_to, summary, created_at, author:users!saved_reports_generated_by_fkey(full_name)",
      )
      .order("created_at", { ascending: false })
      .limit(50),
  ]);

  const attOverview = mapOverviewRow(
    ((attOverviewRes.data ?? []) as RawOverviewRow[])[0],
  );

  const summaries: ModuleReportSummary[] = [
    {
      module: "people",
      label: "People & Membership",
      permitted: canPeople,
      note: "Active records in the central people register.",
      metrics: [
        { label: "Active People", value: peopleCountRes.count ?? 0 },
      ],
    },
    {
      module: "attendance",
      label: "Church Service Attendance",
      permitted: canAttendance,
      note: "Verified (complete) service registers only; pending registers excluded.",
      metrics: [
        { label: "Verified Sessions", value: attOverview.verifiedSessions },
        { label: "Verified Entries", value: attOverview.verifiedEntries },
        { label: "Unique Attendees", value: attOverview.uniqueAttendees },
        { label: "First-time Attendees", value: attOverview.firstTimeAttendees },
      ],
    },
    {
      module: "evangelism",
      label: "Evangelism & Follow-up",
      permitted: canEvangelism,
      note: "New people met during outreach and open member follow-ups.",
      metrics: [
        { label: "New People", value: evContactsRes.count ?? 0 },
        { label: "Open Member Follow-ups", value: evFollowUpsRes.count ?? 0 },
      ],
    },
    {
      module: "baptism",
      label: "Baptism Administration",
      permitted: canBaptism,
      note: "Administrative candidate and completion counts.",
      metrics: [
        { label: "Total Candidates", value: bapCandidatesRes.count ?? 0 },
        { label: "Completed Baptisms", value: bapRecordsRes.count ?? 0 },
      ],
    },
    {
      module: "foundation_school",
      label: "Discipleship Schools",
      permitted: canFs,
      note: "Student enrolments across cohorts and graduate records.",
      metrics: [
        { label: "Total Enrolments", value: fsStudentsRes.count ?? 0 },
        { label: "Graduates", value: fsGraduatesRes.count ?? 0 },
      ],
    },
    {
      module: "programmes",
      label: "Programmes & Tasks",
      permitted: canProgrammes || canTasks,
      note: "Scheduled church programmes and open administrative tasks.",
      metrics: [
        { label: "Programmes", value: progRes.count ?? 0 },
        { label: "Open Tasks", value: tasksRes.count ?? 0 },
      ],
    },
  ];

  const savedReports: SavedReportRow[] = (savedRes.data ?? []).map((r) => ({
    id: r.id,
    reportTitle: r.report_title,
    reportModule: r.report_module,
    dateFrom: r.date_from,
    dateTo: r.date_to,
    summary: (r.summary as Record<string, unknown>) ?? {},
    generatedByName: single(r.author as NameJoin)?.full_name ?? null,
    createdAt: r.created_at,
  }));

  return (
    <div className="space-y-6">
      <PageHeader
        title="Reports & Analytics"
        description="Permission-scoped operational reports with period filters, saved snapshots and CSV/PDF export."
      />
      <ReportsWorkspace
        summaries={summaries}
        savedReports={savedReports}
        dateFrom={dateFrom}
        dateTo={dateTo}
        canGenerate={hasPermission(user, "reports.generate")}
        canExport={hasPermission(user, "reports.export")}
      />
    </div>
  );
}
