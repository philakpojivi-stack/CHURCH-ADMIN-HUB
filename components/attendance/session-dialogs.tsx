"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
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
import { formatTimeInput } from "@/lib/attendance";
import type {
  AttendanceSessionSummary,
  ServiceTypeRow,
} from "@/lib/attendance-types";
import { DEFAULT_ATTENDANCE_SETTINGS } from "@/lib/settings";
import type { AttendanceSettings } from "@/lib/settings-types";
import {
  createServiceSessionSchema,
  type CreateServiceSessionInput,
} from "@/lib/validation/attendance";
import {
  createServiceSessionAction,
  updateServiceSessionAction,
} from "@/server/actions/attendance";

export function ServiceSessionDialog({
  mode,
  session,
  serviceTypes,
  defaults = DEFAULT_ATTENDANCE_SETTINGS,
  today,
  onClose,
}: {
  mode: "create" | "edit";
  session?: AttendanceSessionSummary;
  serviceTypes: ServiceTypeRow[];
  defaults?: AttendanceSettings;
  today: string;
  onClose: () => void;
}) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);

  const activeTypes = serviceTypes.filter((type) => type.isActive);
  const defaultType =
    session?.serviceTypeId ??
    activeTypes.find((type) => type.id === defaults.defaultServiceTypeId)?.id ??
    activeTypes.find((type) => type.systemKey === "sunday_service")?.id ??
    activeTypes[0]?.id ??
    "";

  const form = useForm<CreateServiceSessionInput>({
    resolver: zodResolver(createServiceSessionSchema),
    defaultValues: {
      serviceTypeId: defaultType,
      serviceDate: session?.serviceDate ?? today,
      serviceTitle: session?.serviceTitle ?? "",
      startTime: session
        ? formatTimeInput(session.startTime)
        : defaults.defaultStartTime,
      endTime: session
        ? formatTimeInput(session.endTime)
        : defaults.defaultEndTime,
      venue: session?.venue ?? (mode === "create" ? defaults.defaultVenue : ""),
      notes: session?.notes ?? "",
    },
  });

  const {
    register,
    handleSubmit,
    setError,
    formState: { errors },
  } = form;

  async function submit(values: CreateServiceSessionInput) {
    setBusy(true);
    try {
      const result =
        mode === "create"
          ? await createServiceSessionAction(values)
          : await updateServiceSessionAction({
              sessionId: session?.id,
              ...values,
            });

      if (!result.ok) {
        if (result.fieldErrors) {
          for (const [field, message] of Object.entries(result.fieldErrors)) {
            if (
              field === "serviceTypeId" ||
              field === "serviceDate" ||
              field === "serviceTitle" ||
              field === "startTime" ||
              field === "endTime" ||
              field === "venue" ||
              field === "notes"
            ) {
              setError(field, { message });
            }
          }
        }
        toast.error(result.message);
        return;
      }

      toast.success(result.message ?? "Saved.");
      onClose();
      router.refresh();
    } finally {
      setBusy(false);
    }
  }

  const options = serviceTypes.filter(
    (type) => type.isActive || type.id === session?.serviceTypeId,
  );

  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open && !busy) onClose();
      }}
    >
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>
            {mode === "create" ? "New service session" : "Edit service session"}
          </DialogTitle>
          <DialogDescription>
            {mode === "create"
              ? "Every session starts as a draft register. Record attendance, then submit the register for verification."
              : "Session details can be edited only while the register is draft or submitted. Complete and cancelled sessions are locked."}
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit(submit)} className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="session-type">Service type</Label>
              <select
                id="session-type"
                className={NATIVE_SELECT_CLASSES}
                aria-invalid={Boolean(errors.serviceTypeId)}
                {...register("serviceTypeId")}
              >
                <option value="">Select a service type</option>
                {options.map((type) => (
                  <option key={type.id} value={type.id}>
                    {type.name}
                  </option>
                ))}
              </select>
              <FieldError message={errors.serviceTypeId?.message} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="session-date">Service date</Label>
              <Input
                id="session-date"
                type="date"
                aria-invalid={Boolean(errors.serviceDate)}
                {...register("serviceDate")}
              />
              <FieldError message={errors.serviceDate?.message} />
            </div>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="session-title">Session title</Label>
            <Input
              id="session-title"
              placeholder="e.g. Sunday Service – 2nd Service"
              aria-invalid={Boolean(errors.serviceTitle)}
              {...register("serviceTitle")}
            />
            <FieldError message={errors.serviceTitle?.message} />
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="session-start">Start time (optional)</Label>
              <Input
                id="session-start"
                type="time"
                aria-invalid={Boolean(errors.startTime)}
                {...register("startTime")}
              />
              <FieldError message={errors.startTime?.message} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="session-end">End time (optional)</Label>
              <Input
                id="session-end"
                type="time"
                aria-invalid={Boolean(errors.endTime)}
                {...register("endTime")}
              />
              <FieldError message={errors.endTime?.message} />
            </div>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="session-venue">Venue (optional)</Label>
            <Input
              id="session-venue"
              placeholder="e.g. Main Auditorium"
              aria-invalid={Boolean(errors.venue)}
              {...register("venue")}
            />
            <FieldError message={errors.venue?.message} />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="session-notes">Notes (optional)</Label>
            <Textarea
              id="session-notes"
              rows={3}
              placeholder="Any note about this service session"
              aria-invalid={Boolean(errors.notes)}
              {...register("notes")}
            />
            <FieldError message={errors.notes?.message} />
          </div>

          <div className="flex flex-col-reverse gap-2 pt-2 sm:flex-row sm:justify-end">
            <Button
              type="button"
              variant="outline"
              onClick={onClose}
              disabled={busy}
            >
              Cancel
            </Button>
            <Button type="submit" disabled={busy} className="sm:min-w-32">
              {busy ? (
                <Loader2 className="size-4 animate-spin" />
              ) : (
                <Save className="size-4" />
              )}
              {mode === "create" ? "Create session" : "Save changes"}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
