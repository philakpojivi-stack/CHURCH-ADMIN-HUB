"use client";

import { useState, useTransition, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import {
  CalendarClock,
  ClipboardList,
  Clock,
  FileText,
  Loader2,
  Mail,
  Pencil,
  Plus,
  Trash2,
  Users,
} from "lucide-react";
import { toast } from "sonner";

import {
  CorrespondenceFormDialog,
  MeetingFormDialog,
  RecordFormDialog,
} from "@/components/administration/administration-dialogs";
import { PageHeader } from "@/components/layout/page-header";
import { FieldError, NATIVE_SELECT_CLASSES } from "@/components/ui/field";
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
  MEETING_ATTENDANCE_OPTIONS,
  MEETING_STATUS_OPTIONS,
  CORRESPONDENCE_STATUS_OPTIONS,
  CORRESPONDENCE_TYPE_OPTIONS,
  isCorrespondenceOverdue,
  optionLabel,
} from "@/lib/administration";
import type {
  AdministrativeRecordRow,
  CorrespondenceRow,
  MeetingRow,
  PersonOption,
} from "@/lib/administration-types";
import { formatDateShort, formatDateTime } from "@/lib/format";
import { cn } from "@/lib/utils";
import {
  addMeetingAttendeeAction,
  removeMeetingAttendeeAction,
  updateMeetingAttendeeAction,
} from "@/server/actions/administration";

type TabKey = "overview" | "records" | "meetings" | "correspondence";

const TABS: { key: TabKey; label: string }[] = [
  { key: "overview", label: "Overview" },
  { key: "records", label: "Administrative records" },
  { key: "meetings", label: "Meetings & minutes" },
  { key: "correspondence", label: "Correspondence" },
];

const RECORD_CATEGORY_TONES = [
  "border border-violet-200 bg-violet-50 text-violet-700",
  "border border-sky-200 bg-sky-50 text-sky-700",
  "border border-amber-200 bg-amber-50 text-amber-800",
  "border border-emerald-200 bg-emerald-50 text-emerald-700",
  "border border-rose-200 bg-rose-50 text-rose-700",
];

function categoryTone(category: string): string {
  let hash = 0;
  for (let i = 0; i < category.length; i += 1) {
    hash = (hash * 31 + category.charCodeAt(i)) >>> 0;
  }
  return RECORD_CATEGORY_TONES[hash % RECORD_CATEGORY_TONES.length];
}

function meetingStatusTone(status: string): string {
  switch (status) {
    case "held":
      return "border border-emerald-200 bg-emerald-50 text-emerald-700";
    case "cancelled":
      return "border border-rose-200 bg-rose-50 text-rose-700";
    default:
      return "border border-brand-purple/20 bg-brand-lavender text-brand-purple";
  }
}

function attendanceTone(status: string): string {
  switch (status) {
    case "present":
      return "border border-emerald-200 bg-emerald-50 text-emerald-700";
    case "absent":
      return "border border-rose-200 bg-rose-50 text-rose-700";
    case "excused":
      return "border border-amber-200 bg-amber-50 text-amber-800";
    default:
      return "border border-slate-200 bg-slate-50 text-slate-600";
  }
}

function correspondenceStatusTone(status: string): string {
  switch (status) {
    case "open":
      return "border border-sky-200 bg-sky-50 text-sky-700";
    case "in_progress":
      return "border border-amber-200 bg-amber-50 text-amber-800";
    case "responded":
      return "border border-emerald-200 bg-emerald-50 text-emerald-700";
    default:
      return "border border-slate-200 bg-slate-50 text-slate-600";
  }
}

// ---------------------------------------------------------------------------
// Attendee management within a meeting card
// ---------------------------------------------------------------------------

