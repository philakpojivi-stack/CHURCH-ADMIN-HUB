"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  CalendarDays,
  Pencil,
  Plus,
  Trash2,
  UserPlus,
  Users,
  UsersRound,
} from "lucide-react";
import { toast } from "sonner";

import {
  AddMemberDialog,
  CellAttendanceDialog,
  EditCellDialog,
  EditMemberDialog,
} from "@/components/cells/cell-dialogs";
import { PageHeader } from "@/components/layout/page-header";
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
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  cellMemberCategoryLabel,
  cellMemberSexLabel,
  cellServiceTypeLabel,
  type CellAttendanceRecord,
  type CellMember,
  type CellSummary,
} from "@/lib/cells-types";
import { formatDateShort } from "@/lib/format";
import {
  deleteCellAttendanceAction,
  removeCellMemberAction,
} from "@/server/actions/cells";

export function CellDetailView({
  cell,
  members,
  attendance,
  canManage,
  isOversight,
}: {
  cell: CellSummary;
  members: CellMember[];
  attendance: CellAttendanceRecord[];
  canManage: boolean;
  isOversight: boolean;
}) {
  const router = useRouter();
  const [editOpen, setEditOpen] = useState(false);
  const [addMemberOpen, setAddMemberOpen] = useState(false);
  const [editingMember, setEditingMember] = useState<CellMember | null>(null);
  const [attendanceOpen, setAttendanceOpen] = useState(false);
  const [editingAttendance, setEditingAttendance] =
    useState<CellAttendanceRecord | null>(null);
  const [removingMemberId, setRemovingMemberId] = useState<string | null>(null);
  const [deletingAttendanceId, setDeletingAttendanceId] = useState<string | null>(
    null,
  );

  const totalAttendance = attendance.reduce((sum, record) => sum + record.totalCount, 0);

  async function removeMember(member: CellMember) {
    if (
      !window.confirm(`Remove ${member.fullName} from “${cell.name}”?`)
    ) {
      return;
    }
    setRemovingMemberId(member.id);
    try {
      const result = await removeCellMemberAction({
        cellId: cell.id,
        memberId: member.id,
      });
      if (!result.ok) {
        toast.error(result.message);
        return;
      }
      toast.success(result.message ?? "Member removed.");
      router.refresh();
    } catch {
      toast.error("Could not remove the member. Please try again.");
    } finally {
      setRemovingMemberId(null);
    }
  }

  async function deleteAttendance(record: CellAttendanceRecord) {
    if (
      !window.confirm(
        `Delete the ${cellServiceTypeLabel(record.serviceType)} attendance for ${formatDateShort(record.serviceDate)}?`,
      )
    ) {
      return;
    }
    setDeletingAttendanceId(record.id);
    try {
      const result = await deleteCellAttendanceAction({
        cellId: cell.id,
        attendanceId: record.id,
      });
      if (!result.ok) {
        toast.error(result.message);
        return;
      }
      toast.success(result.message ?? "Attendance record deleted.");
      router.refresh();
    } catch {
      toast.error("Could not delete the attendance record. Please try again.");
    } finally {
      setDeletingAttendanceId(null);
    }
  }

  const leaderLabel = isOversight
    ? `${cell.leaderName}${cell.leaderEmail ? ` · ${cell.leaderEmail}` : ""}`
    : "You";

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <PageHeader
        title={cell.name}
        description={
          cell.description
            ? `${cell.description} · Cell leader: ${leaderLabel}`
            : `Cell leader: ${leaderLabel}`
        }
        actions={
          <>
            <Button asChild variant="outline">
              <Link href="/cell-ministry">
                <ArrowLeft className="size-4" />
                All cells
              </Link>
            </Button>
            {canManage ? (
              <Button variant="outline" onClick={() => setEditOpen(true)}>
                <Pencil className="size-4" />
                Edit cell
              </Button>
            ) : null}
          </>
        }
      />

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card className="shadow-sm">
          <CardHeader className="pb-1">
            <CardDescription className="flex items-center gap-1.5 text-xs font-medium uppercase tracking-wide">
              <Users className="size-3.5" />
              Members
            </CardDescription>
            <CardTitle className="text-2xl">{members.length}</CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-xs text-muted-foreground">In this cell</p>
          </CardContent>
        </Card>
        <Card className="shadow-sm">
          <CardHeader className="pb-1">
            <CardDescription className="flex items-center gap-1.5 text-xs font-medium uppercase tracking-wide">
              <CalendarDays className="size-3.5" />
              Attendance records
            </CardDescription>
            <CardTitle className="text-2xl">{attendance.length}</CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-xs text-muted-foreground">
              Sunday, Wednesday and special programmes
            </p>
          </CardContent>
        </Card>
        <Card className="shadow-sm">
          <CardHeader className="pb-1">
            <CardDescription className="flex items-center gap-1.5 text-xs font-medium uppercase tracking-wide">
              <UsersRound className="size-3.5" />
              Total attendance
            </CardDescription>
            <CardTitle className="text-2xl">{totalAttendance}</CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-xs text-muted-foreground">Sum of recorded headcounts</p>
          </CardContent>
        </Card>
        <Card className="shadow-sm">
          <CardHeader className="pb-1">
            <CardDescription className="flex items-center gap-1.5 text-xs font-medium uppercase tracking-wide">
              <CalendarDays className="size-3.5" />
              Last recorded
            </CardDescription>
            <CardTitle className="text-2xl">
              {formatDateShort(cell.lastAttendanceDate)}
            </CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-xs text-muted-foreground">Most recent service date</p>
          </CardContent>
        </Card>
      </div>

      <Card className="shadow-sm">
        <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
          <div className="space-y-1">
            <CardTitle className="text-base">Cell members</CardTitle>
            <CardDescription>
              People in this cell. Add members with their personal and contact
              details so the cell leader and Super Administrator can follow up.
            </CardDescription>
          </div>
          {canManage ? (
            <Button size="sm" onClick={() => setAddMemberOpen(true)}>
              <UserPlus className="size-4" />
              Add member
            </Button>
          ) : null}
        </CardHeader>
        <CardContent className="p-0">
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow className="bg-muted/50 hover:bg-muted/50">
                  <TableHead className="pl-4">Member</TableHead>
                  <TableHead>Sex</TableHead>
                  <TableHead>Category</TableHead>
                  <TableHead>Birthday</TableHead>
                  <TableHead>Occupation</TableHead>
                  <TableHead>Contact</TableHead>
                  <TableHead>Notes</TableHead>
                  <TableHead>Added</TableHead>
                  {canManage ? (
                    <TableHead className="pr-4 text-right">Actions</TableHead>
                  ) : null}
                </TableRow>
              </TableHeader>
              <TableBody>
                {members.length === 0 ? (
                  <TableRow>
                    <TableCell
                      colSpan={canManage ? 9 : 8}
                      className="px-4 py-10 text-center text-sm text-muted-foreground"
                    >
                      <Users className="mx-auto mb-2 size-6 text-muted-foreground/60" />
                      No members added to this cell yet.
                    </TableCell>
                  </TableRow>
                ) : (
                  members.map((member) => (
                    <TableRow key={member.id} className="align-top">
                      <TableCell className="pl-4 text-sm font-medium text-foreground">
                        {member.fullName}
                      </TableCell>
                      <TableCell className="text-sm text-muted-foreground">
                        {cellMemberSexLabel(member.sex)}
                      </TableCell>
                      <TableCell className="text-sm text-muted-foreground">
                        {cellMemberCategoryLabel(member.category)}
                      </TableCell>
                      <TableCell className="whitespace-nowrap text-sm text-muted-foreground">
                        {formatDateShort(member.birthday)}
                      </TableCell>
                      <TableCell className="text-sm text-muted-foreground">
                        {member.occupation ?? "—"}
                      </TableCell>
                      <TableCell className="text-xs text-muted-foreground">
                        {member.phone ? <p>{member.phone}</p> : null}
                        {member.email ? <p>{member.email}</p> : null}
                        {!member.phone && !member.email ? "No contact details" : null}
                      </TableCell>
                      <TableCell className="max-w-xs text-xs text-muted-foreground">
                        {member.notes ?? "—"}
                      </TableCell>
                      <TableCell className="text-xs text-muted-foreground">
                        {formatDateShort(member.createdAt)}
                      </TableCell>
                      {canManage ? (
                        <TableCell className="pr-4 text-right">
                          <div className="flex justify-end gap-1.5">
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() => setEditingMember(member)}
                              disabled={removingMemberId === member.id}
                            >
                              <Pencil className="size-3.5" />
                              Edit
                            </Button>
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() => removeMember(member)}
                              disabled={removingMemberId === member.id}
                            >
                              {removingMemberId === member.id ? (
                                "Removing…"
                              ) : (
                                <>
                                  <Trash2 className="size-3.5" />
                                  Remove
                                </>
                              )}
                            </Button>
                          </div>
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

      <Card className="shadow-sm">
        <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
          <div className="space-y-1">
            <CardTitle className="text-base">Attendance by service</CardTitle>
            <CardDescription>
              Track attendance for Wednesday Service, Sunday Service and Special
              Programmes by date.
            </CardDescription>
          </div>
          {canManage ? (
            <Button
              size="sm"
              onClick={() => {
                setEditingAttendance(null);
                setAttendanceOpen(true);
              }}
            >
              <Plus className="size-4" />
              Record attendance
            </Button>
          ) : null}
        </CardHeader>
        <CardContent className="p-0">
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow className="bg-muted/50 hover:bg-muted/50">
                  <TableHead className="pl-4">Date</TableHead>
                  <TableHead>Service</TableHead>
                  <TableHead className="text-right">Male</TableHead>
                  <TableHead className="text-right">Female</TableHead>
                  <TableHead className="text-right">Teens</TableHead>
                  <TableHead className="text-right">Children</TableHead>
                  <TableHead className="text-right">First timers</TableHead>
                  <TableHead className="text-right">Total</TableHead>
                  <TableHead>Notes</TableHead>
                  {canManage ? (
                    <TableHead className="pr-4 text-right">Actions</TableHead>
                  ) : null}
                </TableRow>
              </TableHeader>
              <TableBody>
                {attendance.length === 0 ? (
                  <TableRow>
                    <TableCell
                      colSpan={canManage ? 10 : 9}
                      className="px-4 py-10 text-center text-sm text-muted-foreground"
                    >
                      <CalendarDays className="mx-auto mb-2 size-6 text-muted-foreground/60" />
                      No attendance recorded yet. Use “Record attendance” to add a
                      Sunday, Wednesday or special programme entry.
                    </TableCell>
                  </TableRow>
                ) : (
                  attendance.map((record) => (
                    <TableRow key={record.id} className="align-top">
                      <TableCell className="pl-4 text-sm font-medium text-foreground">
                        {formatDateShort(record.serviceDate)}
                      </TableCell>
                      <TableCell>
                        <Badge
                          variant="secondary"
                          className="bg-brand-lavender/80 font-normal text-brand-purple"
                        >
                          {cellServiceTypeLabel(record.serviceType)}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-right text-sm tabular-nums">
                        {record.maleCount}
                      </TableCell>
                      <TableCell className="text-right text-sm tabular-nums">
                        {record.femaleCount}
                      </TableCell>
                      <TableCell className="text-right text-sm tabular-nums">
                        {record.teensCount}
                      </TableCell>
                      <TableCell className="text-right text-sm tabular-nums">
                        {record.childrenCount}
                      </TableCell>
                      <TableCell className="text-right text-sm tabular-nums">
                        {record.firstTimersCount}
                      </TableCell>
                      <TableCell className="text-right text-sm font-semibold tabular-nums">
                        {record.totalCount}
                      </TableCell>
                      <TableCell className="max-w-xs text-xs text-muted-foreground">
                        {record.notes ?? "—"}
                      </TableCell>
                      {canManage ? (
                        <TableCell className="pr-4 text-right">
                          <div className="flex justify-end gap-1.5">
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() => {
                                setEditingAttendance(record);
                                setAttendanceOpen(true);
                              }}
                              disabled={deletingAttendanceId === record.id}
                            >
                              <Pencil className="size-3.5" />
                              Edit
                            </Button>
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() => deleteAttendance(record)}
                              disabled={deletingAttendanceId === record.id}
                            >
                              <Trash2 className="size-3.5" />
                              {deletingAttendanceId === record.id
                                ? "Deleting…"
                                : "Delete"}
                            </Button>
                          </div>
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

      {canManage ? (
        <>
          <EditCellDialog cell={cell} open={editOpen} onOpenChange={setEditOpen} />
          <AddMemberDialog
            cellId={cell.id}
            open={addMemberOpen}
            onOpenChange={setAddMemberOpen}
          />
          <EditMemberDialog
            cellId={cell.id}
            member={editingMember}
            open={editingMember !== null}
            onOpenChange={(open) => {
              if (!open) setEditingMember(null);
            }}
          />
          <CellAttendanceDialog
            cellId={cell.id}
            record={editingAttendance}
            open={attendanceOpen}
            onOpenChange={(open) => {
              setAttendanceOpen(open);
              if (!open) setEditingAttendance(null);
            }}
          />
        </>
      ) : null}
    </div>
  );
}
