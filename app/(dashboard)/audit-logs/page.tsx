import type { Metadata } from "next";
import Link from "next/link";
import { ChevronLeft, ChevronRight } from "lucide-react";

import { AuditExportButton } from "@/components/audit/audit-export-button";
import { PageHeader } from "@/components/layout/page-header";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { NATIVE_SELECT_CLASSES } from "@/components/ui/field";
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
import {
  AUDIT_FILTER_OPTIONS,
  AUDIT_PAGE_SIZE,
  auditActionLabel,
  auditModuleLabel,
  buildAuditHref,
  parseAuditSearchParams,
  type RawAuditSearchParams,
} from "@/lib/audit";
import { requirePermission } from "@/lib/auth/session";
import { formatDateTime, summarizeAuditPayload } from "@/lib/format";
import { cn } from "@/lib/utils";
import { createClient } from "@/lib/supabase/server";
import { auditActor, listAuditLogs } from "@/server/audit";

export const metadata: Metadata = {
  title: "Audit Logs",
};

function actionTone(action: string) {
  switch (action) {
    case "insert":
    case "login":
      return "border border-emerald-200 bg-emerald-50 text-emerald-700";
    case "delete":
    case "logout":
      return "border border-red-200 bg-red-50 text-red-700";
    case "update":
      return "border border-amber-200 bg-amber-50 text-amber-800";
    default:
      return "bg-muted text-muted-foreground";
  }
}