function AttendeeRow({
  attendee,
  canManage,
  onChanged,
}: {
  attendee: MeetingRow["attendees"][number];
  canManage: boolean;
  onChanged: () => void;
}) {
  const [isPending, startTransition] = useTransition();
  const [confirming, setConfirming] = useState(false);

  function changeStatus(nextStatus: string) {
    startTransition(async () => {
      const result = await updateMeetingAttendeeAction({
        attendeeId: attendee.id,
        attendanceStatus: nextStatus,
      });
      if (result.ok) {
        toast.success(result.message ?? "Attendance updated.");
        onChanged();
        return;
      }
      toast.error(result.message);
    });
  }

  function remove() {
    startTransition(async () => {
      const result = await removeMeetingAttendeeAction({ attendeeId: attendee.id });
      if (result.ok) {
        toast.success(result.message ?? "Attendee removed.");
        onChanged();
        return;
      }
      toast.error(result.message);
      setConfirming(false);
    });
  }

  return (
    <li className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border/70 bg-white px-3 py-2">
      <div className="flex min-w-0 items-center gap-2">
        <Badge
          variant="secondary"
          className={cn("shrink-0 font-medium", attendanceTone(attendee.attendanceStatus))}
        >
          {optionLabel(MEETING_ATTENDANCE_OPTIONS, attendee.attendanceStatus)}
        </Badge>
        <span className="truncate text-sm text-foreground">{attendee.personName}</span>
      </div>
      {canManage ? (
        <div className="flex items-center gap-1.5">
          <select
            aria-label={`Attendance status for ${attendee.personName}`}
            className="h-8 rounded-lg border border-input bg-transparent px-2 text-xs outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 disabled:opacity-60"
            value={attendee.attendanceStatus}
            disabled={isPending}
            onChange={(event) => changeStatus(event.target.value)}
          >
            {MEETING_ATTENDANCE_OPTIONS.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
          {confirming ? (
            <>
              <Button
                type="button"
                size="sm"
                variant="destructive"
                className="h-8"
                disabled={isPending}
                onClick={remove}
              >
                Remove
              </Button>
              <Button
                type="button"
                size="sm"
                variant="outline"
                className="h-8"
                disabled={isPending}
                onClick={() => setConfirming(false)}
              >
                Cancel
              </Button>
            </>
          ) : (
            <Button
              type="button"
              size="sm"
              variant="ghost"
              className="h-8 px-2 text-muted-foreground hover:text-destructive"
              onClick={() => setConfirming(true)}
              aria-label={`Remove ${attendee.personName} from this meeting`}
            >
              <Trash2 className="size-3.5" />
            </Button>
          )}
        </div>
      ) : null}
    </li>
  );
}

function AddAttendeeForm({
  meetingId,
  personOptions,
  existingPersonIds,
  onDone,
}: {
  meetingId: string;
  personOptions: PersonOption[];
  existingPersonIds: Set<string>;
  onDone: () => void;
}) {
  const available = personOptions.filter((person) => !existingPersonIds.has(person.id));
  const [personId, setPersonId] = useState("");
  const [attendanceStatus, setAttendanceStatus] = useState("invited");
  const [error, setError] = useState<string | undefined>();
  const [isPending, startTransition] = useTransition();

  function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!personId) {
      setError("Select a person.");
      return;
    }
    startTransition(async () => {
      const result = await addMeetingAttendeeAction({
        meetingId,
        personId,
        attendanceStatus,
      });
      if (result.ok) {
        toast.success(result.message ?? "Attendee added.");
        setPersonId("");
        setAttendanceStatus("invited");
        setError(undefined);
        onDone();
        return;
      }
      setError(result.fieldErrors?.personId);
      toast.error(result.message);
    });
  }

  if (available.length === 0) {
    return (
      <p className="text-xs text-muted-foreground">
        {personOptions.length === 0
          ? "No people are available to choose from. Register people in People & Membership first."
          : "Everyone registered is already on this attendee list."}
      </p>
    );
  }

  return (
    <form onSubmit={onSubmit} className="space-y-2" noValidate>
      <div className="flex flex-col gap-2 sm:flex-row sm:items-end">
        <div className="min-w-0 flex-1 space-y-1.5">
          <Label htmlFor={`attendee-person-${meetingId}`} className="text-xs">
            Add attendee
          </Label>
          <select
            id={`attendee-person-${meetingId}`}
            className={NATIVE_SELECT_CLASSES}
            value={personId}
            onChange={(event) => setPersonId(event.target.value)}
            aria-invalid={Boolean(error)}
          >
            <option value="">Select person…</option>
            {available.map((person) => (
              <option key={person.id} value={person.id}>
                {person.fullName}
                {person.phone ? ` — ${person.phone}` : ""}
              </option>
            ))}
          </select>
        </div>
        <div className="space-y-1.5 sm:w-40">
          <Label htmlFor={`attendee-status-${meetingId}`} className="text-xs">
            Status
          </Label>
          <select
            id={`attendee-status-${meetingId}`}
            className={NATIVE_SELECT_CLASSES}
            value={attendanceStatus}
            onChange={(event) => setAttendanceStatus(event.target.value)}
          >
            {MEETING_ATTENDANCE_OPTIONS.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        </div>
        <Button type="submit" size="sm" disabled={isPending} className="sm:mb-0.5">
          {isPending ? (
            <Loader2 className="size-3.5 animate-spin" />
          ) : (
            <Plus className="size-3.5" />
          )}
          Add
        </Button>
      </div>
      <FieldError message={error} />
    </form>
  );
}

