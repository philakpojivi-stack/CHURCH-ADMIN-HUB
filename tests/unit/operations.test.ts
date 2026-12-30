import { describe, expect, it } from "vitest";

import { formatFileSize, isTaskOverdue } from "@/lib/operations";
import { programmeSchema, taskSchema } from "@/lib/validation/operations";

describe("operations helpers and validation", () => {
  it("flags overdue tasks only when open and past due date", () => {
    expect(isTaskOverdue("2026-12-01", "not_started", "2026-12-30")).toBe(true);
    expect(isTaskOverdue("2026-12-01", "in_progress", "2026-12-30")).toBe(true);
    expect(isTaskOverdue("2026-12-01", "completed", "2026-12-30")).toBe(false);
    expect(isTaskOverdue("2026-12-01", "cancelled", "2026-12-30")).toBe(false);
    expect(isTaskOverdue("2026-12-30", "in_progress", "2026-12-30")).toBe(false);
  });

  it("formats file sizes cleanly", () => {
    expect(formatFileSize(512)).toBe("512 B");
    expect(formatFileSize(2048)).toBe("2.0 KB");
    expect(formatFileSize(2 * 1024 * 1024)).toBe("2.0 MB");
  });

  it("validates programme and task schemas", () => {
    expect(
      programmeSchema.safeParse({
        programmeName: "Night of Bliss",
        programmeType: "special_programme",
        startDate: "2027-02-14",
        programmeStatus: "planned",
      }).success,
    ).toBe(true);

    expect(
      taskSchema.safeParse({
        title: "Prepare attendance registers",
        module: "attendance",
        priority: "high",
        status: "not_started",
      }).success,
    ).toBe(true);
  });
});
