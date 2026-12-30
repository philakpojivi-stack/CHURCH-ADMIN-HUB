"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import {
  CalendarDays,
  CalendarPlus,
  Clock,
  MapPin,
  Pencil,
  Plus,
  Search,
} from "lucide-react";

import { ServiceSessionDialog } from "@/components/attendance/session-dialogs";
import { Badge } from "@/components/ui/badge";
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
import { NATIVE_SELECT_CLASSES } from "@/components/ui/field";
import {
  formatSessionTimeRange,
  isRegisterEditable,
  serviceSessionStatusLabel,
  sessionStatusTone,
} from "@/lib/attendance";
import type {
  AttendanceSessionSummary,
  ServiceTypeRow,
} from "@/lib/attendance-types";
import type { AttendanceSettings } from "@/lib/settings-types";
import { formatDateShort, formatDateTime } from "@/lib/format";
import { cn } from "@/lib/utils";

type SessionDialogState =
  | { mode: "create" }
  | { mode: "edit"; session: AttendanceSessionSummary }
  | null;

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
        <p className="mt-1 text-2xl font-semibold text-brand-charcoal">{value}</p>
        <p className="mt-1 text-xs text-muted-foreground">{hint}</p>
      </CardContent>
    </Card>
  );
}

export function SessionsView({
  sessions,
  serviceTypes,
  defaults,
  today,
  canCreateSession,
}: {
  sessions: AttendanceSessionSummary[];
  serviceTypes: ServiceTypeRow[];
  defaults: AttendanceSettings;
  today: string;
  canCreateSession: boolean;
}) {
  const [dialog, setDialog] = useState<SessionDialogState>(null);
  const [statusFilter, setStatusFilter] = useState("all");
  const [typeFilter, setTypeFilter] = useState("all");
  const [query, setQuery] = useState("");

  const completeCount = sessions.filter((s) => s.status === "complete").length;
  const pendingCount = sessions.filter(
    (s) => s.status === "draft" || s.status === "submitted",
  ).length;
  const cancelledCount = sessions.filter((s) => s.status === "cancelled").length;
  const verifiedEntries = sessions
    .filter((s) => s.status === "complete")
    .reduce((total, s) => total + s.presentCount, 0);

  const filtered = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return sessions.filter((session) => {
      if (statusFilter !== "all" && session.status !== statusFilter) return false;
      if (typeFilter !== "all" && session.serviceTypeId !== typeFilter) return false;
      if (
        needle &&
        !`${session.serviceTitle} ${session.serviceTypeName} ${session.serviceDate} ${session.venue ?? ""}`
          .toLowerCase()
          .includes(needle)
      ) {
        return false;
      }
      return true;
    });
  }, [sessions, statusFilter, typeFilter, query]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h2 className="text-base font-semibold text-brand-charcoal">
            Service sessions
          </h2>
          <p className="max-w-2xl text-sm text-muted-foreground">
            Create Sunday, Wednesday and approved special service sessions. Each
            session has one attendance register that moves from draft to
            submitted, then complete once verified.
          </p>
        </div>
        {canCreateSession ? (
          <Button
            size="sm"
            onClick={() => setDialog({ mode: "create" })}
            className="shrink-0"
          >
            <CalendarPlus className="size-4" />
            New session
          </Button>
        ) : (
          <p className="text-xs text-muted-foreground">
            Your role can view sessions but cannot create them.
          </p>
        )}
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard
          label="Verified registers"
          value={completeCount}
          hint="Complete and included in reports"
        />
        <StatCard
          label="Pending registers"
          value={pendingCount}
          hint="Draft or submitted — not yet verified"
        />
        <StatCard
          label="Verified present entries"
          value={verifiedEntries}
          hint="Present instances from complete registers only"
        />
        <StatCard
          label="Cancelled sessions"
          value={cancelledCount}
          hint="Retained for audit, excluded from reports"
        />
      </div>

      <Card className="shadow-sm">
        <CardContent className="grid gap-3 p-4 sm:grid-cols-[1fr_180px_200px]">
          <div className="relative">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Search by title, date or venue"
              className="pl-8"
              aria-label="Search sessions"
            />
          </div>
          <div className="space-y-1">
            <Label htmlFor="filter-status" className="sr-only">
              Register status
            </Label>
            <select
              id="filter-status"
              className={NATIVE_SELECT_CLASSES}
              value={statusFilter}
              onChange={(event) => setStatusFilter(event.target.value)}
            >
              <option value="all">All statuses</option>
              <option value="draft">Draft</option>
              <option value="submitted">Submitted for verification</option>
              <option value="complete">Complete (verified)</option>
              <option value="cancelled">Cancelled</option>
            </select>
          </div>
          <div className="space-y-1">
            <Label htmlFor="filter-type" className="sr-only">
              Service type
            </Label>
            <select
              id="filter-type"
              className={NATIVE_SELECT_CLASSES}
              value={typeFilter}
              onChange={(event) => setTypeFilter(event.target.value)}
            >
              <option value="all">All service types</option>
              {serviceTypes.map((type) => (
                <option key={type.id} value={type.id}>
                  {type.name}
                </option>
              ))}
            </select>
          </div>
        </CardContent>
      </Card>

      {filtered.length === 0 ? (
        <Card className="border-dashed shadow-sm">
          <CardHeader className="items-center text-center">
            <div className="mb-1 flex size-11 items-center justify-center rounded-xl bg-brand-lavender text-brand-purple">
              <CalendarDays className="size-5" />
            </div>
            <CardTitle className="text-base">
              {sessions.length === 0
                ? "No service sessions yet"
                : "No sessions match these filters"}
            </CardTitle>
            <CardDescription>
              {sessions.length === 0
                ? canCreateSession
                  ? "Create the first service session to open its attendance register."
                  : "A session created by an authorised administrator will appear here."
                : "Adjust or clear the filters to see more sessions."}
            </CardDescription>
          </CardHeader>
          {sessions.length === 0 && canCreateSession ? (
            <CardContent className="flex justify-center pb-6">
              <Button size="sm" onClick={() => setDialog({ mode: "create" })}>
                <Plus className="size-4" />
                New session
              </Button>
            </CardContent>
          ) : null}
        </Card>
      ) : (
        <div className="space-y-3">
          {filtered.map((session) => {
            const editable = isRegisterEditable(session.status);
            const provisional = !editable && session.status !== "complete";
            return (
              <Card key={session.id} className="shadow-sm">
                <CardContent className="flex flex-col gap-4 p-4 lg:flex-row lg:items-center lg:justify-between">
                  <div className="min-w-0 space-y-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge
                        variant="secondary"
                        className={cn(
                          "font-medium",
                          sessionStatusTone(session.status),
                        )}
                      >
                        {serviceSessionStatusLabel(session.status)}
                      </Badge>
                      <Badge
                        variant="secondary"
                        className="bg-brand-lavender/80 font-normal text-brand-purple"
                      >
                        {session.serviceTypeName}
                      </Badge>
                      {session.status === "complete" && session.verifiedAt ? (
                        <span className="text-xs text-muted-foreground">
                          Verified {formatDateTime(session.verifiedAt)}
                        </span>
                      ) : null}
                    </div>
                    <div>
                      <h3 className="text-sm font-semibold text-brand-charcoal">
                        {session.serviceTitle}
                      </h3>
                      <p className="mt-0.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
                        <span className="inline-flex items-center gap-1">
                          <CalendarDays className="size-3.5" />
                          {formatDateShort(session.serviceDate)}
                        </span>
                        {session.startTime || session.endTime ? (
                          <span className="inline-flex items-center gap-1">
                            <Clock className="size-3.5" />
                            {formatSessionTimeRange(
                              session.startTime,
                              session.endTime,
                            )}
                          </span>
                        ) : null}
                        {session.venue ? (
                          <span className="inline-flex items-center gap-1">
                            <MapPin className="size-3.5" />
                            {session.venue}
                          </span>
                        ) : null}
                      </p>
                    </div>
                    <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs">
                      <span className="font-medium text-emerald-700">
                        Present: {session.presentCount}
                      </span>
                      <span className="font-medium text-rose-700">
                        Absent: {session.absentCount}
                      </span>
                      <span className="font-medium text-amber-700">
                        Excused: {session.excusedCount}
                      </span>
                      <span className="text-muted-foreground">
                        Entries: {session.totalCount}
                      </span>
                      <span className="text-muted-foreground">
                        Batches: {session.batchCount}
                      </span>
                    </div>
                    {provisional ? (
                      <p className="text-xs text-amber-700">
                        Cancelled session — counts are retained for audit only and
                        excluded from attendance reports.
                      </p>
                    ) : session.status !== "complete" ? (
                      <p className="text-xs text-muted-foreground">
                        Provisional register — counts are unverified and excluded
                        from verified attendance reports.
                      </p>
                    ) : null}
                  </div>

                  <div className="flex shrink-0 flex-wrap items-center gap-2">
                    <Button asChild size="sm">
                      <Link href={`/attendance/register?session=${session.id}`}>
                        Open register
                      </Link>
                    </Button>
                    {canCreateSession && editable ? (
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={() => setDialog({ mode: "edit", session })}
                      >
                        <Pencil className="size-3.5" />
                        Edit
                      </Button>
                    ) : null}
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}

      {dialog ? (
        <ServiceSessionDialog
          key={dialog.mode === "edit" ? dialog.session.id : "create"}
          mode={dialog.mode}
          session={dialog.mode === "edit" ? dialog.session : undefined}
          serviceTypes={serviceTypes}
          defaults={defaults}
          today={today}
          onClose={() => setDialog(null)}
        />
      ) : null}
    </div>
  );
}
