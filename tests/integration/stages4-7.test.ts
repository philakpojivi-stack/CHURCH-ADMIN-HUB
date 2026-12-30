import { createClient } from "@supabase/supabase-js";
import { config } from "dotenv";
import { describe, expect, it } from "vitest";

config({ path: ".env.local", quiet: true });
config({ quiet: true });

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
const adminEmail = process.env.RLS_TEST_ADMIN_EMAIL;
const adminPassword = process.env.RLS_TEST_ADMIN_PASSWORD;
const hasEnv = Boolean(url && anonKey);
const hasAdminEnv = Boolean(
  url && anonKey && serviceRoleKey && adminEmail && adminPassword,
);

const STAGE_FOUR_TO_SEVEN_TABLES = [
  "evangelism_activities",
  "evangelism_contacts",
  "follow_up_assignments",
  "follow_up_records",
  "baptism_candidates",
  "baptism_sessions",
  "baptism_registrations",
  "baptism_records",
  "foundation_school_classes",
  "foundation_school_students",
  "foundation_school_lessons",
  "foundation_school_attendance",
  "foundation_school_assessments",
  "foundation_school_completions",
  "foundation_school_graduates",
  "programmes",
  "programme_assignments",
  "tasks",
  "task_comments",
  "documents",
  "document_versions",
  "notifications",
  "saved_reports",
  "ai_conversations",
  "ai_messages",
  "ai_generated_reports",
] as const;

(hasEnv ? describe : describe.skip)(
  "anonymous access to Stages 4-7 modules is denied (hosted Supabase)",
  () => {
    const anon = createClient(url ?? "http://localhost", anonKey ?? "anon", {
      auth: { autoRefreshToken: false, persistSession: false },
    });

    for (const table of STAGE_FOUR_TO_SEVEN_TABLES) {
      it(`blocks anonymous SELECT on ${table}`, async () => {
        const { data, error } = await anon.from(table).select("*").limit(1);
        expect(error).not.toBeNull();
        expect(data).toBeNull();
      });
    }

    it("blocks anonymous calls to workspace defaults and AI runtime RPCs", async () => {
      const defaults = await anon.rpc("get_workspace_defaults");
      expect(defaults.error).not.toBeNull();
      expect(defaults.data).toBeNull();

      const aiSettings = await anon.rpc("get_ai_runtime_settings");
      expect(aiSettings.error).not.toBeNull();
      expect(aiSettings.data).toBeNull();
    });
  },
);

