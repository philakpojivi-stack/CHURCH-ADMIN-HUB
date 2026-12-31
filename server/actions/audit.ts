"use server";

import { getActionUser } from "@/lib/auth/session";
import {
  AUDIT_EXPORT_LIMIT,
  buildAuditCsv,
  buildAuditCsvFileName,
} from "@/lib/audit";
import { auditFilterSchema } from "@/lib/validation/audit";
import { createClient } from "@/lib/supabase/server";
import { auditActor, fetchAuditExportRows } from "@/server/audit";

export type ExportAuditLogsResult =
  | {
      ok: true;
      csv: string;
      fileName: string;
      count: number;
      truncated: boolean;
    }
  | { ok: false; message: string };

export async function exportAuditLogsAction(
  input: unknown,
): Promise<ExportAuditLogsResult> {
  const auth = await getActionUser("audit_logs.view");
  if (!auth.user) return { ok: false, message: auth.error };

  const parsed = auditFilterSchema.safeParse(input ?? {});
  if (!parsed.success) {
    return { ok: false, message: "Please check the audit log filters and try again." };
  }

  const supabase = await createClient();
  const { rows, error } = await fetchAuditExportRows(
    supabase,
    parsed.data,
    AUDIT_EXPORT_LIMIT,
  );

  if (error) {
    return {
      ok: false,
      message: "Could not export the audit log. Please try again.",
    };
  }

  const csvRows = rows.map((row) => {
    const actor = auditActor(row);
    return {
      created_at: row.created_at,
      action: row.action,
      module: row.module,
      record_type: row.record_type,
      record_id: row.record_id,
      actorName: actor.fullName,
      actorEmail: actor.email,
      previous_values: row.previous_values,
      new_values: row.new_values,
    };
  });

  return {
    ok: true,
    csv: buildAuditCsv(csvRows),
    fileName: buildAuditCsvFileName(),
    count: rows.length,
    truncated: rows.length >= AUDIT_EXPORT_LIMIT,
  };
}
