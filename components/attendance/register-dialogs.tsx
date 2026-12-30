"use client";

import { useMemo, useState, type ChangeEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  FileUp,
  Loader2,
  Search,
  UserPlus,
  Users,
} from "lucide-react";
import { toast } from "sonner";

import { FieldError, NATIVE_SELECT_CLASSES } from "@/components/ui/field";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  ATTENDANCE_STATUS_OPTIONS,
  attendanceStatusLabel,
} from "@/lib/attendance";
import {
  buildAttendanceImportTemplate,
  matchAttendanceRows,
  parseAttendanceCsv,
  type AttendanceCsvDiagnostic,
  type AttendanceCsvMatch,
  type ParsedAttendanceRow,
} from "@/lib/attendance-csv";
import type {
  AttendanceEntryStatus,
  AttendancePersonOption,
} from "@/lib/attendance-types";
import { downloadCsvFile } from "@/lib/download";
import {
  addAttendanceRecordAction,
  addVisitorAttendanceAction,
  recordAttendanceBatchAction,
} from "@/server/actions/attendance";

function filterPeople(
  people: AttendancePersonOption[],
  query: string,
): AttendancePersonOption[] {
  const needle = query.trim().toLowerCase();
  if (!needle) return people;
  return people.filter((person) =>
    `${person.fullName} ${person.phone ?? ""}`.toLowerCase().includes(needle),
  );
}

// ---------------------------------------------------------------------------
// Add existing person
// ---------------------------------------------------------------------------

export function AddAttendeeDialog({
  sessionId,
  availablePeople,
  onClose,
}: {
  sessionId: string;
  availablePeople: AttendancePersonOption[];
  onClose: () => void;
}) {
  const router = useRouter();
  const [search, setSearch] = useState("");
  const [personId, setPersonId] = useState("");
  const [status, setStatus] = useState<AttendanceEntryStatus>("present");
  const [notes, setNotes] = useState("");
  const [busy, setBusy] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});

  const people = useMemo(
    () => filterPeople(availablePeople, search).slice(0, 300),
    [availablePeople, search],
  );

  async function submit() {
    setFormError(null);
    setFieldErrors({});
    if (!personId) {
      setFieldErrors({ personId: "Select a person." });
      return;
    }
    setBusy(true);
    try {
      const result = await addAttendanceRecordAction({
        sessionId,
        personId,
        attendanceStatus: status,
        notes,
      });
      if (!result.ok) {
        setFormError(result.message);
        if (result.fieldErrors) setFieldErrors(result.fieldErrors);
        return;
      }
      toast.success(result.message ?? "Attendance recorded.");
      onClose();
      router.refresh();
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open && !busy) onClose();
      }}
    >
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Add attendee</DialogTitle>
          <DialogDescription>
            Record one existing person on this register. Each person can appear
            only once per service session.
          </DialogDescription>
        </DialogHeader>

        {formError ? (
          <p
            role="alert"
            className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700"
          >
            {formError}
          </p>
        ) : null}

        {availablePeople.length === 0 ? (
          <p className="rounded-lg border border-dashed border-border p-4 text-center text-sm text-muted-foreground">
            Everyone in the active people register is already on this attendance
            register, or you do not have access to the people list. You can add a
            new visitor instead.
          </p>
        ) : (
          <div className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="attendee-search">Find person</Label>
              <div className="relative">
                <Search className="pointer-events-none absolute left-2.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
                <Input
                  id="attendee-search"
                  className="pl-8"
                  placeholder="Search name or phone"
                  value={search}
                  onChange={(event) => {
                    setSearch(event.target.value);
                    setPersonId("");
                  }}
                />
              </div>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="attendee-person">Person</Label>
              <select
                id="attendee-person"
                className={NATIVE_SELECT_CLASSES}
                value={personId}
                onChange={(event) => setPersonId(event.target.value)}
                aria-invalid={Boolean(fieldErrors.personId)}
              >
                <option value="">Select a person</option>
                {people.map((person) => (
                  <option key={person.id} value={person.id}>
                    {person.fullName}
                    {person.phone ? ` — ${person.phone}` : ""}
                  </option>
                ))}
              </select>
              {search && people.length === 300 ? (
                <p className="text-xs text-muted-foreground">
                  Showing the first 300 matches. Type more of the name to narrow
                  the list.
                </p>
              ) : null}
              <FieldError message={fieldErrors.personId} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="attendee-status">Attendance status</Label>
              <select
                id="attendee-status"
                className={NATIVE_SELECT_CLASSES}
                value={status}
                onChange={(event) =>
                  setStatus(event.target.value as AttendanceEntryStatus)
                }
              >
                {ATTENDANCE_STATUS_OPTIONS.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
              <FieldError message={fieldErrors.attendanceStatus} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="attendee-notes">Notes (optional)</Label>
              <Input
                id="attendee-notes"
                value={notes}
                onChange={(event) => setNotes(event.target.value)}
                placeholder="Optional note for this entry"
                maxLength={1000}
              />
              <FieldError message={fieldErrors.notes} />
            </div>
          </div>
        )}

        <div className="flex flex-col-reverse gap-2 pt-2 sm:flex-row sm:justify-end">
          <Button type="button" variant="outline" onClick={onClose} disabled={busy}>
            Cancel
          </Button>
          <Button
            type="button"
            onClick={submit}
            disabled={busy || availablePeople.length === 0}
          >
            {busy ? (
              <Loader2 className="size-4 animate-spin" />
            ) : (
              <UserPlus className="size-4" />
            )}
            Record attendance
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}

