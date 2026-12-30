"use client";

import { useTransition } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import {
  useForm,
  type FieldPath,
  type FieldValues,
  type UseFormSetError,
} from "react-hook-form";
import { Loader2, Save } from "lucide-react";
import { toast } from "sonner";

import { FieldError, NATIVE_SELECT_CLASSES } from "@/components/ui/field";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  ADMIN_RECORD_CATEGORIES,
  CORRESPONDENCE_STATUS_OPTIONS,
  CORRESPONDENCE_TYPE_OPTIONS,
  MEETING_STATUS_OPTIONS,
} from "@/lib/administration";
import type {
  AdministrativeRecordRow,
  CorrespondenceRow,
  MeetingRow,
} from "@/lib/administration-types";
import { isoToLagosLocalInput } from "@/lib/format";
import { todayDateOnly } from "@/lib/validation/common";
import {
  createAdministrativeRecordSchema,
  createCorrespondenceSchema,
  createMeetingSchema,
} from "@/lib/validation/administration";
import {
  createAdministrativeRecordAction,
  createCorrespondenceAction,
  createMeetingAction,
  updateAdministrativeRecordAction,
  updateCorrespondenceAction,
  updateMeetingAction,
} from "@/server/actions/administration";

function applyServerErrors<T extends FieldValues>(
  form: { setError: UseFormSetError<T> },
  fieldErrors: Record<string, string> | undefined,
  allowed: readonly string[],
) {
  if (!fieldErrors) return;
  for (const [field, message] of Object.entries(fieldErrors)) {
    if (allowed.includes(field)) {
      form.setError(field as FieldPath<T>, { message });
    }
  }
}

// ---------------------------------------------------------------------------
// Administrative record
// ---------------------------------------------------------------------------

type RecordFormValues = {
  recordTitle: string;
  recordCategory: string;
  recordDate: string;
  description: string;
};

const RECORD_FIELDS = [
  "recordTitle",
  "recordCategory",
  "recordDate",
  "description",
] as const;

