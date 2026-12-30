import { describe, expect, it } from "vitest";

import {
  isCorrespondenceOverdue,
  optionLabel,
  CORRESPONDENCE_STATUS_OPTIONS,
  MEETING_STATUS_OPTIONS,
} from "@/lib/administration";
import {
  isoToLagosLocalInput,
  isValidLagosLocalDateTime,
  lagosLocalToIso,
} from "@/lib/format";
import {
  getCurrentMembership,
  hasSystemCategory,
  membershipStatusLabel,
  personFullName,
} from "@/lib/people";
import {
  createPersonSchema,
  recordConsentSchema,
  updateMembershipStatusSchema,
  assignCategorySchema,
} from "@/lib/validation/people";
import {
  createCorrespondenceSchema,
  createMeetingSchema,
  updateMeetingSchema,
} from "@/lib/validation/administration";
import { isValidDateOnly, todayDateOnly } from "@/lib/validation/common";
import type { MembershipRecord } from "@/lib/people-types";

const PERSON_ID = "11111111-1111-4111-8111-111111111111";
const CATEGORY_ID = "22222222-2222-4222-8222-222222222222";

describe("people helpers", () => {
  it("builds a full name from available parts", () => {
    expect(
      personFullName({ firstName: "Ada", middleName: "N.", lastName: "Obi" }),
    ).toBe("Ada N. Obi");
    expect(personFullName({ firstName: "Ada", middleName: "", lastName: "Obi" })).toBe(
      "Ada Obi",
    );
    expect(
      personFullName({ firstName: "Ada", middleName: null, lastName: "Obi" }),
    ).toBe("Ada Obi");
  });

  it("selects the most recent membership record", () => {
    const records: MembershipRecord[] = [
      {
        id: "a",
        status: "visitor",
        confirmationDate: null,
        confirmationAuthority: null,
        notes: null,
        recordedAt: "2026-01-01T10:00:00.000Z",
      },
      {
        id: "b",
        status: "confirmed_member",
        confirmationDate: "2026-02-01",
        confirmationAuthority: "Pastor in charge",
        notes: null,
        recordedAt: "2026-02-01T10:00:00.000Z",
      },
      {
        id: "c",
        status: "returning_visitor",
        confirmationDate: null,
        confirmationAuthority: null,
        notes: null,
        recordedAt: "2026-01-15T10:00:00.000Z",
      },
    ];
    expect(getCurrentMembership(records)?.id).toBe("b");
    expect(getCurrentMembership([])).toBeNull();
    expect(getCurrentMembership(records)?.status).toBe("confirmed_member");
  });

  it("labels membership statuses and detects system categories", () => {
    expect(membershipStatusLabel("confirmed_member")).toBe("Confirmed member");
    expect(membershipStatusLabel(null)).toBe("Not recorded");
    expect(membershipStatusLabel("something_else")).toBe("something_else");
    expect(hasSystemCategory([{ systemKey: "confirmed_member" }], "confirmed_member")).toBe(
      true,
    );
    expect(hasSystemCategory([{ systemKey: null }], "confirmed_member")).toBe(false);
  });
});

