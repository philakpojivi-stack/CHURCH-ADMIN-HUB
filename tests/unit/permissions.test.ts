import { describe, expect, it } from "vitest";

import {
  canRegisterMinistryPerson,
  hasAllPermissions,
  hasAnyPermission,
  hasPermission,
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
});
