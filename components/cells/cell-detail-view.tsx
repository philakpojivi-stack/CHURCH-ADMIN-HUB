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
  CellAttendanceTrackerDialog,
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
  type CellAttendanceSummary,
  type CellMember,
  type CellMemberAttendanceMark,
  type CellSummary,
} from "@/lib/cells-types";
import { formatDateShort } from "@/lib/format";
import {
  confirmCellMemberAction,
  deleteCellAttendanceSummaryAction,
  removeCellMemberAction,
  verifyCellMemberAction,
} from "@/server/actions/cells";

export function CellDetailView({
  cell,
  members,
  attendance,
  memberAttendance,
  canManage,
  canVerifyMembers,
  canRecordAttendance,
  isOversight,
}: {
  cell: CellSummary;
  members: CellMember[];
  attendance: CellAttendanceSummary[];
  memberAttendance: CellMemberAttendanceMark[];
  canManage: boolean;
  canVerifyMembers: boolean;
  canRecordAttendance: boolean;
  isOversight: boolean;
}) {
  const router = useRouter();
  const [editOpen, setEditOpen] = useState(false);
  const [addMemberOpen, setAddMemberOpen] = useState(false);
  const [editingMember, setEditingMember] = useState<CellMember | null>(null);
  const [attendanceOpen, setAttendanceOpen] = useState(false);
  const [editingAttendance, setEditingAttendance] =
    useState<CellAttendanceSummary | null>(null);
  const [removingMemberId, setRemovingMemberId] = useState<string | null>(null);
  const [reviewingKey, setReviewingKey] = useState<string | null>(null);
  const [deletingAttendanceId, setDeletingAttendanceId] = useState<string | null>(
    null,
  );

  const totalPresent = attendance.reduce(
    (sum, record) => sum + record.presentCount,
    0,
  );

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

  async function confirmMember(member: CellMember) {
    setReviewingKey(`confirm:${member.id}`);
    try {
      const result = await confirmCellMemberAction({
        cellId: cell.id,
        memberId: member.id,
      });
      if (!result.ok) {
        toast.error(result.message);
        return;
      }
      toast.success(result.message ?? "Member confirmed.");
      router.refresh();
    } catch {
      toast.error("Could not confirm the member. Please try again.");
    } finally {
      setReviewingKey(null);
    }
  }

  async function verifyMember(member: CellMember) {
    setReviewingKey(`verify:${member.id}`);
    try {
      const result = await verifyCellMemberAction({
        cellId: cell.id,
        memberId: member.id,
      });
      if (!result.ok) {
        toast.error(result.message);
        return;
      }
      toast.success(result.message ?? "Member verified.");
      router.refresh();
    } catch {
      toast.error("Could not verify the member. Please try again.");
    } finally {
      setReviewingKey(null);
    }
  }

  async function deleteAttendance(record: CellAttendanceSummary) {
    if (
      !window.confirm(
        `Delete the ${cellServiceTypeLabel(record.serviceType)} attendance summary for ${formatDateShort(record.serviceDate)}?`,
      )
    ) {
      return;
    }
    const key = `${record.serviceType}|${record.serviceDate}`;
    setDeletingAttendanceId(key);
    try {
      const result = await deleteCellAttendanceSummaryAction({
        cellId: cell.id,
        serviceType: record.serviceType,
        serviceDate: record.serviceDate,
      });
      if (!result.ok) {
        toast.error(result.message);
        return;
      }
      toast.success(result.message ?? "Attendance summary deleted.");
      router.refresh();
    } catch {
      toast.error("Could not delete the attendance summary. Please try again.");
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
              Attendance summaries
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
              Total present
            </CardDescription>
            <CardTitle className="text-2xl">{totalPresent}</CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-xs text-muted-foreground">
              Across all tracked services
            </p>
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
                  <TableHead>Review</TableHead>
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
                      colSpan={canManage ? 10 : 9}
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
                      <TableCell className="min-w-[170px] text-xs">
                        <div className="flex flex-col gap-1">
                          <Badge
                            variant="secondary"
                            className={
                              member.confirmedAt
                                ? "w-fit bg-emerald-100 font-normal text-emerald-800"
                                : "w-fit bg-amber-100 font-normal text-amber-800"
                            }
                          >
                            {member.confirmedAt ? "Confirmed" : "Awaiting confirmation"}
                          </Badge>
                          {member.verifiedAt ? (
                            <Badge
                              variant="secondary"
                              className="w-fit bg-brand-lavender/80 font-normal text-brand-purple"
                            >
                              Verified
                            </Badge>
                          ) : member.confirmedAt ? (
                            <span className="text-muted-foreground">
                              Awaiting verification
                            </span>
                          ) : null}
                          {member.confirmedAt ? (
                            <span className="text-[11px] text-muted-foreground">
                              Confirmed {formatDateShort(member.confirmedAt)}
                              {member.confirmedByName
                                ? ` by ${member.confirmedByName}`
                                : ""}
                            </span>
                          ) : null}
                          {member.verifiedAt ? (
                            <span className="text-[11px] text-muted-foreground">
                              Verified {formatDateShort(member.verifiedAt)}
                              {member.verifiedByName
                                ? ` by ${member.verifiedByName}`
                                : ""}
                            </span>
                          ) : null}
                        </div>
                      </TableCell>
                      <TableCell className="text-xs text-muted-foreground">
                        {formatDateShort(member.createdAt)}
                      </TableCell>
                      {canManage ? (
                        <TableCell className="pr-4 text-right">
                          <div className="flex flex-wrap justify-end gap-1.5">
                            {canVerifyMembers && !member.confirmedAt ? (
                              <Button
                                size="sm"
                                onClick={() => confirmMember(member)}
                                disabled={reviewingKey !== null}
                              >
                                {reviewingKey === `confirm:${member.id}`
                                  ? "Confirming…"
                                  : "Confirm"}
                              </Button>
                            ) : null}
                            {canVerifyMembers &&
                            member.confirmedAt &&
                            !member.verifiedAt ? (
                              <Button
                                size="sm"
                                onClick={() => verifyMember(member)}
                                disabled={reviewingKey !== null}
                              >
                                {reviewingKey === `verify:${member.id}`
                                  ? "Verifying…"
                                  : "Verify"}
                              </Button>
                            ) : null}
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
            <CardTitle className="text-base">Attendance summary</CardTitle>
            <CardDescription>
              {canRecordAttendance
                ? "Present and absent members for each Sunday Service, Wednesday Service and Special Programme by date. Track each member's attendance to update the summary."
                : "Attendance reflection for each Sunday Service, Wednesday Service and Special Programme by date, showing members present and absent."}
            </CardDescription>
          </div>
          {canRecordAttendance ? (
            <Button
              size="sm"
              disabled={members.length === 0}
              title={
                members.length === 0
                  ? "Add members to this cell before tracking attendance"
                  : undefined
              }
              onClick={() => {
                setEditingAttendance(null);
                setAttendanceOpen(true);
              }}
            >
              <Plus className="size-4" />
              Track attendance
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
                  <TableHead className="text-right">Present</TableHead>
                  <TableHead className="text-right">Absent</TableHead>
                  <TableHead className="text-right">Total tracked</TableHead>
                  {canRecordAttendance ? (
                    <TableHead className="pr-4 text-right">Actions</TableHead>
                  ) : null}
                </TableRow>
              </TableHeader>
              <TableBody>
                {attendance.length === 0 ? (
                  <TableRow>
                    <TableCell
                      colSpan={canRecordAttendance ? 6 : 5}
                      className="px-4 py-10 text-center text-sm text-muted-foreground"
                    >
                      <CalendarDays className="mx-auto mb-2 size-6 text-muted-foreground/60" />
                      {canRecordAttendance
                        ? "No attendance summary yet. Use “Track attendance” to mark each member present or absent for a Sunday, Wednesday or special programme service."
                        : "No attendance summary has been recorded for this cell yet."}
                    </TableCell>
                  </TableRow>
                ) : (
                  attendance.map((record) => {
                    const key = `${record.serviceType}|${record.serviceDate}`;
                    return (
                      <TableRow key={key} className="align-top">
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
                        <TableCell className="text-right text-sm font-semibold tabular-nums text-emerald-700">
                          {record.presentCount}
                        </TableCell>
                        <TableCell className="text-right text-sm font-semibold tabular-nums text-rose-700">
                          {record.absentCount}
                        </TableCell>
                        <TableCell className="text-right text-sm tabular-nums">
                          {record.totalTracked}
                        </TableCell>
                        {canRecordAttendance ? (
                          <TableCell className="pr-4 text-right">
                            <div className="flex justify-end gap-1.5">
                              <Button
                                size="sm"
                                variant="outline"
                                onClick={() => {
                                  setEditingAttendance(record);
                                  setAttendanceOpen(true);
                                }}
                                disabled={deletingAttendanceId === key}
                              >
                                <Pencil className="size-3.5" />
                                Update
                              </Button>
                              <Button
                                size="sm"
                                variant="outline"
                                onClick={() => deleteAttendance(record)}
                                disabled={deletingAttendanceId === key}
                              >
                                <Trash2 className="size-3.5" />
                                {deletingAttendanceId === key
                                  ? "Deleting…"
                                  : "Delete"}
                              </Button>
                            </div>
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
          {canRecordAttendance ? (
            <CellAttendanceTrackerDialog
              cellId={cell.id}
              members={members}
              marks={memberAttendance}
              record={editingAttendance}
              open={attendanceOpen}
              onOpenChange={(open) => {
                setAttendanceOpen(open);
                if (!open) setEditingAttendance(null);
              }}
            />
          ) : null}
        </>
      ) : null}
    </div>
  );
}