export function RecordFormDialog({
  open,
  onOpenChange,
  record,
  onSaved,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  record: AdministrativeRecordRow | null;
  onSaved: () => void;
}) {
  const editing = record !== null;
  const [isPending, startTransition] = useTransition();
  const form = useForm<RecordFormValues>({
    // The edit form validates the shared record fields; the record id is
    // attached on submit and validated again by the server action.
    resolver: zodResolver(createAdministrativeRecordSchema) as never,
    defaultValues: {
      recordTitle: record?.recordTitle ?? "",
      recordCategory: record?.recordCategory ?? "",
      recordDate: record?.recordDate ?? todayDateOnly(),
      description: record?.description ?? "",
    },
  });
  const busy = isPending || form.formState.isSubmitting;

  function onSubmit(values: RecordFormValues) {
    startTransition(async () => {
      const result = record
        ? await updateAdministrativeRecordAction({
            recordId: record.id,
            ...values,
          })
        : await createAdministrativeRecordAction(values);
      if (result.ok) {
        toast.success(result.message ?? "Record saved.");
        onOpenChange(false);
        onSaved();
        return;
      }
      applyServerErrors<RecordFormValues>(form, result.fieldErrors, RECORD_FIELDS);
      toast.error(result.message);
    });
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>
            {editing
              ? `Edit administrative record ${record?.referenceNumber ?? ""}`
              : "New administrative record"}
          </DialogTitle>
          <DialogDescription>
            {editing
              ? "Update the record details. The reference number and audit history are kept."
              : "A unique reference number is assigned automatically when the record is saved."}
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4" noValidate>
          <div className="space-y-1.5">
            <Label htmlFor="record-title">Title</Label>
            <Input
              id="record-title"
              aria-invalid={Boolean(form.formState.errors.recordTitle)}
              {...form.register("recordTitle")}
            />
            <FieldError message={form.formState.errors.recordTitle?.message} />
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="record-category">Category</Label>
              <Input
                id="record-category"
                list="record-category-options"
                placeholder="e.g. Policy"
                aria-invalid={Boolean(form.formState.errors.recordCategory)}
                {...form.register("recordCategory")}
              />
              <datalist id="record-category-options">
                {ADMIN_RECORD_CATEGORIES.map((category) => (
                  <option key={category} value={category} />
                ))}
              </datalist>
              <FieldError message={form.formState.errors.recordCategory?.message} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="record-date">Record date</Label>
              <Input
                id="record-date"
                type="date"
                aria-invalid={Boolean(form.formState.errors.recordDate)}
                {...form.register("recordDate")}
              />
              <FieldError message={form.formState.errors.recordDate?.message} />
            </div>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="record-description">Description (optional)</Label>
            <Textarea
              id="record-description"
              rows={4}
              placeholder="Summary of the record's contents and where the original is kept."
              {...form.register("description")}
            />
            <FieldError message={form.formState.errors.description?.message} />
          </div>
          <div className="flex justify-end">
            <Button type="submit" disabled={busy} className="sm:min-w-32">
              {busy ? <Loader2 className="size-4 animate-spin" /> : <Save className="size-4" />}
              {busy ? "Saving…" : editing ? "Save changes" : "Save record"}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}

// ---------------------------------------------------------------------------
// Meeting
// ---------------------------------------------------------------------------

type MeetingFormValues = {
  meetingTitle: string;
  meetingDate: string;
  venue: string;
  meetingStatus: "scheduled" | "held" | "cancelled";
  agenda: string;
  minutes: string;
};

const MEETING_FIELDS = [
  "meetingTitle",
  "meetingDate",
  "venue",
  "meetingStatus",
  "agenda",
  "minutes",
] as const;

export function MeetingFormDialog({
  open,
  onOpenChange,
  meeting,
  onSaved,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  meeting: MeetingRow | null;
  onSaved: () => void;
}) {
  const editing = meeting !== null;
  const [isPending, startTransition] = useTransition();
  const form = useForm<MeetingFormValues>({
    resolver: zodResolver(createMeetingSchema) as never,
    defaultValues: {
      meetingTitle: meeting?.meetingTitle ?? "",
      meetingDate: meeting ? isoToLagosLocalInput(meeting.meetingDate) : "",
      venue: meeting?.venue ?? "",
      meetingStatus:
        (meeting?.meetingStatus as MeetingFormValues["meetingStatus"]) ?? "scheduled",
      agenda: meeting?.agenda ?? "",
      minutes: meeting?.minutes ?? "",
    },
  });
  const busy = isPending || form.formState.isSubmitting;

  function onSubmit(values: MeetingFormValues) {
    startTransition(async () => {
      const result = meeting
        ? await updateMeetingAction({ meetingId: meeting.id, ...values })
        : await createMeetingAction(values);
      if (result.ok) {
        toast.success(result.message ?? "Meeting saved.");
        onOpenChange(false);
        onSaved();
        return;
      }
      applyServerErrors<MeetingFormValues>(form, result.fieldErrors, MEETING_FIELDS);
      toast.error(result.message);
    });
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>{editing ? "Edit meeting" : "Schedule or record a meeting"}</DialogTitle>
          <DialogDescription>
            Record the meeting details, agenda and minutes. Times are in Lagos
            time (WAT). Mark the status as “Held” once the meeting has taken
            place.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4" noValidate>
          <div className="space-y-1.5">
            <Label htmlFor="meeting-title">Title</Label>
            <Input
              id="meeting-title"
              aria-invalid={Boolean(form.formState.errors.meetingTitle)}
              {...form.register("meetingTitle")}
            />
            <FieldError message={form.formState.errors.meetingTitle?.message} />
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="meeting-date">Date and time (Lagos / WAT)</Label>
              <Input
                id="meeting-date"
                type="datetime-local"
                aria-invalid={Boolean(form.formState.errors.meetingDate)}
                {...form.register("meetingDate")}
              />
              <FieldError message={form.formState.errors.meetingDate?.message} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="meeting-status">Status</Label>
              <select
                id="meeting-status"
                className={NATIVE_SELECT_CLASSES}
                {...form.register("meetingStatus")}
              >
                {MEETING_STATUS_OPTIONS.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
              <FieldError message={form.formState.errors.meetingStatus?.message} />
            </div>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="meeting-venue">Venue (optional)</Label>
            <Input
              id="meeting-venue"
              placeholder="e.g. Church board room"
              {...form.register("venue")}
            />
            <FieldError message={form.formState.errors.venue?.message} />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="meeting-agenda">Agenda (optional)</Label>
            <Textarea
              id="meeting-agenda"
              rows={3}
              placeholder="One item per line."
              {...form.register("agenda")}
            />
            <FieldError message={form.formState.errors.agenda?.message} />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="meeting-minutes">Minutes (optional)</Label>
            <Textarea
              id="meeting-minutes"
              rows={5}
              placeholder="Decisions taken, action points and owners."
              {...form.register("minutes")}
            />
            <FieldError message={form.formState.errors.minutes?.message} />
          </div>
          <div className="flex justify-end">
            <Button type="submit" disabled={busy} className="sm:min-w-32">
              {busy ? <Loader2 className="size-4 animate-spin" /> : <Save className="size-4" />}
              {busy ? "Saving…" : editing ? "Save changes" : "Save meeting"}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}

// ---------------------------------------------------------------------------
// Correspondence
// ---------------------------------------------------------------------------

type CorrespondenceFormValues = {
  subject: string;
  correspondenceType: "incoming" | "outgoing";
  sender: string;
  recipient: string;
  receivedDate: string;
  responseDeadline: string;
  status: "open" | "in_progress" | "responded" | "closed";
  notes: string;
};

const CORRESPONDENCE_FIELDS = [
  "subject",
  "correspondenceType",
  "sender",
  "recipient",
  "receivedDate",
  "responseDeadline",
  "status",
  "notes",
] as const;

export function CorrespondenceFormDialog({
  open,
  onOpenChange,
  item,
  onSaved,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  item: CorrespondenceRow | null;
  onSaved: () => void;
}) {
  const editing = item !== null;
  const [isPending, startTransition] = useTransition();
  const form = useForm<CorrespondenceFormValues>({
    resolver: zodResolver(createCorrespondenceSchema) as never,
    defaultValues: {
      subject: item?.subject ?? "",
      correspondenceType:
        (item?.correspondenceType as CorrespondenceFormValues["correspondenceType"]) ??
        "incoming",
      sender: item?.sender ?? "",
      recipient: item?.recipient ?? "",
      receivedDate: item?.receivedDate ?? todayDateOnly(),
      responseDeadline: item?.responseDeadline ?? "",
      status: (item?.status as CorrespondenceFormValues["status"]) ?? "open",
      notes: item?.notes ?? "",
    },
  });
  const busy = isPending || form.formState.isSubmitting;

  function onSubmit(values: CorrespondenceFormValues) {
    startTransition(async () => {
      const result = item
        ? await updateCorrespondenceAction({ correspondenceId: item.id, ...values })
        : await createCorrespondenceAction(values);
      if (result.ok) {
        toast.success(result.message ?? "Correspondence saved.");
        onOpenChange(false);
        onSaved();
        return;
      }
      applyServerErrors<CorrespondenceFormValues>(
        form,
        result.fieldErrors,
        CORRESPONDENCE_FIELDS,
      );
      toast.error(result.message);
    });
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>
            {editing
              ? `Edit correspondence ${item?.referenceNumber ?? ""}`
              : "Log correspondence"}
          </DialogTitle>
          <DialogDescription>
            {editing
              ? "Update the correspondence details, status or deadline."
              : "A unique reference number is assigned automatically. The response deadline cannot be earlier than the date received."}
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4" noValidate>
          <div className="space-y-1.5">
            <Label htmlFor="corr-subject">Subject</Label>
            <Input
              id="corr-subject"
              aria-invalid={Boolean(form.formState.errors.subject)}
              {...form.register("subject")}
            />
            <FieldError message={form.formState.errors.subject?.message} />
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="corr-type">Direction</Label>
              <select
                id="corr-type"
                className={NATIVE_SELECT_CLASSES}
                {...form.register("correspondenceType")}
              >
                {CORRESPONDENCE_TYPE_OPTIONS.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
              <FieldError message={form.formState.errors.correspondenceType?.message} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="corr-status">Status</Label>
              <select
                id="corr-status"
                className={NATIVE_SELECT_CLASSES}
                {...form.register("status")}
              >
                {CORRESPONDENCE_STATUS_OPTIONS.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
              <FieldError message={form.formState.errors.status?.message} />
            </div>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="corr-sender">Sender (optional)</Label>
              <Input id="corr-sender" {...form.register("sender")} />
              <FieldError message={form.formState.errors.sender?.message} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="corr-recipient">Recipient (optional)</Label>
              <Input id="corr-recipient" {...form.register("recipient")} />
              <FieldError message={form.formState.errors.recipient?.message} />
            </div>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="corr-received">Date received / sent</Label>
              <Input
                id="corr-received"
                type="date"
                aria-invalid={Boolean(form.formState.errors.receivedDate)}
                {...form.register("receivedDate")}
              />
              <FieldError message={form.formState.errors.receivedDate?.message} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="corr-deadline">Response deadline (optional)</Label>
              <Input
                id="corr-deadline"
                type="date"
                aria-invalid={Boolean(form.formState.errors.responseDeadline)}
                {...form.register("responseDeadline")}
              />
              <FieldError message={form.formState.errors.responseDeadline?.message} />
            </div>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="corr-notes">Notes (optional)</Label>
            <Textarea id="corr-notes" rows={3} {...form.register("notes")} />
            <FieldError message={form.formState.errors.notes?.message} />
          </div>
          <div className="flex justify-end">
            <Button type="submit" disabled={busy} className="sm:min-w-32">
              {busy ? <Loader2 className="size-4 animate-spin" /> : <Save className="size-4" />}
              {busy ? "Saving…" : editing ? "Save changes" : "Log correspondence"}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
