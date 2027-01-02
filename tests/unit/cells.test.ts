import { describe, expect, it } from "vitest";

import {
  cellMemberCategoryLabel,
  cellMemberSexLabel,
  cellServiceTypeLabel,
} from "@/lib/cells-types";
import {
  addCellMemberSchema,
  createCellSchema,
  deleteCellAttendanceSummarySchema,
  deleteCellSchema,
  reviewCellMemberSchema,
  saveCellMemberAttendanceSchema,
  saveCellMemberProgressSchema,
  updateCellMemberSchema,
  updateCellSchema,
} from "@/lib/validation/cells";

const cellId = "11111111-1111-4111-8111-111111111111";

describe("cell validation", () => {
  it("requires a meaningful cell name and trims input", () => {
    expect(createCellSchema.safeParse({ name: "  Grace Cell  " }).success).toBe(true);
    const parsed = createCellSchema.parse({ name: "  Grace Cell  " });
    expect(parsed.name).toBe("Grace Cell");
    expect(createCellSchema.safeParse({ name: "A" }).success).toBe(false);
    expect(createCellSchema.safeParse({ name: "   " }).success).toBe(false);

    const updated = updateCellSchema.parse({
      cellId,
      name: "  Grace Fellowship Cell  ",
      description: "  New description  ",
    });
    expect(updated.name).toBe("Grace Fellowship Cell");
    expect(updated.description).toBe("New description");
    expect(
      updateCellSchema.safeParse({ cellId, name: "A" }).success,
    ).toBe(false);
    expect(deleteCellSchema.safeParse({ cellId }).success).toBe(true);
    expect(deleteCellSchema.safeParse({ cellId: "not-a-uuid" }).success).toBe(false);
  });

  it("requires phone and birthday for cell members", () => {
    const base = {
      cellId,
      fullName: "John Adeyemi",
      phone: "0801 234 5678",
      birthday: "1990-05-14",
    };
    expect(
      addCellMemberSchema.safeParse({
        ...base,
        email: "John@Example.com",
      }).success,
    ).toBe(true);
    expect(addCellMemberSchema.safeParse({ ...base, phone: "abc" }).success).toBe(false);
    expect(
      addCellMemberSchema.safeParse({ ...base, email: "not-an-email" }).success,
    ).toBe(false);
    expect(addCellMemberSchema.safeParse({ ...base, fullName: "" }).success).toBe(false);
    expect(addCellMemberSchema.safeParse({ ...base, phone: "" }).success).toBe(false);
    expect(addCellMemberSchema.safeParse({ ...base, phone: "   " }).success).toBe(false);
    expect(addCellMemberSchema.safeParse({ ...base, birthday: "" }).success).toBe(false);
    const withoutPhone = { cellId, fullName: "John Adeyemi", birthday: "1990-05-14" };
    const withoutBirthday = { cellId, fullName: "John Adeyemi", phone: "0801 234 5678" };
    expect(addCellMemberSchema.safeParse(withoutPhone).success).toBe(false);
    expect(addCellMemberSchema.safeParse(withoutBirthday).success).toBe(false);
  });

  it("validates birthday, sex, category and occupation for cell members", () => {
    const base = {
      cellId,
      fullName: "John Adeyemi",
      phone: "0801 234 5678",
      birthday: "1990-05-14",
    };

    const parsed = addCellMemberSchema.parse({
      ...base,
      sex: "male",
      category: "youth",
      occupation: "  Teacher  ",
    });
    expect(parsed.birthday).toBe("1990-05-14");
    expect(parsed.sex).toBe("male");
    expect(parsed.category).toBe("youth");
    expect(parsed.occupation).toBe("Teacher");

    for (const category of ["children", "teen", "youth", "adult"]) {
      expect(
        addCellMemberSchema.safeParse({ ...base, category }).success,
      ).toBe(true);
    }

    expect(
      addCellMemberSchema.safeParse({ ...base, sex: "", category: "" }).success,
    ).toBe(true);
    expect(
      addCellMemberSchema.safeParse({ ...base, birthday: "" }).success,
    ).toBe(false);
    expect(addCellMemberSchema.safeParse({ ...base, category: "senior" }).success).toBe(
      false,
    );
    expect(
      addCellMemberSchema.safeParse({ ...base, birthday: "14/05/1990" }).success,
    ).toBe(false);
    expect(
      addCellMemberSchema.safeParse({ ...base, birthday: "1899-12-31" }).success,
    ).toBe(false);
    expect(
      addCellMemberSchema.safeParse({ ...base, birthday: "2999-01-01" }).success,
    ).toBe(false);
    expect(addCellMemberSchema.safeParse({ ...base, sex: "other" }).success).toBe(
      false,
    );
    expect(
      addCellMemberSchema.safeParse({ ...base, occupation: "x".repeat(121) }).success,
    ).toBe(false);
  });

  it("validates cell member edits and requires matching references", () => {
    const memberId = "22222222-2222-4222-8222-222222222222";
    const parsed = updateCellMemberSchema.safeParse({
      cellId,
      memberId,
      fullName: "  Grace Okafor  ",
      phone: "0801 234 5678",
      email: "Grace@Example.com",
      birthday: "1988-03-02",
      sex: "female",
      category: "adult",
      occupation: "  Nurse  ",
      notes: "  New address  ",
    });
    expect(parsed.success).toBe(true);
    if (parsed.success) {
      expect(parsed.data.fullName).toBe("Grace Okafor");
      expect(parsed.data.notes).toBe("New address");
      expect(parsed.data.birthday).toBe("1988-03-02");
      expect(parsed.data.sex).toBe("female");
      expect(parsed.data.category).toBe("adult");
      expect(parsed.data.occupation).toBe("Nurse");
    }
    expect(
      updateCellMemberSchema.safeParse({
        cellId,
        memberId: "not-a-uuid",
        fullName: "Grace Okafor",
      }).success,
    ).toBe(false);
    expect(
      updateCellMemberSchema.safeParse({
        cellId,
        memberId,
        fullName: " ",
      }).success,
    ).toBe(false);
    expect(
      updateCellMemberSchema.safeParse({
        cellId,
        memberId,
        fullName: "Grace Okafor",
        phone: "",
        birthday: "1988-03-02",
      }).success,
    ).toBe(false);
    expect(
      updateCellMemberSchema.safeParse({
        cellId,
        memberId,
        fullName: "Grace Okafor",
        phone: "0801 234 5678",
        birthday: "",
      }).success,
    ).toBe(false);

    const withSchoolCompletion = updateCellMemberSchema.parse({
      cellId,
      memberId,
      fullName: "Grace Okafor",
      phone: "0801 234 5678",
      birthday: "1988-03-02",
      newMembersSchoolCompleted: true,
      foundationSchoolCompleted: false,
      discipleshipSchoolCompleted: true,
    });
    expect(withSchoolCompletion.newMembersSchoolCompleted).toBe(true);
    expect(withSchoolCompletion.foundationSchoolCompleted).toBe(false);
    expect(withSchoolCompletion.discipleshipSchoolCompleted).toBe(true);
    expect(
      updateCellMemberSchema.safeParse({
        cellId,
        memberId,
        fullName: "Grace Okafor",
        phone: "0801 234 5678",
        birthday: "1988-03-02",
        foundationSchoolCompleted: "yes",
      }).success,
    ).toBe(false);
  });

  it("accepts member attendance for Sunday, Wednesday and special programmes", () => {
    const memberA = "33333333-3333-4333-8333-333333333333";
    const memberB = "44444444-4444-4444-8444-444444444444";
    for (const serviceType of [
      "sunday_service",
      "wednesday_service",
      "special_programme",
    ]) {
      const result = saveCellMemberAttendanceSchema.safeParse({
        cellId,
        serviceType,
        serviceDate: "2027-01-03",
        entries: [
          { memberId: memberA, status: "present" },
          { memberId: memberB, status: "absent" },
        ],
      });
      expect(result.success).toBe(true);
    }
  });

  it("rejects invalid member attendance entries, dates and service types", () => {
    const memberA = "33333333-3333-4333-8333-333333333333";
    const valid = {
      cellId,
      serviceType: "sunday_service",
      serviceDate: "2027-01-03",
      entries: [{ memberId: memberA, status: "present" }],
    };

    expect(saveCellMemberAttendanceSchema.safeParse(valid).success).toBe(true);
    expect(
      saveCellMemberAttendanceSchema.safeParse({ ...valid, entries: [] }).success,
    ).toBe(false);
    expect(
      saveCellMemberAttendanceSchema.safeParse({
        ...valid,
        entries: [{ memberId: memberA, status: "maybe" }],
      }).success,
    ).toBe(false);
    expect(
      saveCellMemberAttendanceSchema.safeParse({
        ...valid,
        entries: [
          { memberId: memberA, status: "present" },
          { memberId: memberA, status: "absent" },
        ],
      }).success,
    ).toBe(false);
    expect(
      saveCellMemberAttendanceSchema.safeParse({ ...valid, serviceDate: "03/01/2027" })
        .success,
    ).toBe(false);
    expect(
      saveCellMemberAttendanceSchema.safeParse({ ...valid, serviceType: "other" })
        .success,
    ).toBe(false);
  });

  it("validates member ministry progress updates", () => {
    const memberId = "22222222-2222-4222-8222-222222222222";
    expect(
      saveCellMemberProgressSchema.safeParse({
        cellId,
        memberId,
        newMembersSchoolStatus: "completed",
        foundationSchoolStatus: "completed",
        discipleshipClassStatus: "in_progress",
        baptismStatus: "baptised",
      }).success,
    ).toBe(true);
    expect(
      saveCellMemberProgressSchema.safeParse({
        cellId,
        memberId,
        foundationSchoolStatus: "completed",
        discipleshipClassStatus: "in_progress",
        baptismStatus: "baptised",
      }).success,
    ).toBe(false);
    expect(
      saveCellMemberProgressSchema.safeParse({
        cellId,
        memberId,
        newMembersSchoolStatus: "completed",
        foundationSchoolStatus: "completed",
        discipleshipClassStatus: "in_progress",
        baptismStatus: "unknown",
      }).success,
    ).toBe(false);
  });

  it("validates attendance summary deletion and member review references", () => {
    expect(
      deleteCellAttendanceSummarySchema.safeParse({
        cellId,
        serviceType: "sunday_service",
        serviceDate: "2027-01-03",
      }).success,
    ).toBe(true);
    expect(
      reviewCellMemberSchema.safeParse({
        cellId,
        memberId: "not-a-uuid",
      }).success,
    ).toBe(false);
  });

  it("labels cell service types", () => {
    expect(cellServiceTypeLabel("sunday_service")).toBe("Sunday Service");
    expect(cellServiceTypeLabel("wednesday_service")).toBe("Wednesday Service");
    expect(cellServiceTypeLabel("special_programme")).toBe("Special Programme");
  });

  it("labels member sex and category and falls back when unset", () => {
    expect(cellMemberSexLabel("male")).toBe("Male");
    expect(cellMemberSexLabel("female")).toBe("Female");
    expect(cellMemberSexLabel(null)).toBe("—");
    expect(cellMemberSexLabel(undefined)).toBe("—");
    expect(cellMemberCategoryLabel("children")).toBe("Children");
    expect(cellMemberCategoryLabel("teen")).toBe("Teen");
    expect(cellMemberCategoryLabel("youth")).toBe("Youth");
    expect(cellMemberCategoryLabel("adult")).toBe("Adult");
    expect(cellMemberCategoryLabel(null)).toBe("—");
  });
});
