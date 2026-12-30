"use client";

import { useRouter } from "next/navigation";
import { useMemo, useState, useTransition } from "react";
import { Calendar, MapPin, Pencil, Plus, Users } from "lucide-react";
import { toast } from "sonner";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Textarea } from "@/components/ui/textarea";
import type { UserOption } from "@/lib/evangelism-types";
import { formatDateShort } from "@/lib/format";
import {
  PROGRAMME_ASSIGNMENT_STATUS_LABELS,
  PROGRAMME_STATUS_BADGE,
  PROGRAMME_STATUS_LABELS,
  PROGRAMME_TYPE_LABELS,
} from "@/lib/operations";
import type {
  ProgrammeAssignmentRow,
  ProgrammeRow,
  ProgrammeStatus,
  ProgrammeType,
} from "@/lib/operations-types";
import {
  saveProgrammeAction,
  saveProgrammeAssignmentAction,
} from "@/server/actions/operations";

type Props = {
  programmes: ProgrammeRow[];
  assignments: ProgrammeAssignmentRow[];
  users: UserOption[];
  canManage: boolean;
  todayIso: string;
};

export function ProgrammesWorkspace({
  programmes,
  assignments,
  users,
  canManage,
  todayIso,
}: Props) {
  const router = useRouter();
  const [view, setView] = useState<"agenda" | "register" | "assignments">(
    "agenda",
  );
  const [progOpen, setProgOpen] = useState(false);
  const [editingProg, setEditingProg] = useState<ProgrammeRow | null>(null);
  const [assignOpen, setAssignOpen] = useState(false);

  const upcoming = useMemo(
    () =>
      programmes.filter(
        (p) =>
          p.programmeStatus === "planned" ||
          p.programmeStatus === "in_progress",
      ),
    [programmes],
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border/80 pb-3">
        <div className="flex gap-1.5">
          {[
            { k: "agenda", l: "Agenda & Calendar" },
            { k: "register", l: "Programme Register" },
            { k: "assignments", l: "Coordinator Assignments" },
          ].map((t) => (
            <button
              key={t.k}
              type="button"
              onClick={() => setView(t.k as typeof view)}
              className={`rounded-lg px-3.5 py-2 text-sm font-medium transition-colors ${
                view === t.k
                  ? "bg-primary text-primary-foreground shadow-xs"
                  : "text-muted-foreground hover:bg-muted hover:text-foreground"
              }`}
            >
              {t.l}
            </button>
          ))}
        </div>

        {canManage && (
          <div className="flex gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={() => setAssignOpen(true)}
            >
              <Users className="mr-1.5 size-4" />
              Assign coordinator
            </Button>
            <Button
              size="sm"
              onClick={() => {
                setEditingProg(null);
                setProgOpen(true);
              }}
            >
              <Plus className="mr-1.5 size-4" />
              New programme
            </Button>
          </div>
        )}
      </div>

      {view === "agenda" && (
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {upcoming.length === 0 ? (
            <Card className="md:col-span-2 lg:col-span-3">
              <CardContent className="py-8 text-center text-sm text-muted-foreground">
                No upcoming or active programmes scheduled.
              </CardContent>
            </Card>
          ) : (
            upcoming.map((p) => (
              <Card key={p.id} className="flex flex-col justify-between">
                <CardHeader className="pb-3">
                  <div className="flex items-start justify-between gap-2">
                    <Badge
                      variant="outline"
                      className={PROGRAMME_STATUS_BADGE[p.programmeStatus]}
                    >
                      {PROGRAMME_STATUS_LABELS[p.programmeStatus]}
                    </Badge>
                    <span className="text-xs text-muted-foreground">
                      {PROGRAMME_TYPE_LABELS[p.programmeType]}
                    </span>
                  </div>
                  <CardTitle className="mt-2 text-base">
                    {p.programmeName}
                  </CardTitle>
                  <CardDescription className="flex items-center gap-1.5 text-xs">
                    <Calendar className="size-3.5" />
                    {formatDateShort(p.startDate)}
                    {p.endDate ? ` – ${formatDateShort(p.endDate)}` : ""}
                  </CardDescription>
                </CardHeader>
                <CardContent className="space-y-2 text-xs text-muted-foreground">
                  {p.venue && (
                    <div className="flex items-center gap-1.5">
                      <MapPin className="size-3.5" />
                      {p.venue}
                    </div>
                  )}
                  <div>Coordinator: {p.coordinatorName ?? "Unassigned"}</div>
                  {p.description && (
                    <p className="line-clamp-2 pt-1 text-foreground/80">
                      {p.description}
                    </p>
                  )}
                </CardContent>
              </Card>
            ))
          )}
        </div>
      )}

      {view === "register" && (
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Programme Register</CardTitle>
            <CardDescription>
              All church programmes, venues and coordinating offices.
            </CardDescription>
          </CardHeader>
          <CardContent>
            {programmes.length === 0 ? (
              <p className="py-6 text-center text-sm text-muted-foreground">
                No programmes recorded yet.
              </p>
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Programme</TableHead>
                    <TableHead>Type</TableHead>
                    <TableHead>Dates</TableHead>
                    <TableHead>Venue</TableHead>
                    <TableHead>Coordinator</TableHead>
                    <TableHead>Status</TableHead>
                    {canManage && <TableHead className="w-16" />}
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {programmes.map((p) => (
                    <TableRow key={p.id}>
                      <TableCell className="font-medium">
                        {p.programmeName}
                      </TableCell>
                      <TableCell>
                        {PROGRAMME_TYPE_LABELS[p.programmeType]}
                      </TableCell>
                      <TableCell>
                        {formatDateShort(p.startDate)}
                        {p.endDate ? ` – ${formatDateShort(p.endDate)}` : ""}
                      </TableCell>
                      <TableCell>{p.venue ?? "—"}</TableCell>
                      <TableCell>{p.coordinatorName ?? "—"}</TableCell>
                      <TableCell>
                        <Badge
                          variant="outline"
                          className={PROGRAMME_STATUS_BADGE[p.programmeStatus]}
                        >
                          {PROGRAMME_STATUS_LABELS[p.programmeStatus]}
                        </Badge>
                      </TableCell>
                      {canManage && (
                        <TableCell>
                          <Button
                            variant="ghost"
                            size="icon"
                            onClick={() => {
                              setEditingProg(p);
                              setProgOpen(true);
                            }}
                          >
                            <Pencil className="size-4" />
                          </Button>
                        </TableCell>
                      )}
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
          </CardContent>
        </Card>
      )}

      {view === "assignments" && (
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Coordinator Assignments</CardTitle>
            <CardDescription>
              Assigned responsibilities for programme preparation.
            </CardDescription>
          </CardHeader>
          <CardContent>
            {assignments.length === 0 ? (
              <p className="py-6 text-center text-sm text-muted-foreground">
                No programme assignments yet.
              </p>
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Programme</TableHead>
                    <TableHead>Assigned To</TableHead>
                    <TableHead>Responsibility</TableHead>
                    <TableHead>Status</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {assignments.map((a) => (
                    <TableRow key={a.id}>
                      <TableCell className="font-medium">
                        {a.programmeName}
                      </TableCell>
                      <TableCell>{a.assignedUserName ?? "—"}</TableCell>
                      <TableCell>{a.responsibility}</TableCell>
                      <TableCell>
                        {PROGRAMME_ASSIGNMENT_STATUS_LABELS[a.status]}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
          </CardContent>
        </Card>
      )}

      <ProgrammeDialog
        key={editingProg?.id ?? (progOpen ? "new-prog" : "closed-prog")}
        open={progOpen}
        onOpenChange={setProgOpen}
        programme={editingProg}
        users={users}
        todayIso={todayIso}
        onSaved={() => router.refresh()}
      />

      <ProgrammeAssignmentDialog
        key={assignOpen ? "open-pa" : "closed-pa"}
        open={assignOpen}
        onOpenChange={setAssignOpen}
        programmes={programmes}
        users={users}
        onSaved={() => router.refresh()}
      />
    </div>
  );
}

function ProgrammeDialog({
  open,
  onOpenChange,
  programme,
  users,
  todayIso,
  onSaved,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  programme: ProgrammeRow | null;
  users: UserOption[];
  todayIso: string;
  onSaved: () => void;
}) {
  const [pending, startTransition] = useTransition();
  const [programmeName, setProgrammeName] = useState(
    programme?.programmeName ?? "",
  );
  const [programmeType, setProgrammeType] = useState<ProgrammeType>(
    programme?.programmeType ?? "special_programme",
  );
  const [startDate, setStartDate] = useState(
    programme?.startDate ? programme.startDate.slice(0, 10) : todayIso,
  );
  const [endDate, setEndDate] = useState(
    programme?.endDate ? programme.endDate.slice(0, 10) : "",
  );
  const [venue, setVenue] = useState(programme?.venue ?? "");
  const [coordinatingOffice, setCoordinatingOffice] = useState(
    programme?.coordinatingOffice ?? "",
  );
  const [coordinatorId, setCoordinatorId] = useState(
    programme?.coordinatorId ?? "",
  );
  const [programmeStatus, setProgrammeStatus] = useState<ProgrammeStatus>(
    programme?.programmeStatus ?? "planned",
  );
  const [description, setDescription] = useState(programme?.description ?? "");

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    startTransition(async () => {
      const res = await saveProgrammeAction({
        id: programme?.id,
        programmeName,
        programmeType,
        startDate,
        endDate,
        venue,
        coordinatingOffice,
        coordinatorId,
        programmeStatus,
        description,
      });
      if (!res.ok) {
        toast.error(res.message);
        return;
      }
      toast.success(res.message ?? "Programme saved.");
      onOpenChange(false);
      onSaved();
    });
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>
            {programme ? "Edit programme" : "New church programme"}
          </DialogTitle>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="pr-name">Programme name</Label>
            <Input
              id="pr-name"
              required
              value={programmeName}
              onChange={(e) => setProgrammeName(e.target.value)}
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label>Type</Label>
              <Select
                value={programmeType}
                onValueChange={(v) => setProgrammeType(v as ProgrammeType)}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {Object.entries(PROGRAMME_TYPE_LABELS).map(([k, l]) => (
                    <SelectItem key={k} value={k}>
                      {l}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label>Status</Label>
              <Select
                value={programmeStatus}
                onValueChange={(v) => setProgrammeStatus(v as ProgrammeStatus)}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {Object.entries(PROGRAMME_STATUS_LABELS).map(([k, l]) => (
                    <SelectItem key={k} value={k}>
                      {l}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label htmlFor="pr-start">Start date</Label>
              <Input
                id="pr-start"
                type="date"
                required
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="pr-end">End date (optional)</Label>
              <Input
                id="pr-end"
                type="date"
                value={endDate}
                onChange={(e) => setEndDate(e.target.value)}
              />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label htmlFor="pr-venue">Venue</Label>
              <Input
                id="pr-venue"
                value={venue}
                onChange={(e) => setVenue(e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="pr-office">Coordinating office</Label>
              <Input
                id="pr-office"
                value={coordinatingOffice}
                onChange={(e) => setCoordinatingOffice(e.target.value)}
              />
            </div>
          </div>
          <div className="space-y-1.5">
            <Label>Coordinator</Label>
            <Select
              value={coordinatorId || "none"}
              onValueChange={(v) => setCoordinatorId(v === "none" ? "" : v)}
            >
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="none">Unassigned</SelectItem>
                {users.map((u) => (
                  <SelectItem key={u.id} value={u.id}>
                    {u.fullName}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="pr-desc">Description</Label>
            <Textarea
              id="pr-desc"
              rows={2}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
            />
          </div>
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
            >
              Cancel
            </Button>
            <Button type="submit" disabled={pending}>
              {pending ? "Saving..." : "Save programme"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function ProgrammeAssignmentDialog({
  open,
  onOpenChange,
  programmes,
  users,
  onSaved,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  programmes: ProgrammeRow[];
  users: UserOption[];
  onSaved: () => void;
}) {
  const [pending, startTransition] = useTransition();
  const [programmeId, setProgrammeId] = useState("");
  const [assignedUserId, setAssignedUserId] = useState("");
  const [responsibility, setResponsibility] = useState("");

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    startTransition(async () => {
      const res = await saveProgrammeAssignmentAction({
        programmeId,
        assignedUserId,
        responsibility,
      });
      if (!res.ok) {
        toast.error(res.message);
        return;
      }
      toast.success(res.message ?? "Coordinator assigned.");
      onOpenChange(false);
      onSaved();
    });
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>Assign programme coordinator</DialogTitle>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-1.5">
            <Label>Programme</Label>
            <Select value={programmeId} onValueChange={setProgrammeId}>
              <SelectTrigger>
                <SelectValue placeholder="Select programme..." />
              </SelectTrigger>
              <SelectContent>
                {programmes.map((p) => (
                  <SelectItem key={p.id} value={p.id}>
                    {p.programmeName}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1.5">
            <Label>Administrator</Label>
            <Select value={assignedUserId} onValueChange={setAssignedUserId}>
              <SelectTrigger>
                <SelectValue placeholder="Select administrator..." />
              </SelectTrigger>
              <SelectContent>
                {users.map((u) => (
                  <SelectItem key={u.id} value={u.id}>
                    {u.fullName}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="pa-resp">Responsibility</Label>
            <Input
              id="pa-resp"
              required
              value={responsibility}
              onChange={(e) => setResponsibility(e.target.value)}
              placeholder="e.g. Logistics & Ushering coordination"
            />
          </div>
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              disabled={pending || !programmeId || !assignedUserId}
            >
              {pending ? "Saving..." : "Assign"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