describe("people validation", () => {
  const basePerson = {
    firstName: "Ada",
    middleName: "",
    lastName: "Obi",
    preferredName: "",
    phone: "0801 234 5678",
    email: "Ada@Example.com",
    dateOfBirth: "",
    address: "",
    emergencyContact: "",
    notes: "",
    categoryId: "",
  };

  it("accepts a valid person and normalises optional fields", () => {
    const parsed = createPersonSchema.parse(basePerson);
    expect(parsed.email).toBe("ada@example.com");
    expect(parsed.phone).toBe("0801 234 5678");
    expect(parsed.categoryId).toBe("");
  });

  it("requires first and last names and validates contact fields", () => {
    expect(createPersonSchema.safeParse({ ...basePerson, firstName: " " }).success).toBe(
      false,
    );
    expect(createPersonSchema.safeParse({ ...basePerson, lastName: "" }).success).toBe(
      false,
    );
    expect(createPersonSchema.safeParse({ ...basePerson, email: "not-an-email" }).success).toBe(
      false,
    );
    expect(createPersonSchema.safeParse({ ...basePerson, phone: "call-me" }).success).toBe(
      false,
    );
    expect(
      createPersonSchema.safeParse({ ...basePerson, dateOfBirth: "2099-01-01" }).success,
    ).toBe(false);
    expect(
      createPersonSchema.safeParse({ ...basePerson, dateOfBirth: "1990-02-30" }).success,
    ).toBe(false);
    expect(
      createPersonSchema.safeParse({ ...basePerson, dateOfBirth: "1990-05-12" }).success,
    ).toBe(true);
  });

  it("rejects an invalid category identifier but allows empty", () => {
    expect(
      createPersonSchema.safeParse({ ...basePerson, categoryId: "bad" }).success,
    ).toBe(false);
    expect(
      createPersonSchema.safeParse({ ...basePerson, categoryId: CATEGORY_ID }).success,
    ).toBe(true);
  });

  it("requires confirmation details only for confirmed members", () => {
    const confirmed = updateMembershipStatusSchema.safeParse({
      personId: PERSON_ID,
      membershipStatus: "confirmed_member",
      confirmationDate: "",
      confirmationAuthority: "",
      notes: "",
    });
    expect(confirmed.success).toBe(false);

    const validConfirmed = updateMembershipStatusSchema.safeParse({
      personId: PERSON_ID,
      membershipStatus: "confirmed_member",
      confirmationDate: "2026-06-01",
      confirmationAuthority: "Pastor in charge",
      notes: "",
    });
    expect(validConfirmed.success).toBe(true);

    const nonConfirmedWithDetails = updateMembershipStatusSchema.safeParse({
      personId: PERSON_ID,
      membershipStatus: "visitor",
      confirmationDate: "2026-06-01",
      confirmationAuthority: "Pastor in charge",
      notes: "",
    });
    expect(nonConfirmedWithDetails.success).toBe(false);

    const visitor = updateMembershipStatusSchema.safeParse({
      personId: PERSON_ID,
      membershipStatus: "visitor",
      confirmationDate: "",
      confirmationAuthority: "",
      notes: "",
    });
    expect(visitor.success).toBe(true);
  });

  it("validates withdrawal dates on consent records", () => {
    expect(
      recordConsentSchema.safeParse({
        personId: PERSON_ID,
        consentType: "Photo consent",
        consentStatus: "withdrawn",
        withdrawalDate: "",
        notes: "",
      }).success,
    ).toBe(false);
    expect(
      recordConsentSchema.safeParse({
        personId: PERSON_ID,
        consentType: "Photo consent",
        consentStatus: "granted",
        withdrawalDate: "2026-01-01",
        notes: "",
      }).success,
    ).toBe(false);
    expect(
      recordConsentSchema.safeParse({
        personId: PERSON_ID,
        consentType: "Photo consent",
        consentStatus: "granted",
        withdrawalDate: "",
        notes: "",
      }).success,
    ).toBe(true);
  });

  it("validates category assignment input", () => {
    expect(
      assignCategorySchema.safeParse({
        personId: PERSON_ID,
        categoryId: CATEGORY_ID,
        effectiveDate: "",
        notes: "",
      }).success,
    ).toBe(true);
    expect(
      assignCategorySchema.safeParse({
        personId: "bad",
        categoryId: CATEGORY_ID,
      }).success,
    ).toBe(false);
  });
});

describe("common date validation", () => {
  it("accepts real calendar dates only", () => {
    expect(isValidDateOnly("2026-02-28")).toBe(true);
    expect(isValidDateOnly("2026-02-29")).toBe(false);
    expect(isValidDateOnly("2024-02-29")).toBe(true);
    expect(isValidDateOnly("2026-13-01")).toBe(false);
    expect(isValidDateOnly("01/01/2026")).toBe(false);
  });

  it("returns today's Lagos date in ISO format", () => {
    expect(todayDateOnly()).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });
});

