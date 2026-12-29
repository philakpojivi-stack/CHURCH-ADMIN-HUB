import type { Metadata } from "next";

import { PageHeader } from "@/components/layout/page-header";
import { Badge } from "@/components/ui/badge";
import {
  Card,
  CardContent,
} from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { requirePermission } from "@/lib/auth/session";
import { formatDateTime, summarizeAuditPayload } from "@/lib/format";
import { cn } from "@/lib/utils";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = {
  title: "Audit Logs",
};

type RawAuditRow = {
  id: string;
  action: string;
  module: string;
  record_type: string | null;
  record_id: string | null;
  previous_values: unknown;
  new_values: unknown;
  created_at: string;
  users: { full_name: string; email: string } | { full_name: string; email: string }[] | null;
};

function actionTone(action: string) {
  switch (action) {
    case "insert":
    case "login":
      return "border border-emerald-200 bg-emerald-50 text-emerald-700";
    case "delete":
    case "logout":
      return "border border-red-200 bg-red-50 text-red-700";
    case "update":
      return "border border-amber-200 bg-amber-50 text-amber-800";
    default:
      return "bg-muted text-muted-foreground";
  }
}

function actionLabel(action: string) {
  if (!action) return "—";
  return action.charAt(0).toUpperCase() + action.slice(1);
}

export default async function AuditLogsPage() {
  await requirePermission("audit_logs.view");
  const supabase = await createClient();

  const { data, error } = await supabase
    .from("audit_logs")
    .select(
      "id, action, module, record_type, record_id, previous_values, new_values, created_at, users ( full_name, email )",
    )
    .order("created_at", { ascending: false })
    .limit(100);

  if (error) {
    console.error("Failed to load audit logs:", error.message);
  }

  const rows = (data ?? []) as unknown as RawAuditRow[];

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <PageHeader
        title="Audit Logs"
        description="Append-only history of important administrative activity. Showing the latest 100 events; entries cannot be edited or deleted by application users."
      />

      <Card className="overflow-hidden py-0 shadow-sm">
        <CardContent className="p-0">
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow className="bg-muted/50 hover:bg-muted/50">
                  <TableHead className="pl-4">When</TableHead>
                  <TableHead>Actor</TableHead>
                  <TableHead>Action</TableHead>
                  <TableHead>Module</TableHead>
                  <TableHead>Record</TableHead>
                  <TableHead className="pr-4">Details</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {rows.length === 0 ? (
                  <TableRow>
                    <TableCell
                      colSpan={6}
                      className="py-10 text-center text-sm text-muted-foreground"
                    >
                      {error
                        ? "Audit logs could not be loaded."
                        : "No audit events have been recorded yet."}
                    </TableCell>
                  </TableRow>
                ) : (
                  rows.map((row) => {
                    const actorRaw = row.users;
                    const actor = Array.isArray(actorRaw) ? actorRaw[0] : actorRaw;
                    const actorName = actor?.full_name ?? "System";
                    const details =
                      row.previous_values && row.new_values
                        ? `${summarizeAuditPayload(row.previous_values)} → ${summarizeAuditPayload(row.new_values)}`
                        : row.new_values
                          ? summarizeAuditPayload(row.new_values)
                          : row.previous_values
                            ? summarizeAuditPayload(row.previous_values)
                            : "—";

                    return (
                      <TableRow key={row.id} className="align-top">
                        <TableCell className="whitespace-nowrap pl-4 text-xs text-muted-foreground">
                          {formatDateTime(row.created_at)}
                        </TableCell>
                        <TableCell>
                          <p className="text-sm font-medium text-foreground">
                            {actorName}
                          </p>
                          {actor?.email ? (
                            <p className="text-xs text-muted-foreground">{actor.email}</p>
                          ) : null}
                        </TableCell>
                        <TableCell>
                          <Badge
                            variant="secondary"
                            className={cn("font-medium", actionTone(row.action))}
                          >
                            {actionLabel(row.action)}
                          </Badge>
                        </TableCell>
                        <TableCell className="text-sm text-foreground">
                          {row.module}
                        </TableCell>
                        <TableCell className="text-xs text-muted-foreground">
                          <span className="block font-medium text-foreground">
                            {row.record_type ?? "—"}
                          </span>
                          {row.record_id ? (
                            <span className="font-mono text-[10px]">
                              {row.record_id.slice(0, 8)}…
                            </span>
                          ) : null}
                        </TableCell>
                        <TableCell className="max-w-md pr-4 text-xs leading-relaxed text-muted-foreground">
                          <span className="line-clamp-3 break-words">{details}</span>
                        </TableCell>
                      </TableRow>
                    );
                  })
                )}
              </TableBody>
            </Table>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
