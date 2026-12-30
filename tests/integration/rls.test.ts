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

const STAGE_TWO_TABLES = [
  "person_categories",
  "persons",
  "person_category_assignments",
  "membership_records",
  "consent_records",
  "administrative_records",
  "meetings",
  "meeting_attendees",
  "correspondence",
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

(hasEnv ? describe : describe.skip)(
  "anonymous access to Stage 2 modules is denied (hosted Supabase)",
  () => {
    const anon = createClient(url ?? "http://localhost", anonKey ?? "anon", {
      auth: { autoRefreshToken: false, persistSession: false },
    });

    for (const table of STAGE_TWO_TABLES) {
      it(`blocks anonymous SELECT on ${table}`, async () => {
        const { data, error } = await anon.from(table).select("*").limit(1);
        expect(error).not.toBeNull();
        expect(data).toBeNull();
      });
    }

    it("blocks anonymous calls to the duplicate finder", async () => {
      const result = await anon.rpc("find_person_duplicates", {
        p_first_name: "Anonymous",
        p_last_name: "Probe",
        p_phone: null,
        p_email: null,
      });
      expect(result.error).not.toBeNull();
      expect(result.data).toBeNull();
    });

    it("blocks anonymous writes to Stage 2 tables", async () => {
      const person = await anon
        .from("persons")
        .insert({ first_name: "Anonymous", last_name: "Probe" });
      expect(person.error).not.toBeNull();

      const record = await anon
        .from("administrative_records")
        .insert({ record_title: "Probe", record_category: "Other" });
      expect(record.error).not.toBeNull();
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

    it("exposes Stage 2 modules with read-only probes and append-only protections", async () => {
      const client = createClient(url ?? "http://localhost", anonKey ?? "anon", {
        auth: { autoRefreshToken: false, persistSession: false },
      });
      const signIn = await client.auth.signInWithPassword({
        email: adminEmail ?? "",
        password: adminPassword ?? "",
      });
      expect(signIn.error).toBeNull();

      const categories = await client
        .from("person_categories")
        .select("id, category_name, system_key")
        .order("category_name");
      expect(categories.error).toBeNull();
      expect(categories.data).toHaveLength(8);
      const systemKeys = (categories.data ?? []).map((row) => row.system_key);
      expect(systemKeys).toContain("confirmed_member");
      expect(systemKeys.every((key) => key !== null)).toBe(true);

      const confirmedCategory = (categories.data ?? []).find(
        (row) => row.system_key === "confirmed_member",
      );
      expect(confirmedCategory).toBeTruthy();

      // The duplicate finder is callable by an authorised session and returns
      // an array (no personal records are seeded, so a unique probe is empty).
      const duplicates = await client.rpc("find_person_duplicates", {
        p_first_name: "Zzzunlikely",
        p_last_name: "Zzzprobe",
        p_phone: "0000000000",
        p_email: "zzz-unlikely-probe@example.invalid",
      });
      expect(duplicates.error).toBeNull();
      expect(Array.isArray(duplicates.data)).toBe(true);

      // Reads on the new operational tables succeed (RLS grants them).
      for (const table of [
        "persons",
        "person_category_assignments",
        "membership_records",
        "consent_records",
        "administrative_records",
        "meetings",
        "meeting_attendees",
        "correspondence",
      ] as const) {
        const read = await client.from(table).select("id").limit(1);
        expect(read.error, `select on ${table}`).toBeNull();
      }

      // Physical deletion is not exposed for core records.
      const deletePerson = await client
        .from("persons")
        .delete()
        .eq("id", "00000000-0000-0000-0000-000000000000");
      expect(deletePerson.error).not.toBeNull();

      const deleteMembership = await client
        .from("membership_records")
        .delete()
        .eq("id", "00000000-0000-0000-0000-000000000000");
      expect(deleteMembership.error).not.toBeNull();

      const updateMembership = await client
        .from("membership_records")
        .update({ membership_status: "visitor" })
        .eq("id", "00000000-0000-0000-0000-000000000000");
      expect(updateMembership.error).not.toBeNull();

      const deleteRecord = await client
        .from("administrative_records")
        .delete()
        .eq("id", "00000000-0000-0000-0000-000000000000");
      expect(deleteRecord.error).not.toBeNull();

      const deleteCategory = await client
        .from("person_categories")
        .delete()
        .eq("id", confirmedCategory?.id ?? "00000000-0000-0000-0000-000000000000");
      expect(deleteCategory.error).toBeNull();
      expect(deleteCategory.data ?? []).toHaveLength(0);

      // The "Confirmed member" category cannot be assigned directly.
      const directAssignment = await client
        .from("person_category_assignments")
        .insert({
          person_id: "00000000-0000-0000-0000-000000000000",
          category_id: confirmedCategory?.id,
        });
      expect(directAssignment.error).not.toBeNull();

      // System category keys are protected from application changes.
      const renameSystemKey = await client
        .from("person_categories")
        .update({ system_key: "hacked" })
        .eq("id", confirmedCategory?.id ?? "00000000-0000-0000-0000-000000000000");
      expect(renameSystemKey.error).not.toBeNull();

      await client.auth.signOut();
    });
  },
);
