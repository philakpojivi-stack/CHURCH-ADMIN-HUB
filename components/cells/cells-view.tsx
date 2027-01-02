"use client";

import { useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  CalendarDays,
  Plus,
  UserCog,
  Users,
  UsersRound,
} from "lucide-react";

import { CreateCellDialog } from "@/components/cells/cell-dialogs";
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
  type CellDetail,
} from "@/lib/cells-types";
import { formatDateShort } from "@/lib/format";

export function CellsView({
  details,
  canManage,
  isOversight,
  canViewPeopleRegister,
  canManageUsers,
}: {
  details: CellDetail[];
  canManage: boolean;
  isOversight: boolean;
  canViewPeopleRegister: boolean;
  canManageUsers: boolean;
}) {
  const [createOpen, setCreateOpen] = useState(false);
  const cells = details.map((detail) => detail.cell);

  const totalMembers = cells.reduce((sum, cell) => sum + cell.memberCount, 0);
  const totalAttendanceRecords = cells.reduce(
    (sum, cell) => sum + cell.attendanceCount,
    0,
  );
  const leaderCount = new Set(cells.map((cell) => cell.leaderUserId)).size;

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <PageHeader
        title="Cell Ministry"
        description={
          isOversight
            ? "Oversight of every cell leader's cell, members and attendance for Sunday, Wednesday and special programmes."
            : "Create your cell, add members and record attendance for Sunday, Wednesday and special programmes by date."
        }
        actions={
          <>
            {canViewPeopleRegister ? (
              <Button asChild variant="outline">
                <Link href="/people">People register</Link>
              </Button>
            ) : null}
            {canManage ? (
              <Button onClick={() => setCreateOpen(true)}>
                <Plus className="size-4" />
                New cell
              </Button>
            ) : null}
          </>
        }
      />

      {isOversight ? (
        <Card className="border-brand-purple/20 bg-brand-lavender/40 shadow-sm">
          <CardContent className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-start gap-3">
              <div className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-white text-brand-purple">
                <UserCog className="size-4" />
              </div>
              <div className="space-y-0.5">
                <p className="text-sm font-semibold text-foreground">
                  Cell leader accounts
                </p>
                <p className="text-xs leading-relaxed text-muted-foreground">
                  Cell leaders sign in with their own email and password. Create or
                  manage their accounts and assign the “Cell Leader” role in User
                  Management.
                </p>
              </div>
            </div>
            {canManageUsers ? (
              <Button asChild variant="outline" size="sm" className="shrink-0">
                <Link href="/users">
                  User Management
                  <ArrowRight className="size-3.5" />
                </Link>
              </Button>
            ) : null}
          </CardContent>
        </Card>
      ) : null}

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card className="shadow-sm">
          <CardHeader className="pb-1">
            <CardDescription className="flex items-center gap-1.5 text-xs font-medium uppercase tracking-wide">
              <UsersRound className="size-3.5" />
              Cells
            </CardDescription>
            <CardTitle className="text-2xl">{cells.length}</CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-xs text-muted-foreground">
              {isOversight ? `${leaderCount} cell leaders` : "Your created cells"}
            </p>
          </CardContent>
        </Card>
        <Card className="shadow-sm">
          <CardHeader className="pb-1">
            <CardDescription className="flex items-center gap-1.5 text-xs font-medium uppercase tracking-wide">
              <Users className="size-3.5" />
              Members
            </CardDescription>
            <CardTitle className="text-2xl">{totalMembers}</CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-xs text-muted-foreground">Across all cells</p>
          </CardContent>
        </Card>
        <Card className="shadow-sm">
          <CardHeader className="pb-1">
            <CardDescription className="flex items-center gap-1.5 text-xs font-medium uppercase tracking-wide">
              <CalendarDays className="size-3.5" />
              Attendance records
            </CardDescription>
            <CardTitle className="text-2xl">{totalAttendanceRecords}</CardTitle>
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
              <CalendarDays className="size-3.5" />
              Latest activity
            </CardDescription>
            <CardTitle className="text-2xl">
              {formatDateShort(
                cells
                  .map((cell) => cell.lastAttendanceDate)
                  .filter((date): date is string => Boolean(date))
                  .sort()
                  .at(-1) ?? null,
              )}
            </CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-xs text-muted-foreground">Most recent attendance date</p>
          </CardContent>
        </Card>
      </div>

      {details.length === 0 ? (
        <Card className="shadow-sm">
          <CardContent className="flex flex-col items-center gap-2 px-4 py-12 text-center text-sm text-muted-foreground">
            <UsersRound className="size-6 text-muted-foreground/60" />
            {isOversight
              ? "No cells have been created yet. Cell leaders can create their cell after signing in, or create one here."
              : canManage
                ? "You have not created a cell yet. Use “New cell” to create your cell name and start adding members."
                : "No cells are available for your account yet."}
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-4">
          {details.map(({ cell, members, attendance }) => (
            <Card key={cell.id} className="overflow-hidden py-0 shadow-sm">
              <CardHeader className="flex flex-col gap-3 border-b border-border/70 sm:flex-row sm:items-start sm:justify-between">
                <div className="min-w-0 space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <CardTitle className="text-base">
                      <Link
                        href={`/cell-ministry/${cell.id}`}
                        className="underline-offset-4 hover:text-primary hover:underline"
                      >
                        {cell.name}
                      </Link>
                    </CardTitle>
                    {isOversight ? (
                      <Badge
                        variant="secondary"
                        className="bg-brand-lavender/80 font-normal text-brand-purple"
                      >
                        Leader: {cell.leaderName}
                      </Badge>
                    ) : null}
                  </div>
                  {cell.description ? (
                    <CardDescription>{cell.description}</CardDescription>
                  ) : null}
                  <p className="text-xs text-muted-foreground">
                    {members.length} member{members.length === 1 ? "" : "s"} ·{" "}
                    {attendance.length} attendance record
                    {attendance.length === 1 ? "" : "s"}
                    {isOversight && cell.leaderEmail
                      ? ` · ${cell.leaderEmail}`
                      : ""}
                    {cell.lastAttendanceDate
                      ? ` · Last attendance ${formatDateShort(cell.lastAttendanceDate)}`
                      : " · No attendance recorded yet"}
                  </p>
                </div>
                <Button asChild size="sm" variant="outline" className="shrink-0">
                  <Link href={`/cell-ministry/${cell.id}`}>
                    Update members &amp; attendance
                    <ArrowRight className="size-3.5" />
                  </Link>
                </Button>
              </CardHeader>
              <CardContent className="space-y-5 p-4 sm:p-6">
                <section className="space-y-2">
                  <h3 className="text-sm font-semibold text-foreground">
                    Members ({members.length})
                  </h3>
                  {members.length === 0 ? (
                    <p className="rounded-lg border border-dashed border-border px-3 py-5 text-center text-xs text-muted-foreground">
                      No members added to this cell yet.
                    </p>
                  ) : (
                    <div className="overflow-x-auto rounded-lg border border-border/70">
                      <Table>
                        <TableHeader>
                          <TableRow className="bg-muted/50 hover:bg-muted/50">
                            <TableHead className="pl-4">Member</TableHead>
                            <TableHead>Sex</TableHead>
                            <TableHead>Category</TableHead>
                            <TableHead>Birthday</TableHead>
                            <TableHead>Occupation</TableHead>
                            <TableHead>Phone</TableHead>
                            <TableHead>Email</TableHead>
                            <TableHead>Notes</TableHead>
                            <TableHead className="pr-4">Added</TableHead>
                          </TableRow>
                        </TableHeader>
                        <TableBody>
                          {members.map((member) => (
                            <TableRow key={member.id}>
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
                              <TableCell className="text-sm text-muted-foreground">
                                {member.phone ?? "—"}
                              </TableCell>
                              <TableCell className="text-sm text-muted-foreground">
                                {member.email ?? "—"}
                              </TableCell>
                              <TableCell className="max-w-xs text-xs text-muted-foreground">
                                {member.notes ?? "—"}
                              </TableCell>
                              <TableCell className="whitespace-nowrap pr-4 text-xs text-muted-foreground">
                                {formatDateShort(member.createdAt)}
                              </TableCell>
                            </TableRow>
                          ))}
                        </TableBody>
                      </Table>
                    </div>
                  )}
                </section>

                <section className="space-y-2">
                  <h3 className="text-sm font-semibold text-foreground">
                    Attendance ({attendance.length})
                  </h3>
                  {attendance.length === 0 ? (
                    <p className="rounded-lg border border-dashed border-border px-3 py-5 text-center text-xs text-muted-foreground">
                      No attendance recorded yet.
                    </p>
                  ) : (
                    <div className="overflow-x-auto rounded-lg border border-border/70">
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
                            <TableHead className="pr-4">Notes</TableHead>
                          </TableRow>
                        </TableHeader>
                        <TableBody>
                          {attendance.map((record) => (
                            <TableRow key={record.id}>
                              <TableCell className="whitespace-nowrap pl-4 text-sm font-medium text-foreground">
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
                              <TableCell className="max-w-xs pr-4 text-xs text-muted-foreground">
                                {record.notes ?? "—"}
                              </TableCell>
                            </TableRow>
                          ))}
                        </TableBody>
                      </Table>
                    </div>
                  )}
                </section>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      {canManage ? (
        <CreateCellDialog open={createOpen} onOpenChange={setCreateOpen} />
      ) : null}
    </div>
  );
}
