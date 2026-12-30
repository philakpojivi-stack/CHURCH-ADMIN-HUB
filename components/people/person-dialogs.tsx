"use client";

import { useState, useTransition, type FormEvent } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import { Loader2, Pencil, Save } from "lucide-react";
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
  MEMBERSHIP_STATUS_OPTIONS,
  membershipStatusLabel,
} from "@/lib/people";
import type { ConsentRecord, PersonDetail } from "@/lib/people-types";
import { updatePersonSchema, type UpdatePersonInput } from "@/lib/validation/people";
import {
  recordConsentAction,
  updateMembershipStatusAction,
  updatePersonAction,
  withdrawConsentAction,
} from "@/server/actions/people";

const EDIT_FIELDS = [
  "firstName",
  "middleName",
  "lastName",
  "preferredName",
  "phone",
  "email",
  "dateOfBirth",
  "address",
  "emergencyContact",
  "notes",
  "recordStatus",
] as const;

// ---------------------------------------------------------------------------
// Edit person details
// ---------------------------------------------------------------------------

function EditPersonForm({
  person,
  onSaved,
}: {
  person: PersonDetail;
  onSaved: () => void;
}) {
  const [isPending, startTransition] = useTransition();
  const form = useForm<UpdatePersonInput>({
    resolver: zodResolver(updatePersonSchema),
    defaultValues: {
      personId: person.id,
      firstName: person.firstName,
      middleName: person.middleName ?? "",
      lastName: person.lastName,
      preferredName: person.preferredName ?? "",
      phone: person.phone ?? "",
      email: person.email ?? "",
      dateOfBirth: person.dateOfBirth ?? "",
      address: person.address ?? "",
      emergencyContact: person.emergencyContact ?? "",
      notes: person.notes ?? "",
      recordStatus: person.recordStatus === "archived" ? "archived" : "active",
    },
  });
  const busy = isPending || form.formState.isSubmitting;

  function onSubmit(values: UpdatePersonInput) {
    startTransition(async () => {
      const result = await updatePersonAction(values);
      if (result.ok) {
        toast.success(result.message ?? "Person details updated.");
        onSaved();
        return;
      }
      if (result.fieldErrors) {
        for (const [field, message] of Object.entries(result.fieldErrors)) {
          if ((EDIT_FIELDS as readonly string[]).includes(field)) {
            form.setError(field as (typeof EDIT_FIELDS)[number], { message });
          }
        }
      }
      toast.error(result.message);
    });
  }

  return (
    <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4" noValidate>
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-1.5">
          <Label htmlFor="edit-first-name">First name</Label>
          <Input
            id="edit-first-name"
            aria-invalid={Boolean(form.formState.errors.firstName)}
            {...form.register("firstName")}
          />
          <FieldError message={form.formState.errors.firstName?.message} />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="edit-last-name">Last name</Label>
          <Input
            id="edit-last-name"
            aria-invalid={Boolean(form.formState.errors.lastName)}
            {...form.register("lastName")}
          />
          <FieldError message={form.formState.errors.lastName?.message} />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="edit-middle-name">Middle name (optional)</Label>
          <Input id="edit-middle-name" {...form.register("middleName")} />
          <FieldError message={form.formState.errors.middleName?.message} />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="edit-preferred-name">Preferred name (optional)</Label>
          <Input id="edit-preferred-name" {...form.register("preferredName")} />
          <FieldError message={form.formState.errors.preferredName?.message} />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="edit-phone">Phone (optional)</Label>
          <Input
            id="edit-phone"
            type="tel"
            aria-invalid={Boolean(form.formState.errors.phone)}
            {...form.register("phone")}
          />
          <FieldError message={form.formState.errors.phone?.message} />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="edit-email">Email (optional)</Label>
          <Input
            id="edit-email"
            type="email"
            aria-invalid={Boolean(form.formState.errors.email)}
            {...form.register("email")}
          />
          <FieldError message={form.formState.errors.email?.message} />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="edit-dob">Date of birth (optional)</Label>
          <Input
            id="edit-dob"
            type="date"
            aria-invalid={Boolean(form.formState.errors.dateOfBirth)}
            {...form.register("dateOfBirth")}
          />
          <FieldError message={form.formState.errors.dateOfBirth?.message} />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="edit-record-status">Record status</Label>
          <select
            id="edit-record-status"
            className={NATIVE_SELECT_CLASSES}
            {...form.register("recordStatus")}
          >
            <option value="active">Active — shown in the register</option>
            <option value="archived">Archived — hidden from active lists</option>
          </select>
          <p className="text-xs text-muted-foreground">
            Records are never deleted; archive preserves history and can be reversed.
          </p>
        </div>
      </div>

      <div className="space-y-1.5">
        <Label htmlFor="edit-address">Address (optional)</Label>
        <Textarea id="edit-address" rows={2} {...form.register("address")} />
        <FieldError message={form.formState.errors.address?.message} />
      </div>

      <div className="space-y-1.5">
        <Label htmlFor="edit-emergency">Emergency contact (optional)</Label>
        <Input id="edit-emergency" {...form.register("emergencyContact")} />
        <FieldError message={form.formState.errors.emergencyContact?.message} />
      </div>

      <div className="space-y-1.5">
        <Label htmlFor="edit-notes">Administrative notes (optional)</Label>
        <Textarea id="edit-notes" rows={3} {...form.register("notes")} />
        <FieldError message={form.formState.errors.notes?.message} />
      </div>

      <div className="flex justify-end pt-1">
        <Button type="submit" disabled={busy} className="sm:min-w-36">
          {busy ? <Loader2 className="size-4 animate-spin" /> : <Save className="size-4" />}
          {busy ? "Saving…" : "Save changes"}
        </Button>
      </div>
    </form>
  );
}

