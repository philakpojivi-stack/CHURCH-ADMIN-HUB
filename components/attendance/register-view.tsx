"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Ban,
  CalendarDays,
  CheckCircle2,
  Clock,
  Download,
  FileUp,
  Info,
  Loader2,
  Lock,
  MapPin,
  Pencil,
  Plus,
  RotateCcw,
  Send,
  Trash2,
  UserPlus,
  Users,
} from "lucide-react";
import { toast } from "sonner";

import {
  GoalsGrowthCard,
  HeadcountCaptureCard,
} from "@/components/attendance/headcount-growth";
import {
  AddAttendeeDialog,
  BatchEntryDialog,
  ImportCsvDialog,
  NewVisitorDialog,
} from "@/components/attendance/register-dialogs";
import { ServiceSessionDialog } from "@/components/attendance/session-dialogs";
import { NATIVE_SELECT_CLASSES } from "@/components/ui/field";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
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
  ATTENDANCE_STATUS_OPTIONS,
  attendanceStatusLabel,
  availableSessionActions,
  entryMethodLabel,
  entryStatusTone,
  formatSessionTimeRange,
  isRegisterEditable,
  serviceSessionStatusLabel,
  sessionStatusTone,
} from "@/lib/attendance";
import type {
  AttendanceBatchRow,
  AttendanceEntryStatus,
  AttendanceGoal,
  AttendancePersonOption,
  AttendanceRecordRow,
  AttendanceSessionSummary,
  ServiceTypeRow,
  SessionWorkflowAction,
} from "@/lib/attendance-types";
import { downloadCsvFile } from "@/lib/download";
import { formatDateShort, formatDateTime } from "@/lib/format";
import { cn } from "@/lib/utils";
import {
  changeSessionStatusAction,
  exportRegisterCsvAction,
  removeAttendanceRecordAction,
  updateAttendanceRecordAction,
} from "@/server/actions/attendance";

export type RegisterPermissions = {
  canRecord: boolean;
  canEdit: boolean;
  canCreateSession: boolean;
  canVerify: boolean;
  canExport: boolean;
  canViewPeople: boolean;
  canCreatePerson: boolean;
  canManageGoals: boolean;
};

const WORKFLOW_META: Record<
  SessionWorkflowAction,
  {
    label: string;
    confirm: string | null;
    icon: typeof Send;
    variant: "default" | "outline" | "destructive";
  }
> = {
  submit: {
    label: "Submit for verification",
    confirm: null,
    icon: Send,
    variant: "default",
  },
  verify: {
    label: "Verify & complete",
    confirm:
      "Verify and complete this register? Once complete it is locked, included in verified attendance reports, and batches are marked verified.",
    icon: CheckCircle2,
    variant: "default",
  },
  return: {
    label: "Return to draft",
    confirm: "Return this register to draft so it can be corrected?",
    icon: RotateCcw,
    variant: "outline",
  },
  reopen: {
    label: "Reopen for correction",
    confirm:
      "Reopen this verified register? It returns to submitted, is excluded from verified reports until verified again, and its batches become pending.",
    icon: RotateCcw,
    variant: "outline",
  },
  cancel: {
    label: "Cancel session",
    confirm:
      "Cancel this service session? The register becomes locked and is excluded from attendance reports.",
    icon: Ban,
    variant: "outline",
  },
};