// ---------------------------------------------------------------------------
// Add new visitor (duplicate check then create person + attendance)
// ---------------------------------------------------------------------------

export function NewVisitorDialog({
  sessionId,
  canViewPeople,
  onClose,
}: {
  sessionId: string;
  canViewPeople: boolean;
  onClose: () => void;
}) {
  const router = useRouter();
  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [partialPersonId, setPartialPersonId] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [duplicates, setDuplicates] = useState<
    { personId: string; name: string; phone: string | null; email: string | null; reasons: string[] }[]
  >([]);

  async function submit(confirmDuplicate: boolean) {
    setFormError(null);
    setFieldErrors({});
    setPartialPersonId(null);
    setBusy(true);
    try {
      const result = await addVisitorAttendanceAction({
        sessionId,
        firstName,
        lastName,
        phone,
        email,
        confirmDuplicate,
      });
      if (result.ok) {
        toast.success(result.message);
        onClose();
        router.refresh();
        return;
      }
      if (result.code === "possible_duplicates") {
        setDuplicates(
          (result.duplicates ?? []).map((candidate) => ({
            personId: candidate.personId,
            name: [candidate.firstName, candidate.preferredName ? `(${candidate.preferredName})` : "", candidate.lastName]
              .filter(Boolean)
              .join(" "),
            phone: candidate.phone,
            email: candidate.email,
            reasons: candidate.matchReasons ?? [],
          })),
        );
        return;
      }
      if (result.code === "partial" && result.personId) {
        setPartialPersonId(result.personId);
      }
      setFormError(result.message);
      if (result.fieldErrors) setFieldErrors(result.fieldErrors);
      if (result.code === "partial") {
        // The person record now exists; keep the message visible and let the
        // administrator open the profile or add them from the attendee list.
        setDuplicates([]);
      }
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open && !busy) onClose();
      }}
    >
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Add new visitor</DialogTitle>
          <DialogDescription>
            Creates a new person record and records them present on this
            register. Duplicate details are checked first. Membership status is
            not changed.
          </DialogDescription>
        </DialogHeader>

        {formError ? (
          <div
            role="alert"
            className="space-y-2 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700"
          >
            <p>{formError}</p>
            {partialPersonId && canViewPeople ? (
              <Button asChild size="sm" variant="outline">
                <Link
                  href={`/people/${partialPersonId}`}
                  target="_blank"
                  rel="noreferrer"
                >
                  Open person profile
                </Link>
              </Button>
            ) : null}
          </div>
        ) : null}

        {duplicates.length > 0 ? (
          <div className="space-y-3 rounded-lg border border-amber-200 bg-amber-50 p-3">
            <div className="flex items-start gap-2">
              <AlertTriangle className="mt-0.5 size-4 shrink-0 text-amber-700" />
              <div className="space-y-1">
                <p className="text-sm font-medium text-amber-900">
                  Possible duplicate records found
                </p>
                <p className="text-xs leading-relaxed text-amber-800">
                  Check these existing people before creating a separate record.
                  If one of them is the same person, cancel and add them from the
                  attendee list instead.
                </p>
              </div>
            </div>
            <ul className="space-y-2">
              {duplicates.map((candidate) => (
                <li
                  key={candidate.personId}
                  className="rounded-lg border border-amber-200 bg-white p-2.5"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <p className="text-sm font-medium text-brand-charcoal">
                        {candidate.name}
                      </p>
                      <p className="text-xs text-muted-foreground">
                        {[candidate.phone, candidate.email].filter(Boolean).join(" · ") ||
                          "No contact details recorded"}
                      </p>
                      {candidate.reasons.length > 0 ? (
                        <p className="mt-1 text-xs font-medium text-amber-800">
                          Matched on:{" "}
                          {candidate.reasons
                            .map((reason) => reason.replace(/_/g, " "))
                            .join(", ")}
                        </p>
                      ) : null}
                    </div>
                    {canViewPeople ? (
                      <Button asChild size="sm" variant="outline">
                        <Link
                          href={`/people/${candidate.personId}`}
                          target="_blank"
                          rel="noreferrer"
                        >
                          Open record
                        </Link>
                      </Button>
                    ) : null}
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
                onClick={() => setDuplicates([])}
              >
                Go back and edit
              </Button>
              <Button
                type="button"
                size="sm"
                disabled={busy}
                onClick={() => submit(true)}
              >
                {busy ? <Loader2 className="size-3.5 animate-spin" /> : null}
                Create separate person anyway
              </Button>
            </div>
          </div>
        ) : null}

        <div className={duplicates.length > 0 ? "hidden" : "space-y-4"}>
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="visitor-first">First name</Label>
              <Input
                id="visitor-first"
                value={firstName}
                onChange={(event) => setFirstName(event.target.value)}
                aria-invalid={Boolean(fieldErrors.firstName)}
                autoComplete="off"
              />
              <FieldError message={fieldErrors.firstName} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="visitor-last">Last name</Label>
              <Input
                id="visitor-last"
                value={lastName}
                onChange={(event) => setLastName(event.target.value)}
                aria-invalid={Boolean(fieldErrors.lastName)}
                autoComplete="off"
              />
              <FieldError message={fieldErrors.lastName} />
            </div>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="visitor-phone">Phone (optional)</Label>
            <Input
              id="visitor-phone"
              value={phone}
              onChange={(event) => setPhone(event.target.value)}
              aria-invalid={Boolean(fieldErrors.phone)}
              placeholder="e.g. 0803 000 0000"
              autoComplete="off"
            />
            <FieldError message={fieldErrors.phone} />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="visitor-email">Email (optional)</Label>
            <Input
              id="visitor-email"
              type="email"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              aria-invalid={Boolean(fieldErrors.email)}
              placeholder="e.g. name@example.com"
              autoComplete="off"
            />
            <FieldError message={fieldErrors.email} />
          </div>
        </div>

        <div className="flex flex-col-reverse gap-2 pt-2 sm:flex-row sm:justify-end">
          <Button type="button" variant="outline" onClick={onClose} disabled={busy}>
            Cancel
          </Button>
          {duplicates.length === 0 ? (
            <Button type="button" onClick={() => submit(false)} disabled={busy}>
              {busy ? (
                <Loader2 className="size-4 animate-spin" />
              ) : (
                <UserPlus className="size-4" />
              )}
              Check duplicates &amp; add
            </Button>
          ) : null}
        </div>
      </DialogContent>
    </Dialog>
  );
}

// ---------------------------------------------------------------------------
// Batch entry
// ---------------------------------------------------------------------------

export function BatchEntryDialog({
  sessionId,
  availablePeople,
  defaultBatchName,
  onClose,
}: {
  sessionId: string;
  availablePeople: AttendancePersonOption[];
  defaultBatchName: string;
  onClose: () => void;
}) {
  const router = useRouter();
  const [search, setSearch] = useState("");
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [status, setStatus] = useState<AttendanceEntryStatus>("present");
  const [batchName, setBatchName] = useState(defaultBatchName);
  const [busy, setBusy] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});

  const people = useMemo(
    () => filterPeople(availablePeople, search),
    [availablePeople, search],
  );

  function toggle(id: string, checked: boolean) {
    setSelected((previous) => {
      const next = new Set(previous);
      if (checked) next.add(id);
      else next.delete(id);
      return next;
    });
  }

  function selectFiltered() {
    setSelected((previous) => {
      const next = new Set(previous);
      for (const person of people) next.add(person.id);
      return next;
    });
  }

  async function submit() {
    setFormError(null);
    setFieldErrors({});
    if (selected.size === 0) {
      setFormError("Select at least one person for this batch.");
      return;
    }
    setBusy(true);
    try {
      const result = await recordAttendanceBatchAction({
        sessionId,
        personIds: Array.from(selected),
        attendanceStatus: status,
        entryMethod: "batch",
        batchName,
      });
      if (!result.ok) {
        setFormError(result.message);
        if (result.fieldErrors) setFieldErrors(result.fieldErrors);
        return;
      }
      toast.success(result.message ?? "Batch recorded.");
      onClose();
      router.refresh();
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open && !busy) onClose();
      }}
    >
      <DialogContent className="sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>Batch entry</DialogTitle>
          <DialogDescription>
            Add several people to this register in one batch. People already on
            the register are skipped. The batch is stored with its own name and
            verification status.
          </DialogDescription>
        </DialogHeader>

        {formError ? (
          <p
            role="alert"
            className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700"
          >
            {formError}
          </p>
        ) : null}

        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-1.5">
            <Label htmlFor="batch-name">Batch name</Label>
            <Input
              id="batch-name"
              value={batchName}
              onChange={(event) => setBatchName(event.target.value)}
              maxLength={160}
              aria-invalid={Boolean(fieldErrors.batchName)}
            />
            <FieldError message={fieldErrors.batchName} />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="batch-status">Attendance status</Label>
            <select
              id="batch-status"
              className={NATIVE_SELECT_CLASSES}
              value={status}
              onChange={(event) =>
                setStatus(event.target.value as AttendanceEntryStatus)
              }
            >
              {ATTENDANCE_STATUS_OPTIONS.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <Label htmlFor="batch-search">People not yet on this register</Label>
            <div className="flex items-center gap-2">
              <Button
                type="button"
                size="sm"
                variant="ghost"
                onClick={selectFiltered}
                disabled={people.length === 0}
              >
                Select shown
              </Button>
              <Button
                type="button"
                size="sm"
                variant="ghost"
                onClick={() => setSelected(new Set())}
                disabled={selected.size === 0}
              >
                Clear
              </Button>
            </div>
          </div>
          <div className="relative">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              id="batch-search"
              className="pl-8"
              placeholder="Search name or phone"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
            />
          </div>
          <div className="max-h-64 overflow-y-auto rounded-lg border border-border/80 bg-white p-1.5">
            {availablePeople.length === 0 ? (
              <p className="p-3 text-center text-xs text-muted-foreground">
                No active people are available to add. Everyone may already be on
                this register.
              </p>
            ) : people.length === 0 ? (
              <p className="p-3 text-center text-xs text-muted-foreground">
                No matching people.
              </p>
            ) : (
              <ul className="space-y-0.5">
                {people.map((person) => {
                  const checked = selected.has(person.id);
                  return (
                    <li key={person.id}>
                      <label className="flex cursor-pointer items-center gap-2.5 rounded-md px-2 py-1.5 text-sm hover:bg-brand-lavender/50">
                        <Checkbox
                          checked={checked}
                          onCheckedChange={(value) => toggle(person.id, value === true)}
                        />
                        <span className="min-w-0 flex-1 truncate text-foreground">
                          {person.fullName}
                        </span>
                        {person.phone ? (
                          <span className="shrink-0 text-xs text-muted-foreground">
                            {person.phone}
                          </span>
                        ) : null}
                      </label>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
          <p className="text-xs text-muted-foreground">
            {selected.size} selected
            {availablePeople.length > 0
              ? " · People already on the register are hidden from this list."
              : ""}
          </p>
        </div>

        <div className="flex flex-col-reverse gap-2 pt-2 sm:flex-row sm:justify-end">
          <Button type="button" variant="outline" onClick={onClose} disabled={busy}>
            Cancel
          </Button>
          <Button
            type="button"
            onClick={submit}
            disabled={busy || selected.size === 0}
          >
            {busy ? (
              <Loader2 className="size-4 animate-spin" />
            ) : (
              <Users className="size-4" />
            )}
            Record {selected.size > 0 ? selected.size : ""} in batch
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}

// ---------------------------------------------------------------------------
// Approved CSV / spreadsheet import
// ---------------------------------------------------------------------------

const MATCH_STYLES: Record<
  AttendanceCsvMatch["status"],
  { label: string; className: string }
> = {
  matched: {
    label: "Matched",
    className: "border border-emerald-200 bg-emerald-50 text-emerald-700",
  },
  already_on_register: {
    label: "Already on register",
    className: "border border-slate-200 bg-slate-50 text-slate-600",
  },
  duplicate_in_file: {
    label: "Duplicate in file",
    className: "border border-amber-200 bg-amber-50 text-amber-800",
  },
  ambiguous: {
    label: "Ambiguous",
    className: "border border-rose-200 bg-rose-50 text-rose-700",
  },
  unmatched: {
    label: "Unmatched",
    className: "border border-rose-200 bg-rose-50 text-rose-700",
  },
};

export function ImportCsvDialog({
  sessionId,
  sessionLabel,
  people,
  existingPersonIds,
  onClose,
}: {
  sessionId: string;
  sessionLabel: string;
  people: AttendancePersonOption[];
  existingPersonIds: Set<string>;
  onClose: () => void;
}) {
  const router = useRouter();
  const [fileName, setFileName] = useState("");
  const [headerError, setHeaderError] = useState<string | null>(null);
  const [parseErrors, setParseErrors] = useState<AttendanceCsvDiagnostic[]>([]);
  const [rows, setRows] = useState<ParsedAttendanceRow[]>([]);
  const [matches, setMatches] = useState<AttendanceCsvMatch[]>([]);
  const [status, setStatus] = useState<AttendanceEntryStatus>("present");
  const [batchName, setBatchName] = useState("");
  const [busy, setBusy] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});

  const matchedIds = matches
    .filter((match) => match.status === "matched" && match.personId)
    .map((match) => match.personId as string);

  const counts = useMemo(() => {
    const result: Record<AttendanceCsvMatch["status"], number> = {
      matched: 0,
      already_on_register: 0,
      duplicate_in_file: 0,
      ambiguous: 0,
      unmatched: 0,
    };
    for (const match of matches) result[match.status] += 1;
    return result;
  }, [matches]);

  async function handleFile(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    setFormError(null);
    setFieldErrors({});
    setHeaderError(null);
    setParseErrors([]);
    setRows([]);
    setMatches([]);
    setFileName("");
    if (!file) return;

    if (file.size > 2 * 1024 * 1024) {
      setHeaderError("The file is too large. Import files up to 2 MB.");
      return;
    }
    const text = await file.text();
    const parsed = parseAttendanceCsv(text);
    setFileName(file.name);
    setHeaderError(parsed.headerError);
    setParseErrors(parsed.errors);
    setRows(parsed.rows);
    const matched = matchedRows(parsed.rows, people, existingPersonIds);
    setMatches(matched);
    setBatchName((previous) => {
      if (previous.trim()) return previous;
      const base = file.name.replace(/\.[^.]+$/, "").slice(0, 120);
      return `Spreadsheet import – ${base}`.slice(0, 160);
    });
  }

  function matchedRows(
    parsedRows: ParsedAttendanceRow[],
    peopleOptions: AttendancePersonOption[],
    existing: Set<string>,
  ) {
    return matchAttendanceRows(parsedRows, peopleOptions, existing);
  }

  async function submit() {
    setFormError(null);
    setFieldErrors({});
    if (matchedIds.length === 0) {
      setFormError("There are no matched rows to import.");
      return;
    }
    setBusy(true);
    try {
      const result = await recordAttendanceBatchAction({
        sessionId,
        personIds: matchedIds,
        attendanceStatus: status,
        entryMethod: "import",
        batchName,
      });
      if (!result.ok) {
        setFormError(result.message);
        if (result.fieldErrors) setFieldErrors(result.fieldErrors);
        return;
      }
      toast.success(result.message ?? "Import recorded.");
      onClose();
      router.refresh();
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open && !busy) onClose();
      }}
    >
      <DialogContent className="sm:max-w-3xl">
        <DialogHeader>
          <DialogTitle>Import attendance from CSV</DialogTitle>
          <DialogDescription>
            {sessionLabel}. Rows are matched to registered people by phone number,
            or by exact first and last name when no phone is supplied. Import does
            not create new people — add unmatched visitors separately. Existing
            entries are never overwritten.
          </DialogDescription>
        </DialogHeader>

        <div className="flex flex-wrap items-center gap-2">
          <Button asChild type="button" size="sm" variant="outline">
            <label className="cursor-pointer">
              <FileUp className="size-4" />
              Choose CSV file
              <input
                type="file"
                accept=".csv,text/csv"
                className="sr-only"
                onChange={handleFile}
              />
            </label>
          </Button>
          <Button
            type="button"
            size="sm"
            variant="ghost"
            onClick={() =>
              downloadCsvFile(
                "attendance-import-template.csv",
                buildAttendanceImportTemplate(),
              )
            }
          >
            <Download className="size-4" />
            Template
          </Button>
          {fileName ? (
            <span className="text-xs text-muted-foreground">{fileName}</span>
          ) : (
            <span className="text-xs text-muted-foreground">
              Columns: first_name, last_name, phone, email
            </span>
          )}
        </div>

        {formError ? (
          <p
            role="alert"
            className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700"
          >
            {formError}
          </p>
        ) : null}

        {headerError ? (
          <p
            role="alert"
            className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700"
          >
            {headerError}
          </p>
        ) : null}

        {parseErrors.length > 0 ? (
          <div className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900">
            <p className="font-medium">
              {parseErrors.length} row
              {parseErrors.length === 1 ? "" : "s"} skipped due to validation
              errors:
            </p>
            <ul className="mt-1 max-h-24 space-y-0.5 overflow-y-auto">
              {parseErrors.slice(0, 20).map((error) => (
                <li key={`${error.lineNumber}-${error.message}`}>
                  Line {error.lineNumber}: {error.message}
                </li>
              ))}
            </ul>
          </div>
        ) : null}

        {fileName && !headerError ? (
          <>
            <div className="flex flex-wrap gap-2">
              <Badge variant="secondary" className={MATCH_STYLES.matched.className}>
                Matched: {counts.matched}
              </Badge>
              <Badge
                variant="secondary"
                className={MATCH_STYLES.already_on_register.className}
              >
                Already on register: {counts.already_on_register}
              </Badge>
              <Badge
                variant="secondary"
                className={MATCH_STYLES.duplicate_in_file.className}
              >
                Duplicate in file: {counts.duplicate_in_file}
              </Badge>
              <Badge variant="secondary" className={MATCH_STYLES.ambiguous.className}>
                Ambiguous: {counts.ambiguous}
              </Badge>
              <Badge variant="secondary" className={MATCH_STYLES.unmatched.className}>
                Unmatched: {counts.unmatched}
              </Badge>
            </div>

            {matches.length === 0 ? (
              <p className="rounded-lg border border-dashed border-border p-4 text-center text-sm text-muted-foreground">
                No valid data rows were found in this file.
              </p>
            ) : (
              <div className="max-h-56 overflow-y-auto rounded-lg border border-border/80">
                <table className="w-full text-left text-xs">
                  <thead className="sticky top-0 bg-muted/70 text-muted-foreground">
                    <tr>
                      <th className="px-2.5 py-2 font-medium">Line</th>
                      <th className="px-2.5 py-2 font-medium">Row</th>
                      <th className="px-2.5 py-2 font-medium">Match</th>
                      <th className="px-2.5 py-2 font-medium">Result</th>
                    </tr>
                  </thead>
                  <tbody>
                    {matches.map((match) => (
                      <tr
                        key={`${match.lineNumber}-${match.phone}`}
                        className="border-t border-border/60"
                      >
                        <td className="px-2.5 py-2 text-muted-foreground">
                          {match.lineNumber}
                        </td>
                        <td className="px-2.5 py-2">
                          {[match.firstName, match.lastName]
                            .filter(Boolean)
                            .join(" ") || "—"}
                          {match.phone ? (
                            <span className="block text-muted-foreground">
                              {match.phone}
                            </span>
                          ) : null}
                        </td>
                        <td className="px-2.5 py-2">
                          <span
                            className={`inline-flex rounded-full px-2 py-0.5 text-[11px] font-medium ${MATCH_STYLES[match.status].className}`}
                          >
                            {MATCH_STYLES[match.status].label}
                          </span>
                        </td>
                        <td className="px-2.5 py-2 text-muted-foreground">
                          {match.status === "matched" ? (
                            <span className="inline-flex items-center gap-1 text-emerald-700">
                              <CheckCircle2 className="size-3.5" />
                              {match.personName}
                            </span>
                          ) : (
                            <>
                              {match.personName ? `${match.personName} — ` : ""}
                              {match.reason ?? ""}
                            </>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            {rows.length > 0 ? (
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label htmlFor="import-batch-name">Batch name</Label>
                  <Input
                    id="import-batch-name"
                    value={batchName}
                    onChange={(event) => setBatchName(event.target.value)}
                    maxLength={160}
                    aria-invalid={Boolean(fieldErrors.batchName)}
                  />
                  <FieldError message={fieldErrors.batchName} />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="import-status">Attendance status for matched rows</Label>
                  <select
                    id="import-status"
                    className={NATIVE_SELECT_CLASSES}
                    value={status}
                    onChange={(event) =>
                      setStatus(event.target.value as AttendanceEntryStatus)
                    }
                  >
                    {ATTENDANCE_STATUS_OPTIONS.map((option) => (
                      <option key={option.value} value={option.value}>
                        {option.label}
                      </option>
                    ))}
                  </select>
                  <p className="text-xs text-muted-foreground">
                    Applies only to matched rows:{" "}
                    {attendanceStatusLabel(status)}. Skipped rows are never
                    modified.
                  </p>
                </div>
              </div>
            ) : null}
          </>
        ) : null}

        <div className="flex flex-col-reverse gap-2 pt-2 sm:flex-row sm:justify-end">
          <Button type="button" variant="outline" onClick={onClose} disabled={busy}>
            Cancel
          </Button>
          <Button
            type="button"
            onClick={submit}
            disabled={busy || matchedIds.length === 0 || headerError !== null}
          >
            {busy ? (
              <Loader2 className="size-4 animate-spin" />
            ) : (
              <FileUp className="size-4" />
            )}
            Import {matchedIds.length > 0 ? matchedIds.length : ""} matched
            {matchedIds.length === 1 ? " row" : " rows"}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