describe("administration helpers", () => {
  it("converts Lagos local datetimes to UTC and back", () => {
    expect(isValidLagosLocalDateTime("2026-12-30T10:30")).toBe(true);
    expect(isValidLagosLocalDateTime("2026-12-30T10:30:00")).toBe(false);
    expect(isValidLagosLocalDateTime("2026-02-30T10:30")).toBe(false);
    expect(isValidLagosLocalDateTime("2026-12-30T24:00")).toBe(false);

    const iso = lagosLocalToIso("2026-12-30T10:30");
    expect(iso).toBe("2026-12-30T09:30:00.000Z");
    expect(isoToLagosLocalInput(iso)).toBe("2026-12-30T10:30");
    expect(lagosLocalToIso("invalid")).toBeNull();
  });

  it("flags overdue correspondence only while awaiting a response", () => {
    expect(isCorrespondenceOverdue("open", "2026-12-01", "2026-12-30")).toBe(true);
    expect(isCorrespondenceOverdue("in_progress", "2026-12-01", "2026-12-30")).toBe(
      true,
    );
    expect(isCorrespondenceOverdue("responded", "2026-12-01", "2026-12-30")).toBe(
      false,
    );
    expect(isCorrespondenceOverdue("closed", "2026-12-01", "2026-12-30")).toBe(false);
    expect(isCorrespondenceOverdue("open", "2027-01-05", "2026-12-30")).toBe(false);
    expect(isCorrespondenceOverdue("open", null, "2026-12-30")).toBe(false);
  });

  it("resolves option labels with a fallback", () => {
    expect(optionLabel(MEETING_STATUS_OPTIONS, "held")).toBe("Held");
    expect(optionLabel(CORRESPONDENCE_STATUS_OPTIONS, "unknown")).toBe("unknown");
  });

  it("validates meeting date/time and title", () => {
    const valid = createMeetingSchema.safeParse({
      meetingTitle: "Finance review",
      meetingDate: "2026-12-30T10:00",
      venue: "",
      agenda: "",
      minutes: "",
      meetingStatus: "scheduled",
    });
    expect(valid.success).toBe(true);

    expect(
      createMeetingSchema.safeParse({
        meetingTitle: "A",
        meetingDate: "2026-12-30T10:00",
        meetingStatus: "scheduled",
      }).success,
    ).toBe(false);
    expect(
      createMeetingSchema.safeParse({
        meetingTitle: "Finance review",
        meetingDate: "30/12/2026 10:00",
        meetingStatus: "scheduled",
      }).success,
    ).toBe(false);
    expect(
      updateMeetingSchema.safeParse({
        meetingId: PERSON_ID,
        meetingTitle: "Finance review",
        meetingDate: "2026-12-30T10:00",
        meetingStatus: "done",
      }).success,
    ).toBe(false);
  });

  it("rejects a response deadline before the received date", () => {
    const base = {
      subject: "Synod invitation",
      correspondenceType: "incoming",
      sender: "",
      recipient: "",
      receivedDate: "2026-12-10",
      responseDeadline: "2026-12-01",
      status: "open",
      notes: "",
    };
    const invalid = createCorrespondenceSchema.safeParse(base);
    expect(invalid.success).toBe(false);
    if (!invalid.success) {
      expect(invalid.error.issues[0]?.path).toEqual(["responseDeadline"]);
    }

    expect(
      createCorrespondenceSchema.safeParse({
        ...base,
        responseDeadline: "2026-12-20",
      }).success,
    ).toBe(true);
    expect(
      createCorrespondenceSchema.safeParse({ ...base, responseDeadline: "" }).success,
    ).toBe(true);
    expect(
      createCorrespondenceSchema.safeParse({
        ...base,
        correspondenceType: "sideways",
      }).success,
    ).toBe(false);
  });
});
