import { describe, expect, it } from "vitest";

import {
  canConfirmStudentEnrolment,
  canManageDiscipleshipClasses,
  canRegisterMinistryPerson,
  hasAllPermissions,
  hasAnyPermission,
  hasPermission,
  hasRole,
  isDiscipleshipSchoolManager,
} from "@/lib/auth/permissions";

const subject = { permissions: ["people.view", "people.create"] };

describe("permission helpers", () => {
  it("grants a permission the subject holds", () => {
    expect(hasPermission(subject, "people.view")).toBe(true);
    expect(hasPermission(subject, "people.create")).toBe(true);
  });

  it("denies a permission the subject does not hold", () => {
    expect(hasPermission(subject, "people.edit")).toBe(false);
    expect(hasPermission({ permissions: [] }, "people.view")).toBe(false);
  });

  it("checks any-of and all-of sets", () => {
    expect(hasAnyPermission(subject, ["users.view", "people.view"])).toBe(true);
    expect(hasAnyPermission(subject, ["users.view", "users.manage"])).toBe(false);
    expect(hasAllPermissions(subject, ["people.view", "people.create"])).toBe(true);
    expect(hasAllPermissions(subject, ["people.view", "people.edit"])).toBe(false);
  });

  it("treats empty permission sets consistently", () => {
    expect(hasAnyPermission(subject, [])).toBe(false);
    expect(hasAllPermissions(subject, [])).toBe(true);
  });

  it("scopes ministry registration to accessible cell members without people.view", () => {
    expect(
      canRegisterMinistryPerson(subject, { linkedToAccessibleCell: false }),
    ).toBe(true);

    const cellLeader = { permissions: ["cells.view", "baptism.manage"] };
    expect(
      canRegisterMinistryPerson(cellLeader, { linkedToAccessibleCell: true }),
    ).toBe(true);
    expect(
      canRegisterMinistryPerson(cellLeader, { linkedToAccessibleCell: false }),
    ).toBe(false);

    const manager = {
      permissions: [
        "cells.view",
        "cells.view_all",
        "baptism.manage",
        "foundation_school.manage_students",
      ],
    };
    expect(
      canRegisterMinistryPerson(manager, { linkedToAccessibleCell: true }),
    ).toBe(true);
    expect(
      canRegisterMinistryPerson(manager, { linkedToAccessibleCell: false }),
    ).toBe(false);
  });

  it("recognises the Discipleship and Foundation School Manager role", () => {
    const manager = {
      roles: [{ id: "role-manager", name: "Discipleship and Foundation School Manager" }],
      permissions: ["foundation_school.manage_classes"],
    };
    const supervisor = {
      roles: [{ id: "role-admin", name: "General Administration Administrator" }],
      permissions: ["foundation_school.manage_classes"],
    };
    const cellLeader = {
      roles: [{ id: "role-leader", name: "Cell Leader" }],
      permissions: ["foundation_school.view"],
    };

    expect(isDiscipleshipSchoolManager(manager)).toBe(true);
    expect(isDiscipleshipSchoolManager(supervisor)).toBe(false);
    expect(hasRole(cellLeader, "Cell Leader")).toBe(true);
  });

  it("reserves class and lesson management for the Discipleship School Manager", () => {
    expect(
      canManageDiscipleshipClasses({
        roles: [
          {
            id: "role-manager",
            name: "Discipleship and Foundation School Manager",
          },
        ],
        permissions: ["foundation_school.manage_classes"],
      }),
    ).toBe(true);

    expect(
      canManageDiscipleshipClasses({
        roles: [{ id: "role-admin", name: "General Administration Administrator" }],
        permissions: ["foundation_school.manage_classes"],
      }),
    ).toBe(false);

    expect(
      canManageDiscipleshipClasses({
        roles: [{ id: "role-leader", name: "Cell Leader" }],
        permissions: ["foundation_school.view"],
      }),
    ).toBe(false);
  });

  it("reserves student enrolment confirmation for the Discipleship School Manager", () => {
    expect(
      canConfirmStudentEnrolment({
        roles: [
          {
            id: "role-manager",
            name: "Discipleship and Foundation School Manager",
          },
        ],
        permissions: ["foundation_school.manage_students"],
      }),
    ).toBe(true);

    expect(
      canConfirmStudentEnrolment({
        roles: [
          { id: "role-admin", name: "General Administration Administrator" },
        ],
        permissions: ["foundation_school.manage_students"],
      }),
    ).toBe(false);

    expect(
      canConfirmStudentEnrolment({
        roles: [{ id: "role-leader", name: "Cell Leader" }],
        permissions: ["foundation_school.enrol_students"],
      }),
    ).toBe(false);
  });

  it("distinguishes Cell Leader enrolment from student editing", () => {
    const cellLeader = {
      roles: [{ id: "role-leader", name: "Cell Leader" }],
      permissions: [
        "foundation_school.view",
        "foundation_school.enrol_students",
      ],
    };
    expect(canManageDiscipleshipClasses(cellLeader)).toBe(false);
    expect(canConfirmStudentEnrolment(cellLeader)).toBe(false);
    expect(hasPermission(cellLeader, "foundation_school.enrol_students")).toBe(
      true,
    );
    expect(hasPermission(cellLeader, "foundation_school.manage_students")).toBe(
      false,
    );
  });
});
