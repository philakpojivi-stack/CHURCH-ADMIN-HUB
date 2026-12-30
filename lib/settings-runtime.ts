import type { SupabaseClient } from "@supabase/supabase-js";

import {
  DEFAULT_ATTENDANCE_SETTINGS,
  DEFAULT_AI_SETTINGS,
  DEFAULT_FOUNDATION_SCHOOL_SETTINGS,
  parseAiSettings,
  parseAttendanceSettings,
  parseFoundationSchoolSettings,
} from "@/lib/settings";
import type {
  AiSettings,
  AttendanceSettings,
  FoundationSchoolSettings,
} from "@/lib/settings-types";

export type WorkspaceDefaults = {
  attendance: AttendanceSettings;
  foundationSchool: FoundationSchoolSettings;
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/**
 * Loads the allow-listed attendance and Foundation School defaults for form
 * prefill. Falls back to built-in defaults when absent or unreadable.
 */
export async function getWorkspaceDefaults(
  supabase: SupabaseClient,
): Promise<WorkspaceDefaults> {
  try {
    const { data, error } = await supabase.rpc("get_workspace_defaults");
    if (error) {
      console.error("Failed to load workspace defaults:", error.message);
      return {
        attendance: DEFAULT_ATTENDANCE_SETTINGS,
        foundationSchool: DEFAULT_FOUNDATION_SCHOOL_SETTINGS,
      };
    }
    const row = isRecord(data) ? data : {};
    return {
      attendance: parseAttendanceSettings(row.attendance),
      foundationSchool: parseFoundationSchoolSettings(row.foundation_school),
    };
  } catch (error) {
    console.error("Failed to load workspace defaults:", error);
    return {
      attendance: DEFAULT_ATTENDANCE_SETTINGS,
      foundationSchool: DEFAULT_FOUNDATION_SCHOOL_SETTINGS,
    };
  }
}

/**
 * Loads the AI runtime settings visible to the signed-in user via the
 * permission-scoped RPC. Missing settings default to enabled (deterministic
 * mode when no provider key is configured).
 */
export async function getAiRuntimeSettings(
  supabase: SupabaseClient,
): Promise<AiSettings> {
  try {
    if (typeof supabase.rpc !== "function") {
      return DEFAULT_AI_SETTINGS;
    }
    const { data, error } = await supabase.rpc("get_ai_runtime_settings");
    if (error) {
      return DEFAULT_AI_SETTINGS;
    }
    return parseAiSettings(data);
  } catch {
    return DEFAULT_AI_SETTINGS;
  }
}
