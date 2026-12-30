import { describe, expect, it } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";

import { runPermissionAwareAiQuery } from "@/lib/ai/orchestrator";
import type { AppUser } from "@/lib/auth/types";
import {
  DEFAULT_ATTENDANCE_SETTINGS,
  DEFAULT_CHURCH_INFORMATION,
  isSettingKey,
  isSystemServiceType,
  parseAiSettings,
  parseAttendanceSettings,
  parseChurchInformation,
  parseFoundationSchoolSettings,
  parseNotificationSettings,
} from "@/lib/settings";
import {
  attendanceSettingsSchema,
  churchInformationSchema,
  foundationSchoolSettingsSchema,
  serviceTypeSchema,
} from "@/lib/validation/settings";

const SERVICE_TYPE_ID = "11111111-1111-4111-8111-111111111111";

describe("settings parsers and defaults", () => {
  it("falls back to safe defaults for malformed values", () => {
    expect(parseChurchInformation(null)).toEqual(DEFAULT_CHURCH_INFORMATION);
    expect(parseAttendanceSettings("bad")).toEqual(DEFAULT_ATTENDANCE_SETTINGS);
    expect(parseFoundationSchoolSettings({})).toEqual({
      defaultClassLevel: "Standard",
      defaultStudentStatus: "enrolled",
    });
    expect(parseNotificationSettings({})).toEqual({
      taskAssignmentEnabled: true,
    });
    expect(parseAiSettings(null)).toEqual({
      synthesisEnabled: true,
      recommendationsEnabled: true,
    });
  });

  it("preserves valid stored values and discards invalid fields", () => {
    const church = parseChurchInformation({
      churchName: "Christ Embassy Oreyo",
      city: "Ikorodu",
      email: "office@example.org",
    });
    expect(church.churchName).toBe("Christ Embassy Oreyo");
    expect(church.city).toBe("Ikorodu");
    expect(church.phone).toBe("");

    expect(
      parseAttendanceSettings({
        defaultServiceTypeId: SERVICE_TYPE_ID,
        defaultStartTime: "08:30",
        defaultEndTime: "99:99",
        defaultVenue: "Main Auditorium",
      }),
    ).toEqual({
      defaultServiceTypeId: SERVICE_TYPE_ID,
      defaultStartTime: "08:30",
      defaultEndTime: "",
      defaultVenue: "Main Auditorium",
    });

    expect(
      parseFoundationSchoolSettings({
        defaultClassLevel: "  Advanced  ",
        defaultStudentStatus: "active",
      }),
    ).toEqual({
      defaultClassLevel: "Advanced",
      defaultStudentStatus: "active",
    });

    expect(
      parseNotificationSettings({ taskAssignmentEnabled: false }),
    ).toEqual({ taskAssignmentEnabled: false });
    expect(
      parseAiSettings({
        synthesisEnabled: false,
        recommendationsEnabled: false,
      }),
    ).toEqual({ synthesisEnabled: false, recommendationsEnabled: false });
  });

  it("recognises allow-listed setting keys and seeded service types", () => {
    expect(isSettingKey("church_information")).toBe(true);
    expect(isSettingKey("unknown_setting")).toBe(false);
    expect(isSystemServiceType("sunday_service")).toBe(true);
    expect(isSystemServiceType(null)).toBe(false);
    expect(isSystemServiceType("  ")).toBe(false);
  });
});

