import { describe, expect, it } from "vitest";

import {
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
});
