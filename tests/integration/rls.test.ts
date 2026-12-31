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

const STAGE_THREE_TABLES = [
  "service_types",
  "service_sessions",
  "attendance_batches",
  "attendance_records",
  "attendance_goals",
] as const;

(hasEnv ? describe : describe.skip)(
  "anonymous access to Stage 3 attendance is denied (hosted Supabase)",
  () => {
    const anon = createClient(url ?? "http://localhost", anonKey ?? "anon", {
      auth: { autoRefreshToken: false, persistSession: false },
    });

    for (const table of STAGE_THREE_TABLES) {
      it(`blocks anonymous SELECT on ${table}`, async () => {
        const { data, error } = await anon.from(table).select("*").limit(1);
        expect(error).not.toBeNull();
        expect(data).toBeNull();
      });
    }

    it("blocks anonymous calls to attendance RPCs", async () => {
      const sessionId = "00000000-0000-0000-0000-000000000000";
      const summaries = await anon.rpc("get_attendance_session_summaries");
      expect(summaries.error).not.toBeNull();
      expect(summaries.data).toBeNull();

      const overview = await anon.rpc("get_attendance_overview");
      expect(overview.error).not.toBeNull();
      expect(overview.data).toBeNull();

      const breakdown = await anon.rpc("get_attendance_breakdown");
      expect(breakdown.error).not.toBeNull();
      expect(breakdown.data).toBeNull();

      const batch = await anon.rpc("record_attendance_batch", {
        p_service_session_id: sessionId,
        p_person_ids: [sessionId],
        p_attendance_status: "present",
        p_batch_name: "Anon probe",
        p_entry_method: "batch",
      });
      expect(batch.error).not.toBeNull();
      expect(batch.data).toBeNull();
    });

    it("blocks anonymous writes to attendance tables", async () => {
      const session = await anon.from("service_sessions").insert({
        service_type_id: "00000000-0000-0000-0000-000000000000",
        service_date: "2026-01-01",
        service_title: "Anon probe",
      });
      expect(session.error).not.toBeNull();

      const record = await anon.from("attendance_records").insert({
        service_session_id: "00000000-0000-0000-0000-000000000000",
        person_id: "00000000-0000-0000-0000-000000000000",
        attendance_status: "present",
      });
      expect(record.error).not.toBeNull();

      const batch = await anon.from("attendance_batches").insert({
        service_session_id: "00000000-0000-0000-0000-000000000000",
        batch_name: "Anon probe",
      });
      expect(batch.error).not.toBeNull();

      const goal = await anon.from("attendance_goals").insert({
        metric: "total",
        target_value: 10,
      });
      expect(goal.error).not.toBeNull();
    });
  },
);

const adminEmail = process.env.RLS_TEST_ADMIN_EMAIL;
const adminPassword = process.env.RLS_TEST_ADMIN_PASSWORD;
const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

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