function MeetingCard({
  meeting,
  canManage,
  canViewPeople,
  personOptions,
  onEdit,
  onChanged,
}: {
  meeting: MeetingRow;
  canManage: boolean;
  canViewPeople: boolean;
  personOptions: PersonOption[];
  onEdit: () => void;
  onChanged: () => void;
}) {
  const existingPersonIds = new Set(meeting.attendees.map((a) => a.personId));
  const presentCount = meeting.attendees.filter(
    (attendee) => attendee.attendanceStatus === "present",
  ).length;

  return (
    <Card className="shadow-sm">
      <CardHeader className="gap-2">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0 space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <CardTitle className="text-base">{meeting.meetingTitle}</CardTitle>
              <Badge
                variant="secondary"
                className={cn("font-medium", meetingStatusTone(meeting.meetingStatus))}
              >
                {optionLabel(MEETING_STATUS_OPTIONS, meeting.meetingStatus)}
              </Badge>
            </div>
            <CardDescription className="flex flex-wrap items-center gap-x-2 gap-y-1">
              <span className="inline-flex items-center gap-1">
                <CalendarClock className="size-3.5" />
                {formatDateTime(meeting.meetingDate)}
              </span>
              {meeting.venue ? (
                <span>
                  {" "}
                  · {meeting.venue}
                </span>
              ) : null}
            </CardDescription>
          </div>
          {canManage ? (
            <Button type="button" size="sm" variant="outline" onClick={onEdit}>
              <Pencil className="size-3.5" />
              Edit
            </Button>
          ) : null}
        </div>
      </CardHeader>
      <CardContent className="space-y-5">
        {meeting.agenda ? (
          <div className="space-y-1">
            <h3 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
              Agenda
            </h3>
            <p className="whitespace-pre-line rounded-lg bg-muted/40 p-3 text-sm leading-relaxed text-foreground">
              {meeting.agenda}
            </p>
          </div>
        ) : null}
        {meeting.minutes ? (
          <div className="space-y-1">
            <h3 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
              Minutes
            </h3>
            <p className="whitespace-pre-line rounded-lg border border-primary/10 bg-brand-lavender/25 p-3 text-sm leading-relaxed text-foreground">
              {meeting.minutes}
            </p>
          </div>
        ) : (
          <p className="text-xs italic text-muted-foreground">
            Minutes have not been recorded for this meeting yet.
          </p>
        )}

        <div className="space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
              <Users className="size-3.5" />
              Attendees ({meeting.attendees.length})
            </h3>
            {meeting.attendees.length > 0 ? (
              <span className="text-xs text-muted-foreground">
                {presentCount} present
              </span>
            ) : null}
          </div>
          {meeting.attendees.length === 0 ? (
            <p className="rounded-lg border border-dashed border-border p-3 text-center text-xs text-muted-foreground">
              No attendees recorded for this meeting yet.
            </p>
          ) : (
            <ul className="space-y-2">
              {meeting.attendees.map((attendee) => (
                <AttendeeRow
                  key={attendee.id}
                  attendee={attendee}
                  canManage={canManage}
                  onChanged={onChanged}
                />
              ))}
            </ul>
          )}
          {canManage ? (
            canViewPeople ? (
              <AddAttendeeForm
                key={`${meeting.id}-${meeting.attendees.length}`}
                meetingId={meeting.id}
                personOptions={personOptions}
                existingPersonIds={existingPersonIds}
                onDone={onChanged}
              />
            ) : (
              <p className="rounded-lg border border-dashed border-border p-3 text-xs text-muted-foreground">
                Choosing attendees from the people register requires the
                <span className="font-mono"> people.view </span>
                permission, which your role does not include.
              </p>
            )
          ) : null}
        </div>
      </CardContent>
    </Card>
  );
}