export function EditPersonDialog({
  person,
  open,
  onOpenChange,
  onSaved,
}: {
  person: PersonDetail;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSaved: () => void;
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>Edit person details</DialogTitle>
          <DialogDescription>
            Update the record for {person.firstName} {person.lastName}. Changes are
            recorded in the audit log.
          </DialogDescription>
        </DialogHeader>
        <EditPersonForm
          person={person}
          onSaved={() => {
            onOpenChange(false);
            onSaved();
          }}
        />
      </DialogContent>
    </Dialog>
  );
}

// ---------------------------------------------------------------------------
// Membership status
// ---------------------------------------------------------------------------

function MembershipStatusForm({
  personId,
  currentStatus,
  onSaved,
}: {
  personId: string;
  currentStatus: string | null;
  onSaved: () => void;
}) {
  const [membershipStatus, setMembershipStatus] = useState("");
  const [confirmationDate, setConfirmationDate] = useState("");
  const [confirmationAuthority, setConfirmationAuthority] = useState("");
  const [notes, setNotes] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [isPending, startTransition] = useTransition();
  const isConfirmed = membershipStatus === "confirmed_member";

  function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!membershipStatus) {
      setErrors({ membershipStatus: "Select a membership status." });
      return;
    }
    startTransition(async () => {
      const result = await updateMembershipStatusAction({
        personId,
        membershipStatus,
        confirmationDate: isConfirmed ? confirmationDate : "",
        confirmationAuthority: isConfirmed ? confirmationAuthority : "",
        notes,
      });
      if (result.ok) {
        toast.success(result.message ?? "Membership status updated.");
        onSaved();
        return;
      }
      setErrors(result.fieldErrors ?? {});
      toast.error(result.message);
    });
  }

  return (
    <form onSubmit={onSubmit} className="space-y-4" noValidate>
      <div className="rounded-lg border border-border bg-muted/40 px-3 py-2 text-sm">
        <span className="text-muted-foreground">Current status: </span>
        <span className="font-medium text-foreground">
          {membershipStatusLabel(currentStatus)}
        </span>
      </div>

      <div className="space-y-1.5">
        <Label htmlFor="membership-status">New membership status</Label>
        <select
          id="membership-status"
          className={NATIVE_SELECT_CLASSES}
          value={membershipStatus}
          onChange={(event) => setMembershipStatus(event.target.value)}
          aria-invalid={Boolean(errors.membershipStatus)}
        >
          <option value="">Select status…</option>
          {MEMBERSHIP_STATUS_OPTIONS.map((option) => (
            <option
              key={option.value}
              value={option.value}
              disabled={option.value === currentStatus}
            >
              {option.label}
            </option>
          ))}
        </select>
        <FieldError message={errors.membershipStatus} />
      </div>

      {isConfirmed ? (
        <div className="space-y-4 rounded-lg border border-primary/15 bg-brand-lavender/30 p-3">
          <p className="text-xs leading-relaxed text-muted-foreground">
            A confirmed member requires the date of confirmation and the
            confirming person or authority. The “Confirmed member” category is
            applied automatically.
          </p>
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="confirmation-date">Confirmation date</Label>
              <Input
                id="confirmation-date"
                type="date"
                value={confirmationDate}
                onChange={(event) => setConfirmationDate(event.target.value)}
                aria-invalid={Boolean(errors.confirmationDate)}
              />
              <FieldError message={errors.confirmationDate} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="confirmation-authority">
                Confirming person or authority
              </Label>
              <Input
                id="confirmation-authority"
                value={confirmationAuthority}
                onChange={(event) => setConfirmationAuthority(event.target.value)}
                placeholder="e.g. Pastor in charge"
                aria-invalid={Boolean(errors.confirmationAuthority)}
              />
              <FieldError message={errors.confirmationAuthority} />
            </div>
          </div>
        </div>
      ) : null}

      <div className="space-y-1.5">
        <Label htmlFor="membership-notes">Notes (optional)</Label>
        <Textarea
          id="membership-notes"
          rows={2}
          value={notes}
          onChange={(event) => setNotes(event.target.value)}
        />
        <FieldError message={errors.notes} />
      </div>

      <p className="text-xs text-muted-foreground">
        Each update adds a new record to the membership history. Earlier
        statuses are kept unchanged.
      </p>

      <div className="flex justify-end">
        <Button type="submit" disabled={isPending}>
          {isPending ? (
            <Loader2 className="size-4 animate-spin" />
          ) : (
            <Pencil className="size-4" />
          )}
          {isPending ? "Saving…" : "Record status"}
        </Button>
      </div>
    </form>
  );
}

