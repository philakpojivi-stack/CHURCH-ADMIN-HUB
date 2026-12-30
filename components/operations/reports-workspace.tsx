"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { BookmarkPlus, Download, FileSpreadsheet, Printer } from "lucide-react";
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
import { downloadCsvFile } from "@/lib/download";
import { formatDateShort, formatDateTime } from "@/lib/format";
import type { SavedReportRow } from "@/lib/operations-types";
import { saveReportSnapshotAction } from "@/server/actions/operations";

export type ModuleReportSummary = {
  module: string;
  label: string;
  permitted: boolean;
  metrics: Array<{ label: string; value: number | string }>;
  note: string;
};

type Props = {
  summaries: ModuleReportSummary[];
  savedReports: SavedReportRow[];
  dateFrom: string;
  dateTo: string;
  canGenerate: boolean;
  canExport: boolean;
};

export function ReportsWorkspace({
  summaries,
  savedReports,
  dateFrom: initialFrom,
  dateTo: initialTo,
  canGenerate,
  canExport,
}: Props) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [dateFrom, setDateFrom] = useState(initialFrom);
  const [dateTo, setDateTo] = useState(initialTo);
  const [selectedModule, setSelectedModule] = useState("all");

  const visibleSummaries = summaries.filter(
    (s) => s.permitted && (selectedModule === "all" || s.module === selectedModule),
  );

  function applyFilters(e: React.FormEvent) {
    e.preventDefault();
    const params = new URLSearchParams();
    if (dateFrom) params.set("from", dateFrom);
    if (dateTo) params.set("to", dateTo);
    router.push(`/reports?${params.toString()}`);
  }

  function handleExportCsv() {
    const headers = ["Module", "Metric", "Value", "Period From", "Period To", "Note"];
    const rows: string[][] = [];
    for (const mod of visibleSummaries) {
      for (const m of mod.metrics) {
        rows.push([
          mod.label,
          m.label,
          String(m.value),
          dateFrom || "All time",
          dateTo || "Present",
          mod.note,
        ]);
      }
    }
    const csv = [headers, ...rows]
      .map((r) => r.map((c) => `"${c.replace(/"/g, '""')}"`).join(","))
      .join("\r\n");
    downloadCsvFile(`oreyo-admin-report-${dateFrom || "all"}-to-${dateTo || "now"}.csv`, csv);
    toast.success("CSV report downloaded.");
  }

  function handleSaveSnapshot() {
    startTransition(async () => {
      const summaryObj: Record<string, unknown> = {};
      for (const mod of visibleSummaries) {
        summaryObj[mod.module] = Object.fromEntries(
          mod.metrics.map((m) => [m.label, m.value]),
        );
      }
      const res = await saveReportSnapshotAction({
        reportTitle:
          selectedModule === "all"
            ? `Church Administration Summary (${dateFrom || "All"} – ${dateTo || "Now"})`
            : `${visibleSummaries[0]?.label ?? selectedModule} Report`,
        reportModule: selectedModule,
        dateFrom,
        dateTo,
        summary: summaryObj,
      });
      if (!res.ok) {
        toast.error(res.message);
        return;
      }
      toast.success(res.message ?? "Report saved.");
      router.refresh();
    });
  }

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Report Filters</CardTitle>
          <CardDescription>
            Reports display verified counts within your permitted modules and
            selected reporting period.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form
            onSubmit={applyFilters}
            className="flex flex-wrap items-end gap-3"
          >
            <div className="space-y-1.5">
              <Label htmlFor="rep-from">From</Label>
              <Input
                id="rep-from"
                type="date"
                value={dateFrom}
                onChange={(e) => setDateFrom(e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="rep-to">To</Label>
              <Input
                id="rep-to"
                type="date"
                value={dateTo}
                onChange={(e) => setDateTo(e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label>Module</Label>
              <Select value={selectedModule} onValueChange={setSelectedModule}>
                <SelectTrigger className="w-48">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All permitted modules</SelectItem>
                  {summaries
                    .filter((s) => s.permitted)
                    .map((s) => (
                      <SelectItem key={s.module} value={s.module}>
                        {s.label}
                      </SelectItem>
                    ))}
                </SelectContent>
              </Select>
            </div>
            <Button type="submit" variant="secondary">
              Apply period
            </Button>

            <div className="ml-auto flex flex-wrap gap-2">
              {canGenerate && (
                <Button
                  type="button"
                  variant="outline"
                  disabled={pending}
                  onClick={handleSaveSnapshot}
                >
                  <BookmarkPlus className="mr-1.5 size-4" />
                  Save snapshot
                </Button>
              )}
              {canExport && (
                <>
                  <Button
                    type="button"
                    variant="outline"
                    onClick={handleExportCsv}
                  >
                    <FileSpreadsheet className="mr-1.5 size-4" />
                    Export CSV / Excel
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => window.print()}
                  >
                    <Printer className="mr-1.5 size-4" />
                    Print / PDF
                  </Button>
                </>
              )}
            </div>
          </form>
        </CardContent>
      </Card>

      <div className="grid gap-4 md:grid-cols-2">
        {visibleSummaries.map((mod) => (
          <Card key={mod.module}>
            <CardHeader className="pb-3">
              <div className="flex items-center justify-between">
                <CardTitle className="text-base">{mod.label}</CardTitle>
                <Badge variant="outline">
                  {dateFrom || "All"} – {dateTo || "Present"}
                </Badge>
              </div>
              <CardDescription className="text-xs">{mod.note}</CardDescription>
            </CardHeader>
            <CardContent className="grid grid-cols-2 gap-3">
              {mod.metrics.map((m) => (
                <div
                  key={m.label}
                  className="rounded-lg border border-border/70 bg-muted/20 p-3"
                >
                  <div className="text-xs text-muted-foreground">{m.label}</div>
                  <div className="mt-1 text-xl font-semibold">{m.value}</div>
                </div>
              ))}
            </CardContent>
          </Card>
        ))}
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Saved Report Snapshots</CardTitle>
          <CardDescription>
            Historical report snapshots generated by authorised users.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {savedReports.length === 0 ? (
            <p className="py-6 text-center text-sm text-muted-foreground">
              No report snapshots saved yet.
            </p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Title</TableHead>
                  <TableHead>Module</TableHead>
                  <TableHead>Period</TableHead>
                  <TableHead>Generated By</TableHead>
                  <TableHead>Created</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {savedReports.map((r) => (
                  <TableRow key={r.id}>
                    <TableCell className="font-medium">
                      {r.reportTitle}
                    </TableCell>
                    <TableCell className="capitalize">
                      {r.reportModule.replace("_", " ")}
                    </TableCell>
                    <TableCell>
                      {r.dateFrom ? formatDateShort(r.dateFrom) : "All"} –{" "}
                      {r.dateTo ? formatDateShort(r.dateTo) : "Present"}
                    </TableCell>
                    <TableCell>{r.generatedByName ?? "—"}</TableCell>
                    <TableCell>{formatDateTime(r.createdAt)}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