export default async function AuditLogsPage({
  searchParams,
}: {
  searchParams: Promise<RawAuditSearchParams>;
}) {
  await requirePermission("audit_logs.view");
  const params = await searchParams;
  const { filters, page: requestedPage, errors } = parseAuditSearchParams(params);
  const supabase = await createClient();

  let page = requestedPage;
  let result = await listAuditLogs(supabase, filters, {
    offset: (page - 1) * AUDIT_PAGE_SIZE,
    limit: AUDIT_PAGE_SIZE,
  });

  let total = result.count;
  let totalPages = Math.max(1, Math.ceil(total / AUDIT_PAGE_SIZE));

  // A page number past the end makes PostgREST return a 416 range error with no
  // count, so probe the first row for the true total, clamp the page and refetch.
  if (result.error) {
    const probe = await listAuditLogs(supabase, filters, { offset: 0, limit: 1 });
    if (!probe.error) {
      total = probe.count;
      totalPages = Math.max(1, Math.ceil(total / AUDIT_PAGE_SIZE));
      page = total === 0 ? 1 : Math.min(requestedPage, totalPages);
      result =
        total === 0
          ? probe
          : await listAuditLogs(supabase, filters, {
              offset: (page - 1) * AUDIT_PAGE_SIZE,
              limit: AUDIT_PAGE_SIZE,
            });
    }
  }

  if (result.error) {
    console.error("Failed to load audit logs:", result.error);
    total = 0;
    totalPages = 1;
    page = 1;
  }

  const rows = result.rows;
  const hasFilters = Boolean(
    filters.module || filters.action || filters.actor || filters.from || filters.to,
  );
  const rangeStart = total === 0 ? 0 : (page - 1) * AUDIT_PAGE_SIZE + 1;
  const rangeEnd = total === 0 ? 0 : Math.min(page * AUDIT_PAGE_SIZE, total);

  const moduleOptions = AUDIT_FILTER_OPTIONS.modules.some(
    (option) => option.value === filters.module,
  )
    ? AUDIT_FILTER_OPTIONS.modules
    : filters.module
      ? [
          ...AUDIT_FILTER_OPTIONS.modules,
          { value: filters.module, label: auditModuleLabel(filters.module) },
        ]
      : AUDIT_FILTER_OPTIONS.modules;

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <PageHeader
        title="Audit Logs"
        description="Append-only history of important administrative activity. Filter and page through every recorded event, or export the matching events as CSV. Entries cannot be edited or deleted by application users."
        actions={<AuditExportButton filters={filters} />}
      />

      <Card className="shadow-sm">
        <CardContent className="p-4">
          <form method="get" action="/audit-logs" className="space-y-3">
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
              <div className="space-y-1.5">
                <Label htmlFor="audit-module">Module</Label>
                <select
                  id="audit-module"
                  name="module"
                  defaultValue={filters.module ?? ""}
                  className={NATIVE_SELECT_CLASSES}
                >
                  <option value="">All modules</option>
                  {moduleOptions.map((option) => (
                    <option key={option.value} value={option.value}>
                      {option.label}
                    </option>
                  ))}
                </select>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="audit-action">Action</Label>
                <select
                  id="audit-action"
                  name="action"
                  defaultValue={filters.action ?? ""}
                  className={NATIVE_SELECT_CLASSES}
                >
                  <option value="">All actions</option>
                  {AUDIT_FILTER_OPTIONS.actions.map((option) => (
                    <option key={option.value} value={option.value}>
                      {option.label}
                    </option>
                  ))}
                </select>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="audit-actor">Actor</Label>
                <Input
                  id="audit-actor"
                  name="actor"
                  defaultValue={filters.actor ?? ""}
                  placeholder="Name or email"
                  maxLength={100}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="audit-from">From</Label>
                <Input
                  id="audit-from"
                  name="from"
                  type="date"
                  defaultValue={filters.from ?? ""}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="audit-to">To</Label>
                <Input
                  id="audit-to"
                  name="to"
                  type="date"
                  defaultValue={filters.to ?? ""}
                />
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <Button type="submit" size="sm">
                Apply filters
              </Button>
              {hasFilters || errors.length > 0 ? (
                <Button asChild size="sm" variant="outline">
                  <Link href="/audit-logs">Clear filters</Link>
                </Button>
              ) : null}
              {filters.from && filters.to && filters.from > filters.to ? (
                <span className="text-xs text-destructive">
                  The start date is after the end date, so no events can match.
                </span>
              ) : null}
              {errors.length > 0 ? (
                <span className="text-xs text-destructive">
                  Some filters were ignored: {errors.join(" ")}
                </span>
              ) : null}
            </div>
          </form>
        </CardContent>
      </Card>

      <Card className="overflow-hidden py-0 shadow-sm">
        <CardContent className="p-0">
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow className="bg-muted/50 hover:bg-muted/50">
                  <TableHead className="pl-4">When</TableHead>
                  <TableHead>Actor</TableHead>
                  <TableHead>Action</TableHead>
                  <TableHead>Module</TableHead>
                  <TableHead>Record</TableHead>
                  <TableHead className="pr-4">Details</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {rows.length === 0 ? (
                  <TableRow>
                    <TableCell
                      colSpan={6}
                      className="py-10 text-center text-sm text-muted-foreground"
                    >
                      {result.error
                        ? "Audit logs could not be loaded."
                        : hasFilters
                          ? "No audit events match the current filters."
                          : "No audit events have been recorded yet."}
                    </TableCell>
                  </TableRow>
                ) : (
                  rows.map((row) => {
                    const actor = auditActor(row);
                    const details =
                      row.previous_values && row.new_values
                        ? `${summarizeAuditPayload(row.previous_values)} → ${summarizeAuditPayload(row.new_values)}`
                        : row.new_values
                          ? summarizeAuditPayload(row.new_values)
                          : row.previous_values
                            ? summarizeAuditPayload(row.previous_values)
                            : "—";

                    return (
                      <TableRow key={row.id} className="align-top">
                        <TableCell className="whitespace-nowrap pl-4 text-xs text-muted-foreground">
                          {formatDateTime(row.created_at)}
                        </TableCell>
                        <TableCell>
                          <p className="text-sm font-medium text-foreground">
                            {actor.fullName}
                          </p>
                          {actor.email ? (
                            <p className="text-xs text-muted-foreground">{actor.email}</p>
                          ) : null}
                        </TableCell>
                        <TableCell>
                          <Badge
                            variant="secondary"
                            className={cn("font-medium", actionTone(row.action))}
                          >
                            {auditActionLabel(row.action)}
                          </Badge>
                        </TableCell>
                        <TableCell className="text-sm text-foreground">
                          {auditModuleLabel(row.module)}
                        </TableCell>
                        <TableCell className="text-xs text-muted-foreground">
                          <span className="block font-medium text-foreground">
                            {row.record_type ?? "—"}
                          </span>
                          {row.record_id ? (
                            <span
                              className="font-mono text-[10px]"
                              title={row.record_id}
                            >
                              {row.record_id.slice(0, 8)}…
                            </span>
                          ) : null}
                        </TableCell>
                        <TableCell className="max-w-md pr-4 text-xs leading-relaxed text-muted-foreground">
                          <span className="line-clamp-3 break-words">{details}</span>
                        </TableCell>
                      </TableRow>
                    );
                  })
                )}
              </TableBody>
            </Table>
          </div>
        </CardContent>
      </Card>

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <p className="text-xs text-muted-foreground">
          {total === 0 ? (
            "No matching events."
          ) : (
            <>
              Showing{" "}
              <span className="font-medium text-foreground">
                {rangeStart}–{rangeEnd}
              </span>{" "}
              of <span className="font-medium text-foreground">{total}</span>{" "}
              {total === 1 ? "event" : "events"}
              {totalPages > 1 ? ` · Page ${page} of ${totalPages}` : ""}.
            </>
          )}
        </p>
        {totalPages > 1 ? (
          <div className="flex items-center gap-2">
            {page <= 1 ? (
              <Button size="sm" variant="outline" disabled>
                <ChevronLeft className="size-3.5" />
                Previous
              </Button>
            ) : (
              <Button asChild size="sm" variant="outline">
                <Link href={buildAuditHref(filters, page - 1)}>
                  <ChevronLeft className="size-3.5" />
                  Previous
                </Link>
              </Button>
            )}
            {page >= totalPages ? (
              <Button size="sm" variant="outline" disabled>
                Next
                <ChevronRight className="size-3.5" />
              </Button>
            ) : (
              <Button asChild size="sm" variant="outline">
                <Link href={buildAuditHref(filters, page + 1)}>
                  Next
                  <ChevronRight className="size-3.5" />
                </Link>
              </Button>
            )}
          </div>
        ) : null}
      </div>

      <p className="text-xs text-muted-foreground">
        Dates and times are shown in the church time zone (Africa/Lagos). CSV
        exports include up to 5,000 matching events for the selected filters.
      </p>
    </div>
  );
}
