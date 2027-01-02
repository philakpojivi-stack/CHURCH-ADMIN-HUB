import "server-only";

import {
  canRegisterMinistryPerson as scopeAllowsRegistration,
  hasPermission,
} from "@/lib/auth/permissions";
import type { AppUser } from "@/lib/auth/types";
import type { createClient } from "@/lib/supabase/server";

type ServerSupabaseClient = Awaited<ReturnType<typeof createClient>>;

export const MINISTRY_REGISTRATION_SCOPE_ERROR =
  "Select a Cell Ministry member from a cell you can access. Cell Leaders register their own cell members; the Discipleship and Foundation School Manager can register any cell member.";

/**
 * Server-action mirror of the RLS scope on Baptism candidates, Baptism
 * registrations and Foundation School students. Administrators with
 * people.view can register any person; other roles must reference a person
 * linked to a cell_members row visible to them.
 */
export async function canRegisterMinistryPerson(
  supabase: ServerSupabaseClient,
  user: AppUser,
  personId: string,
): Promise<boolean> {
  if (hasPermission(user, "people.view")) return true;

  const { data, error } = await supabase
    .from("cell_members")
    .select("id")
    .eq("person_id", personId)
    .limit(1)
    .maybeSingle();

  if (error) {
    console.error(
      "Failed to check Cell Ministry registration scope:",
      error.message,
    );
    return false;
  }

  return scopeAllowsRegistration(user, {
    linkedToAccessibleCell: Boolean(data),
  });
}