(hasEnv && adminEmail && adminPassword && serviceRoleKey
  ? describe
  : describe.skip)(
  "Stage 3 church attendance workflow, RLS and reporting (hosted Supabase)",
  () => {
    it("seeds service types and enforces the session, register, batch and report lifecycle", async () => {
      const client = createClient(url ?? "http://localhost", anonKey ?? "anon", {
        auth: { autoRefreshToken: false, persistSession: false },
      });
      const service = createClient(
        url ?? "http://localhost",
        serviceRoleKey ?? "service",
        { auth: { autoRefreshToken: false, persistSession: false } },
      );

      const signIn = await client.auth.signInWithPassword({
        email: adminEmail ?? "",
        password: adminPassword ?? "",
      });
      expect(signIn.error).toBeNull();

      const trackedSessionIds: string[] = [];
      const trackedPersonIds: string[] = [];
      const trackedAuditRecordIds: string[] = [];
      const trackedGoalIds: string[] = [];
      const suffix = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
      const basePhone = `080${String(Date.now()).slice(-8)}`;

      async function cleanup() {
        try {
          if (trackedSessionIds.length > 0) {
            const recordsDelete = await service
              .from("attendance_records")
              .delete()
              .in("service_session_id", trackedSessionIds);
            if (recordsDelete.error) {
              console.error(
                "Stage 3 cleanup attendance_records:",
                recordsDelete.error.message,
              );
            }
            const batchesDelete = await service
              .from("attendance_batches")
              .delete()
              .in("service_session_id", trackedSessionIds);
            if (batchesDelete.error) {
              console.error(
                "Stage 3 cleanup attendance_batches:",
                batchesDelete.error.message,
              );
            }
            const sessionsDelete = await service
              .from("service_sessions")
              .delete()
              .in("id", trackedSessionIds);
            if (sessionsDelete.error) {
              console.error(
                "Stage 3 cleanup service_sessions:",
                sessionsDelete.error.message,
              );
            }
          }
          if (trackedPersonIds.length > 0) {
            const personsDelete = await service
              .from("persons")
              .delete()
              .in("id", trackedPersonIds);
            if (personsDelete.error) {
              console.error(
                "Stage 3 cleanup persons:",
                personsDelete.error.message,
              );
            }
          }
          if (trackedGoalIds.length > 0) {
            const goalsDelete = await service
              .from("attendance_goals")
              .delete()
              .in("id", trackedGoalIds);
            if (goalsDelete.error) {
              console.error(
                "Stage 3 cleanup attendance_goals:",
                goalsDelete.error.message,
              );
            }
          }
          if (trackedAuditRecordIds.length > 0) {
            const auditDelete = await service
              .from("audit_logs")
              .delete()
              .in("record_id", trackedAuditRecordIds);
            if (auditDelete.error) {
              console.error(
                "Stage 3 cleanup audit_logs:",
                auditDelete.error.message,
              );
            }
          }
        } catch (error) {
          console.error("Stage 3 integration cleanup error:", error);
        }
      }

      try {
        // --- Seeded service types and configuration write protection ---
        const types = await client
          .from("service_types")
          .select("id, name, system_key, is_active")
          .order("system_key");
        expect(types.error).toBeNull();
        const typeRows = types.data ?? [];
        const seededTypes = typeRows.filter((row) => row.system_key !== null);
        expect(seededTypes.map((row) => row.system_key).sort()).toEqual([
          "other_approved_service",
          "special_church_service",
          "special_programme",
          "sunday_service",
          "wednesday_service",
        ]);
        expect(seededTypes.every((row) => row.is_active)).toBe(true);
        const sunday = seededTypes.find((row) => row.system_key === "sunday_service");
        const wednesday = seededTypes.find((row) => row.system_key === "wednesday_service");
        expect(sunday).toBeTruthy();
        expect(wednesday).toBeTruthy();

        // Seeded service types cannot have their protected system key changed,
        // and cannot be deleted by application sessions. Renaming is allowed
        // for settings.manage holders, so restore the original name if changed.
        const renameType = await client
          .from("service_types")
          .update({ name: `Sunday Service ${suffix}` })
          .eq("id", sunday?.id ?? "")
          .select("id");
        expect(renameType.error).toBeNull();
        expect(renameType.data).toHaveLength(1);
        const restoreType = await client
          .from("service_types")
          .update({ name: "Sunday Service" })
          .eq("id", sunday?.id ?? "")
          .select("id");
        expect(restoreType.error).toBeNull();

        const keyChange = await client
          .from("service_types")
          .update({ system_key: `hacked_${suffix}` })
          .eq("id", sunday?.id ?? "");
        expect(keyChange.error).not.toBeNull();

        const typeDelete = await client
          .from("service_types")
          .delete()
          .eq("id", sunday?.id ?? "")
          .select("id");
        expect(typeDelete.error).toBeNull();
        expect(typeDelete.data ?? []).toHaveLength(0);

        // --- Fixture people ---
        const peopleInsert = await client
          .from("persons")
          .insert([
            {
              first_name: "Zzz Probe",
              last_name: `Alpha ${suffix}`,
              phone: `${basePhone}1`,
            },
            {
              first_name: "Zzz Probe",
              last_name: `Beta ${suffix}`,
              phone: `${basePhone}2`,
            },
            {
              first_name: "Zzz Probe",
              last_name: `Gamma ${suffix}`,
              phone: `${basePhone}3`,
            },
          ])
          .select("id");
        expect(peopleInsert.error).toBeNull();
        const personIds = (peopleInsert.data ?? []).map((row) => row.id);
        expect(personIds).toHaveLength(3);
        trackedPersonIds.push(...personIds);
        trackedAuditRecordIds.push(...personIds);
        const [personA, personB, personC] = personIds;

        // --- Session creation and draft-only insert guard ---
        const sessionInsert = await client
          .from("service_sessions")
          .insert({
            service_type_id: sunday?.id,
            service_date: "2031-01-05",
            service_title: `Zzz Probe Sunday ${suffix}`,
            start_time: "09:00",
            end_time: "11:00",
            venue: "Probe Hall",
          })
          .select("id, attendance_status, created_by, verified_by, verified_at")
          .single();
        expect(sessionInsert.error).toBeNull();
        const session = sessionInsert.data;
        expect(session).toBeTruthy();
        expect(session?.attendance_status).toBe("draft");
        expect(session?.created_by).toBeTruthy();
        expect(session?.verified_by).toBeNull();
        expect(session?.verified_at).toBeNull();
        const sessionId = session?.id as string;
        trackedSessionIds.push(sessionId);
        trackedAuditRecordIds.push(sessionId);

        const badSessionInsert = await client
          .from("service_sessions")
          .insert({
            service_type_id: sunday?.id,
            service_date: "2031-01-05",
            service_title: `Invalid complete ${suffix}`,
            attendance_status: "complete",
          })
          .select("id");
        expect(badSessionInsert.error).not.toBeNull();

        // --- Manual records, duplicate prevention and edits while draft ---
        const recordA = await client
          .from("attendance_records")
          .insert({
            service_session_id: sessionId,
            person_id: personA,
            attendance_status: "present",
            entry_method: "manual",
          })
          .select("id, attendance_status, entry_method, batch_id")
          .single();
        expect(recordA.error).toBeNull();
        expect(recordA.data?.entry_method).toBe("manual");
        expect(recordA.data?.batch_id).toBeNull();
        const recordAId = recordA.data?.id as string;
        trackedAuditRecordIds.push(recordAId);

        const duplicateRecord = await client.from("attendance_records").insert({
          service_session_id: sessionId,
          person_id: personA,
          attendance_status: "absent",
        });
        expect(duplicateRecord.error).not.toBeNull();

        const recordB = await client
          .from("attendance_records")
          .insert({
            service_session_id: sessionId,
            person_id: personB,
            attendance_status: "present",
            entry_method: "manual",
          })
          .select("id")
          .single();
        expect(recordB.error).toBeNull();
        const recordBId = recordB.data?.id as string;
        trackedAuditRecordIds.push(recordBId);

        // --- Batch RPC: inserts new people, skips existing, rejects empty batches ---
        const batchRpc = await client.rpc("record_attendance_batch", {
          p_service_session_id: sessionId,
          p_person_ids: [personA, personC],
          p_attendance_status: "present",
          p_batch_name: `Probe batch ${suffix}`,
          p_entry_method: "batch",
        });
        expect(batchRpc.error).toBeNull();
        const batchRows = (batchRpc.data ?? []) as {
          batch_id: string;
          inserted_count: number;
          skipped_count: number;
        }[];
        expect(batchRows).toHaveLength(1);
        expect(Number(batchRows[0].inserted_count)).toBe(1);
        expect(Number(batchRows[0].skipped_count)).toBe(1);
        const batchId = batchRows[0].batch_id;
        trackedAuditRecordIds.push(batchId);

        const batchRead = await client
          .from("attendance_batches")
          .select("id, verification_status, submitted_by")
          .eq("id", batchId)
          .single();
        expect(batchRead.error).toBeNull();
        expect(batchRead.data?.verification_status).toBe("pending");
        expect(batchRead.data?.submitted_by).toBeTruthy();

        const batchRecordC = await client
          .from("attendance_records")
          .select("id, entry_method, batch_id, attendance_status")
          .eq("service_session_id", sessionId)
          .eq("person_id", personC)
          .single();
        expect(batchRecordC.error).toBeNull();
        expect(batchRecordC.data?.entry_method).toBe("batch");
        expect(batchRecordC.data?.batch_id).toBe(batchId);
        expect(batchRecordC.data?.attendance_status).toBe("present");
        trackedAuditRecordIds.push(batchRecordC.data?.id as string);

        const noNewBatch = await client.rpc("record_attendance_batch", {
          p_service_session_id: sessionId,
          p_person_ids: [personA],
          p_attendance_status: "present",
          p_batch_name: `No new ${suffix}`,
          p_entry_method: "batch",
        });
        expect(noNewBatch.error).not.toBeNull();
        const batchCountAfter = await client
          .from("attendance_batches")
          .select("id")
          .eq("service_session_id", sessionId);
        expect(batchCountAfter.error).toBeNull();
        expect(batchCountAfter.data).toHaveLength(1);

        const updateRecordB = await client
          .from("attendance_records")
          .update({ attendance_status: "absent" })
          .eq("id", recordBId)
          .select("id, attendance_status");
        expect(updateRecordB.error).toBeNull();
        expect(updateRecordB.data).toEqual([
          { id: recordBId, attendance_status: "absent" },
        ]);

        // --- Aggregate headcount capture and goals ---
        const headcountUpdate = await client
          .from("service_sessions")
          .update({
            male_count: 7,
            female_count: 8,
            teens_count: 5,
            children_count: 4,
            first_timers_count: null,
          })
          .eq("id", sessionId)
          .select("male_count, headcount_total, headcount_recorded");
        expect(headcountUpdate.error).toBeNull();
        expect(headcountUpdate.data?.[0]).toMatchObject({
          male_count: 7,
          headcount_total: 24,
          headcount_recorded: true,
        });

        const negativeHeadcount = await client
          .from("service_sessions")
          .update({ male_count: -1 })
          .eq("id", sessionId);
        expect(negativeHeadcount.error).not.toBeNull();

        const goalInsert = await client
          .from("attendance_goals")
          .insert({
            service_type_id: wednesday?.id,
            metric: "children",
            target_value: 15,
            notes: `Probe goal ${suffix}`,
          })
          .select("id, target_value")
          .single();
        expect(goalInsert.error).toBeNull();
        const goalId = goalInsert.data?.id as string;
        trackedGoalIds.push(goalId);
        trackedAuditRecordIds.push(goalId);

        const duplicateGoal = await client.from("attendance_goals").insert({
          service_type_id: wednesday?.id,
          metric: "children",
          target_value: 20,
        });
        expect(duplicateGoal.error).not.toBeNull();

        const goalUpdate = await client
          .from("attendance_goals")
          .update({ target_value: 18 })
          .eq("id", goalId)
          .select("id, target_value");
        expect(goalUpdate.error).toBeNull();
        expect(goalUpdate.data).toEqual([{ id: goalId, target_value: 18 }]);

        const goalDelete = await client
          .from("attendance_goals")
          .delete()
          .eq("id", goalId)
          .select("id");
        expect(goalDelete.error).toBeNull();
        expect(goalDelete.data).toHaveLength(1);

        // --- Provisional figures excluded from verified reporting ---
        const pendingSummary = await client.rpc(
          "get_attendance_session_summaries",
          {
            p_date_from: "2031-01-05",
            p_date_to: "2031-01-05",
            p_service_type_id: null,
            p_status: null,
            p_limit: null,
          },
        );
        expect(pendingSummary.error).toBeNull();
        expect(pendingSummary.data).toHaveLength(1);
        expect(pendingSummary.data?.[0]).toMatchObject({
          session_id: sessionId,
          attendance_status: "draft",
          present_count: 2,
          absent_count: 1,
          excused_count: 0,
          total_count: 3,
          batch_count: 1,
          male_count: 7,
          female_count: 8,
          teens_count: 5,
          children_count: 4,
          first_timers_count: null,
          headcount_total: 24,
          headcount_recorded: true,
        });

        const pendingOverview = await client.rpc("get_attendance_overview", {
          p_date_from: "2031-01-05",
          p_date_to: "2031-01-05",
          p_service_type_id: null,
        });
        expect(pendingOverview.error).toBeNull();
        expect(pendingOverview.data?.[0]).toMatchObject({
          verified_sessions: 0,
          pending_sessions: 1,
          cancelled_sessions: 0,
          verified_entries: 0,
          unique_attendees: 0,
          first_time_attendees: 0,
          returning_attendees: 0,
        });

        // --- Workflow: submit -> verify (complete), batch sync, lock and reports ---
        const submit = await client
          .from("service_sessions")
          .update({ attendance_status: "submitted" })
          .eq("id", sessionId)
          .select("id, attendance_status, verified_by, verified_at");
        expect(submit.error).toBeNull();
        expect(submit.data?.[0]).toMatchObject({
          id: sessionId,
          attendance_status: "submitted",
          verified_by: null,
          verified_at: null,
        });

        const verify = await client
          .from("service_sessions")
          .update({ attendance_status: "complete" })
          .eq("id", sessionId)
          .select("id, attendance_status, verified_by, verified_at");
        expect(verify.error).toBeNull();
        expect(verify.data?.[0]?.attendance_status).toBe("complete");
        expect(verify.data?.[0]?.verified_by).toBeTruthy();
        expect(verify.data?.[0]?.verified_at).toBeTruthy();

        const batchAfterVerify = await client
          .from("attendance_batches")
          .select("verification_status")
          .eq("id", batchId)
          .single();
        expect(batchAfterVerify.error).toBeNull();
        expect(batchAfterVerify.data?.verification_status).toBe("verified");

        const verifiedOverview = await client.rpc("get_attendance_overview", {
          p_date_from: "2031-01-05",
          p_date_to: "2031-01-05",
          p_service_type_id: null,
        });
        expect(verifiedOverview.error).toBeNull();
        expect(verifiedOverview.data?.[0]).toMatchObject({
          verified_sessions: 1,
          pending_sessions: 0,
          cancelled_sessions: 0,
          verified_entries: 2,
          unique_attendees: 2,
          first_time_attendees: 2,
          returning_attendees: 0,
        });

        const filteredWednesday = await client.rpc("get_attendance_overview", {
          p_date_from: "2031-01-05",
          p_date_to: "2031-01-05",
          p_service_type_id: wednesday?.id,
        });
        expect(filteredWednesday.error).toBeNull();
        expect(filteredWednesday.data?.[0]?.verified_sessions).toBe(0);

        const futureOverview = await client.rpc("get_attendance_overview", {
          p_date_from: "2031-01-06",
          p_date_to: "2031-01-07",
          p_service_type_id: null,
        });
        expect(futureOverview.error).toBeNull();
        expect(futureOverview.data?.[0]?.verified_sessions).toBe(0);

        const breakdown = await client.rpc("get_attendance_breakdown", {
          p_date_from: "2031-01-05",
          p_date_to: "2031-01-05",
          p_service_type_id: null,
        });
        expect(breakdown.error).toBeNull();
        const breakdownRows = (breakdown.data ?? []) as {
          breakdown_type: string;
          breakdown_key: string;
          breakdown_label: string;
          session_count: number;
          attendance_entries: number;
          unique_attendees: number;
        }[];
        expect(breakdownRows).toEqual(
          expect.arrayContaining([
            expect.objectContaining({
              breakdown_type: "month",
              breakdown_key: "2031-01",
              session_count: 1,
              attendance_entries: 2,
              unique_attendees: 2,
            }),
            expect.objectContaining({
              breakdown_type: "service_type",
              breakdown_key: sunday?.id,
              breakdown_label: "Sunday Service",
              session_count: 1,
              attendance_entries: 2,
              unique_attendees: 2,
            }),
          ]),
        );

        // --- Locked complete register ---
        const insertIntoComplete = await client.from("attendance_records").insert({
          service_session_id: sessionId,
          person_id: personA,
          attendance_status: "present",
        });
        expect(insertIntoComplete.error).not.toBeNull();

        const updateCompleteRecord = await client
          .from("attendance_records")
          .update({ attendance_status: "excused" })
          .eq("id", recordAId)
          .select("id");
        expect(
          updateCompleteRecord.error !== null ||
            (updateCompleteRecord.data ?? []).length === 0,
        ).toBe(true);

        const deleteCompleteRecord = await client
          .from("attendance_records")
          .delete()
          .eq("id", recordAId)
          .select("id");
        expect(
          deleteCompleteRecord.error !== null ||
            (deleteCompleteRecord.data ?? []).length === 0,
        ).toBe(true);

        const recordAAfter = await client
          .from("attendance_records")
          .select("attendance_status")
          .eq("id", recordAId)
          .single();
        expect(recordAAfter.error).toBeNull();
        expect(recordAAfter.data?.attendance_status).toBe("present");

        const metadataOnComplete = await client
          .from("service_sessions")
          .update({ service_title: `Renamed ${suffix}` })
          .eq("id", sessionId)
          .select("id");
        expect(metadataOnComplete.error).not.toBeNull();

        const invalidStatusComplete = await client
          .from("service_sessions")
          .update({ attendance_status: "cancelled" })
          .eq("id", sessionId)
          .select("id");
        expect(invalidStatusComplete.error).not.toBeNull();

        const deleteSession = await client
          .from("service_sessions")
          .delete()
          .eq("id", sessionId)
          .select("id");
        expect(deleteSession.error).not.toBeNull();

        const batchOnComplete = await client.rpc("record_attendance_batch", {
          p_service_session_id: sessionId,
          p_person_ids: [personA],
          p_attendance_status: "present",
          p_batch_name: `Locked ${suffix}`,
          p_entry_method: "batch",
        });
        expect(batchOnComplete.error).not.toBeNull();

        // --- Reopen complete register returns to submitted and unverifies batches ---
        const reopen = await client
          .from("service_sessions")
          .update({ attendance_status: "submitted" })
          .eq("id", sessionId)
          .select("id, attendance_status, verified_by, verified_at");
        expect(reopen.error).toBeNull();
        expect(reopen.data?.[0]).toMatchObject({
          id: sessionId,
          attendance_status: "submitted",
          verified_by: null,
          verified_at: null,
        });

        const batchAfterReopen = await client
          .from("attendance_batches")
          .select("verification_status")
          .eq("id", batchId)
          .single();
        expect(batchAfterReopen.error).toBeNull();
        expect(batchAfterReopen.data?.verification_status).toBe("pending");

        // --- Second session: empty submit blocked, import batch and cancel excluded ---
        const session2Insert = await client
          .from("service_sessions")
          .insert({
            service_type_id: sunday?.id,
            service_date: "2031-01-12",
            service_title: `Zzz Probe Empty ${suffix}`,
          })
          .select("id")
          .single();
        expect(session2Insert.error).toBeNull();
        const session2Id = session2Insert.data?.id as string;
        trackedSessionIds.push(session2Id);
        trackedAuditRecordIds.push(session2Id);

        const emptySubmit = await client
          .from("service_sessions")
          .update({ attendance_status: "submitted" })
          .eq("id", session2Id)
          .select("id");
        expect(emptySubmit.error).not.toBeNull();

        const importBatch = await client.rpc("record_attendance_batch", {
          p_service_session_id: session2Id,
          p_person_ids: [personB],
          p_attendance_status: "present",
          p_batch_name: `Probe import ${suffix}`,
          p_entry_method: "import",
        });
        expect(importBatch.error).toBeNull();
        const importRow = (
          (importBatch.data ?? []) as {
            batch_id: string;
            inserted_count: number;
            skipped_count: number;
          }[]
        )[0];
        expect(Number(importRow.inserted_count)).toBe(1);
        trackedAuditRecordIds.push(importRow.batch_id);

        const importRecord = await client
          .from("attendance_records")
          .select("id, entry_method")
          .eq("service_session_id", session2Id)
          .eq("person_id", personB)
          .single();
        expect(importRecord.error).toBeNull();
        expect(importRecord.data?.entry_method).toBe("import");
        trackedAuditRecordIds.push(importRecord.data?.id as string);

        const cancelSession2 = await client
          .from("service_sessions")
          .update({ attendance_status: "cancelled" })
          .eq("id", session2Id)
          .select("id, attendance_status");
        expect(cancelSession2.error).toBeNull();
        expect(cancelSession2.data?.[0]?.attendance_status).toBe("cancelled");

        const metadataOnCancelled = await client
          .from("service_sessions")
          .update({ service_title: `Cancelled rename ${suffix}` })
          .eq("id", session2Id)
          .select("id");
        expect(metadataOnCancelled.error).not.toBeNull();

        const cancelledOverview = await client.rpc("get_attendance_overview", {
          p_date_from: "2031-01-12",
          p_date_to: "2031-01-12",
          p_service_type_id: null,
        });
        expect(cancelledOverview.error).toBeNull();
        expect(cancelledOverview.data?.[0]).toMatchObject({
          verified_sessions: 0,
          pending_sessions: 0,
          cancelled_sessions: 1,
          verified_entries: 0,
          unique_attendees: 0,
        });

        const cancelledSummary = await client.rpc(
          "get_attendance_session_summaries",
          {
            p_date_from: "2031-01-12",
            p_date_to: "2031-01-12",
            p_service_type_id: null,
            p_status: "complete",
            p_limit: null,
          },
        );
        expect(cancelledSummary.error).toBeNull();
        expect(cancelledSummary.data).toHaveLength(0);

        // --- Authorised reads across attendance tables ---
        for (const table of STAGE_THREE_TABLES) {
          const read = await client.from(table).select("id").limit(1);
          expect(read.error, `select on ${table}`).toBeNull();
        }

        // Batches and attendance records cannot be updated/deleted through app
        // grants outside the edit policy; batch verification is trigger-driven.
        const batchUpdate = await client
          .from("attendance_batches")
          .update({ verification_status: "verified" })
          .eq("id", batchId)
          .select("id");
        expect(
          batchUpdate.error !== null || (batchUpdate.data ?? []).length === 0,
        ).toBe(true);
      } finally {
        await cleanup();
        await client.auth.signOut();
      }
    });
  },
);
