#!/usr/bin/env node
/**
 * Bootstraps the first Super Administrator account.
 *
 * Usage:
 *   npm run admin:bootstrap -- --name "Philip Akpojivi" --email admin@example.com --password "StrongPass1"
 *
 * Reads NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY from .env.local.
 * Safe to re-run: if the profile already exists it only ensures the Super
 * Administrator role is assigned.
 */
import { createClient } from "@supabase/supabase-js";
import { config } from "dotenv";

config({ path: ".env.local", quiet: true });
config({ quiet: true });

function parseArgs(argv) {
  const args = {};
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (!arg.startsWith("--")) continue;
    const key = arg.slice(2);
    const next = argv[i + 1];
    if (next && !next.startsWith("--")) {
      args[key] = next;
      i += 1;
    } else {
      args[key] = "true";
    }
  }
  return args;
}

function fail(message) {
  console.error(`\n✖ ${message}`);
  process.exit(1);
}

const args = parseArgs(process.argv.slice(2));
const fullName = (args.name ?? "").trim();
const email = (args.email ?? "").trim().toLowerCase();
const password = args.password ?? process.env.ADMIN_PASSWORD ?? "";

if (fullName.length < 2) fail('Missing or invalid --name (e.g. --name "Philip Akpojivi").');
if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) fail("Missing or invalid --email.");
if (
  password.length < 8 ||
  password.length > 72 ||
  !/[a-z]/.test(password) ||
  !/[A-Z]/.test(password) ||
  !/[0-9]/.test(password)
) {
  fail(
    "Missing or weak --password. Use 8-72 characters with uppercase, lowercase and a number.",
  );
}

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!url || !serviceRoleKey) {
  fail("NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY must be set in .env.local.");
}

const admin = createClient(url, serviceRoleKey, {
  auth: { autoRefreshToken: false, persistSession: false },
});

async function main() {
  // 1. Existing profile?
  const { data: existingProfile, error: profileLookupError } = await admin
    .from("users")
    .select("id, auth_user_id")
    .eq("email", email)
    .maybeSingle();
  if (profileLookupError) fail(`Could not query profiles: ${profileLookupError.message}`);

  let profileId = existingProfile?.id ?? null;
  let authUserId = existingProfile?.auth_user_id ?? null;

  // 2. Ensure Supabase Auth user exists
  if (!authUserId) {
    const { data: created, error: createError } = await admin.auth.admin.createUser({
      email,
      password,
      email_confirm: true,
      user_metadata: { full_name: fullName },
    });

    if (created?.user) {
      authUserId = created.user.id;
      console.log("• Created Supabase Auth user");
    } else if (createError && /already|registered|exists/i.test(createError.message)) {
      const { data: list, error: listError } = await admin.auth.admin.listUsers({
        page: 1,
        perPage: 1000,
      });
      if (listError) fail(`Could not list auth users: ${listError.message}`);
      const match = (list?.users ?? []).find(
        (user) => user.email?.toLowerCase() === email,
      );
      if (!match) fail("An auth user with this email exists but could not be located.");
      authUserId = match.id;
      console.log("• Reusing existing Supabase Auth user");
    } else {
      fail(`Could not create auth user: ${createError?.message ?? "unknown error"}`);
    }
  }

  // 3. Ensure app profile exists
  if (!profileId) {
    const { data: profile, error: insertError } = await admin
      .from("users")
      .insert({
        auth_user_id: authUserId,
        full_name: fullName,
        email,
        account_status: "active",
      })
      .select("id")
      .single();
    if (insertError || !profile) {
      fail(`Could not create admin profile: ${insertError?.message ?? "unknown error"}`);
    }
    profileId = profile.id;
    console.log("• Created administrator profile");
  } else {
    console.log("• Administrator profile already exists");
  }

  // 4. Ensure Super Administrator role
  const { data: role, error: roleError } = await admin
    .from("roles")
    .select("id")
    .eq("role_name", "Super Administrator")
    .single();
  if (roleError || !role) {
    fail(
      `Super Administrator role not found. Have migrations been pushed? (${roleError?.message ?? "missing"})`,
    );
  }

  const { data: assignment, error: assignmentLookupError } = await admin
    .from("user_roles")
    .select("id")
    .eq("user_id", profileId)
    .eq("role_id", role.id)
    .maybeSingle();
  if (assignmentLookupError) {
    fail(`Could not check role assignment: ${assignmentLookupError.message}`);
  }

  if (!assignment) {
    const { error: assignError } = await admin.from("user_roles").insert({
      user_id: profileId,
      role_id: role.id,
    });
    if (assignError) fail(`Could not assign role: ${assignError.message}`);
    console.log("• Assigned Super Administrator role");
  } else {
    console.log("• Super Administrator role already assigned");
  }

  console.log(`\n✔ Bootstrap complete for ${fullName} <${email}>.`);
  console.log("  Sign in at /login and change the password via “Forgot password”.");
}

main().catch((error) => fail(error instanceof Error ? error.message : String(error)));