(hasAdminEnv ? describe : describe.skip)(
  "Stage 7 settings, service types, notifications and AI hardening (hosted Supabase)",
  () => {
    it("enforces settings authority, service type protection, notification toggles and AI draft rules", async () => {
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

      const suffix = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
      const trackedSettingKeys = new Set<string>();
      const trackedServiceTypeIds: string[] = [];
      const trackedTaskIds: string[] = [];
      const trackedAiReportIds: string[] = [];
      const trackedAuditRecordIds: string[] = [];
      const originalSettings = new Map<
        string,
        {
          setting_key: string;
          setting_value: unknown;
          description: string | null;
          updated_by: string | null;
        }
      >();

      async function snapshotSetting(key: string) {
        if (originalSettings.has(key)) return;
        const existing = await service
          .from("system_settings")
          .select("setting_key, setting_value, description, updated_by")
          .eq("setting_key", key)
          .maybeSingle();
        if (existing.data) {
          originalSettings.set(key, existing.data);
        }
      }

      async function cleanup() {
        try {
          if (trackedTaskIds.length > 0) {
            await service
              .from("notifications")
              .delete()
              .in("related_record_id", trackedTaskIds);
            await service.from("tasks").delete().in("id", trackedTaskIds);
          }
          if (trackedServiceTypeIds.length > 0) {
            await service
              .from("service_types")
              .delete()
              .in("id", trackedServiceTypeIds);
          }
          if (trackedAiReportIds.length > 0) {
            await service
              .from("ai_generated_reports")
              .delete()
              .in("id", trackedAiReportIds);
          }
          for (const key of trackedSettingKeys) {
            const original = originalSettings.get(key);
            if (original) {
              await service
                .from("system_settings")
                .upsert(original, { onConflict: "setting_key" });
            } else {
              await service
                .from("system_settings")
                .delete()
                .eq("setting_key", key);
            }
          }
          if (trackedAuditRecordIds.length > 0) {
            await service
              .from("audit_logs")
              .delete()
              .in("record_id", trackedAuditRecordIds);
          }
        } catch (error) {
          console.error("Stage 4-7 integration cleanup error:", error);
        }
      }

      try {
        const userIdRes = await client.rpc("current_app_user_id");
        expect(userIdRes.error).toBeNull();
        const adminUserId = userIdRes.data as string;
        expect(adminUserId).toBeTruthy();

        // --- Authenticated reads across Stages 4-7 tables ---
        for (const table of STAGE_FOUR_TO_SEVEN_TABLES) {
          const read = await client.from(table).select("id").limit(1);
          expect(read.error, `select on ${table}`).toBeNull();
        }

        // --- Settings RPCs return safe defaults to active application users ---
        const defaultsRes = await client.rpc("get_workspace_defaults");
        expect(defaultsRes.error).toBeNull();
        expect(typeof defaultsRes.data).toBe("object");
        expect(defaultsRes.data).not.toBeNull();

        const aiSettingsRes = await client.rpc("get_ai_runtime_settings");
        expect(aiSettingsRes.error).toBeNull();
        expect(typeof aiSettingsRes.data).toBe("object");

        // --- system_settings: settings.manage can upsert only as themselves ---
        const attendanceKey = `__probe_attendance_${suffix}`;
        const wrongUpdater = await client.from("system_settings").insert({
          setting_key: attendanceKey,
          setting_value: { probe: true },
          updated_by: "00000000-0000-4000-8000-000000000000",
        });
        expect(wrongUpdater.error).not.toBeNull();

        await snapshotSetting("attendance_settings");
        trackedSettingKeys.add("attendance_settings");
        const attendanceUpsert = await client.from("system_settings").upsert(
          {
            setting_key: "attendance_settings",
            setting_value: {
              defaultServiceTypeId: "",
              defaultStartTime: "09:00",
              defaultEndTime: "11:00",
              defaultVenue: `Probe Auditorium ${suffix}`,
            },
            updated_by: adminUserId,
          },
          { onConflict: "setting_key" },
        );
        expect(attendanceUpsert.error).toBeNull();

        const defaultsAfter = await client.rpc("get_workspace_defaults");
        expect(defaultsAfter.error).toBeNull();
        expect(
          (defaultsAfter.data as { attendance?: { defaultVenue?: string } })
            .attendance?.defaultVenue,
        ).toBe(`Probe Auditorium ${suffix}`);

        // --- Custom service type lifecycle and protected system key ---
        const typeInsert = await client
          .from("service_types")
          .insert({
            name: `Zzz Probe Type ${suffix}`,
            description: "Integration probe service type",
            is_active: true,
          })
          .select("id, system_key")
          .single();
        expect(typeInsert.error).toBeNull();
        const customTypeId = typeInsert.data?.id as string;
        expect(typeInsert.data?.system_key).toBeNull();
        trackedServiceTypeIds.push(customTypeId);

        const keyOnInsert = await client.from("service_types").insert({
          name: `Zzz Probe Key ${suffix}`,
          system_key: `probe_key_${suffix}`,
        });
        expect(keyOnInsert.error).not.toBeNull();

        const keyOnUpdate = await client
          .from("service_types")
          .update({ system_key: `probe_key_${suffix}` })
          .eq("id", customTypeId);
        expect(keyOnUpdate.error).not.toBeNull();

        const customUpdate = await client
          .from("service_types")
          .update({ name: `Zzz Probe Type Renamed ${suffix}`, is_active: false })
          .eq("id", customTypeId)
          .select("id")
          .maybeSingle();
        expect(customUpdate.error).toBeNull();
        expect(customUpdate.data?.id).toBe(customTypeId);

        const customDelete = await client
          .from("service_types")
          .delete()
          .eq("id", customTypeId)
          .select("id");
        expect(customDelete.error).toBeNull();
        expect(customDelete.data).toHaveLength(1);

        // --- Task assignment notifications respect notification_settings ---
        await snapshotSetting("notification_settings");
        trackedSettingKeys.add("notification_settings");
        const disableNotifications = await client
          .from("system_settings")
          .upsert(
            {
              setting_key: "notification_settings",
              setting_value: { task_assignment_enabled: false },
              updated_by: adminUserId,
            },
            { onConflict: "setting_key" },
          );
        expect(disableNotifications.error).toBeNull();

        const taskOff = await client
          .from("tasks")
          .insert({
            title: `Probe task notifications off ${suffix}`,
            module: "general",
            assigned_to: adminUserId,
            created_by: adminUserId,
          })
          .select("id")
          .single();
        expect(taskOff.error).toBeNull();
        const taskOffId = taskOff.data?.id as string;
        trackedTaskIds.push(taskOffId);
        trackedAuditRecordIds.push(taskOffId);

        const notificationsWhileOff = await client
          .from("notifications")
          .select("id")
          .eq("related_record_id", taskOffId);
        expect(notificationsWhileOff.error).toBeNull();
        expect(notificationsWhileOff.data ?? []).toHaveLength(0);

        const enableNotifications = await client
          .from("system_settings")
          .upsert(
            {
              setting_key: "notification_settings",
              setting_value: { task_assignment_enabled: true },
              updated_by: adminUserId,
            },
            { onConflict: "setting_key" },
          );
        expect(enableNotifications.error).toBeNull();

        const taskOn = await client
          .from("tasks")
          .insert({
            title: `Probe task notifications on ${suffix}`,
            module: "general",
            assigned_to: adminUserId,
            created_by: adminUserId,
          })
          .select("id")
          .single();
        expect(taskOn.error).toBeNull();
        const taskOnId = taskOn.data?.id as string;
        trackedTaskIds.push(taskOnId);
        trackedAuditRecordIds.push(taskOnId);

        const notificationsWhileOn = await client
          .from("notifications")
          .select("id, notification_type, title")
          .eq("related_record_id", taskOnId);
        expect(notificationsWhileOn.error).toBeNull();
        expect(notificationsWhileOn.data ?? []).toHaveLength(1);
        expect(notificationsWhileOn.data?.[0]?.notification_type).toBe(
          "task_assigned",
        );

        // --- AI draft reports always start as draft and require approval ---
        const draftInsert = await client
          .from("ai_generated_reports")
          .insert({
            report_title: `Probe AI draft ${suffix}`,
            report_module: "general",
            content: "Probe draft content",
            approval_status: "approved",
            created_by: adminUserId,
          })
          .select("id, approval_status, approved_by, approved_at")
          .single();
        expect(draftInsert.error).toBeNull();
        const reportId = draftInsert.data?.id as string;
        trackedAiReportIds.push(reportId);
        trackedAuditRecordIds.push(reportId);
        expect(draftInsert.data?.approval_status).toBe("draft");
        expect(draftInsert.data?.approved_by).toBeNull();
        expect(draftInsert.data?.approved_at).toBeNull();

        const approve = await client
          .from("ai_generated_reports")
          .update({ approval_status: "approved" })
          .eq("id", reportId)
          .select("approval_status, approved_by, approved_at")
          .single();
        expect(approve.error).toBeNull();
        expect(approve.data?.approval_status).toBe("approved");
        expect(approve.data?.approved_by).toBe(adminUserId);
        expect(approve.data?.approved_at).toBeTruthy();
      } finally {
        await cleanup();
        await client.auth.signOut();
      }
    });
  },
);
