import "server-only";

import { cache } from "react";
import { redirect } from "next/navigation";

import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";

import { hasAnyPermission, hasPermission } from "./permissions";
import type { AccountStatus, AppRole, AppUser } from "./types";

type RawPermission = { permission_key: string };
type RawRolePermission = { permissions: RawPermission | RawPermission[] | null };
type RawRole = {
  id: string;
  role_name: string;
  role_permissions: RawRolePermission[] | null;
};
type RawUserRole = { roles: RawRole | RawRole[] | null };
type RawProfile = {
  id: string;
  auth_user_id: string;
  full_name: string;
  email: string;
  phone: string | null;
  profile_photo: string | null;
  account_status: AccountStatus;
  last_login_at: string | null;
  user_roles: RawUserRole[] | null;
};

function asArray<T>(value: T | T[] | null | undefined): T[] {
  if (value == null) return [];
  return Array.isArray(value) ? value : [value];
}

/**
 * Resolves the signed-in Supabase Auth user into an application profile with
 * roles and effective permissions.
 *
 * The auth user is verified with Supabase Auth (getUser) and the profile is
 * then loaded by auth_user_id. Suspended users are still resolved here so the
 * shell can sign them out and show an appropriate message; all data access
 * remains blocked by RLS because current_app_user_id() requires active status.
 */
export const getCurrentUser = cache(async (): Promise<AppUser | null> => {
  const supabase = await createClient();
  const {
    data: { user: authUser },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !authUser) return null;

  const admin = createAdminClient();
  const { data, error } = await admin
    .from("users")
    .select(
      `id, auth_user_id, full_name, email, phone, profile_photo, account_status, last_login_at,
       user_roles!user_roles_user_id_fkey ( roles ( id, role_name, role_permissions ( permissions ( permission_key ) ) ) )`,
    )
    .eq("auth_user_id", authUser.id)
    .maybeSingle();

  if (error) {
    console.error("Failed to load current user profile:", error.message);
    return null;
  }
  if (!data) return null;

  const profile = data as unknown as RawProfile;
  const roleMap = new Map<string, AppRole>();
  const permissionSet = new Set<string>();

  for (const assignment of asArray(profile.user_roles)) {
    for (const role of asArray(assignment.roles)) {
      if (!role) continue;
      roleMap.set(role.id, { id: role.id, name: role.role_name });
      for (const rp of asArray(role.role_permissions)) {
        for (const perm of asArray(rp.permissions)) {
          if (perm?.permission_key) permissionSet.add(perm.permission_key);
        }
      }
    }
  }

  return {
    id: profile.id,
    authUserId: profile.auth_user_id,
    fullName: profile.full_name,
    email: profile.email,
    phone: profile.phone,
    profilePhoto: profile.profile_photo,
    accountStatus: profile.account_status,
    lastLoginAt: profile.last_login_at,
    roles: [...roleMap.values()].sort((a, b) => a.name.localeCompare(b.name)),
    permissions: [...permissionSet].sort(),
  };
});

/**
 * Requires an authenticated, active administrator for a page or layout.
 * Signs out suspended/orphaned sessions and redirects to the login screen.
 */
export async function requireActiveUser(): Promise<AppUser> {
  const user = await getCurrentUser();

  if (!user) {
    const supabase = await createClient();
    await supabase.auth.signOut();
    redirect("/login");
  }

  if (user.accountStatus !== "active") {
    const supabase = await createClient();
    await supabase.auth.signOut();
    redirect("/login?error=suspended");
  }

  return user;
}

/**
 * Requires an active user holding a specific permission. The proxy already
 * blocks unauthenticated visitors; this is the server-side authorisation gate.
 */
export async function requirePermission(permission: string): Promise<AppUser> {
  const user = await requireActiveUser();

  if (!hasPermission(user, permission)) {
    redirect("/unauthorized");
  }

  return user;
}

/**
 * Non-redirecting authorisation check for server actions. Returns an error
 * message instead of redirecting so forms can display feedback.
 */
export async function getActionUser(
  permission: string | readonly string[],
): Promise<{ user: AppUser; error?: undefined } | { user?: undefined; error: string }> {
  const user = await getCurrentUser();

  if (!user) {
    return { error: "Your session has expired. Please sign in again." };
  }

  if (user.accountStatus !== "active") {
    return { error: "This account is suspended and cannot perform this action." };
  }

  const allowed =
    typeof permission === "string"
      ? hasPermission(user, permission)
      : hasAnyPermission(user, permission);

  if (!allowed) {
    return { error: "You do not have permission to perform this action." };
  }

  return { user };
}
