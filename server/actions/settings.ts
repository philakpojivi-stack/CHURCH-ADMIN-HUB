"use server";

import { revalidatePath } from "next/cache";

import { zodToFieldErrors, type ActionResult } from "@/lib/action-result";
import { getActionUser } from "@/lib/auth/session";
import { SETTING_DESCRIPTIONS, SETTING_KEYS } from "@/lib/settings";
import { createClient } from "@/lib/supabase/server";
import {
  aiSettingsSchema,
  attendanceSettingsSchema,
  churchInformationSchema,
  foundationSchoolSettingsSchema,
  notificationSettingsSchema,
  serviceTypeIdSchema,
  serviceTypeSchema,
} from "@/lib/validation/settings";

function clean(value: string | undefined | null): string | null {
  const trimmed = (value ?? "").trim();
  return trimmed === "" ? null : trimmed;
}

function revalidateSettingsPaths() {
  revalidatePath("/settings");
  revalidatePath("/dashboard");
}

function revalidateAttendancePaths() {
  revalidateSettingsPaths();
  revalidatePath("/attendance");
  revalidatePath("/attendance/sessions");
  revalidatePath("/attendance/reports");
}

export async function saveChurchInformationAction(
  input: unknown,
): Promise<ActionResult> {
  const auth = await getActionUser("settings.manage");
  if (!auth.user) return { ok: false, message: auth.error };

  const parsed = churchInformationSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      message: "Please check the highlighted fields.",
      fieldErrors: zodToFieldErrors(parsed.error),
    };
  }

  const supabase = await createClient();
  const { error } = await supabase.from("system_settings").upsert(
    {
      setting_key: SETTING_KEYS.churchInformation,
      setting_value: parsed.data,
      description: SETTING_DESCRIPTIONS.church_information,
      updated_by: auth.user.id,
    },
    { onConflict: "setting_key" },
  );

  if (error) {
    return {
      ok: false,
      message: error.message || "Could not save church information.",
    };
  }

  revalidateSettingsPaths();
  return { ok: true, message: "Church information saved." };
}

export async function saveAttendanceSettingsAction(
  input: unknown,
): Promise<ActionResult> {
  const auth = await getActionUser("settings.manage");
  if (!auth.user) return { ok: false, message: auth.error };

  const parsed = attendanceSettingsSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      message: "Please check the highlighted fields.",
      fieldErrors: zodToFieldErrors(parsed.error),
    };
  }

  const supabase = await createClient();

  if (parsed.data.defaultServiceTypeId) {
    const { data: serviceType, error: lookupError } = await supabase
      .from("service_types")
      .select("id, is_active")
      .eq("id", parsed.data.defaultServiceTypeId)
      .maybeSingle();

    if (lookupError) {
      return {
        ok: false,
        message: lookupError.message || "Could not verify the service type.",
      };
    }
    if (!serviceType || !serviceType.is_active) {
      return {
        ok: false,
        message: "Please check the highlighted fields.",
        fieldErrors: {
          defaultServiceTypeId: "Select an active service type.",
        },
      };
    }
  }

  const { error } = await supabase.from("system_settings").upsert(
    {
      setting_key: SETTING_KEYS.attendanceSettings,
      setting_value: {
        defaultServiceTypeId: parsed.data.defaultServiceTypeId,
        defaultStartTime: parsed.data.defaultStartTime,
        defaultEndTime: parsed.data.defaultEndTime,
        defaultVenue: parsed.data.defaultVenue,
      },
      description: SETTING_DESCRIPTIONS.attendance_settings,
      updated_by: auth.user.id,
    },
    { onConflict: "setting_key" },
  );

  if (error) {
    return {
      ok: false,
      message: error.message || "Could not save attendance defaults.",
    };
  }

  revalidateAttendancePaths();
  return { ok: true, message: "Attendance defaults saved." };
}

export async function saveFoundationSchoolSettingsAction(
  input: unknown,
): Promise<ActionResult> {
  const auth = await getActionUser("settings.manage");
  if (!auth.user) return { ok: false, message: auth.error };

  const parsed = foundationSchoolSettingsSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      message: "Please check the highlighted fields.",
      fieldErrors: zodToFieldErrors(parsed.error),
    };
  }

  const supabase = await createClient();
  const { error } = await supabase.from("system_settings").upsert(
    {
      setting_key: SETTING_KEYS.foundationSchoolSettings,
      setting_value: parsed.data,
      description: SETTING_DESCRIPTIONS.foundation_school_settings,
      updated_by: auth.user.id,
    },
    { onConflict: "setting_key" },
  );

  if (error) {
    return {
      ok: false,
      message: error.message || "Could not save Foundation School defaults.",
    };
  }

  revalidateSettingsPaths();
  revalidatePath("/foundation-school");
  return { ok: true, message: "Foundation School defaults saved." };
}