export function MembershipStatusDialog({
  personId,
  currentStatus,
  open,
  onOpenChange,
  onSaved,
}: {
  personId: string;
  currentStatus: string | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSaved: () => void;
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Update membership status</DialogTitle>
          <DialogDescription>
            Record an explicit membership change. Only authorised administrators
            with membership permission can do this.
          </DialogDescription>
        </DialogHeader>
        <MembershipStatusForm
          personId={personId}
          currentStatus={currentStatus}
          onSaved={() => {
            onOpenChange(false);
            onSaved();
          }}
        />
      </DialogContent>
    </Dialog>
  );
}

// ---------------------------------------------------------------------------
// Consent records
// ---------------------------------------------------------------------------

const CONSENT_TYPE_SUGGESTIONS = [
  "Privacy notice acknowledgment",
  "Data processing consent",
  "Photo and media consent",
  "Contact communications",
];

function RecordConsentForm({
  personId,
  onSaved,
}: {
  personId: string;
  onSaved: () => void;
}) {
  const [consentType, setConsentType] = useState("");
  const [consentStatus, setConsentStatus] = useState("granted");
  const [withdrawalDate, setWithdrawalDate] = useState("");
  const [notes, setNotes] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [isPending, startTransition] = useTransition();

  function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    startTransition(async () => {
      const result = await recordConsentAction({
        personId,
        consentType,
        consentStatus,
        withdrawalDate: consentStatus === "withdrawn" ? withdrawalDate : "",
        notes,
      });
      if (result.ok) {
        toast.success(result.message ?? "Consent record saved.");
        onSaved();
        return;
      }
      setErrors(result.fieldErrors ?? {});
      toast.error(result.message);
    });
  }

  return (
    <form onSubmit={onSubmit} className="space-y-4" noValidate>
      <div className="space-y-1.5">
        <Label htmlFor="consent-type">Purpose / type of consent</Label>
        <Input
          id="consent-type"
          list="consent-type-options"
          value={consentType}
          onChange={(event) => setConsentType(event.target.value)}
          placeholder="e.g. Photo and media consent"
          aria-invalid={Boolean(errors.consentType)}
        />
        <datalist id="consent-type-options">
          {CONSENT_TYPE_SUGGESTIONS.map((suggestion) => (
            <option key={suggestion} value={suggestion} />
          ))}
        </datalist>
        <FieldError message={errors.consentType} />
      </div>

      <div className="space-y-1.5">
        <Label htmlFor="consent-status">Status</Label>
        <select
          id="consent-status"
          className={NATIVE_SELECT_CLASSES}
          value={consentStatus}
          onChange={(event) => setConsentStatus(event.target.value)}
        >
          <option value="granted">Granted</option>
          <option value="declined">Declined</option>
          <option value="withdrawn">Withdrawn</option>
        </select>
        <FieldError message={errors.consentStatus} />
      </div>

      {consentStatus === "withdrawn" ? (
        <div className="space-y-1.5">
          <Label htmlFor="consent-withdrawal-date">Withdrawal date</Label>
          <Input
            id="consent-withdrawal-date"
            type="date"
            value={withdrawalDate}
            onChange={(event) => setWithdrawalDate(event.target.value)}
          />
          <FieldError message={errors.withdrawalDate} />
        </div>
      ) : null}

      <div className="space-y-1.5">
        <Label htmlFor="consent-notes">Notes (optional)</Label>
        <Textarea
          id="consent-notes"
          rows={2}
          value={notes}
          onChange={(event) => setNotes(event.target.value)}
          placeholder="How consent was captured, scope limits or other context."
        />
        <FieldError message={errors.notes} />
      </div>

      <div className="flex justify-end">
        <Button type="submit" disabled={isPending}>
          {isPending ? <Loader2 className="size-4 animate-spin" /> : null}
          {isPending ? "Saving…" : "Save consent record"}
        </Button>
      </div>
    </form>
  );
}

