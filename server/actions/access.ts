"use server";

import { revalidatePath } from "next/cache";

import { zodToFieldErrors, type ActionResult } from "@/lib/action-result";
import {
  SUPER_ADMIN_ROLE_NAME,
  SYSTEM_CONFIGURE_PERMISSION,
} from "@/lib/access";
import { getActionUser } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { rolePermissionUpdateSchema } from "@/lib/validation/users";

type RawPermission = { id: string; permission_key: string };

/**
 * Replaces the permission set of a configurable role. The Super Administrator
 * role is always kept at full access, and a signed-in administrator cannot
 * remove their own last source of system.configure access.
 */
export async function saveRolePermissionsAction(
  input: unknown,
): Promise<ActionResult> {
  const auth = await getActionUser("system.configure");
  if (!auth.user) return { ok: false, message: auth.error };

  const parsed = rolePermissionUpdateSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      message: "Please check the selected role and permissions.",
      fieldErrors: zodToFieldErrors(parsed.error),
    };
  }

  const { roleId } = parsed.data;
  const nextIds = [...new Set(parsed.data.permissionIds)];
  const supabase = await createClient();

  const [roleResult, permissionsResult, existingResult] = await Promise.all([
    supabase
      .from("roles")
      .select("id, role_name")
      .eq("id", roleId)
      .maybeSingle(),
    supabase.from("permissions").select("id, permission_key"),
    supabase.from("role_permissions").select("permission_id").eq("role_id", roleId),
  ]);

  if (roleResult.error || !roleResult.data) {
    return { ok: false, message: "That role could not be found." };
  }
  if (permissionsResult.error || existingResult.error) {
    return {
      ok: false,
      message: "Could not load the current permission matrix. Please try again.",
    };
  }

  const role = roleResult.data as { id: string; role_name: string };
  if (role.role_name === SUPER_ADMIN_ROLE_NAME) {
    return {
      ok: false,
      message:
        "The Super Administrator role always keeps every permission and cannot be edited here.",
    };
  }

  const permissions = (permissionsResult.data ?? []) as RawPermission[];
  const validPermissionIds = new Set(permissions.map((row) => row.id));
  if (nextIds.some((id) => !validPermissionIds.has(id))) {
    return {
      ok: false,
      message: "One or more selected permissions are not valid.",
    };
  }

  const systemConfigureId = permissions.find(
    (row) => row.permission_key === SYSTEM_CONFIGURE_PERMISSION,
  )?.id;

  if (systemConfigureId && !nextIds.includes(systemConfigureId)) {
    const { data: myRoles, error: myRolesError } = await supabase
      .from("user_roles")
      .select("role_id")
      .eq("user_id", auth.user.id);

    if (myRolesError) {
      return {
        ok: false,
        message: "Could not verify your own access before saving. Please try again.",
      };
    }

    const myRoleIds = ((myRoles ?? []) as { role_id: string }[]).map(
      (row) => row.role_id,
    );
    if (myRoleIds.includes(roleId)) {
      const otherRoleIds = myRoleIds.filter((id) => id !== roleId);
      let keepsAccessElsewhere = false;
      if (otherRoleIds.length > 0) {
        const { data: otherGrants, error: otherGrantsError } = await supabase
          .from("role_permissions")
          .select("role_id")
          .eq("permission_id", systemConfigureId)
          .in("role_id", otherRoleIds);
        if (otherGrantsError) {
          return {
            ok: false,
            message:
              "Could not verify your own access before saving. Please try again.",
          };
        }
        keepsAccessElsewhere = (otherGrants ?? []).length > 0;
      }
      if (!keepsAccessElsewhere) {
        return {
          ok: false,
          message:
            "You cannot remove system.configure from your own last role that holds it. Grant it to another role you hold first, or keep it on this role.",
        };
      }
    }
  }

  const existingIds = new Set(
    ((existingResult.data ?? []) as { permission_id: string }[]).map(
      (row) => row.permission_id,
    ),
  );
  const nextSet = new Set(nextIds);
  const toAdd = nextIds.filter((id) => !existingIds.has(id));
  const toRemove = [...existingIds].filter((id) => !nextSet.has(id));

  if (toAdd.length === 0 && toRemove.length === 0) {
    return { ok: true, message: "No permission changes to save." };
  }

  if (toAdd.length > 0) {
    const { error: addError } = await supabase.from("role_permissions").insert(
      toAdd.map((permissionId) => ({
        role_id: roleId,
        permission_id: permissionId,
      })),
    );
    if (addError) {
      return {
        ok: false,
        message: `Could not grant the selected permissions: ${addError.message}`,
      };
    }
  }

  if (toRemove.length > 0) {
    const { error: removeError } = await supabase
      .from("role_permissions")
      .delete()
      .eq("role_id", roleId)
      .in("permission_id", toRemove);
    if (removeError) {
      if (toAdd.length > 0) {
        // Best-effort rollback so a failed save does not leave extra grants.
        const { error: rollbackError } = await supabase
          .from("role_permissions")
          .delete()
          .eq("role_id", roleId)
          .in("permission_id", toAdd);
        if (rollbackError) {
          console.error(
            "Failed to roll back added permissions:",
            rollbackError.message,
          );
        }
      }
      return {
        ok: false,
        message: `Could not remove the deselected permissions: ${removeError.message}`,
      };
    }
  }

  revalidatePath("/settings");
  revalidatePath("/users");
  revalidatePath("/", "layout");
  return {
    ok: true,
    message: `Permissions for ${role.role_name} updated.`,
  };
}