export async function saveNotificationSettingsAction(
  input: unknown,
): Promise<ActionResult> {
  const auth = await getActionUser("settings.manage");
  if (!auth.user) return { ok: false, message: auth.error };

  const parsed = notificationSettingsSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      message: "Please check the notification settings.",
      fieldErrors: zodToFieldErrors(parsed.error),
    };
  }

  const supabase = await createClient();
  const { error } = await supabase.from("system_settings").upsert(
    {
      setting_key: SETTING_KEYS.notificationSettings,
      setting_value: parsed.data,
      description: SETTING_DESCRIPTIONS.notification_settings,
      updated_by: auth.user.id,
    },
    { onConflict: "setting_key" },
  );

  if (error) {
    return {
      ok: false,
      message: error.message || "Could not save notification settings.",
    };
  }

  revalidateSettingsPaths();
  revalidatePath("/notifications");
  return { ok: true, message: "Notification settings saved." };
}

export async function saveAiSettingsAction(
  input: unknown,
): Promise<ActionResult> {
  const auth = await getActionUser("settings.manage");
  if (!auth.user) return { ok: false, message: auth.error };

  const parsed = aiSettingsSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      message: "Please check the AI settings.",
      fieldErrors: zodToFieldErrors(parsed.error),
    };
  }

  const supabase = await createClient();
  const { error } = await supabase.from("system_settings").upsert(
    {
      setting_key: SETTING_KEYS.aiSettings,
      setting_value: parsed.data,
      description: SETTING_DESCRIPTIONS.ai_settings,
      updated_by: auth.user.id,
    },
    { onConflict: "setting_key" },
  );

  if (error) {
    return {
      ok: false,
      message: error.message || "Could not save AI settings.",
    };
  }

  revalidateSettingsPaths();
  revalidatePath("/ai-assistant");
  return { ok: true, message: "AI settings saved." };
}

export async function saveServiceTypeAction(
  input: unknown,
): Promise<ActionResult<{ id: string }>> {
  const auth = await getActionUser("settings.manage");
  if (!auth.user) return { ok: false, message: auth.error };

  const parsed = serviceTypeSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      message: "Please check the highlighted fields.",
      fieldErrors: zodToFieldErrors(parsed.error),
    };
  }

  const data = parsed.data;
  const supabase = await createClient();
  const payload = {
    name: data.name,
    description: clean(data.description),
    is_active: data.isActive,
  };

  if (data.id) {
    const { data: updated, error } = await supabase
      .from("service_types")
      .update(payload)
      .eq("id", data.id)
      .select("id")
      .maybeSingle();

    if (error) {
      if (error.code === "23505") {
        return {
          ok: false,
          message: "A service type with this name already exists.",
          fieldErrors: { name: "This name is already in use." },
        };
      }
      return {
        ok: false,
        message: error.message || "Could not update the service type.",
      };
    }
    if (!updated) {
      return { ok: false, message: "The service type could not be found." };
    }

    revalidateAttendancePaths();
    return {
      ok: true,
      message: "Service type updated.",
      data: { id: updated.id },
    };
  }

  const { data: created, error } = await supabase
    .from("service_types")
    .insert(payload)
    .select("id")
    .single();

  if (error || !created) {
    if (error?.code === "23505") {
      return {
        ok: false,
        message: "A service type with this name already exists.",
        fieldErrors: { name: "This name is already in use." },
      };
    }
    return {
      ok: false,
      message: error?.message || "Could not create the service type.",
    };
  }

  revalidateAttendancePaths();
  return {
    ok: true,
    message: "Service type created.",
    data: { id: created.id },
  };
}

export async function deleteServiceTypeAction(
  input: unknown,
): Promise<ActionResult> {
  const auth = await getActionUser("settings.manage");
  if (!auth.user) return { ok: false, message: auth.error };

  const parsed = serviceTypeIdSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      message: "Invalid service type reference.",
      fieldErrors: zodToFieldErrors(parsed.error),
    };
  }

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("service_types")
    .delete()
    .eq("id", parsed.data.id)
    .select("id");

  if (error) {
    if (error.code === "23503") {
      return {
        ok: false,
        message:
          "This service type is used by existing sessions and cannot be deleted. Deactivate it instead.",
      };
    }
    return {
      ok: false,
      message: error.message || "Could not delete the service type.",
    };
  }

  if (!data || data.length === 0) {
    return {
      ok: false,
      message:
        "Seeded service types cannot be deleted. You can deactivate or rename them instead.",
    };
  }

  revalidateAttendancePaths();
  return { ok: true, message: "Custom service type deleted." };
}