// ---------------------------------------------------------------------------
// Main view
// ---------------------------------------------------------------------------

export function AdministrationView({
  records,
  meetings,
  correspondence,
  personOptions,
  canManage,
  canViewPeople,
  today,
}: {
  records: AdministrativeRecordRow[];
  meetings: MeetingRow[];
  correspondence: CorrespondenceRow[];
  personOptions: PersonOption[];
  canManage: boolean;
  canViewPeople: boolean;
  today: string;
}) {
  const router = useRouter();
  const [tab, setTab] = useState<TabKey>("overview");
  const [recordDialog, setRecordDialog] = useState<{
    record: AdministrativeRecordRow | null;
  } | null>(null);
  const [meetingDialog, setMeetingDialog] = useState<{
    meeting: MeetingRow | null;
  } | null>(null);
  const [correspondenceDialog, setCorrespondenceDialog] = useState<{
    item: CorrespondenceRow | null;
  } | null>(null);

  function refresh() {
    router.refresh();
  }

  const scheduledMeetings = meetings.filter((m) => m.meetingStatus === "scheduled").length;
  const heldMeetings = meetings.filter((m) => m.meetingStatus === "held").length;
  const openCorrespondence = correspondence.filter(
    (item) => item.status === "open" || item.status === "in_progress",
  ).length;
  const overdueCorrespondence = correspondence.filter((item) =>
    isCorrespondenceOverdue(item.status, item.responseDeadline, today),
  ).length;

  const stats: {
    key: TabKey;
    label: string;
    value: number;
    hint: string;
    icon: typeof FileText;
  }[] = [
    {
      key: "records",
      label: "Administrative records",
      value: records.length,
      hint: "Reference-numbered records",
      icon: FileText,
    },
    {
      key: "meetings",
      label: "Meetings",
      value: meetings.length,
      hint: `${scheduledMeetings} scheduled · ${heldMeetings} held`,
      icon: CalendarClock,
    },
    {
      key: "correspondence",
      label: "Open correspondence",
      value: openCorrespondence,
      hint:
        overdueCorrespondence > 0
          ? `${overdueCorrespondence} past response deadline`
          : "None past deadline",
      icon: Mail,
    },
  ];

  const recentRecords = records.slice(0, 5);
  const upcomingMeetings = [...meetings]
    .filter((meeting) => meeting.meetingStatus !== "cancelled")
    .sort((a, b) => new Date(b.meetingDate).getTime() - new Date(a.meetingDate).getTime())
    .slice(0, 4);
  const openItems = correspondence
    .filter((item) => item.status === "open" || item.status === "in_progress")
    .slice(0, 5);

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <PageHeader
        title="General Administration"
        description="Administrative records, meetings and minutes, and correspondence for the General Administration Office. Reference numbers are assigned automatically."
        actions={
          canManage ? (
            tab === "records" ? (
              <Button size="sm" onClick={() => setRecordDialog({ record: null })}>
                <Plus className="size-4" />
                New record
              </Button>
            ) : tab === "meetings" ? (
              <Button size="sm" onClick={() => setMeetingDialog({ meeting: null })}>
                <Plus className="size-4" />
                New meeting
              </Button>
            ) : tab === "correspondence" ? (
              <Button size="sm" onClick={() => setCorrespondenceDialog({ item: null })}>
                <Plus className="size-4" />
                Log correspondence
              </Button>
            ) : null
          ) : null
        }
      />

      {!canManage ? (
        <p className="flex items-center gap-2 rounded-lg border border-border bg-muted/40 px-3 py-2 text-xs text-muted-foreground">
          <ClipboardList className="size-3.5 shrink-0" />
          Your role has read-only access to General Administration. Managing
          records, meetings and correspondence requires the
          <span className="font-mono"> administration.manage </span> permission.
        </p>
      ) : null}

      <div className="flex flex-wrap gap-1.5" role="tablist" aria-label="Administration sections">
        {TABS.map((entry) => {
          const active = entry.key === tab;
          return (
            <button
              key={entry.key}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setTab(entry.key)}
              className={cn(
                "inline-flex items-center rounded-full border px-3 py-1.5 text-xs font-medium transition-colors",
                active
                  ? "border-primary bg-primary text-primary-foreground shadow-sm"
                  : "border-border bg-white text-muted-foreground hover:border-primary/30 hover:text-foreground",
              )}
            >
              {entry.label}
            </button>
          );
        })}
      </div>

      {tab === "overview" ? (
        <div className="space-y-6">
          <div className="grid gap-4 sm:grid-cols-3">
            {stats.map((stat) => {
              const Icon = stat.icon;
              return (
                <button
                  key={stat.key}
                  type="button"
                  onClick={() => setTab(stat.key)}
                  className="rounded-xl border border-border/80 bg-white p-4 text-left shadow-sm transition-all hover:-translate-y-0.5 hover:border-primary/30 hover:shadow-md"
                >
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
                      {stat.label}
                    </span>
                    <Icon className="size-4 text-brand-purple" />
                  </div>
                  <p className="mt-2 text-3xl font-semibold text-brand-charcoal">
                    {stat.value}
                  </p>
                  <p className="mt-1 text-xs text-muted-foreground">{stat.hint}</p>
                </button>
              );
            })}
          </div>

          <div className="grid gap-6 lg:grid-cols-2">
            <Card className="shadow-sm">
              <CardHeader>
                <CardTitle className="flex items-center gap-2 text-base">
                  <FileText className="size-4 text-brand-purple" />
                  Recent administrative records
                </CardTitle>
                <CardDescription>Newest record dates first.</CardDescription>
              </CardHeader>
              <CardContent className="space-y-2">
                {recentRecords.length === 0 ? (
                  <p className="rounded-lg border border-dashed border-border p-4 text-center text-sm text-muted-foreground">
                    No administrative records have been logged yet.
                  </p>
                ) : (
                  recentRecords.map((record) => (
                    <div
                      key={record.id}
                      className="flex flex-wrap items-start justify-between gap-2 rounded-lg border border-border/70 bg-white p-3"
                    >
                      <div className="min-w-0">
                        <p className="text-sm font-medium text-foreground">
                          {record.recordTitle}
                        </p>
                        <p className="mt-0.5 text-xs text-muted-foreground">
                          <span className="font-mono">{record.referenceNumber}</span>
                          {" · "}
                          {formatDateShort(record.recordDate)}
                        </p>
                      </div>
                      <Badge
                        variant="secondary"
                        className={cn("font-normal", categoryTone(record.recordCategory))}
                      >
                        {record.recordCategory}
                      </Badge>
                    </div>
                  ))
                )}
                {records.length > 0 ? (
                  <Button
                    type="button"
                    variant="link"
                    size="sm"
                    className="px-0"
                    onClick={() => setTab("records")}
                  >
                    View all {records.length} records
                  </Button>
                ) : null}
              </CardContent>
            </Card>

            <Card className="shadow-sm">
              <CardHeader>
                <CardTitle className="flex items-center gap-2 text-base">
                  <CalendarClock className="size-4 text-brand-purple" />
                  Meetings
                </CardTitle>
                <CardDescription>Latest meeting dates first.</CardDescription>
              </CardHeader>
              <CardContent className="space-y-2">
                {upcomingMeetings.length === 0 ? (
                  <p className="rounded-lg border border-dashed border-border p-4 text-center text-sm text-muted-foreground">
                    No meetings have been scheduled or recorded yet.
                  </p>
                ) : (
                  upcomingMeetings.map((meeting) => (
                    <div
                      key={meeting.id}
                      className="flex flex-wrap items-start justify-between gap-2 rounded-lg border border-border/70 bg-white p-3"
                    >
                      <div className="min-w-0">
                        <p className="text-sm font-medium text-foreground">
                          {meeting.meetingTitle}
                        </p>
                        <p className="mt-0.5 text-xs text-muted-foreground">
                          {formatDateTime(meeting.meetingDate)}
                          {meeting.venue ? ` · ${meeting.venue}` : ""} ·{" "}
                          {meeting.attendees.length}{" "}
                          {meeting.attendees.length === 1 ? "attendee" : "attendees"}
                        </p>
                      </div>
                      <Badge
                        variant="secondary"
                        className={cn(
                          "font-normal",
                          meetingStatusTone(meeting.meetingStatus),
                        )}
                      >
                        {optionLabel(MEETING_STATUS_OPTIONS, meeting.meetingStatus)}
                      </Badge>
                    </div>
                  ))
                )}
                {meetings.length > 0 ? (
                  <Button
                    type="button"
                    variant="link"
                    size="sm"
                    className="px-0"
                    onClick={() => setTab("meetings")}
                  >
                    View all {meetings.length} meetings
                  </Button>
                ) : null}
              </CardContent>
            </Card>

            <Card className="shadow-sm lg:col-span-2">
              <CardHeader>
                <CardTitle className="flex items-center gap-2 text-base">
                  <Clock className="size-4 text-brand-purple" />
                  Correspondence awaiting action
                </CardTitle>
                <CardDescription>
                  Items that are open or in progress. Deadlines are tracked
                  against today&apos;s date in Lagos.
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-2">
                {openItems.length === 0 ? (
                  <p className="rounded-lg border border-dashed border-border p-4 text-center text-sm text-muted-foreground">
                    No correspondence is awaiting action.
                  </p>
                ) : (
                  openItems.map((item) => {
                    const overdue = isCorrespondenceOverdue(
                      item.status,
                      item.responseDeadline,
                      today,
                    );
                    return (
                      <div
                        key={item.id}
                        className="flex flex-wrap items-start justify-between gap-2 rounded-lg border border-border/70 bg-white p-3"
                      >
                        <div className="min-w-0">
                          <p className="text-sm font-medium text-foreground">
                            {item.subject}
                          </p>
                          <p className="mt-0.5 text-xs text-muted-foreground">
                            <span className="font-mono">{item.referenceNumber}</span>
                            {" · "}
                            {optionLabel(
                              CORRESPONDENCE_TYPE_OPTIONS,
                              item.correspondenceType,
                            )}
                            {item.sender || item.recipient
                              ? ` · ${item.sender ?? item.recipient}`
                              : ""}
                            {item.responseDeadline
                              ? ` · Due ${formatDateShort(item.responseDeadline)}`
                              : ""}
                          </p>
                        </div>
                        <div className="flex flex-wrap items-center gap-1.5">
                          {overdue ? (
                            <Badge
                              variant="secondary"
                              className="border border-rose-200 bg-rose-50 font-medium text-rose-700"
                            >
                              Overdue
                            </Badge>
                          ) : null}
                          <Badge
                            variant="secondary"
                            className={cn(
                              "font-normal",
                              correspondenceStatusTone(item.status),
                            )}
                          >
                            {optionLabel(CORRESPONDENCE_STATUS_OPTIONS, item.status)}
                          </Badge>
                        </div>
                      </div>
                    );
                  })
                )}
                {correspondence.length > 0 ? (
                  <Button
                    type="button"
                    variant="link"
                    size="sm"
                    className="px-0"
                    onClick={() => setTab("correspondence")}
                  >
                    View all {correspondence.length} correspondence items
                  </Button>
                ) : null}
              </CardContent>
            </Card>
          </div>
        </div>
      ) : null}

      {tab === "records" ? (
        <Card className="overflow-hidden py-0 shadow-sm">
          <CardContent className="p-0">
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow className="bg-muted/50 hover:bg-muted/50">
                    <TableHead className="pl-4">Reference</TableHead>
                    <TableHead>Title &amp; category</TableHead>
                    <TableHead>Record date</TableHead>
                    <TableHead>Description</TableHead>
                    {canManage ? (
                      <TableHead className="pr-4 text-right">Actions</TableHead>
                    ) : null}
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {records.length === 0 ? (
                    <TableRow>
                      <TableCell
                        colSpan={canManage ? 5 : 4}
                        className="px-4 py-12 text-center text-sm text-muted-foreground"
                      >
                        <FileText className="mx-auto mb-2 size-6 text-muted-foreground/60" />
                        No administrative records yet.
                        {canManage
                          ? " Use “New record” to log the first record."
                          : ""}
                      </TableCell>
                    </TableRow>
                  ) : (
                    records.map((record) => (
                      <TableRow key={record.id} className="align-top">
                        <TableCell className="pl-4">
                          <span className="font-mono text-xs text-brand-purple">
                            {record.referenceNumber}
                          </span>
                        </TableCell>
                        <TableCell>
                          <p className="text-sm font-medium text-foreground">
                            {record.recordTitle}
                          </p>
                          <Badge
                            variant="secondary"
                            className={cn(
                              "mt-1 font-normal",
                              categoryTone(record.recordCategory),
                            )}
                          >
                            {record.recordCategory}
                          </Badge>
                        </TableCell>
                        <TableCell className="whitespace-nowrap text-sm text-muted-foreground">
                          {formatDateShort(record.recordDate)}
                        </TableCell>
                        <TableCell className="max-w-sm">
                          {record.description ? (
                            <p className="whitespace-pre-line text-xs leading-relaxed text-muted-foreground">
                              {record.description}
                            </p>
                          ) : (
                            <span className="text-xs text-muted-foreground">—</span>
                          )}
                        </TableCell>
                        {canManage ? (
                          <TableCell className="pr-4 text-right">
                            <Button
                              type="button"
                              size="sm"
                              variant="outline"
                              onClick={() => setRecordDialog({ record })}
                            >
                              <Pencil className="size-3.5" />
                              Edit
                            </Button>
                          </TableCell>
                        ) : null}
                      </TableRow>
                    ))
                  )}
                </TableBody>
              </Table>
            </div>
          </CardContent>
        </Card>
      ) : null}

      {tab === "meetings" ? (
        <div className="space-y-4">
          {meetings.length === 0 ? (
            <Card className="shadow-sm">
              <CardContent className="px-4 py-12 text-center text-sm text-muted-foreground">
                <CalendarClock className="mx-auto mb-2 size-6 text-muted-foreground/60" />
                No meetings have been scheduled or recorded yet.
                {canManage ? " Use “New meeting” to add the first one." : ""}
              </CardContent>
            </Card>
          ) : (
            meetings.map((meeting) => (
              <MeetingCard
                key={meeting.id}
                meeting={meeting}
                canManage={canManage}
                canViewPeople={canViewPeople}
                personOptions={personOptions}
                onEdit={() => setMeetingDialog({ meeting })}
                onChanged={refresh}
              />
            ))
          )}
        </div>
      ) : null}

      {tab === "correspondence" ? (
        <Card className="overflow-hidden py-0 shadow-sm">
          <CardContent className="p-0">
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow className="bg-muted/50 hover:bg-muted/50">
                    <TableHead className="pl-4">Reference</TableHead>
                    <TableHead>Subject</TableHead>
                    <TableHead>From / To</TableHead>
                    <TableHead>Received</TableHead>
                    <TableHead>Deadline</TableHead>
                    <TableHead>Status</TableHead>
                    {canManage ? (
                      <TableHead className="pr-4 text-right">Actions</TableHead>
                    ) : null}
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {correspondence.length === 0 ? (
                    <TableRow>
                      <TableCell
                        colSpan={canManage ? 7 : 6}
                        className="px-4 py-12 text-center text-sm text-muted-foreground"
                      >
                        <Mail className="mx-auto mb-2 size-6 text-muted-foreground/60" />
                        No correspondence has been logged yet.
                        {canManage ? " Use “Log correspondence” to add the first item." : ""}
                      </TableCell>
                    </TableRow>
                  ) : (
                    correspondence.map((item) => {
                      const overdue = isCorrespondenceOverdue(
                        item.status,
                        item.responseDeadline,
                        today,
                      );
                      const counterpart =
                        item.correspondenceType === "incoming"
                          ? item.sender
                          : item.recipient;
                      return (
                        <TableRow key={item.id} className="align-top">
                          <TableCell className="pl-4">
                            <span className="font-mono text-xs text-brand-purple">
                              {item.referenceNumber}
                            </span>
                          </TableCell>
                          <TableCell className="max-w-xs">
                            <p className="text-sm font-medium text-foreground">
                              {item.subject}
                            </p>
                            <p className="mt-0.5 text-xs text-muted-foreground">
                              {optionLabel(
                                CORRESPONDENCE_TYPE_OPTIONS,
                                item.correspondenceType,
                              )}
                            </p>
                            {item.notes ? (
                              <p className="mt-1 whitespace-pre-line text-xs leading-relaxed text-muted-foreground">
                                {item.notes}
                              </p>
                            ) : null}
                          </TableCell>
                          <TableCell className="max-w-[180px] text-xs text-muted-foreground">
                            {counterpart || "—"}
                          </TableCell>
                          <TableCell className="whitespace-nowrap text-xs text-muted-foreground">
                            {formatDateShort(item.receivedDate)}
                          </TableCell>
                          <TableCell className="whitespace-nowrap">
                            {item.responseDeadline ? (
                              <div className="flex flex-col items-start gap-1">
                                <span className="text-xs text-muted-foreground">
                                  {formatDateShort(item.responseDeadline)}
                                </span>
                                {overdue ? (
                                  <Badge
                                    variant="secondary"
                                    className="border border-rose-200 bg-rose-50 font-medium text-rose-700"
                                  >
                                    Overdue
                                  </Badge>
                                ) : null}
                              </div>
                            ) : (
                              <span className="text-xs text-muted-foreground">—</span>
                            )}
                          </TableCell>
                          <TableCell>
                            <Badge
                              variant="secondary"
                              className={cn(
                                "font-medium",
                                correspondenceStatusTone(item.status),
                              )}
                            >
                              {optionLabel(CORRESPONDENCE_STATUS_OPTIONS, item.status)}
                            </Badge>
                          </TableCell>
                          {canManage ? (
                            <TableCell className="pr-4 text-right">
                              <Button
                                type="button"
                                size="sm"
                                variant="outline"
                                onClick={() => setCorrespondenceDialog({ item })}
                              >
                                <Pencil className="size-3.5" />
                                Edit
                              </Button>
                            </TableCell>
                          ) : null}
                        </TableRow>
                      );
                    })
                  )}
                </TableBody>
              </Table>
            </div>
          </CardContent>
        </Card>
      ) : null}

      <p className="text-xs text-muted-foreground">
        Records are never deleted. Updates and status changes are captured in
        the audit log. Official document attachments will be linked when the
        Documents module is delivered.
      </p>

      {canManage && recordDialog ? (
        <RecordFormDialog
          key={recordDialog.record?.id ?? "new-record"}
          open
          onOpenChange={(open) => {
            if (!open) setRecordDialog(null);
          }}
          record={recordDialog.record}
          onSaved={refresh}
        />
      ) : null}
      {canManage && meetingDialog ? (
        <MeetingFormDialog
          key={meetingDialog.meeting?.id ?? "new-meeting"}
          open
          onOpenChange={(open) => {
            if (!open) setMeetingDialog(null);
          }}
          meeting={meetingDialog.meeting}
          onSaved={refresh}
        />
      ) : null}
      {canManage && correspondenceDialog ? (
        <CorrespondenceFormDialog
          key={correspondenceDialog.item?.id ?? "new-correspondence"}
          open
          onOpenChange={(open) => {
            if (!open) setCorrespondenceDialog(null);
          }}
          item={correspondenceDialog.item}
          onSaved={refresh}
        />
      ) : null}
    </div>
  );
}
