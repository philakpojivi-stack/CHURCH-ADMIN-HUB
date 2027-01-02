"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { Loader2, Plus, Save } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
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
  CELL_BAPTISM_STATUS_OPTIONS,
  CELL_WORKFLOW_STATUS_OPTIONS,
} from "@/lib/cells-progress";
import {
  CELL_MEMBER_CATEGORY_OPTIONS,
  CELL_MEMBER_SEX_OPTIONS,
  CELL_SERVICE_TYPE_OPTIONS,
  cellMemberCategoryLabel,
  type CellAttendanceSummary,
  type CellBaptismStatus,
  type CellMember,
  type CellMemberAttendanceMark,
  type CellMemberAttendanceStatus,
  type CellMemberCategory,
  type CellMemberSex,
  type CellServiceType,
  type CellSummary,
  type CellWorkflowStatus,
} from "@/lib/cells-types";
import { todayDateOnly } from "@/lib/validation/common";
import {
  addCellMemberAction,
  createCellAction,
  saveCellMemberAttendanceAction,
  saveCellMemberProgressAction,
  updateCellAction,
  updateCellMemberAction,
} from "@/server/actions/cells";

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
              <Label htmlFor="member-birthday">Birthday</Label>
              <Input
                id="member-birthday"
                type="date"
                value={birthday}
                onChange={(event) => setBirthday(event.target.value)}
                required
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
              <Label htmlFor="member-phone">Phone</Label>
              <Input
                id="member-phone"
                type="tel"
                value={phone}
                onChange={(event) => setPhone(event.target.value)}
                placeholder="0801 234 5678"
                autoComplete="off"
                required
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
  canEditProgress,
  open,
  onOpenChange,
}: {
  cellId: string;
  member: CellMember | null;
  canEditProgress: boolean;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  if (!open || !member) return null;
  return (
    <EditMemberDialogForm
      cellId={cellId}
      member={member}
      canEditProgress={canEditProgress}
      onOpenChange={onOpenChange}
    />
  );
}

