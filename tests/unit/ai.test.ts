import { describe, expect, it } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";

import {
  classifyAiIntent,
  extractDateRange,
  runPermissionAwareAiQuery,
} from "@/lib/ai/orchestrator";
import type { AppUser } from "@/lib/auth/types";

describe("AI assistant intent, date range and permission boundaries", () => {
  it("classifies module intents accurately", () => {
    expect(classifyAiIntent("How many people attended last Sunday?")).toEqual({
      intent: "attendance",
      requiredPermission: "attendance.view",
    });
    expect(classifyAiIntent("Show overdue evangelism follow-ups")).toEqual({
      intent: "evangelism",
      requiredPermission: "evangelism.view",
    });
    expect(classifyAiIntent("How many Foundation School students?")).toEqual({
      intent: "foundation_school",
      requiredPermission: "foundation_school.view",
    });
    expect(classifyAiIntent("Which tasks are overdue?")).toEqual({
      intent: "tasks",
      requiredPermission: "tasks.view",
    });
  });

  it("extracts explicit and relative date ranges", () => {
    expect(
      extractDateRange("Compare 2026-10-01 and 2026-12-31", "2026-12-30"),
    ).toEqual({
      dateFrom: "2026-10-01",
      dateTo: "2026-12-31",
      label: "2026-10-01 to 2026-12-31",
    });
    expect(extractDateRange("Last 30 days attendance", "2026-12-30")).toEqual({
      dateFrom: "2026-11-30",
      dateTo: "2026-12-30",
      label: "2026-11-30 to 2026-12-30",
    });
  });

  it("blocks queries to modules the user cannot access", async () => {
    const restrictedUser: AppUser = {
      id: "user-1",
      authUserId: "auth-1",
      email: "viewer@example.com",
      fullName: "Viewer",
      phone: null,
      profilePhoto: null,
      accountStatus: "active",
      lastLoginAt: null,
      roles: [],
      permissions: ["ai.use"],
    };

    const dummySupabase = {} as SupabaseClient;
    const res = await runPermissionAwareAiQuery({
      prompt: "Show Sunday attendance for last 30 days",
      user: restrictedUser,
      supabase: dummySupabase,
      todayIso: "2026-12-30",
    });

    expect(res.content).toContain("attendance.view");
    expect(res.sources).toEqual([]);
  });
});
