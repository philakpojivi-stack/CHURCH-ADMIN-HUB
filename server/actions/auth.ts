"use server";

import { zodToFieldErrors, type ActionResult } from "@/lib/action-result";
import { getSiteUrl } from "@/lib/env";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import {
  forgotPasswordSchema,
  loginSchema,
  resetPasswordSchema,
} from "@/lib/validation/auth";

export async function signIn(input: unknown): Promise<ActionResult> {
  const parsed = loginSchema.safeParse(input);

  if (!parsed.success) {
    return {
      ok: false,
      message: "Please check the highlighted fields.",
      fieldErrors: zodToFieldErrors(parsed.error),
    };
  }

  const supabase = await createClient();
  const { data, error } = await supabase.auth.signInWithPassword({
    email: parsed.data.email,
    password: parsed.data.password,
  });

  if (error || !data.user) {
    return { ok: false, message: "Invalid email or password." };
  }

  // Only accounts provisioned in the users table with active status may enter.
  const admin = createAdminClient();
  const { data: profile, error: profileError } = await admin
    .from("users")
    .select("id, account_status")
    .eq("auth_user_id", data.user.id)
    .maybeSingle();

  if (profileError || !profile) {
    await supabase.auth.signOut();
    return {
      ok: false,
      message:
        "This account has not been provisioned for the admin hub. Contact a system administrator.",
    };
  }

  if (profile.account_status !== "active") {
    await supabase.auth.signOut();
    return {
      ok: false,
      message: "This account has been suspended. Contact a system administrator.",
    };
  }

  const { error: eventError } = await supabase.rpc("record_auth_event", {
    p_event: "login",
  });
  if (eventError) {
    console.error("Failed to record login event:", eventError.message);
  }

  return { ok: true };
}

export async function signOut(): Promise<ActionResult> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (user) {
    const { error } = await supabase.rpc("record_auth_event", {
      p_event: "logout",
    });
    if (error) {
      console.error("Failed to record logout event:", error.message);
    }
  }

  await supabase.auth.signOut();
  return { ok: true };
}

export async function requestPasswordReset(
  input: unknown,
): Promise<ActionResult> {
  const parsed = forgotPasswordSchema.safeParse(input);

  if (!parsed.success) {
    return {
      ok: false,
      message: "Please check the highlighted fields.",
      fieldErrors: zodToFieldErrors(parsed.error),
    };
  }

  const supabase = await createClient();
  const redirectTo = `${getSiteUrl()}/auth/callback?next=/reset-password`;

  const { error } = await supabase.auth.resetPasswordForEmail(
    parsed.data.email,
    { redirectTo },
  );

  if (error) {
    // Do not reveal whether an account exists; log for administrators only.
    console.error("Password reset request failed:", error.message);
  }

  return {
    ok: true,
    message:
      "If an account exists for that email address, a password reset link is on its way.",
  };
}

export async function resetPassword(input: unknown): Promise<ActionResult> {
  const parsed = resetPasswordSchema.safeParse(input);

  if (!parsed.success) {
    return {
      ok: false,
      message: "Please check the highlighted fields.",
      fieldErrors: zodToFieldErrors(parsed.error),
    };
  }

  const supabase = await createClient();
  const { error } = await supabase.auth.updateUser({
    password: parsed.data.password,
  });

  if (error) {
    return {
      ok: false,
      message:
        "We could not update your password. The reset link may have expired — request a new one.",
    };
  }

  return { ok: true, message: "Your password has been updated." };
}