describe("settings validation schemas", () => {
  it("validates church information and website format", () => {
    expect(
      churchInformationSchema.safeParse({
        churchName: "Christ Embassy Oreyo",
        website: "https://example.org",
      }).success,
    ).toBe(true);
    expect(
      churchInformationSchema.safeParse({
        churchName: "Christ Embassy Oreyo",
        website: "not-a-url",
      }).success,
    ).toBe(false);
    expect(
      churchInformationSchema.safeParse({ churchName: "A" }).success,
    ).toBe(false);
  });

  it("rejects end times before or equal to start times", () => {
    const bad = attendanceSettingsSchema.safeParse({
      defaultServiceTypeId: "",
      defaultStartTime: "10:00",
      defaultEndTime: "09:00",
      defaultVenue: "",
    });
    expect(bad.success).toBe(false);

    const good = attendanceSettingsSchema.safeParse({
      defaultServiceTypeId: SERVICE_TYPE_ID,
      defaultStartTime: "09:00",
      defaultEndTime: "11:00",
      defaultVenue: "Main Auditorium",
    });
    expect(good.success).toBe(true);
  });

  it("validates Foundation School defaults and service types", () => {
    expect(
      foundationSchoolSettingsSchema.safeParse({
        defaultClassLevel: "Standard",
        defaultStudentStatus: "active",
      }).success,
    ).toBe(true);
    expect(
      foundationSchoolSettingsSchema.safeParse({
        defaultClassLevel: "",
        defaultStudentStatus: "enrolled",
      }).success,
    ).toBe(false);

    expect(
      serviceTypeSchema.safeParse({
        id: "",
        name: "Youth Service",
        description: "Monthly youth service",
        isActive: true,
      }).success,
    ).toBe(true);
    expect(
      serviceTypeSchema.safeParse({
        id: "",
        name: "X",
        description: "",
        isActive: true,
      }).success,
    ).toBe(false);
  });
});

function makeTaskSupabase(overdueCount: number): SupabaseClient {
  function makeChain(count: number) {
    const chain: Record<string, unknown> = {};
    chain.select = () => chain;
    chain.neq = () => chain;
    chain.lt = () => chain;
    chain.then = (
      resolve: (value: { count: number; error: null }) => unknown,
    ) => Promise.resolve(resolve({ count, error: null }));
    return chain;
  }
  let call = 0;
  return {
    rpc: async () => ({ data: null, error: null }),
    from: () => {
      call += 1;
      return makeChain(call === 1 ? 2 : overdueCount);
    },
  } as unknown as SupabaseClient;
}

function makeTaskSupabaseWithSettings(
  settings: { synthesisEnabled: boolean; recommendationsEnabled: boolean },
  overdueCount: number,
): SupabaseClient {
  function makeChain(count: number) {
    const chain: Record<string, unknown> = {};
    chain.select = () => chain;
    chain.neq = () => chain;
    chain.lt = () => chain;
    chain.then = (
      resolve: (value: { count: number; error: null }) => unknown,
    ) => Promise.resolve(resolve({ count, error: null }));
    return chain;
  }
  let call = 0;
  return {
    rpc: async () => ({ data: settings, error: null }),
    from: () => {
      call += 1;
      return makeChain(call === 1 ? 2 : overdueCount);
    },
  } as unknown as SupabaseClient;
}

const taskUser: AppUser = {
  id: "user-1",
  authUserId: "auth-1",
  email: "tasks@example.com",
  fullName: "Task Viewer",
  phone: null,
  profilePhoto: null,
  accountStatus: "active",
  lastLoginAt: null,
  roles: [],
  permissions: ["ai.use", "tasks.view"],
};

describe("AI assistant settings toggles", () => {
  it("hides recommendations and skips synthesis when disabled in settings", async () => {
    const res = await runPermissionAwareAiQuery({
      prompt: "Which tasks are overdue?",
      user: taskUser,
      supabase: makeTaskSupabaseWithSettings(
        { synthesisEnabled: false, recommendationsEnabled: false },
        3,
      ),
      todayIso: "2026-12-30",
    });

    expect(res.content).toContain("Tasks:");
    expect(res.recommendations).toEqual([]);
    expect(res.limitations).toContain("External AI synthesis is disabled");
  });

  it("includes recommendations when enabled in settings", async () => {
    const res = await runPermissionAwareAiQuery({
      prompt: "Which tasks are overdue?",
      user: taskUser,
      supabase: makeTaskSupabaseWithSettings(
        { synthesisEnabled: true, recommendationsEnabled: true },
        3,
      ),
      todayIso: "2026-12-30",
    });

    expect(res.recommendations).toHaveLength(1);
    expect(res.recommendations[0]).toContain("overdue task");
  });

  it("still returns verified facts when runtime settings are unavailable", async () => {
    const res = await runPermissionAwareAiQuery({
      prompt: "Which tasks are overdue?",
      user: taskUser,
      supabase: makeTaskSupabase(1),
      todayIso: "2026-12-30",
    });

    expect(res.content).toContain("Tasks:");
    expect(res.recommendations).toHaveLength(1);
  });
});
