"use server";

import { revalidatePath } from "next/cache";

import { zodToFieldErrors, type ActionResult } from "@/lib/action-result";
import { getActionUser } from "@/lib/auth/session";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import { createUserSchema, updateUserSchema } from "@/lib/validation/users";

export async function createUserAction(input: unknown): Promise<ActionResult> {
  const auth = await getActionUser("users.manage");
  if (!auth.user) return { ok: false, message: auth.error };

  const parsed = createUserSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      message: "Please check the highlighted fields.",
      fieldErrors: zodToFieldErrors(parsed.error),
    };
  }

  const { fullName, email, phone, password, roleIds } = parsed.data;
  const admin = createAdminClient();
  const supabase = await createClient();

  // Friendly duplicate check before touching Supabase Auth.
  const { data: existing } = await admin
    .from("users")
    .select("id")
    .eq("email", email)
    .maybeSingle();

  if (existing) {
    return {
      ok: false,
      message: "An administrator with this email already exists.",
      fieldErrors: { email: "An administrator with this email already exists." },
    };
  }

  const { data: created, error: authError } = await admin.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
    user_metadata: { full_name: fullName },
  });

  if (authError || !created.user) {
    const isDuplicate =
      authError?.status === 422 ||
      /already|registered|exists/i.test(authError?.message ?? "");
    const message = isDuplicate
      ? "An account with this email already exists."
      : (authError?.message ?? "Could not create the sign-in account.");
    return {
      ok: false,
      message,
      fieldErrors: isDuplicate ? { email: message } : undefined,
    };
  }

  const cleanupAuthUser = async () => {
    const { error } = await admin.auth.admin.deleteUser(created.user.id);
    if (error) {
      console.error("Failed to roll back auth user:", error.message);
    }
  };

  // Profile + role rows are written with the signed-in administrator's session
  // so RLS policies apply and database audit triggers capture the actor.
  const { data: profile, error: profileError } = await supabase
    .from("users")
    .insert({
      auth_user_id: created.user.id,
      full_name: fullName,
      email,
      phone: phone ? phone : null,
      account_status: "active",
    })
    .select("id")
    .single();

  if (profileError || !profile) {
    await cleanupAuthUser();
    return {
      ok: false,
      message: `Could not create the administrator profile: ${profileError?.message ?? "unknown error"}`,
    };
  }

  const { error: rolesError } = await supabase.from("user_roles").insert(
    roleIds.map((roleId) => ({
      user_id: profile.id,
      role_id: roleId,
      assigned_by: auth.user.id,
    })),
  );

  if (rolesError) {
    await admin.from("users").delete().eq("id", profile.id);
    await cleanupAuthUser();
    return {
      ok: false,
      message: `Could not assign roles: ${rolesError.message}`,
    };
  }

  revalidatePath("/users");
  return { ok: true, message: `${fullName} has been added as an administrator.` };
}

export async function updateUserAction(input: unknown): Promise<ActionResult> {
  const auth = await getActionUser("users.manage");
  if (!auth.user) return { ok: false, message: auth.error };

  const parsed = updateUserSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      message: "Please check the highlighted fields.",
      fieldErrors: zodToFieldErrors(parsed.error),
    };
  }

  const { userId, fullName, phone, accountStatus, roleIds } = parsed.data;
  const admin = createAdminClient();
  const supabase = await createClient();

  const { data: target, error: targetError } = await supabase
    .from("users")
    .select(
      "id, auth_user_id, full_name, account_status, user_roles!user_roles_user_id_fkey ( role_id )",
    )
    .eq("id", userId)
    .maybeSingle();

  if (targetError || !target) {
    return { ok: false, message: "That administrator account could not be found." };
  }

  const existingRoleIds = new Set(
    ((target.user_roles ?? []) as { role_id: string }[]).map((row) => row.role_id),
  );
  const nextRoleIds = new Set(roleIds);

  const rolesChanged =
    existingRoleIds.size !== nextRoleIds.size ||
    [...nextRoleIds].some((id) => !existingRoleIds.has(id));
  const statusChanged = target.account_status !== accountStatus;

  if (target.id === auth.user.id && (rolesChanged || statusChanged)) {
    return {
      ok: false,
      message:
        "You cannot change your own roles or account status while signed in.",
    };
  }

  const { error: profileError } = await supabase
    .from("users")
    .update({
      full_name: fullName,
      phone: phone ? phone : null,
      account_status: accountStatus,
    })
    .eq("id", userId);

  if (profileError) {
    return { ok: false, message: `Could not update the account: ${profileError.message}` };
  }

  if (rolesChanged) {
    const toRemove = [...existingRoleIds].filter((id) => !nextRoleIds.has(id));
    const toAdd = [...nextRoleIds].filter((id) => !existingRoleIds.has(id));

    if (toRemove.length > 0) {
      const { error: removeError } = await supabase
        .from("user_roles")
        .delete()
        .eq("user_id", userId)
        .in("role_id", toRemove);
      if (removeError) {
        return {
          ok: false,
          message: `Could not update roles: ${removeError.message}`,
        };
      }
    }

    if (toAdd.length > 0) {
      const { error: addError } = await supabase.from("user_roles").insert(
        toAdd.map((roleId) => ({
          user_id: userId,
          role_id: roleId,
          assigned_by: auth.user.id,
        })),
      );
      if (addError) {
        return {
          ok: false,
          message: `Could not assign the selected roles: ${addError.message}`,
        };
      }
    }
  }

  // Defence in depth: also block/unblock the Supabase Auth account so
  // suspended users cannot refresh sessions. RLS already blocks their data.
  const { error: banError } = await admin.auth.admin.updateUserById(
    target.auth_user_id as string,
    { ban_duration: accountStatus === "suspended" ? "876000h" : "none" },
  );
  if (banError) {
    console.error("Failed to update Supabase Auth ban state:", banError.message);
  }

  revalidatePath("/users");
  return {
    ok: true,
    message:
      accountStatus === "suspended"
        ? `${fullName}'s account has been suspended.`
        : `${fullName}'s account has been updated.`,
  };
}
