"use client";

import { useTransition } from "react";
import { Download, Loader2 } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { downloadCsvFile } from "@/lib/download";
import type { AuditFilters } from "@/lib/validation/audit";
import { exportAuditLogsAction } from "@/server/actions/audit";

export function AuditExportButton({ filters }: { filters: AuditFilters }) {
  const [isPending, startTransition] = useTransition();

  function handleExport() {
    startTransition(async () => {
      const result = await exportAuditLogsAction(filters);
      if (!result.ok) {
        toast.error(result.message);
        return;
      }
      if (result.count === 0) {
        toast.info("No audit events match the current filters.");
        return;
      }
      downloadCsvFile(result.fileName, result.csv);
      toast.success(
        result.truncated
          ? `Exported the most recent ${result.count.toLocaleString()} matching events (export cap reached).`
          : `Exported ${result.count.toLocaleString()} audit ${result.count === 1 ? "event" : "events"}.`,
      );
    });
  }

  return (
    <Button
      type="button"
      variant="outline"
      onClick={handleExport}
      disabled={isPending}
    >
      {isPending ? (
        <Loader2 className="size-4 animate-spin" />
      ) : (
        <Download className="size-4" />
      )}
      Export CSV
    </Button>
  );
}