function EditMemberDialogForm({
  cellId,
  member,
  canEditProgress,
  onOpenChange,
}: {
  cellId: string;
  member: CellMember;
  canEditProgress: boolean;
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
  const [newMembersSchoolCompleted, setNewMembersSchoolCompleted] = useState(
    member.newMembersSchoolStatus === "completed",
  );
  const [foundationSchoolCompleted, setFoundationSchoolCompleted] = useState(
    member.foundationSchoolStatus === "completed",
  );
  const [discipleshipSchoolCompleted, setDiscipleshipSchoolCompleted] =
    useState(member.discipleshipClassStatus === "completed");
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
        ...(canEditProgress
          ? {
              newMembersSchoolCompleted,
              foundationSchoolCompleted,
              discipleshipSchoolCompleted,
            }
          : {}),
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
            Update this member&apos;s personal and contact details, and tick the
            schools they have completed.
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
              <Label htmlFor="edit-member-birthday">Birthday</Label>
              <Input
                id="edit-member-birthday"
                type="date"
                value={birthday}
                onChange={(event) => setBirthday(event.target.value)}
                required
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
              <Label htmlFor="edit-member-phone">Phone</Label>
              <Input
                id="edit-member-phone"
                type="tel"
                value={phone}
                onChange={(event) => setPhone(event.target.value)}
                autoComplete="off"
                required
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
          {canEditProgress ? (
            <div className="space-y-3 rounded-lg border border-border/70 bg-muted/20 p-3">
              <div>
                <p className="text-sm font-medium text-foreground">
                  Schools completed
                </p>
                <p className="text-xs text-muted-foreground">
                  Tick each school this member has gone through.
                </p>
              </div>
              <div className="space-y-2.5">
                <div className="flex items-center gap-2">
                  <Checkbox
                    id="edit-member-new-members-school"
                    checked={newMembersSchoolCompleted}
                    onCheckedChange={(value) =>
                      setNewMembersSchoolCompleted(value === true)
                    }
                  />
                  <Label
                    htmlFor="edit-member-new-members-school"
                    className="font-normal"
                  >
                    New Members School
                  </Label>
                </div>
                <div className="flex items-center gap-2">
                  <Checkbox
                    id="edit-member-foundation-school"
                    checked={foundationSchoolCompleted}
                    onCheckedChange={(value) =>
                      setFoundationSchoolCompleted(value === true)
                    }
                  />
                  <Label
                    htmlFor="edit-member-foundation-school"
                    className="font-normal"
                  >
                    Foundation School
                  </Label>
                </div>
                <div className="flex items-center gap-2">
                  <Checkbox
                    id="edit-member-discipleship-school"
                    checked={discipleshipSchoolCompleted}
                    onCheckedChange={(value) =>
                      setDiscipleshipSchoolCompleted(value === true)
                    }
                  />
                  <Label
                    htmlFor="edit-member-discipleship-school"
                    className="font-normal"
                  >
                    School of Discipleship
                  </Label>
                </div>
              </div>
            </div>
          ) : null}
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

export function CellMemberProgressDialog({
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
    <CellMemberProgressDialogForm
      cellId={cellId}
      member={member}
      onOpenChange={onOpenChange}
    />
  );
}

function CellMemberProgressDialogForm({
  cellId,
  member,
  onOpenChange,
}: {
  cellId: string;
  member: CellMember;
  onOpenChange: (open: boolean) => void;
}) {
  const router = useRouter();
  const [newMembersSchoolStatus, setNewMembersSchoolStatus] =
    useState<CellWorkflowStatus>(member.newMembersSchoolStatus);
  const [foundationSchoolStatus, setFoundationSchoolStatus] =
    useState<CellWorkflowStatus>(member.foundationSchoolStatus);
  const [discipleshipClassStatus, setDiscipleshipClassStatus] =
    useState<CellWorkflowStatus>(member.discipleshipClassStatus);
  const [baptismStatus, setBaptismStatus] = useState<CellBaptismStatus>(
    member.baptismStatus,
  );
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    setFieldErrors({});
    try {
      const result = await saveCellMemberProgressAction({
        cellId,
        memberId: member.id,
        newMembersSchoolStatus,
        foundationSchoolStatus,
        discipleshipClassStatus,
        baptismStatus,
      });
      if (!result.ok) {
        setFieldErrors(result.fieldErrors ?? {});
        toast.error(result.message);
        return;
      }
      toast.success(result.message ?? "Member progress updated.");
      onOpenChange(false);
      router.refresh();
    } catch {
      toast.error("Could not update member progress. Please try again.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <Dialog open onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Update ministry progress</DialogTitle>
          <DialogDescription>
            Track {member.fullName}&apos;s New Members School, Foundation
            School, School of Discipleship and Baptism status. Baptism and
            Discipleship Schools records also update these statuses
            automatically.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={onSubmit} className="space-y-4" noValidate>
          <div className="space-y-2">
            <Label htmlFor="progress-new-members-school">
              New Members School
            </Label>
            <select
              id="progress-new-members-school"
              value={newMembersSchoolStatus}
              onChange={(event) =>
                setNewMembersSchoolStatus(
                  event.target.value as CellWorkflowStatus,
                )
              }
              className={NATIVE_SELECT_CLASSES}
              aria-invalid={Boolean(fieldErrors.newMembersSchoolStatus)}
            >
              {CELL_WORKFLOW_STATUS_OPTIONS.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
            <FieldError message={fieldErrors.newMembersSchoolStatus} />
          </div>
          <div className="space-y-2">
            <Label htmlFor="progress-foundation-school">
              Foundation School
            </Label>
            <select
              id="progress-foundation-school"
              value={foundationSchoolStatus}
              onChange={(event) =>
                setFoundationSchoolStatus(
                  event.target.value as CellWorkflowStatus,
                )
              }
              className={NATIVE_SELECT_CLASSES}
              aria-invalid={Boolean(fieldErrors.foundationSchoolStatus)}
            >
              {CELL_WORKFLOW_STATUS_OPTIONS.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
            <FieldError message={fieldErrors.foundationSchoolStatus} />
          </div>
          <div className="space-y-2">
            <Label htmlFor="progress-discipleship-class">
              School of Discipleship
            </Label>
            <select
              id="progress-discipleship-class"
              value={discipleshipClassStatus}
              onChange={(event) =>
                setDiscipleshipClassStatus(
                  event.target.value as CellWorkflowStatus,
                )
              }
              className={NATIVE_SELECT_CLASSES}
              aria-invalid={Boolean(fieldErrors.discipleshipClassStatus)}
            >
              {CELL_WORKFLOW_STATUS_OPTIONS.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
            <FieldError message={fieldErrors.discipleshipClassStatus} />
          </div>
          <div className="space-y-2">
            <Label htmlFor="progress-baptism">Baptism</Label>
            <select
              id="progress-baptism"
              value={baptismStatus}
              onChange={(event) =>
                setBaptismStatus(event.target.value as CellBaptismStatus)
              }
              className={NATIVE_SELECT_CLASSES}
              aria-invalid={Boolean(fieldErrors.baptismStatus)}
            >
              {CELL_BAPTISM_STATUS_OPTIONS.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
            <FieldError message={fieldErrors.baptismStatus} />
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
              {saving ? "Saving…" : "Save progress"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function buildStatusMap(
  members: CellMember[],
  marks: CellMemberAttendanceMark[],
  serviceType: CellServiceType,
  serviceDate: string,
): Partial<Record<string, CellMemberAttendanceStatus>> {
  const statuses: Partial<Record<string, CellMemberAttendanceStatus>> = {};
  const memberIds = new Set(members.map((member) => member.id));
  for (const mark of marks) {
    if (
      mark.serviceType === serviceType &&
      mark.serviceDate === serviceDate &&
      memberIds.has(mark.memberId)
    ) {
      statuses[mark.memberId] = mark.status;
    }
  }
  return statuses;
}

export function CellAttendanceTrackerDialog({
  cellId,
  members,
  marks,
  record,
  open,
  onOpenChange,
}: {
  cellId: string;
  members: CellMember[];
  marks: CellMemberAttendanceMark[];
  record: CellAttendanceSummary | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  if (!open) return null;
  return (
    <CellAttendanceTrackerDialogForm
      cellId={cellId}
      members={members}
      marks={marks}
      record={record}
      onOpenChange={onOpenChange}
    />
  );
}

function CellAttendanceTrackerDialogForm({
  cellId,
  members,
  marks,
  record,
  onOpenChange,
}: {
  cellId: string;
  members: CellMember[];
  marks: CellMemberAttendanceMark[];
  record: CellAttendanceSummary | null;
  onOpenChange: (open: boolean) => void;
}) {
  const router = useRouter();
  const initialType = record?.serviceType ?? "sunday_service";
  const initialDate = record?.serviceDate ?? todayDateOnly();
  const [serviceType, setServiceType] = useState<CellServiceType>(initialType);
  const [serviceDate, setServiceDate] = useState(initialDate);
  const [statuses, setStatuses] = useState<
    Partial<Record<string, CellMemberAttendanceStatus>>
  >(() => buildStatusMap(members, marks, initialType, initialDate));
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);

  const presentCount = members.reduce(
    (sum, member) => sum + (statuses[member.id] === "present" ? 1 : 0),
    0,
  );
  const absentCount = members.reduce(
    (sum, member) => sum + (statuses[member.id] === "absent" ? 1 : 0),
    0,
  );
  const unmarkedCount = members.length - presentCount - absentCount;

  function markAll(status: CellMemberAttendanceStatus) {
    const next: Partial<Record<string, CellMemberAttendanceStatus>> = {};
    for (const member of members) next[member.id] = status;
    setStatuses(next);
    setFieldErrors({});
  }

  function setMemberStatus(memberId: string, status: CellMemberAttendanceStatus) {
    setStatuses((current) => ({ ...current, [memberId]: status }));
    setFieldErrors({});
  }

  function changeServiceType(nextType: CellServiceType) {
    setServiceType(nextType);
    setStatuses(buildStatusMap(members, marks, nextType, serviceDate));
  }

  function changeServiceDate(nextDate: string) {
    setServiceDate(nextDate);
    setStatuses(buildStatusMap(members, marks, serviceType, nextDate));
  }

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (members.length === 0) {
      toast.error("Add members to this cell before tracking attendance.");
      return;
    }

    if (members.some((member) => !statuses[member.id])) {
      setFieldErrors({
        entries: "Select Present or Absent for every member before saving.",
      });
      toast.error("Attendance is required for every member.");
      return;
    }

    setSaving(true);
    setFieldErrors({});
    try {
      const result = await saveCellMemberAttendanceAction({
        cellId,
        serviceType,
        serviceDate,
        entries: members.map((member) => ({
          memberId: member.id,
          status: statuses[member.id] as CellMemberAttendanceStatus,
        })),
      });
      if (!result.ok) {
        setFieldErrors(result.fieldErrors ?? {});
        toast.error(result.message);
        return;
      }
      toast.success(result.message ?? "Attendance summary saved.");
      onOpenChange(false);
      router.refresh();
    } catch {
      toast.error("Could not save the attendance summary. Please try again.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <Dialog open onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>
            {record ? "Update attendance summary" : "Track member attendance"}
          </DialogTitle>
          <DialogDescription>
            Mark every member present or absent for the service. Each member is
            required; the attendance summary is calculated from these records.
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
                  changeServiceType(event.target.value as CellServiceType)
                }
                disabled={Boolean(record)}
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
                onChange={(event) => changeServiceDate(event.target.value)}
                disabled={Boolean(record)}
                aria-invalid={Boolean(fieldErrors.serviceDate)}
              />
              <FieldError message={fieldErrors.serviceDate} />
            </div>
          </div>

          {record ? (
            <p className="text-xs text-muted-foreground">
              Delete this summary and track the service again if you need to
              change the service type or date.
            </p>
          ) : null}

          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2">
              <p className="text-[11px] font-medium uppercase tracking-wide text-emerald-700">
                Present
              </p>
              <p className="text-lg font-semibold tabular-nums text-emerald-900">
                {presentCount}
              </p>
            </div>
            <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2">
              <p className="text-[11px] font-medium uppercase tracking-wide text-rose-700">
                Absent
              </p>
              <p className="text-lg font-semibold tabular-nums text-rose-900">
                {absentCount}
              </p>
            </div>
            <div className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2">
              <p className="text-[11px] font-medium uppercase tracking-wide text-amber-800">
                Unmarked
              </p>
              <p className="text-lg font-semibold tabular-nums text-amber-900">
                {unmarkedCount}
              </p>
            </div>
            <div className="rounded-lg border border-border bg-muted/40 px-3 py-2">
              <p className="text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
                Members
              </p>
              <p className="text-lg font-semibold tabular-nums text-foreground">
                {members.length}
              </p>
            </div>
          </div>

          {members.length === 0 ? (
            <p className="rounded-lg border border-dashed border-border px-3 py-5 text-center text-xs text-muted-foreground">
              No members have been added to this cell yet. Add members first,
              then track each member&apos;s attendance.
            </p>
          ) : (
            <div className="space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <Label>Members</Label>
                <div className="flex gap-2">
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => markAll("present")}
                  >
                    Mark all present
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => markAll("absent")}
                  >
                    Mark all absent
                  </Button>
                </div>
              </div>
              <div className="max-h-72 divide-y divide-border overflow-y-auto rounded-lg border border-border">
                {members.map((member) => {
                  const status = statuses[member.id];
                  return (
                    <div
                      key={member.id}
                      className="flex flex-col gap-2 px-3 py-2.5 sm:flex-row sm:items-center sm:justify-between"
                    >
                      <div className="min-w-0">
                        <p className="truncate text-sm font-medium text-foreground">
                          {member.fullName}
                        </p>
                        <p className="text-xs text-muted-foreground">
                          {cellMemberCategoryLabel(member.category)}
                          {member.attendanceTracked > 0
                            ? ` · Cumulative: ${member.attendancePresent} present, ${member.attendanceAbsent} absent across ${member.attendanceTracked} ${
                                member.attendanceTracked === 1
                                  ? "service"
                                  : "services"
                              } (${Math.round(
                                (member.attendancePresent /
                                  member.attendanceTracked) *
                                  100,
                              )}%)`
                            : " · No attendance tracked yet"}
                        </p>
                      </div>
                      <div className="flex shrink-0 gap-1.5">
                        <Button
                          type="button"
                          size="sm"
                          variant={status === "present" ? "default" : "outline"}
                          onClick={() => setMemberStatus(member.id, "present")}
                        >
                          Present
                        </Button>
                        <Button
                          type="button"
                          size="sm"
                          variant={
                            status === "absent" ? "destructive" : "outline"
                          }
                          onClick={() => setMemberStatus(member.id, "absent")}
                        >
                          Absent
                        </Button>
                      </div>
                    </div>
                  );
                })}
              </div>
              <FieldError message={fieldErrors.entries} />
            </div>
          )}

          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
              disabled={saving}
            >
              Cancel
            </Button>
            <Button type="submit" disabled={saving || members.length === 0}>
              {saving ? (
                <Loader2 className="size-4 animate-spin" />
              ) : (
                <Save className="size-4" />
              )}
              {saving ? "Saving…" : "Save attendance summary"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
