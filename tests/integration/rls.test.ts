import { createClient } from "@supabase/supabase-js";
import { config } from "dotenv";
import { describe, expect, it } from "vitest";

config({ path: ".env.local", quiet: true });
config({ quiet: true });

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
const hasEnv = Boolean(url && anonKey);

const INTERNAL_TABLES = [
  "users",
  "roles",
  "permissions",
  "user_roles",
  "role_permissions",
  "audit_logs",
  "system_settings",
] as const;

(hasEnv ? describe : describe.skip)(
  "anonymous access is denied by default (hosted Supabase)",
  () => {
    const anon = createClient(url ?? "http://localhost", anonKey ?? "anon", {
      auth: { autoRefreshToken: false, persistSession: false },
    });

    for (const table of INTERNAL_TABLES) {
      it(`blocks anonymous SELECT on ${table}`, async () => {
        const { data, error } = await anon.from(table).select("*").limit(1);
        expect(error).not.toBeNull();
        expect(data).toBeNull();
      });
    }

    it("blocks anonymous calls to authorisation helpers and auth events", async () => {
      const userId = await anon.rpc("current_app_user_id");
      expect(userId.error).not.toBeNull();

      const canView = await anon.rpc("current_user_has_permission", {
        p_permission: "people.view",
      });
      expect(canView.error).not.toBeNull();

      const event = await anon.rpc("record_auth_event", { p_event: "login" });
      expect(event.error).not.toBeNull();

      const serverTime = await anon.rpc("server_time");
      expect(serverTime.error).not.toBeNull();
    });

    it("blocks anonymous writes to internal tables", async () => {
      const write = await anon
        .from("system_settings")
        .insert({ setting_key: "anon_probe", setting_value: {} });
      expect(write.error).not.toBeNull();

      const auditWrite = await anon.from("audit_logs").insert({
        action: "probe",
        module: "probe",
      });
      expect(auditWrite.error).not.toBeNull();
    });
  },
);

const adminEmail = process.env.RLS_TEST_ADMIN_EMAIL;
const adminPassword = process.env.RLS_TEST_ADMIN_PASSWORD;

(hasEnv && adminEmail && adminPassword ? describe : describe.skip)(
  "provisioned administrator session (hosted Supabase)",
  () => {
    it("resolves identity, enforces append-only audit logs and records auth events", async () => {
      const client = createClient(url ?? "http://localhost", anonKey ?? "anon", {
        auth: { autoRefreshToken: false, persistSession: false },
      });

      const signIn = await client.auth.signInWithPassword({
        email: adminEmail ?? "",
        password: adminPassword ?? "",
      });
      expect(signIn.error).toBeNull();

      const appUserId = await client.rpc("current_app_user_id");
      expect(appUserId.error).toBeNull();
      expect(appUserId.data).toBeTruthy();

      const canManageUsers = await client.rpc("current_user_has_permission", {
        p_permission: "users.manage",
      });
      expect(canManageUsers.error).toBeNull();
      expect(canManageUsers.data).toBe(true);

      const serverTime = await client.rpc("server_time");
      expect(serverTime.error).toBeNull();
      expect(typeof serverTime.data).toBe("string");

      const roles = await client.from("roles").select("id, role_name");
      expect(roles.error).toBeNull();
      expect(roles.data).toHaveLength(6);

      const auditRead = await client
        .from("audit_logs")
        .select("id")
        .order("created_at", { ascending: false })
        .limit(1);
      expect(auditRead.error).toBeNull();

      // Audit logs are append-only for application sessions.
      const auditInsert = await client.from("audit_logs").insert({
        action: "probe",
        module: "probe",
      });
      expect(auditInsert.error).not.toBeNull();

      const auditDelete = await client.from("audit_logs").delete().neq("id", "");
      expect(auditDelete.error).not.toBeNull();

      const authEvent = await client.rpc("record_auth_event", {
        p_event: "login",
      });
      expect(authEvent.error).toBeNull();

      await client.auth.signOut();
    });
  },
);