export function RegisterView({
  sessions,
  selectedSession,
  records,
  batches,
  people,
  goals,
  permissions,
  serviceTypes,
  today,
  invalidSession,
}: {
  sessions: AttendanceSessionSummary[];
  selectedSession: AttendanceSessionSummary | null;
  records: AttendanceRecordRow[];
  batches: AttendanceBatchRow[];
  people: AttendancePersonOption[];
  goals: AttendanceGoal[];
  permissions: RegisterPermissions;
  serviceTypes: ServiceTypeRow[];
  today: string;
  invalidSession: boolean;
}) {
  const router = useRouter();
  const [addOpen, setAddOpen] = useState(false);
  const [visitorOpen, setVisitorOpen] = useState(false);
  const [batchOpen, setBatchOpen] = useState(false);
  const [importOpen, setImportOpen] = useState(false);
  const [editSessionOpen, setEditSessionOpen] = useState(false);
  const [workflowBusy, setWorkflowBusy] = useState<SessionWorkflowAction | null>(
    null,
  );
  const [recordBusyId, setRecordBusyId] = useState<string | null>(null);
  const [exporting, setExporting] = useState(false);

  const existingPersonIds = useMemo(
    () => new Set(records.map((record) => record.personId)),
    [records],
  );
  const availablePeople = useMemo(
    () => people.filter((person) => !existingPersonIds.has(person.id)),
    [people, existingPersonIds],
  );
  const batchNames = useMemo(() => {
    const map = new Map<string, string>();
    for (const batch of batches) map.set(batch.id, batch.batchName);
    return map;
  }, [batches]);

  function selectSession(sessionId: string) {
    if (!sessionId) return;
    router.push(`/attendance/register?session=${sessionId}`);
  }

  async function runWorkflow(action: SessionWorkflowAction) {
    if (!selectedSession) return;
    const meta = WORKFLOW_META[action];
    if (meta.confirm && !window.confirm(meta.confirm)) return;
    setWorkflowBusy(action);
    try {
      const result = await changeSessionStatusAction({
        sessionId: selectedSession.id,
        action,
      });
      if (!result.ok) {
        toast.error(result.message);
        return;
      }
      toast.success(result.message ?? "Register status updated.");
      router.refresh();
    } finally {
      setWorkflowBusy(null);
    }
  }

  async function updateRecordStatus(
    record: AttendanceRecordRow,
    nextStatus: AttendanceEntryStatus,
  ) {
    setRecordBusyId(record.id);
    try {
      const result = await updateAttendanceRecordAction({
        recordId: record.id,
        attendanceStatus: nextStatus,
      });
      if (!result.ok) {
        toast.error(result.message);
        router.refresh();
        return;
      }
      toast.success(result.message ?? "Attendance entry updated.");
      router.refresh();
    } finally {
      setRecordBusyId(null);
    }
  }

  async function removeRecord(record: AttendanceRecordRow) {
    if (
      !window.confirm(
        `Remove ${record.personName} from this attendance register? This deletes the attendance entry only, not the person record.`,
      )
    ) {
      return;
    }
    setRecordBusyId(record.id);
    try {
      const result = await removeAttendanceRecordAction({ recordId: record.id });
      if (!result.ok) {
        toast.error(result.message);
        return;
      }
      toast.success(result.message ?? "Attendance entry removed.");
      router.refresh();
    } finally {
      setRecordBusyId(null);
    }
  }

  async function exportRegister() {
    if (!selectedSession) return;
    setExporting(true);
    try {
      const result = await exportRegisterCsvAction({
        sessionId: selectedSession.id,
      });
      if (!result.ok) {
        toast.error(result.message);
        return;
      }
      downloadCsvFile(result.fileName, result.csv);
      toast.success("Register exported as CSV.");
    } finally {
      setExporting(false);
    }
  }

  if (!selectedSession) {
    return (
      <div className="space-y-4">
        <Card className="shadow-sm">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <CalendarDays className="size-4 text-brand-purple" />
              Select a service session
            </CardTitle>
            <CardDescription>
              Choose a session to open its attendance register.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            {invalidSession ? (
              <p
                role="alert"
                className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900"
              >
                The requested session could not be found. It may have been removed
                or you may not have access to it.
              </p>
            ) : null}
            {sessions.length > 0 ? (
              <div className="max-w-md space-y-1.5">
                <Label htmlFor="register-session-select">Service session</Label>
                <select
                  id="register-session-select"
                  className={NATIVE_SELECT_CLASSES}
                  value=""
                  onChange={(event) => selectSession(event.target.value)}
                >
                  <option value="">Select a session</option>
                  {sessions.map((session) => (
                    <option key={session.id} value={session.id}>
                      {session.serviceDate} · {session.serviceTypeName} ·{" "}
                      {session.serviceTitle} ({serviceSessionStatusLabel(session.status)})
                    </option>
                  ))}
                </select>
              </div>
            ) : (
              <div className="space-y-2">
                <p className="rounded-lg border border-dashed border-border p-4 text-center text-sm text-muted-foreground">
                  No service sessions have been created yet. Create a session first
                  to open a register.
                </p>
                <Button asChild size="sm">
                  <Link href="/attendance/sessions">
                    <Plus className="size-4" />
                    Go to sessions
                  </Link>
                </Button>
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    );
  }

  const editable = isRegisterEditable(selectedSession.status);
  const actions = availableSessionActions(selectedSession.status, {
    canRecord: permissions.canRecord,
    canVerify: permissions.canVerify,
    canCreateSession: permissions.canCreateSession,
  });
  const isComplete = selectedSession.status === "complete";
  const isCancelled = selectedSession.status === "cancelled";
  const canEditRecords = permissions.canEdit && editable;

  return (
    <div className="space-y-6">
      <Card className="shadow-sm">
        <CardContent className="flex flex-col gap-3 p-3 sm:flex-row sm:items-center">
          <Label htmlFor="register-session-switch" className="shrink-0 text-xs">
            Service session
          </Label>
          <select
            id="register-session-switch"
            className={NATIVE_SELECT_CLASSES}
            value={selectedSession.id}
            onChange={(event) => selectSession(event.target.value)}
          >
            {sessions.map((session) => (
              <option key={session.id} value={session.id}>
                {session.serviceDate} · {session.serviceTypeName} ·{" "}
                {session.serviceTitle} ({serviceSessionStatusLabel(session.status)})
              </option>
            ))}
          </select>
          <Button asChild size="sm" variant="outline" className="shrink-0">
            <Link href="/attendance/sessions">All sessions</Link>
          </Button>
        </CardContent>
      </Card>

      <Card className="shadow-sm">
        <CardContent className="space-y-4 p-5">
          <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
            <div className="space-y-2">
              <div className="flex flex-wrap items-center gap-2">
                <Badge
                  variant="secondary"
                  className={cn(
                    "font-medium",
                    sessionStatusTone(selectedSession.status),
                  )}
                >
                  {serviceSessionStatusLabel(selectedSession.status)}
                </Badge>
                <Badge
                  variant="secondary"
                  className="bg-brand-lavender/80 font-normal text-brand-purple"
                >
                  {selectedSession.serviceTypeName}
                </Badge>
                {isComplete && selectedSession.verifiedAt ? (
                  <span className="text-xs text-muted-foreground">
                    Verified {formatDateTime(selectedSession.verifiedAt)}
                  </span>
                ) : null}
              </div>
              <h2 className="text-lg font-semibold text-brand-charcoal">
                {selectedSession.serviceTitle}
              </h2>
              <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
                <span className="inline-flex items-center gap-1">
                  <CalendarDays className="size-3.5" />
                  {formatDateShort(selectedSession.serviceDate)}
                </span>
                {selectedSession.startTime || selectedSession.endTime ? (
                  <span className="inline-flex items-center gap-1">
                    <Clock className="size-3.5" />
                    {formatSessionTimeRange(
                      selectedSession.startTime,
                      selectedSession.endTime,
                    )}
                  </span>
                ) : null}
                {selectedSession.venue ? (
                  <span className="inline-flex items-center gap-1">
                    <MapPin className="size-3.5" />
                    {selectedSession.venue}
                  </span>
                ) : null}
              </p>
              {selectedSession.notes ? (
                <p className="max-w-2xl whitespace-pre-line text-xs leading-relaxed text-muted-foreground">
                  {selectedSession.notes}
                </p>
              ) : null}
            </div>

            <div className="flex flex-wrap items-center gap-2 lg:justify-end">
              {permissions.canExport ? (
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={exportRegister}
                  disabled={exporting}
                >
                  {exporting ? (
                    <Loader2 className="size-3.5 animate-spin" />
                  ) : (
                    <Download className="size-3.5" />
                  )}
                  Export CSV
                </Button>
              ) : null}
              {permissions.canCreateSession && editable ? (
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => setEditSessionOpen(true)}
                >
                  <Pencil className="size-3.5" />
                  Edit session
                </Button>
              ) : null}
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {[
              {
                label: "Present",
                value: selectedSession.presentCount,
                className: "text-emerald-700",
              },
              {
                label: "Absent",
                value: selectedSession.absentCount,
                className: "text-rose-700",
              },
              {
                label: "Excused",
                value: selectedSession.excusedCount,
                className: "text-amber-700",
              },
              {
                label: "Total entries",
                value: selectedSession.totalCount,
                className: "text-brand-charcoal",
              },
            ].map((stat) => (
              <div
                key={stat.label}
                className="rounded-lg border border-border/70 bg-white p-3"
              >
                <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
                  {stat.label}
                </p>
                <p className={cn("mt-0.5 text-xl font-semibold", stat.className)}>
                  {stat.value}
                </p>
              </div>
            ))}
          </div>

          {isComplete ? (
            <p className="flex items-start gap-2 rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-xs text-emerald-800">
              <CheckCircle2 className="mt-0.5 size-4 shrink-0" />
              <span>
                This register is verified and complete. Counts are final and
                included in verified attendance reports. Reopening requires the
                <code className="mx-1 rounded bg-white/70 px-1 font-mono">
                  attendance.verify
                </code>
                permission.
              </span>
            </p>
          ) : isCancelled ? (
            <p className="flex items-start gap-2 rounded-lg border border-rose-200 bg-rose-50 p-3 text-xs text-rose-800">
              <Lock className="mt-0.5 size-4 shrink-0" />
              <span>
                This session is cancelled and its register is locked. Entries are
                retained for audit only and excluded from attendance reports.
              </span>
            </p>
          ) : (
            <p className="flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
              <Info className="mt-0.5 size-4 shrink-0" />
              <span>
                This register is {selectedSession.status === "submitted" ? "submitted for verification" : "a draft"}
                . Counts are provisional, excluded from verified attendance
                reports, and absence is never inferred from missing records.
              </span>
            </p>
          )}

          <div className="flex flex-wrap items-center gap-2">
            {actions.map((action) => {
              const meta = WORKFLOW_META[action];
              const Icon = meta.icon;
              const submitBlocked =
                action === "submit" &&
                records.length === 0 &&
                !selectedSession.headcountRecorded;
              return (
                <Button
                  key={action}
                  type="button"
                  size="sm"
                  variant={meta.variant}
                  className={
                    action === "cancel"
                      ? "border-rose-200 text-rose-700 hover:bg-rose-50"
                      : undefined
                  }
                  onClick={() => runWorkflow(action)}
                  disabled={
                    workflowBusy !== null ||
                    submitBlocked ||
                    (workflowBusy !== null && workflowBusy !== action)
                  }
                  title={
                    submitBlocked
                      ? "Record at least one attendance entry or the session headcount before submitting."
                      : undefined
                  }
                >
                  {workflowBusy === action ? (
                    <Loader2 className="size-3.5 animate-spin" />
                  ) : (
                    <Icon className="size-3.5" />
                  )}
                  {meta.label}
                </Button>
              );
            })}
            {actions.length === 0 ? (
              <span className="text-xs text-muted-foreground">
                No register status actions are available to your role.
              </span>
            ) : null}
            {actions.includes("submit") &&
            records.length === 0 &&
            !selectedSession.headcountRecorded ? (
              <span className="text-xs text-muted-foreground">
                Record at least one entry or the session headcount before
                submitting.
              </span>
            ) : null}
          </div>

          {editable && permissions.canRecord ? (
            <div className="flex flex-wrap items-center gap-2 border-t border-border/70 pt-4">
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => setAddOpen(true)}
              >
                <UserPlus className="size-3.5" />
                Add attendee
              </Button>
              {permissions.canCreatePerson ? (
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => setVisitorOpen(true)}
                >
                  <UserPlus className="size-3.5" />
                  Add new visitor
                </Button>
              ) : null}
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => setBatchOpen(true)}
              >
                <Users className="size-3.5" />
                Batch entry
              </Button>
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => setImportOpen(true)}
              >
                <FileUp className="size-3.5" />
                Import CSV
              </Button>
              {!permissions.canViewPeople ? (
                <span className="text-xs text-muted-foreground">
                  Your role cannot browse the people register; add new visitors or
                  ask an administrator with people access to add existing people.
                </span>
              ) : null}
            </div>
          ) : editable ? (
            <p className="border-t border-border/70 pt-4 text-xs text-muted-foreground">
              Your role can view this register but cannot record or import
              attendance.
            </p>
          ) : null}
        </CardContent>
      </Card>

      <div className="grid gap-6 lg:grid-cols-[minmax(0,360px)_minmax(0,1fr)]">
        <HeadcountCaptureCard
          key={`headcount-${selectedSession.id}-${selectedSession.maleCount ?? ""}-${selectedSession.femaleCount ?? ""}-${selectedSession.teensCount ?? ""}-${selectedSession.childrenCount ?? ""}-${selectedSession.firstTimersCount ?? ""}`}
          session={selectedSession}
          editable={editable}
          canRecord={permissions.canRecord}
        />
        <GoalsGrowthCard
          key={`growth-${selectedSession.id}`}
          session={selectedSession}
          sessions={sessions}
          goals={goals}
          canManageGoals={permissions.canManageGoals}
        />
      </div>

      <div className="grid gap-6 lg:grid-cols-[1fr_320px]">
        <Card className="shadow-sm">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <Users className="size-4 text-brand-purple" />
              Attendance entries
            </CardTitle>
            <CardDescription>
              One entry per person per session. Missing entries are not treated as
              absence.
            </CardDescription>
          </CardHeader>
          <CardContent>
            {records.length === 0 ? (
              <p className="rounded-lg border border-dashed border-border p-6 text-center text-sm text-muted-foreground">
                No attendance entries recorded yet. Missing attendance records do
                not imply absence.
              </p>
            ) : (
              <div className="overflow-x-auto">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Person</TableHead>
                      <TableHead>Status</TableHead>
                      <TableHead>Method</TableHead>
                      <TableHead>Recorded</TableHead>
                      <TableHead className="text-right">Action</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {records.map((record) => (
                      <TableRow key={record.id}>
                        <TableCell>
                          <div className="space-y-0.5">
                            {permissions.canViewPeople &&
                            record.personName !== "Restricted person record" ? (
                              <Link
                                href={`/people/${record.personId}`}
                                target="_blank"
                                rel="noreferrer"
                                className="text-sm font-medium text-brand-purple hover:underline"
                              >
                                {record.personName}
                              </Link>
                            ) : (
                              <span className="text-sm font-medium text-foreground">
                                {record.personName}
                              </span>
                            )}
                            {record.personPhone ? (
                              <p className="text-xs text-muted-foreground">
                                {record.personPhone}
                              </p>
                            ) : null}
                            {record.notes ? (
                              <p className="max-w-xs text-xs text-muted-foreground">
                                {record.notes}
                              </p>
                            ) : null}
                            {record.batchId ? (
                              <p className="text-[11px] text-muted-foreground">
                                Batch: {batchNames.get(record.batchId) ?? "—"}
                              </p>
                            ) : null}
                          </div>
                        </TableCell>
                        <TableCell>
                          {canEditRecords ? (
                            <select
                              aria-label={`Attendance status for ${record.personName}`}
                              className="h-8 w-32 rounded-lg border border-input bg-transparent px-2 text-xs outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 disabled:opacity-60"
                              value={record.attendanceStatus}
                              disabled={recordBusyId === record.id}
                              onChange={(event) =>
                                updateRecordStatus(
                                  record,
                                  event.target.value as AttendanceEntryStatus,
                                )
                              }
                            >
                              {ATTENDANCE_STATUS_OPTIONS.map((option) => (
                                <option key={option.value} value={option.value}>
                                  {option.label}
                                </option>
                              ))}
                            </select>
                          ) : (
                            <Badge
                              variant="secondary"
                              className={cn(
                                "font-medium",
                                entryStatusTone(record.attendanceStatus),
                              )}
                            >
                              {attendanceStatusLabel(record.attendanceStatus)}
                            </Badge>
                          )}
                        </TableCell>
                        <TableCell className="text-xs text-muted-foreground">
                          {entryMethodLabel(record.entryMethod)}
                        </TableCell>
                        <TableCell className="text-xs text-muted-foreground">
                          {formatDateTime(record.createdAt)}
                        </TableCell>
                        <TableCell className="text-right">
                          {canEditRecords ? (
                            <Button
                              type="button"
                              size="icon-sm"
                              variant="ghost"
                              aria-label={`Remove ${record.personName} from register`}
                              disabled={recordBusyId === record.id}
                              onClick={() => removeRecord(record)}
                              className="text-muted-foreground hover:text-destructive"
                            >
                              {recordBusyId === record.id ? (
                                <Loader2 className="size-3.5 animate-spin" />
                              ) : (
                                <Trash2 className="size-3.5" />
                              )}
                            </Button>
                          ) : (
                            <span className="text-xs text-muted-foreground">—</span>
                          )}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            )}
            {!canEditRecords && editable ? (
              <p className="mt-3 text-xs text-muted-foreground">
                Your role can record entries but cannot edit or remove existing
                entries (requires{" "}
                <code className="rounded bg-muted px-1 font-mono">
                  attendance.edit
                </code>
                ).
              </p>
            ) : null}
          </CardContent>
        </Card>

        <div className="space-y-6">
          <Card className="shadow-sm">
            <CardHeader>
              <CardTitle className="text-base">Batches</CardTitle>
              <CardDescription>
                Batch entry and CSV import groups for this session.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-2">
              {batches.length === 0 ? (
                <p className="rounded-lg border border-dashed border-border p-3 text-center text-xs text-muted-foreground">
                  No batches have been recorded for this session.
                </p>
              ) : (
                <ul className="space-y-2">
                  {batches.map((batch) => (
                    <li
                      key={batch.id}
                      className="rounded-lg border border-border/80 bg-white p-3"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <p className="text-sm font-medium text-foreground">
                          {batch.batchName}
                        </p>
                        <Badge
                          variant="secondary"
                          className={
                            batch.verificationStatus === "verified"
                              ? "border border-emerald-200 bg-emerald-50 font-medium text-emerald-700"
                              : "border border-amber-200 bg-amber-50 font-medium text-amber-800"
                          }
                        >
                          {batch.verificationStatus === "verified"
                            ? "Verified"
                            : "Pending"}
                        </Badge>
                      </div>
                      <p className="mt-1 text-xs text-muted-foreground">
                        {formatDateTime(batch.submittedAt)} · {batch.recordCount}{" "}
                        {batch.recordCount === 1 ? "entry" : "entries"}
                      </p>
                    </li>
                  ))}
                </ul>
              )}
            </CardContent>
          </Card>

          <Card className="shadow-sm">
            <CardHeader>
              <CardTitle className="text-base">Attendance rules</CardTitle>
            </CardHeader>
            <CardContent>
              <ul className="space-y-2 text-xs leading-relaxed text-muted-foreground">
                <li>• A person can appear only once per service session.</li>
                <li>
                  • A missing attendance record never implies absence.
                </li>
                <li>
                  • Absence and excused figures are reported only from complete,
                  verified registers.
                </li>
                <li>
                  • Attendance entries count attendance instances; unique attendees
                  count distinct people.
                </li>
                <li>
                  • Recording attendance never changes membership status.
                </li>
                <li>
                  • Complete and cancelled registers are locked. Reopening a
                  verified register requires{" "}
                  <code className="rounded bg-muted px-1 font-mono">
                    attendance.verify
                  </code>
                  .
                </li>
              </ul>
            </CardContent>
          </Card>
        </div>
      </div>

      {addOpen ? (
        <AddAttendeeDialog
          sessionId={selectedSession.id}
          availablePeople={availablePeople}
          onClose={() => setAddOpen(false)}
        />
      ) : null}
      {visitorOpen ? (
        <NewVisitorDialog
          sessionId={selectedSession.id}
          canViewPeople={permissions.canViewPeople}
          onClose={() => setVisitorOpen(false)}
        />
      ) : null}
      {batchOpen ? (
        <BatchEntryDialog
          sessionId={selectedSession.id}
          availablePeople={availablePeople}
          defaultBatchName={`Batch entry – ${selectedSession.serviceTypeName} – ${selectedSession.serviceDate}`.slice(0, 160)}
          onClose={() => setBatchOpen(false)}
        />
      ) : null}
      {importOpen ? (
        <ImportCsvDialog
          sessionId={selectedSession.id}
          sessionLabel={`${formatDateShort(selectedSession.serviceDate)} · ${selectedSession.serviceTitle}`}
          people={people}
          existingPersonIds={existingPersonIds}
          onClose={() => setImportOpen(false)}
        />
      ) : null}
      {editSessionOpen ? (
        <ServiceSessionDialog
          mode="edit"
          session={selectedSession}
          serviceTypes={serviceTypes}
          today={today}
          onClose={() => setEditSessionOpen(false)}
        />
      ) : null}
    </div>
  );
}
