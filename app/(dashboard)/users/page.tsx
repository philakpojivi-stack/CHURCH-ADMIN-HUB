import type { Metadata } from "next";

import { UsersView } from "@/components/users/users-view";
import { hasPermission } from "@/lib/auth/permissions";
import { requirePermission } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import type { AdminUserRow, RoleOption } from "@/lib/users-types";

export const metadata: Metadata = {
  title: "User Management",
};

type RawRole = { id: string; role_name: string };
type RawUser = {
  id: string;
  full_name: string;
  email: string;
  phone: string | null;
  account_status: "active" | "suspended";
  last_login_at: string | null;
  created_at: string;
  user_roles:
    | {
        roles: RawRole | RawRole[] | null;
      }[]
    | null;
};

export default async function UsersPage() {
  const currentUser = await requirePermission("users.view");
  const supabase = await createClient();

  const [usersResult, rolesResult] = await Promise.all([
    supabase
      .from("users")
      .select(
        `id, full_name, email, phone, account_status, last_login_at, created_at,
         user_roles!user_roles_user_id_fkey ( roles ( id, role_name ) )`,
      )
      .order("created_at", { ascending: true }),
    supabase
      .from("roles")
      .select("id, role_name, description")
      .order("role_name", { ascending: true }),
  ]);

  if (usersResult.error) {
    console.error("Failed to load administrators:", usersResult.error.message);
  }
  if (rolesResult.error) {
    console.error("Failed to load roles:", rolesResult.error.message);
  }

  const users: AdminUserRow[] = ((usersResult.data ?? []) as unknown as RawUser[]).map(
    (row) => {
      const roles = (row.user_roles ?? []).flatMap((assignment) => {
        const raw = assignment.roles;
        if (!raw) return [];
        const list = Array.isArray(raw) ? raw : [raw];
        return list.map((role) => ({ id: role.id, name: role.role_name }));
      });

      return {
        id: row.id,
        fullName: row.full_name,
        email: row.email,
        phone: row.phone,
        accountStatus: row.account_status,
        lastLoginAt: row.last_login_at,
        createdAt: row.created_at,
        roles: roles.sort((a, b) => a.name.localeCompare(b.name)),
      };
    },
  );

  const roles: RoleOption[] = (
    (rolesResult.data ?? []) as { id: string; role_name: string; description: string | null }[]
  ).map((role) => ({
    id: role.id,
    name: role.role_name,
    description: role.description,
  }));

  return (
    <UsersView
      users={users}
      roles={roles}
      canManage={hasPermission(currentUser, "users.manage")}
      currentUserId={currentUser.id}
    />
  );
}
