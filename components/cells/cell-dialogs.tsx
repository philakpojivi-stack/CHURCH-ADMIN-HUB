"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { Loader2, Plus, Save } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { FieldError, NATIVE_SELECT_CLASSES } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  CELL_MEMBER_CATEGORY_OPTIONS,
  CELL_MEMBER_SEX_OPTIONS,
  CELL_SERVICE_TYPE_OPTIONS,
  type CellAttendanceRecord,
  type CellMember,
  type CellMemberCategory,
  type CellMemberSex,
  type CellServiceType,
  type CellSummary,
} from "@/lib/cells-types";
import { todayDateOnly } from "@/lib/validation/common";
import {
  addCellMemberAction,
  createCellAction,
  saveCellAttendanceAction,
  updateCellAction,
  updateCellMemberAction,
} from "@/server/actions/cells";

function parseCount(value: string): number {
  const trimmed = value.trim();
  if (trimmed === "") return 0;
  if (!/^\d+$/.test(trimmed)) return Number.NaN;
  return Number(trimmed);
}

export function CreateCellDialog({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  if (!open) return null;
  return <CreateCellDialogForm onOpenChange={onOpenChange} />;
}

function CreateCellDialogForm({
  onOpenChange,
}: {
  onOpenChange: (open: boolean) => void;
}) {
  const router = useRouter();
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    setFieldErrors({});
    try {
      const result = await createCellAction({ name, description });
      if (!result.ok) {
        setFieldErrors(result.fieldErrors ?? {});
        toast.error(result.message);
        return;
      }
      toast.success(result.message ?? "Cell created.");
      onOpenChange(false);
      if (result.data?.cellId) {
        router.push(`/cell-ministry/${result.data.cellId}`);
      }
      router.refresh();
    } catch {
      toast.error("Could not create the cell. Please try again.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <Dialog open onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Create a cell</DialogTitle>
          <DialogDescription>
            Name your cell. You can add members and record attendance after it is
            created.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={onSubmit} className="space-y-4" noValidate>
          <div className="space-y-2">
            <Label htmlFor="cell-name">Cell name</Label>
            <Input
              id="cell-name"
              value={name}
              onChange={(event) => setName(event.target.value)}
              placeholder="e.g. Grace Fellowship Cell"
              autoComplete="off"
              aria-invalid={Boolean(fieldErrors.name)}
            />
            <FieldError message={fieldErrors.name} />
          </div>
          <div className="space-y-2">
            <Label htmlFor="cell-description">Description (optional)</Label>
            <Textarea
              id="cell-description"
              value={description}
              onChange={(event) => setDescription(event.target.value)}
              placeholder="Meeting day, area or any helpful note"
              rows={3}
              aria-invalid={Boolean(fieldErrors.description)}
            />
            <FieldError message={fieldErrors.description} />
          </div>
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
              disabled={saving}
            >
              Cancel
            </Button>
            <Button type="submit" disabled={saving}>
              {saving ? (
                <Loader2 className="size-4 animate-spin" />
              ) : (
                <Plus className="size-4" />
              )}
              {saving ? "Creating…" : "Create cell"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export function EditCellDialog({
  cell,
  open,
  onOpenChange,
}: {
  cell: CellSummary;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  if (!open) return null;
  return <EditCellDialogForm cell={cell} onOpenChange={onOpenChange} />;
}

function EditCellDialogForm({
  cell,
  onOpenChange,
}: {
  cell: CellSummary;
  onOpenChange: (open: boolean) => void;
}) {
  const router = useRouter();
  const [name, setName] = useState(cell.name);
  const [description, setDescription] = useState(cell.description ?? "");
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    setFieldErrors({});
    try {
      const result = await updateCellAction({
        cellId: cell.id,
        name,
        description,
      });
      if (!result.ok) {
        setFieldErrors(result.fieldErrors ?? {});
        toast.error(result.message);
        return;
      }
      toast.success(result.message ?? "Cell updated.");
      onOpenChange(false);
      router.refresh();
    } catch {
      toast.error("Could not update the cell. Please try again.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <Dialog open onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Edit cell details</DialogTitle>
          <DialogDescription>Update the cell name or description.</DialogDescription>
        </DialogHeader>
        <form onSubmit={onSubmit} className="space-y-4" noValidate>
          <div className="space-y-2">
            <Label htmlFor="edit-cell-name">Cell name</Label>
            <Input
              id="edit-cell-name"
              value={name}
              onChange={(event) => setName(event.target.value)}
              autoComplete="off"
              aria-invalid={Boolean(fieldErrors.name)}
            />
            <FieldError message={fieldErrors.name} />
          </div>
          <div className="space-y-2">
            <Label htmlFor="edit-cell-description">Description (optional)</Label>
            <Textarea
              id="edit-cell-description"
              value={description}
              onChange={(event) => setDescription(event.target.value)}
              rows={3}
              aria-invalid={Boolean(fieldErrors.description)}
            />
            <FieldError message={fieldErrors.description} />
          </div>
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
              disabled={saving}
            >
              Cancel
            </Button>
            <Button type="submit" disabled={saving}>
              {saving ? (
                <Loader2 className="size-4 animate-spin" />
              ) : (
                <Save className="size-4" />
              )}
              {saving ? "Saving…" : "Save changes"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export function AddMemberDialog({
  cellId,
  open,
  onOpenChange,
}: {
  cellId: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  if (!open) return null;
  return (
    <AddMemberDialogForm cellId={cellId} onOpenChange={onOpenChange} />
  );
}

function AddMemberDialogForm({
  cellId,
  onOpenChange,
}: {
  cellId: string;
  onOpenChange: (open: boolean) => void;
}) {
  const router = useRouter();
  const [fullName, setFullName] = useState("");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [birthday, setBirthday] = useState("");
  const [sex, setSex] = useState<CellMemberSex | "">("");
  const [category, setCategory] = useState<CellMemberCategory | "">("");
  const [occupation, setOccupation] = useState("");
  const [notes, setNotes] = useState("");
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    setFieldErrors({});
    try {
      const result = await addCellMemberAction({
        cellId,
        fullName,
        phone,
        email,
        birthday,
        sex,
        category,
        occupation,
        notes,
      });
      if (!result.ok) {
        setFieldErrors(result.fieldErrors ?? {});
        toast.error(result.message);
        return;
      }
      toast.success(result.message ?? "Member added.");
      onOpenChange(false);
      router.refresh();
    } catch {
      toast.error("Could not add the member. Please try again.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <Dialog open onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Add cell member</DialogTitle>
          <DialogDescription>
            Add a person to this cell&apos;s member list with their personal and
            contact details.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={onSubmit} className="space-y-4" noValidate>
          <div className="space-y-2">
            <Label htmlFor="member-name">Full name</Label>
            <Input
              id="member-name"
              value={fullName}
              onChange={(event) => setFullName(event.target.value)}
              placeholder="e.g. John Adeyemi"
              autoComplete="off"
              aria-invalid={Boolean(fieldErrors.fullName)}
            />
            <FieldError message={fieldErrors.fullName} />
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-2">
              <Label htmlFor="member-birthday">Birthday (optional)</Label>
              <Input
                id="member-birthday"
                type="date"
                value={birthday}
                onChange={(event) => setBirthday(event.target.value)}
                aria-invalid={Boolean(fieldErrors.birthday)}
              />
              <FieldError message={fieldErrors.birthday} />
            </div>
            <div className="space-y-2">
              <Label htmlFor="member-sex">Sex (optional)</Label>
              <select
                id="member-sex"
                value={sex}
                onChange={(event) =>
                  setSex(event.target.value as CellMemberSex | "")
                }
                className={NATIVE_SELECT_CLASSES}
                aria-invalid={Boolean(fieldErrors.sex)}
              >
                <option value="">Select sex</option>
                {CELL_MEMBER_SEX_OPTIONS.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
              <FieldError message={fieldErrors.sex} />
            </div>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-2">
              <Label htmlFor="member-category">Category (optional)</Label>
              <select
                id="member-category"
                value={category}
                onChange={(event) =>
                  setCategory(event.target.value as CellMemberCategory | "")
                }
                className={NATIVE_SELECT_CLASSES}
                aria-invalid={Boolean(fieldErrors.category)}
              >
                <option value="">Select category</option>
                {CELL_MEMBER_CATEGORY_OPTIONS.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
              <FieldError message={fieldErrors.category} />
            </div>
            <div className="space-y-2">
              <Label htmlFor="member-occupation">Occupation (optional)</Label>
              <Input
                id="member-occupation"
                value={occupation}
                onChange={(event) => setOccupation(event.target.value)}
                placeholder="e.g. Teacher, Trader, Student"
                autoComplete="off"
                aria-invalid={Boolean(fieldErrors.occupation)}
              />
              <FieldError message={fieldErrors.occupation} />
            </div>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-2">
              <Label htmlFor="member-phone">Phone (optional)</Label>
              <Input
                id="member-phone"
                type="tel"
                value={phone}
                onChange={(event) => setPhone(event.target.value)}
                placeholder="0801 234 5678"
                autoComplete="off"
                aria-invalid={Boolean(fieldErrors.phone)}
              />
              <FieldError message={fieldErrors.phone} />
            </div>
            <div className="space-y-2">
              <Label htmlFor="member-email">Email (optional)</Label>
              <Input
                id="member-email"
                type="email"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                placeholder="name@example.com"
                autoComplete="off"
                aria-invalid={Boolean(fieldErrors.email)}
              />
              <FieldError message={fieldErrors.email} />
            </div>
          </div>
          <div className="space-y-2">
            <Label htmlFor="member-notes">Notes (optional)</Label>
            <Textarea
              id="member-notes"
              value={notes}
              onChange={(event) => setNotes(event.target.value)}
              placeholder="Address, area or pastoral note"
              rows={2}
              aria-invalid={Boolean(fieldErrors.notes)}
            />
            <FieldError message={fieldErrors.notes} />
          </div>
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
              disabled={saving}
            >
              Cancel
            </Button>
            <Button type="submit" disabled={saving}>
              {saving ? (
                <Loader2 className="size-4 animate-spin" />
              ) : (
                <Plus className="size-4" />
              )}
              {saving ? "Adding…" : "Add member"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export function EditMemberDialog({
  cellId,
  member,
  open,
  onOpenChange,
}: {
  cellId: string;
  member: CellMember | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  if (!open || !member) return null;
  return (
    <EditMemberDialogForm
      cellId={cellId}
      member={member}
      onOpenChange={onOpenChange}
    />
  );
}

function EditMemberDialogForm({
  cellId,
  member,
  onOpenChange,
}: {
  cellId: string;
  member: CellMember;
  onOpenChange: (open: boolean) => void;
}) {
  const router = useRouter();
  const [fullName, setFullName] = useState(member.fullName);
  const [phone, setPhone] = useState(member.phone ?? "");
  const [email, setEmail] = useState(member.email ?? "");
  const [birthday, setBirthday] = useState(member.birthday ?? "");
  const [sex, setSex] = useState<CellMemberSex | "">(member.sex ?? "");
  const [category, setCategory] = useState<CellMemberCategory | "">(
    member.category ?? "",
  );
  const [occupation, setOccupation] = useState(member.occupation ?? "");
  const [notes, setNotes] = useState(member.notes ?? "");
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!member) return;
    setSaving(true);
    setFieldErrors({});
    try {
      const result = await updateCellMemberAction({
        cellId,
        memberId: member.id,
        fullName,
        phone,
        email,
        birthday,
        sex,
        category,
        occupation,
        notes,
      });
      if (!result.ok) {
        setFieldErrors(result.fieldErrors ?? {});
        toast.error(result.message);
        return;
      }
      toast.success(result.message ?? "Member details updated.");
      onOpenChange(false);
      router.refresh();
    } catch {
      toast.error("Could not update the member. Please try again.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <Dialog open onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Edit cell member</DialogTitle>
          <DialogDescription>
            Update this member&apos;s personal, contact and occupation details.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={onSubmit} className="space-y-4" noValidate>
          <div className="space-y-2">
            <Label htmlFor="edit-member-name">Full name</Label>
            <Input
              id="edit-member-name"
              value={fullName}
              onChange={(event) => setFullName(event.target.value)}
              autoComplete="off"
              aria-invalid={Boolean(fieldErrors.fullName)}
            />
            <FieldError message={fieldErrors.fullName} />
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-2">
              <Label htmlFor="edit-member-birthday">Birthday (optional)</Label>
              <Input
                id="edit-member-birthday"
                type="date"
                value={birthday}
                onChange={(event) => setBirthday(event.target.value)}
                aria-invalid={Boolean(fieldErrors.birthday)}
              />
              <FieldError message={fieldErrors.birthday} />
            </div>
            <div className="space-y-2">
              <Label htmlFor="edit-member-sex">Sex (optional)</Label>
              <select
                id="edit-member-sex"
                value={sex}
                onChange={(event) =>
                  setSex(event.target.value as CellMemberSex | "")
                }
                className={NATIVE_SELECT_CLASSES}
                aria-invalid={Boolean(fieldErrors.sex)}
              >
                <option value="">Select sex</option>
                {CELL_MEMBER_SEX_OPTIONS.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
              <FieldError message={fieldErrors.sex} />
            </div>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-2">
              <Label htmlFor="edit-member-category">Category (optional)</Label>
              <select
                id="edit-member-category"
                value={category}
                onChange={(event) =>
                  setCategory(event.target.value as CellMemberCategory | "")
                }
                className={NATIVE_SELECT_CLASSES}
                aria-invalid={Boolean(fieldErrors.category)}
              >
                <option value="">Select category</option>
                {CELL_MEMBER_CATEGORY_OPTIONS.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
              <FieldError message={fieldErrors.category} />
            </div>
            <div className="space-y-2">
              <Label htmlFor="edit-member-occupation">Occupation (optional)</Label>
              <Input
                id="edit-member-occupation"
                value={occupation}
                onChange={(event) => setOccupation(event.target.value)}
                placeholder="e.g. Teacher, Trader, Student"
                autoComplete="off"
                aria-invalid={Boolean(fieldErrors.occupation)}
              />
              <FieldError message={fieldErrors.occupation} />
            </div>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-2">
              <Label htmlFor="edit-member-phone">Phone (optional)</Label>
              <Input
                id="edit-member-phone"
                type="tel"
                value={phone}
                onChange={(event) => setPhone(event.target.value)}
                autoComplete="off"
                aria-invalid={Boolean(fieldErrors.phone)}
              />
              <FieldError message={fieldErrors.phone} />
            </div>
            <div className="space-y-2">
              <Label htmlFor="edit-member-email">Email (optional)</Label>
              <Input
                id="edit-member-email"
                type="email"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                autoComplete="off"
                aria-invalid={Boolean(fieldErrors.email)}
              />
              <FieldError message={fieldErrors.email} />
            </div>
          </div>
          <div className="space-y-2">
            <Label htmlFor="edit-member-notes">Notes (optional)</Label>
            <Textarea
              id="edit-member-notes"
              value={notes}
              onChange={(event) => setNotes(event.target.value)}
              rows={2}
              aria-invalid={Boolean(fieldErrors.notes)}
            />
            <FieldError message={fieldErrors.notes} />
          </div>
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
              disabled={saving}
            >
              Cancel
            </Button>
            <Button type="submit" disabled={saving}>
              {saving ? (
                <Loader2 className="size-4 animate-spin" />
              ) : (
                <Save className="size-4" />
              )}
              {saving ? "Saving…" : "Save changes"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export function CellAttendanceDialog({
  cellId,
  record,
  open,
  onOpenChange,
}: {
  cellId: string;
  record: CellAttendanceRecord | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  if (!open) return null;
  return (
    <CellAttendanceDialogForm
      cellId={cellId}
      record={record}
      onOpenChange={onOpenChange}
    />
  );
}

function CellAttendanceDialogForm({
  cellId,
  record,
  onOpenChange,
}: {
  cellId: string;
  record: CellAttendanceRecord | null;
  onOpenChange: (open: boolean) => void;
}) {
  const router = useRouter();
  const [serviceType, setServiceType] = useState<CellServiceType>(
    record?.serviceType ?? "sunday_service",
  );
  const [serviceDate, setServiceDate] = useState(
    record?.serviceDate ?? todayDateOnly(),
  );
  const [male, setMale] = useState(String(record?.maleCount ?? 0));
  const [female, setFemale] = useState(String(record?.femaleCount ?? 0));
  const [teens, setTeens] = useState(String(record?.teensCount ?? 0));
  const [children, setChildren] = useState(String(record?.childrenCount ?? 0));
  const [firstTimers, setFirstTimers] = useState(
    String(record?.firstTimersCount ?? 0),
  );
  const [notes, setNotes] = useState(record?.notes ?? "");
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);

  const parsed = {
    maleCount: parseCount(male),
    femaleCount: parseCount(female),
    teensCount: parseCount(teens),
    childrenCount: parseCount(children),
    firstTimersCount: parseCount(firstTimers),
  };
  const totalPreview = [
    parsed.maleCount,
    parsed.femaleCount,
    parsed.teensCount,
    parsed.childrenCount,
  ].every(Number.isFinite)
    ? parsed.maleCount + parsed.femaleCount + parsed.teensCount + parsed.childrenCount
    : null;

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    const nextErrors: Record<string, string> = {};
    if (!Number.isFinite(parsed.maleCount)) nextErrors.maleCount = "Enter a whole number.";
    if (!Number.isFinite(parsed.femaleCount))
      nextErrors.femaleCount = "Enter a whole number.";
    if (!Number.isFinite(parsed.teensCount)) nextErrors.teensCount = "Enter a whole number.";
    if (!Number.isFinite(parsed.childrenCount))
      nextErrors.childrenCount = "Enter a whole number.";
    if (!Number.isFinite(parsed.firstTimersCount)) {
      nextErrors.firstTimersCount = "Enter a whole number.";
    } else if ((totalPreview ?? 0) < parsed.firstTimersCount) {
      nextErrors.firstTimersCount = "First timers cannot exceed the total attendance.";
    }
    if (Object.keys(nextErrors).length > 0) {
      setFieldErrors(nextErrors);
      toast.error("Please check the highlighted attendance fields.");
      return;
    }

    setSaving(true);
    setFieldErrors({});
    try {
      const result = await saveCellAttendanceAction({
        cellId,
        serviceType,
        serviceDate,
        ...parsed,
        notes,
      });
      if (!result.ok) {
        setFieldErrors(result.fieldErrors ?? {});
        toast.error(result.message);
        return;
      }
      toast.success(result.message ?? "Cell attendance saved.");
      onOpenChange(false);
      router.refresh();
    } catch {
      toast.error("Could not save the attendance record. Please try again.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <Dialog open onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>
            {record ? "Edit cell attendance" : "Record cell attendance"}
          </DialogTitle>
          <DialogDescription>
            Record attendance for Sunday, Wednesday or a special programme by date.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={onSubmit} className="space-y-4" noValidate>
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-2">
              <Label htmlFor="attendance-service">Service type</Label>
              <select
                id="attendance-service"
                value={serviceType}
                onChange={(event) =>
                  setServiceType(event.target.value as CellServiceType)
                }
                className={NATIVE_SELECT_CLASSES}
                aria-invalid={Boolean(fieldErrors.serviceType)}
              >
                {CELL_SERVICE_TYPE_OPTIONS.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
              <FieldError message={fieldErrors.serviceType} />
            </div>
            <div className="space-y-2">
              <Label htmlFor="attendance-date">Date</Label>
              <Input
                id="attendance-date"
                type="date"
                value={serviceDate}
                onChange={(event) => setServiceDate(event.target.value)}
                aria-invalid={Boolean(fieldErrors.serviceDate)}
              />
              <FieldError message={fieldErrors.serviceDate} />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            {(
              [
                ["male", "Male", male, setMale, fieldErrors.maleCount],
                ["female", "Female", female, setFemale, fieldErrors.femaleCount],
                ["teens", "Teens", teens, setTeens, fieldErrors.teensCount],
                ["children", "Children", children, setChildren, fieldErrors.childrenCount],
                [
                  "first-timers",
                  "First timers",
                  firstTimers,
                  setFirstTimers,
                  fieldErrors.firstTimersCount,
                ],
              ] as const
            ).map(([id, label, value, setter, error]) => (
              <div key={id} className="space-y-2">
                <Label htmlFor={`attendance-${id}`}>{label}</Label>
                <Input
                  id={`attendance-${id}`}
                  type="number"
                  min={0}
                  step={1}
                  inputMode="numeric"
                  value={value}
                  onChange={(event) => setter(event.target.value)}
                  aria-invalid={Boolean(error)}
                />
                <FieldError message={error} />
              </div>
            ))}
          </div>

          <div className="flex items-center justify-between rounded-lg border border-border bg-muted/40 px-3 py-2 text-sm">
            <span className="text-muted-foreground">Total attendance</span>
            <span className="font-semibold text-foreground">
              {totalPreview === null ? "—" : totalPreview}
            </span>
          </div>

          <div className="space-y-2">
            <Label htmlFor="attendance-notes">Notes (optional)</Label>
            <Textarea
              id="attendance-notes"
              value={notes}
              onChange={(event) => setNotes(event.target.value)}
              rows={2}
              aria-invalid={Boolean(fieldErrors.notes)}
            />
            <FieldError message={fieldErrors.notes} />
          </div>

          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
              disabled={saving}
            >
              Cancel
            </Button>
            <Button type="submit" disabled={saving}>
              {saving ? (
                <Loader2 className="size-4 animate-spin" />
              ) : (
                <Save className="size-4" />
              )}
              {saving ? "Saving…" : record ? "Save changes" : "Record attendance"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
