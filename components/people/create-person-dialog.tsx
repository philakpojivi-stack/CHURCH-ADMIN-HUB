"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import { AlertTriangle, ExternalLink, Loader2, UserPlus } from "lucide-react";
import { toast } from "sonner";

import { FieldError, NATIVE_SELECT_CLASSES } from "@/components/ui/field";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { formatDateShort } from "@/lib/format";
import type { DuplicateCandidate, PersonCategory } from "@/lib/people-types";
import {
  createPersonSchema,
  type CreatePersonInput,
} from "@/lib/validation/people";
import { createPersonAction } from "@/server/actions/people";

const FIELD_NAMES = [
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
  "categoryId",
] as const;

const MATCH_REASON_LABELS: Record<string, string> = {
  phone: "Phone number matches",
  email: "Email matches",
  name: "Same first and last name",
};

export function CreatePersonDialog({
  categories,
  onCreated,
}: {
  categories: PersonCategory[];
  onCreated: (personId: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const [duplicates, setDuplicates] = useState<DuplicateCandidate[] | null>(null);
  const [pendingValues, setPendingValues] = useState<CreatePersonInput | null>(null);
  const [isPending, startTransition] = useTransition();

  const form = useForm<CreatePersonInput>({
    resolver: zodResolver(createPersonSchema),
    defaultValues: {
      firstName: "",
      middleName: "",
      lastName: "",
      preferredName: "",
      phone: "",
      email: "",
      dateOfBirth: "",
      address: "",
      emergencyContact: "",
      notes: "",
      categoryId: "",
      confirmDuplicate: false,
    },
  });
  const busy = isPending || form.formState.isSubmitting;
  const assignableCategories = categories.filter(
    (category) => category.systemKey !== "confirmed_member",
  );

  function submit(values: CreatePersonInput, confirmDuplicate: boolean) {
    startTransition(async () => {
      const result = await createPersonAction({ ...values, confirmDuplicate });
      if (result.ok) {
        toast.success(result.message);
        if (result.warning) toast(result.warning);
        setDuplicates(null);
        setPendingValues(null);
        setOpen(false);
        onCreated(result.personId);
        return;
      }
      if (result.code === "possible_duplicates") {
        setDuplicates(result.duplicates ?? []);
        setPendingValues(values);
        return;
      }
      if (result.fieldErrors) {
        for (const [field, message] of Object.entries(result.fieldErrors)) {
          if ((FIELD_NAMES as readonly string[]).includes(field)) {
            form.setError(field as (typeof FIELD_NAMES)[number], { message });
          }
        }
      }
      toast.error(result.message);
    });
  }

  function onSubmit(values: CreatePersonInput) {
    submit(values, false);
  }

  function handleOpenChange(nextOpen: boolean) {
    setOpen(nextOpen);
    if (!nextOpen) {
      setDuplicates(null);
      setPendingValues(null);
    }
  }

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogTrigger asChild>
        <Button size="sm">
          <UserPlus className="size-4" />
          Add person
        </Button>
      </DialogTrigger>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>Register a person</DialogTitle>
          <DialogDescription>
            Create one central record for this person. The system checks for
            possible duplicates before saving.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4" noValidate>
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="person-first-name">First name</Label>
              <Input
                id="person-first-name"
                autoComplete="off"
                aria-invalid={Boolean(form.formState.errors.firstName)}
                {...form.register("firstName")}
              />
              <FieldError message={form.formState.errors.firstName?.message} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="person-last-name">Last name</Label>
              <Input
                id="person-last-name"
                autoComplete="off"
                aria-invalid={Boolean(form.formState.errors.lastName)}
                {...form.register("lastName")}
              />
              <FieldError message={form.formState.errors.lastName?.message} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="person-middle-name">Middle name (optional)</Label>
              <Input
                id="person-middle-name"
                autoComplete="off"
                {...form.register("middleName")}
              />
              <FieldError message={form.formState.errors.middleName?.message} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="person-preferred-name">Preferred name (optional)</Label>
              <Input
                id="person-preferred-name"
                autoComplete="off"
                {...form.register("preferredName")}
              />
              <FieldError message={form.formState.errors.preferredName?.message} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="person-phone">Phone (optional)</Label>
              <Input
                id="person-phone"
                type="tel"
                autoComplete="off"
                placeholder="0801 234 5678"
                aria-invalid={Boolean(form.formState.errors.phone)}
                {...form.register("phone")}
              />
              <FieldError message={form.formState.errors.phone?.message} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="person-email">Email (optional)</Label>
              <Input
                id="person-email"
                type="email"
                autoComplete="off"
                aria-invalid={Boolean(form.formState.errors.email)}
                {...form.register("email")}
              />
              <FieldError message={form.formState.errors.email?.message} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="person-dob">Date of birth (optional)</Label>
              <Input
                id="person-dob"
                type="date"
                aria-invalid={Boolean(form.formState.errors.dateOfBirth)}
                {...form.register("dateOfBirth")}
              />
              <FieldError message={form.formState.errors.dateOfBirth?.message} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="person-category">Initial category (optional)</Label>
              <select
                id="person-category"
                className={NATIVE_SELECT_CLASSES}
                aria-invalid={Boolean(form.formState.errors.categoryId)}
                {...form.register("categoryId")}
              >
                <option value="">No category yet</option>
                {assignableCategories.map((category) => (
                  <option key={category.id} value={category.id}>
                    {category.name}
                  </option>
                ))}
              </select>
              <FieldError message={form.formState.errors.categoryId?.message} />
            </div>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="person-address">Address (optional)</Label>
            <Textarea
              id="person-address"
              rows={2}
              {...form.register("address")}
            />
            <FieldError message={form.formState.errors.address?.message} />
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="person-emergency">Emergency contact (optional)</Label>
              <Input
                id="person-emergency"
                autoComplete="off"
                placeholder="Name and phone number"
                {...form.register("emergencyContact")}
              />
              <FieldError message={form.formState.errors.emergencyContact?.message} />
            </div>
            <div className="space-y-1.5 sm:col-span-2">
              <Label htmlFor="person-notes">Administrative notes (optional)</Label>
              <Textarea
                id="person-notes"
                rows={2}
                placeholder="Only information needed for church administration."
                {...form.register("notes")}
              />
              <FieldError message={form.formState.errors.notes?.message} />
            </div>
          </div>

          {duplicates && duplicates.length > 0 ? (
            <div
              role="alert"
              className="space-y-3 rounded-lg border border-amber-300 bg-amber-50 p-3 text-sm"
            >
              <div className="flex items-start gap-2">
                <AlertTriangle className="mt-0.5 size-4 shrink-0 text-amber-700" />
                <div>
                  <p className="font-medium text-amber-900">
                    {duplicates.length === 1
                      ? "A possible existing record was found"
                      : `${duplicates.length} possible existing records were found`}
                  </p>
                  <p className="text-xs leading-relaxed text-amber-800">
                    Review these before creating a new person. Open a record in
                    a new tab to compare, or confirm that this is a different
                    person.
                  </p>
                </div>
              </div>
              <ul className="space-y-2">
                {duplicates.map((candidate) => (
                  <li
                    key={candidate.personId}
                    className="rounded-md border border-amber-200 bg-white/80 p-2.5"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="font-medium text-foreground">
                          {candidate.firstName} {candidate.lastName}
                          {candidate.preferredName ? (
                            <span className="font-normal text-muted-foreground">
                              {" "}
                              (“{candidate.preferredName}”)
                            </span>
                          ) : null}
                        </p>
                        <p className="text-xs text-muted-foreground">
                          {[
                            candidate.phone,
                            candidate.email,
                            candidate.dateOfBirth
                              ? `Born ${formatDateShort(candidate.dateOfBirth)}`
                              : null,
                          ]
                            .filter(Boolean)
                            .join(" · ") || "No contact details recorded"}
                        </p>
                        <p className="mt-1 text-xs font-medium text-amber-800">
                          {(candidate.matchReasons ?? [])
                            .map((reason) => MATCH_REASON_LABELS[reason] ?? reason)
                            .join(" · ")}
                        </p>
                      </div>
                      <Button asChild size="sm" variant="outline">
                        <Link
                          href={`/people/${candidate.personId}`}
                          target="_blank"
                          rel="noreferrer"
                        >
                          Open record
                          <ExternalLink className="size-3.5" />
                        </Link>
                      </Button>
                    </div>
                  </li>
                ))}
              </ul>
              <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={busy}
                  onClick={() => {
                    setDuplicates(null);
                    setPendingValues(null);
                  }}
                >
                  Go back and edit
                </Button>
                <Button
                  type="button"
                  size="sm"
                  disabled={busy || !pendingValues}
                  onClick={() => {
                    if (pendingValues) submit(pendingValues, true);
                  }}
                >
                  {busy ? <Loader2 className="size-3.5 animate-spin" /> : null}
                  Create anyway
                </Button>
              </div>
            </div>
          ) : null}

          <div className="flex flex-col-reverse gap-2 pt-2 sm:flex-row sm:justify-between sm:items-center">
            <p className="text-xs text-muted-foreground">
              Fields marked optional can be completed later.
            </p>
            <Button type="submit" disabled={busy} className="sm:min-w-36">
              {busy ? (
                <Loader2 className="size-4 animate-spin" />
              ) : (
                <UserPlus className="size-4" />
              )}
              {busy ? "Checking…" : "Check & register"}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
