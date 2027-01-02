import Link from "next/link";
import { UsersRound } from "lucide-react";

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
import type { CellMemberCumulativeAttendance } from "@/lib/cells-types";

function attendanceRate(present: number, tracked: number): number | null {
  if (tracked === 0) return null;
  return Math.round((present / tracked) * 100);
}

export function CellMemberCumulativeAttendanceCard({
  rows,
}: {
  rows: CellMemberCumulativeAttendance[];
}) {
  const totalPresent = rows.reduce((sum, row) => sum + row.present, 0);
  const totalTracked = rows.reduce((sum, row) => sum + row.tracked, 0);
  const membersWithAttendance = rows.filter((row) => row.tracked > 0).length;

  return (
    <Card className="shadow-sm">
      <CardHeader>
        <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
          <div className="space-y-1">
            <CardTitle className="flex items-center gap-2 text-base">
              <UsersRound className="size-4 text-brand-purple" />
              Cell member cumulative attendance
            </CardTitle>
            <CardDescription>
              Cumulative attendance for every cell member across all tracked
              services. Each service&apos;s member attendance updates these
              totals automatically. Use the headcount inputs above for aggregate
              service figures, or open a cell to manually input each
              member&apos;s attendance for a Sunday Service, Wednesday Service or
              Special Programme.
            </CardDescription>
          </div>
          <div className="flex flex-wrap gap-2">
            <Badge
              variant="secondary"
              className="bg-brand-lavender/80 font-normal text-brand-purple"
            >
              {rows.length} member{rows.length === 1 ? "" : "s"}
            </Badge>
            <Badge
              variant="secondary"
              className="border border-emerald-200 bg-emerald-50 font-medium text-emerald-700"
            >
              {totalPresent} / {totalTracked} present
            </Badge>
            <Badge variant="secondary" className="font-normal">
              {membersWithAttendance} with tracked services
            </Badge>
          </div>
        </div>
      </CardHeader>
      <CardContent className="p-0">
        {rows.length === 0 ? (
          <p className="px-4 pb-4 text-sm text-muted-foreground">
            No cell members have been added yet. Members registered in Cell
            Ministry will appear here with their cumulative attendance.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow className="bg-muted/50 hover:bg-muted/50">
                  <TableHead className="pl-4">Cell</TableHead>
                  <TableHead>Member</TableHead>
                  <TableHead className="text-right">Present</TableHead>
                  <TableHead className="text-right">Absent</TableHead>
                  <TableHead className="text-right">Services tracked</TableHead>
                  <TableHead className="text-right">Attendance rate</TableHead>
                  <TableHead className="pr-4 text-right">Action</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {rows.map((row) => {
                  const rate = attendanceRate(row.present, row.tracked);
                  return (
                    <TableRow key={`${row.cellId}-${row.memberId}`}>
                      <TableCell className="pl-4 text-sm text-muted-foreground">
                        {row.cellName}
                      </TableCell>
                      <TableCell className="text-sm font-medium text-foreground">
                        {row.memberName}
                      </TableCell>
                      <TableCell className="text-right text-sm font-semibold tabular-nums text-emerald-700">
                        {row.present}
                      </TableCell>
                      <TableCell className="text-right text-sm font-semibold tabular-nums text-rose-700">
                        {row.absent}
                      </TableCell>
                      <TableCell className="text-right text-sm tabular-nums">
                        {row.tracked}
                      </TableCell>
                      <TableCell className="text-right text-sm tabular-nums text-muted-foreground">
                        {rate === null ? "—" : `${rate}%`}
                      </TableCell>
                      <TableCell className="pr-4 text-right">
                        <Button asChild size="sm" variant="outline">
                          <Link href={`/cell-ministry/${row.cellId}`}>
                            Open cell
                          </Link>
                        </Button>
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
