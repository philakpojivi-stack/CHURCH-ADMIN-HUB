import "server-only";

import { lagosDayEnd, lagosDayStart } from "@/lib/audit";
import type { AuditFilters } from "@/lib/validation/audit";
import { createClient } from "@/lib/supabase/server";

type Supabase = Awaited<ReturnType<typeof createClient>>;

export type AuditLogRow = {
  id: string;
  action: string;
  module: string;
  record_type: string | null;
  record_id: string | null;
  previous_values: unknown;
  new_values: unknown;
  created_at: string;
  user_id: string | null;
  users:
    | { full_name: string; email: string }
    | { full_name: string; email: string }[]
    | null;
};

const BASE_SELECT =
  "id, action, module, record_type, record_id, previous_values, new_values, created_at, user_id, users ( full_name, email )";
const ACTOR_SELECT =
  "id, action, module, record_type, record_id, previous_values, new_values, created_at, user_id, users!inner ( full_name, email )";

export function auditActor(
  row: Pick<AuditLogRow, "users">,
): { fullName: string; email: string | null } {
  const raw = row.users;
  const actor = Array.isArray(raw) ? raw[0] : raw;
  return {
    fullName: actor?.full_name ?? "System",
    email: actor?.email ?? null,
  };
}

function buildAuditQuery(
  supabase: Supabase,
  filters: AuditFilters,
  options: { count?: boolean },
) {
  const actorTerm = (filters.actor ?? "").replace(/[(),%_*\\":]/g, "").trim();
  const query = supabase
    .from("audit_logs")
    .select(actorTerm ? ACTOR_SELECT : BASE_SELECT, options.count ? { count: "exact" } : undefined);

  if (actorTerm) {
    query.or(`full_name.ilike.%${actorTerm}%,email.ilike.%${actorTerm}%`, {
      referencedTable: "users",
    });
  }
  if (filters.module) query.eq("module", filters.module);
  if (filters.action) query.eq("action", filters.action);
  if (filters.from) query.gte("created_at", lagosDayStart(filters.from));
  if (filters.to) query.lte("created_at", lagosDayEnd(filters.to));

  return query.order("created_at", { ascending: false }).order("id", { ascending: false });
}

export async function listAuditLogs(
  supabase: Supabase,
  filters: AuditFilters,
  options: { offset: number; limit: number },
): Promise<{ rows: AuditLogRow[]; count: number; error: string | null }> {
  const { data, count, error } = await buildAuditQuery(supabase, filters, {
    count: true,
  }).range(options.offset, options.offset + options.limit - 1);

  return {
    rows: (data ?? []) as unknown as AuditLogRow[],
    count: count ?? 0,
    error: error?.message ?? null,
  };
}

/**
 * Fetches matching audit events in batches so a background export is not
 * silently truncated by the API's per-request row cap.
 */
export async function fetchAuditExportRows(
  supabase: Supabase,
  filters: AuditFilters,
  limit: number,
): Promise<{ rows: AuditLogRow[]; error: string | null }> {
  const batchSize = 500;
  const rows: AuditLogRow[] = [];

  while (rows.length < limit) {
    const remaining = limit - rows.length;
    const take = Math.min(batchSize, remaining);
    const { data, error } = await buildAuditQuery(supabase, filters, {}).range(
      rows.length,
      rows.length + take - 1,
    );
    if (error) {
      return { rows, error: error.message };
    }
    const batch = (data ?? []) as unknown as AuditLogRow[];
    rows.push(...batch);
    if (batch.length < take) break;
  }

  return { rows, error: null };
}
