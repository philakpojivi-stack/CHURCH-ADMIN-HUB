"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  BarChart3,
  Download,
  Filter,
  Info,
  Loader2,
  RotateCcw,
} from "lucide-react";
import { toast } from "sonner";

import { FieldError, NATIVE_SELECT_CLASSES } from "@/components/ui/field";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { formatMonthLabel } from "@/lib/attendance";
import type {
  AttendanceBreakdownRow,
  AttendanceOverview,
  AttendanceSessionSummary,
  ServiceTypeRow,
} from "@/lib/attendance-types";
import { downloadCsvFile } from "@/lib/download";
import { formatDateShort, formatDateTime } from "@/lib/format";
import { exportAttendanceReportAction } from "@/server/actions/attendance";

export type ReportFilters = {
  dateFrom: string;
  dateTo: string;
  serviceTypeId: string;
};

function StatCard({
  label,
  value,
  hint,
}: {
  label: string;
  value: number;
  hint?: string;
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
        {hint ? <p className="mt-1 text-xs text-muted-foreground">{hint}</p> : null}
      </CardContent>
    </Card>
  );
}

function BreakdownTable({
  rows,
  firstColumnLabel,
  emptyMessage,
  labelFor,
}: {
  rows: AttendanceBreakdownRow[];
  firstColumnLabel: string;
  emptyMessage: string;
  labelFor?: (row: AttendanceBreakdownRow) => string;
}) {
  if (rows.length === 0) {
    return (
      <p className="rounded-lg border border-dashed border-border p-4 text-center text-xs text-muted-foreground">
        {emptyMessage}
      </p>
    );
  }
  return (
    <div className="overflow-x-auto">
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>{firstColumnLabel}</TableHead>
            <TableHead className="text-right">Verified sessions</TableHead>
            <TableHead className="text-right">Attendance entries</TableHead>
            <TableHead className="text-right">Unique attendees</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {rows.map((row) => (
            <TableRow key={`${row.breakdownType}-${row.breakdownKey}`}>
              <TableCell className="font-medium text-foreground">
                {labelFor ? labelFor(row) : row.breakdownLabel}
              </TableCell>
              <TableCell className="text-right">
                {row.sessionCount.toLocaleString("en-GB")}
              </TableCell>
              <TableCell className="text-right">
                {row.attendanceEntries.toLocaleString("en-GB")}
              </TableCell>
              <TableCell className="text-right">
                {row.uniqueAttendees.toLocaleString("en-GB")}
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  );
}

export function ReportsView({
  filters,
  filterError,
  serviceTypes,
  overview,
  breakdown,
  sessions,
  canExport,
}: {
  filters: ReportFilters;
  filterError: string | null;
  serviceTypes: ServiceTypeRow[];
  overview: AttendanceOverview;
  breakdown: AttendanceBreakdownRow[];
  sessions: AttendanceSessionSummary[];
  canExport: boolean;
}) {
  const router = useRouter();
  const [dateFrom, setDateFrom] = useState(filters.dateFrom);
  const [dateTo, setDateTo] = useState(filters.dateTo);
  const [serviceTypeId, setServiceTypeId] = useState(filters.serviceTypeId);
  const [localError, setLocalError] = useState<string | null>(null);
  const [exporting, setExporting] = useState(false);

  const monthRows = useMemo(
    () => breakdown.filter((row) => row.breakdownType === "month"),
    [breakdown],
  );
  const typeRows = useMemo(
    () => breakdown.filter((row) => row.breakdownType === "service_type"),
    [breakdown],
  );
  const hasFilters = Boolean(
    filters.dateFrom || filters.dateTo || filters.serviceTypeId,
  );

  function applyFilters() {
    setLocalError(null);
    if (dateFrom && dateTo && dateFrom > dateTo) {
      setLocalError("The start date must be on or before the end date.");
      return;
    }
    const params = new URLSearchParams();
    if (dateFrom) params.set("from", dateFrom);
    if (dateTo) params.set("to", dateTo);
    if (serviceTypeId) params.set("type", serviceTypeId);
    const query = params.toString();
    router.push(`/attendance/reports${query ? `?${query}` : ""}`);
  }

  function clearFilters() {
    setLocalError(null);
    router.push("/attendance/reports");
  }

  async function exportReport() {
    setExporting(true);
    try {
      const result = await exportAttendanceReportAction({
        dateFrom: filters.dateFrom,
        dateTo: filters.dateTo,
        serviceTypeId: filters.serviceTypeId,
      });
      if (!result.ok) {
        toast.error(result.message);
        return;
      }
      downloadCsvFile(result.fileName, result.csv);
      toast.success("Attendance report exported as CSV.");
    } finally {
      setExporting(false);
    }
  }

  return (
    <div className="space-y-6">
      <Card className="shadow-sm">
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <Filter className="size-4 text-brand-purple" />
            Report filters
          </CardTitle>
          <CardDescription>
            Filter verified attendance by service date range and service type.
            Reports count only complete, verified registers.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4 lg:items-end">
            <div className="space-y-1.5">
              <Label htmlFor="report-from">Date from</Label>
              <Input
                id="report-from"
                type="date"
                value={dateFrom}
                onChange={(event) => setDateFrom(event.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="report-to">Date to</Label>
              <Input
                id="report-to"
                type="date"
                value={dateTo}
                onChange={(event) => setDateTo(event.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="report-type">Service type</Label>
              <select
                id="report-type"
                className={NATIVE_SELECT_CLASSES}
                value={serviceTypeId}
                onChange={(event) => setServiceTypeId(event.target.value)}
              >
                <option value="">All service types</option>
                {serviceTypes.map((type) => (
                  <option key={type.id} value={type.id}>
                    {type.name}
                  </option>
                ))}
              </select>
            </div>
            <div className="flex flex-wrap gap-2">
              <Button type="button" size="sm" onClick={applyFilters}>
                Apply filters
              </Button>
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={clearFilters}
                disabled={!hasFilters && !dateFrom && !dateTo && !serviceTypeId}
              >
                <RotateCcw className="size-3.5" />
                Clear
              </Button>
            </div>
          </div>
          <FieldError message={localError ?? filterError ?? undefined} />
        </CardContent>
      </Card>

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-base font-semibold text-brand-charcoal">
            Verified attendance summary
          </h2>
          <p className="text-xs text-muted-foreground">
            {hasFilters
              ? [
                  filters.dateFrom ? `From ${filters.dateFrom}` : null,
                  filters.dateTo ? `to ${filters.dateTo}` : null,
                  filters.serviceTypeId
                    ? serviceTypes.find((type) => type.id === filters.serviceTypeId)
                        ?.name ?? "Selected service type"
                    : null,
                ]
                  .filter(Boolean)
                  .join(" · ")
              : "All dates and all service types"}
          </p>
        </div>
        {canExport ? (
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={exportReport}
            disabled={exporting}
          >
            {exporting ? (
              <Loader2 className="size-3.5 animate-spin" />
            ) : (
              <Download className="size-3.5" />
            )}
            Export CSV
          </Button>
        ) : (
          <p className="text-xs text-muted-foreground">
            Export requires{" "}
            <code className="rounded bg-muted px-1 font-mono">
              attendance.export
            </code>
            .
          </p>
        )}
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
        <StatCard
          label="Verified sessions"
          value={overview.verifiedSessions}
          hint="Complete registers"
        />
        <StatCard
          label="Attendance entries"
          value={overview.verifiedEntries}
          hint="Present instances counted across sessions"
        />
        <StatCard
          label="Unique attendees"
          value={overview.uniqueAttendees}
          hint="Distinct people present"
        />
        <StatCard
          label="First-time attendees"
          value={overview.firstTimeAttendees}
          hint="Earliest verified present falls in period"
        />
        <StatCard
          label="Returning attendees"
          value={overview.returningAttendees}
          hint="Other unique attendees in period"
        />
      </div>

      <div className="flex flex-col gap-2 rounded-lg border border-brand-purple/15 bg-brand-lavender/50 p-3 text-xs leading-relaxed text-brand-charcoal sm:flex-row sm:items-start">
        <Info className="mt-0.5 size-4 shrink-0 text-brand-purple" />
        <div className="space-y-1">
          <p>
            <strong>Attendance entries</strong> count present attendance records
            (instances) across verified sessions. <strong>Unique attendees</strong>{" "}
            count distinct people. A person attending two services counts as two
            entries but one unique attendee.
          </p>
          <p>
            A <strong>first-time attendee</strong> is someone whose earliest
            present entry across all verified registers falls within the selected
            period; returning attendees are the remaining unique attendees.
            Pending registers excluded: {overview.pendingSessions}. Cancelled
            sessions excluded: {overview.cancelledSessions}. Absence and excused
            figures are only shown for complete, verified registers — a missing
            record never implies absence.
          </p>
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card className="shadow-sm">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <BarChart3 className="size-4 text-brand-purple" />
              Monthly trend
            </CardTitle>
            <CardDescription>
              Verified attendance by month (church calendar date).
            </CardDescription>
          </CardHeader>
          <CardContent>
            <BreakdownTable
              rows={monthRows}
              firstColumnLabel="Month"
              emptyMessage="No verified attendance falls within these filters."
              labelFor={(row) => formatMonthLabel(row.breakdownLabel)}
            />
          </CardContent>
        </Card>

        <Card className="shadow-sm">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <BarChart3 className="size-4 text-brand-purple" />
              By service type
            </CardTitle>
            <CardDescription>
              Verified attendance grouped by approved service type.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <BreakdownTable
              rows={typeRows}
              firstColumnLabel="Service type"
              emptyMessage="No verified attendance falls within these filters."
            />
          </CardContent>
        </Card>
      </div>

      <Card className="shadow-sm">
        <CardHeader>
          <CardTitle className="text-base">Verified session registers</CardTitle>
          <CardDescription>
            Complete registers included in this report. Present, absent and
            excused counts are final for each verified session.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {sessions.length === 0 ? (
            <p className="rounded-lg border border-dashed border-border p-6 text-center text-sm text-muted-foreground">
              No complete, verified registers match these filters. Verify a
              submitted register to include it in verified reports.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Date</TableHead>
                    <TableHead>Session</TableHead>
                    <TableHead>Type</TableHead>
                    <TableHead className="text-right">Present</TableHead>
                    <TableHead className="text-right">Absent</TableHead>
                    <TableHead className="text-right">Excused</TableHead>
                    <TableHead className="text-right">Entries</TableHead>
                    <TableHead>Verified</TableHead>
                    <TableHead className="text-right">Register</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {sessions.map((session) => (
                    <TableRow key={session.id}>
                      <TableCell className="whitespace-nowrap text-xs">
                        {formatDateShort(session.serviceDate)}
                      </TableCell>
                      <TableCell>
                        <p className="text-sm font-medium text-foreground">
                          {session.serviceTitle}
                        </p>
                        {session.venue ? (
                          <p className="text-xs text-muted-foreground">
                            {session.venue}
                          </p>
                        ) : null}
                      </TableCell>
                      <TableCell className="text-xs text-muted-foreground">
                        {session.serviceTypeName}
                      </TableCell>
                      <TableCell className="text-right text-sm font-medium text-emerald-700">
                        {session.presentCount}
                      </TableCell>
                      <TableCell className="text-right text-sm font-medium text-rose-700">
                        {session.absentCount}
                      </TableCell>
                      <TableCell className="text-right text-sm font-medium text-amber-700">
                        {session.excusedCount}
                      </TableCell>
                      <TableCell className="text-right text-sm">
                        {session.totalCount}
                      </TableCell>
                      <TableCell className="whitespace-nowrap text-xs text-muted-foreground">
                        {formatDateTime(session.verifiedAt)}
                      </TableCell>
                      <TableCell className="text-right">
                        <Button asChild size="sm" variant="outline">
                          <Link
                            href={`/attendance/register?session=${session.id}`}
                          >
                            Open
                          </Link>
                        </Button>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