export function RecordConsentDialog({
  personId,
  open,
  onOpenChange,
  onSaved,
}: {
  personId: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSaved: () => void;
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Record consent</DialogTitle>
          <DialogDescription>
            Capture how and why this person&apos;s information may be used.
            Withdrawal is recorded separately so the history is preserved.
          </DialogDescription>
        </DialogHeader>
        <RecordConsentForm
          personId={personId}
          onSaved={() => {
            onOpenChange(false);
            onSaved();
          }}
        />
      </DialogContent>
    </Dialog>
  );
}

function WithdrawConsentForm({
  personId,
  consent,
  today,
  onSaved,
}: {
  personId: string;
  consent: ConsentRecord;
  today: string;
  onSaved: () => void;
}) {
  const [withdrawalDate, setWithdrawalDate] = useState(today);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [isPending, startTransition] = useTransition();

  function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    startTransition(async () => {
      const result = await withdrawConsentAction({
        personId,
        consentId: consent.id,
        withdrawalDate,
      });
      if (result.ok) {
        toast.success(result.message ?? "Consent recorded as withdrawn.");
        onSaved();
        return;
      }
      setErrors(result.fieldErrors ?? {});
      toast.error(result.message);
    });
  }

  return (
    <form onSubmit={onSubmit} className="space-y-4" noValidate>
      <div className="rounded-lg border border-border bg-muted/40 px-3 py-2 text-sm">
        <p className="font-medium text-foreground">{consent.consentType}</p>
        <p className="text-xs text-muted-foreground">
          Current status: {consent.status === "granted" ? "Granted" : "Declined"}
        </p>
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="withdraw-date">Withdrawal date</Label>
        <Input
          id="withdraw-date"
          type="date"
          value={withdrawalDate}
          onChange={(event) => setWithdrawalDate(event.target.value)}
          aria-invalid={Boolean(errors.withdrawalDate)}
        />
        <FieldError message={errors.withdrawalDate} />
      </div>
      <p className="text-xs text-muted-foreground">
        The consent record is kept for history and marked as withdrawn. It is
        not deleted.
      </p>
      <div className="flex justify-end">
        <Button type="submit" variant="destructive" disabled={isPending}>
          {isPending ? <Loader2 className="size-4 animate-spin" /> : null}
          {isPending ? "Saving…" : "Record withdrawal"}
        </Button>
      </div>
    </form>
  );
}

export function WithdrawConsentDialog({
  personId,
  consent,
  today,
  open,
  onOpenChange,
  onSaved,
}: {
  personId: string;
  consent: ConsentRecord | null;
  today: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSaved: () => void;
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Withdraw consent</DialogTitle>
          <DialogDescription>
            Mark this consent record as withdrawn from the chosen date.
          </DialogDescription>
        </DialogHeader>
        {consent ? (
          <WithdrawConsentForm
            key={consent.id}
            personId={personId}
            consent={consent}
            today={today}
            onSaved={() => {
              onOpenChange(false);
              onSaved();
            }}
          />
        ) : null}
      </DialogContent>
    </Dialog>
  );
}

