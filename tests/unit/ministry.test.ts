import { describe, expect, it } from "vitest";

import { isFollowUpOverdue } from "@/lib/evangelism";
import {
  baptismCandidateSchema,
  baptismSessionSchema,
} from "@/lib/validation/baptism";
import {
  evangelismActivitySchema,
  evangelismContactSchema,
  followUpRecordSchema,
} from "@/lib/validation/evangelism";
import {
  fsClassSchema,
  fsStudentSchema,
} from "@/lib/validation/foundation-school";

const VALID_UUID = "11111111-1111-4111-8111-111111111111";

describe("evangelism helpers and validation", () => {
  it("flags overdue follow-ups only when open and past due date", () => {
    expect(isFollowUpOverdue("2026-12-01", "assigned", "2026-12-30")).toBe(true);
    expect(isFollowUpOverdue("2026-12-01", "in_progress", "2026-12-30")).toBe(true);
    expect(isFollowUpOverdue("2026-12-01", "completed", "2026-12-30")).toBe(false);
    expect(isFollowUpOverdue("2026-12-30", "assigned", "2026-12-30")).toBe(false);
    expect(isFollowUpOverdue(null, "assigned", "2026-12-30")).toBe(false);
  });

  it("validates evangelism activity and contact schemas", () => {
    expect(
      evangelismActivitySchema.safeParse({
        activityName: "Saturday Outreach",
        activityDate: "2026-12-30",
        activityType: "outreach",
        activityStatus: "planned",
      }).success,
    ).toBe(true);

    expect(
      evangelismContactSchema.safeParse({
        personId: VALID_UUID,
        contactDate: "2026-12-30",
        contactMethod: "in_person",
        interestLevel: "interested",
        status: "new_contact",
      }).success,
    ).toBe(true);

    expect(
      followUpRecordSchema.safeParse({
        personId: VALID_UUID,
        followUpDate: "2026-12-30",
        followUpMethod: "phone_call",
        outcome: "",
      }).success,
    ).toBe(false);
  });
});

describe("baptism validation", () => {
  it("validates baptism candidate and session schemas", () => {
    expect(
      baptismCandidateSchema.safeParse({
        personId: VALID_UUID,
        applicationDate: "2026-12-30",
        readinessStatus: "pending_review",
        administrativeStatus: "registered",
      }).success,
    ).toBe(true);

    expect(
      baptismSessionSchema.safeParse({
        sessionTitle: "Q1 Baptism",
        baptismDate: "2027-01-15",
        sessionStatus: "scheduled",
      }).success,
    ).toBe(true);
  });
});

describe("foundation school validation", () => {
  it("rejects end date earlier than start date on class cohorts", () => {
    const res = fsClassSchema.safeParse({
      className: "Cohort A",
      classLevel: "Standard",
      startDate: "2027-02-10",
      endDate: "2027-02-01",
      status: "planned",
    });
    expect(res.success).toBe(false);
  });

  it("validates student enrolment schema", () => {
    expect(
      fsStudentSchema.safeParse({
        personId: VALID_UUID,
        classId: VALID_UUID,
        enrolmentDate: "2027-01-10",
      }).success,
    ).toBe(true);
  });
});
