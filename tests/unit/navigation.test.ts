import { describe, expect, it } from "vitest";

import {
  NAV_GROUPS,
  filterNavForPermissions,
  findNavItem,
} from "@/lib/navigation";

function itemTitles(permissions: string[]) {
  return filterNavForPermissions(permissions).flatMap((group) =>
    group.items.map((item) => item.title),
  );
}

describe("navigation model", () => {
  it("always shows the dashboard, even with no permissions", () => {
    const groups = filterNavForPermissions([]);
    expect(groups).toHaveLength(1);
    expect(groups[0]?.label).toBe("Overview");
    expect(groups[0]?.items.map((item) => item.href)).toEqual(["/dashboard"]);
  });

  it("only exposes items permitted for the signed-in user", () => {
    const titles = itemTitles(["people.view", "users.view"]);
    expect(titles).toEqual(["Dashboard", "People", "User Management"]);
  });

  it("hides every gated item when the user holds unrelated permissions", () => {
    const titles = itemTitles(["notifications.view"]);
    expect(titles).toEqual(["Dashboard", "Notifications"]);
  });

  it("gives a cell leader only the restricted ministry workspaces", () => {
    const titles = itemTitles([
      "cells.view",
      "cells.manage",
      "cells.record_attendance",
      "people.reference_view",
      "users.reference_view",
      "evangelism.view",
      "evangelism.manage",
      "evangelism.assign_followup",
      "baptism.view",
      "baptism.manage",
      "foundation_school.view",
      "foundation_school.manage_students",
      "foundation_school.manage_classes",
      "foundation_school.record_attendance",
    ]);
    expect(titles).toEqual([
      "Dashboard",
      "Cell Ministry",
      "Evangelism",
      "Baptism",
      "Discipleship Schools",
    ]);
    expect(titles).not.toContain("People");
    expect(titles).not.toContain("Administration");
    expect(titles).not.toContain("Attendance");
    expect(titles).not.toContain("User Management");
    expect(titles).not.toContain("Settings");
    expect(titles).not.toContain("Audit Logs");
  });

  it("replaces the People navigation item with Cell Ministry for cell users", () => {
    const titles = itemTitles(["people.view", "cells.view"]);
    expect(titles).toEqual(["Dashboard", "Cell Ministry"]);
    expect(titles).not.toContain("People");

    const peopleOnly = itemTitles(["people.view"]);
    expect(peopleOnly).toEqual(["Dashboard", "People"]);
    expect(peopleOnly).not.toContain("Cell Ministry");
  });

  it("does not unlock admin navigation with reference-only permissions", () => {
    const titles = itemTitles([
      "people.reference_view",
      "users.reference_view",
    ]);
    expect(titles).toEqual(["Dashboard"]);
  });

  it("limits Cell Ministry Managers to Dashboard and Cell Ministry only", () => {
    expect(
      itemTitles([
        "cells.view",
        "cells.manage",
        "cells.view_all",
        "cells.manage_all",
        "people.reference_view",
        "users.reference_view",
      ]),
    ).toEqual(["Dashboard", "Cell Ministry"]);
  });

  it("gives the Discipleship and Foundation School Manager only ministry workspaces", () => {
    expect(
      itemTitles([
        "cells.view",
        "cells.view_all",
        "cells.manage_progress",
        "people.reference_view",
        "users.reference_view",
        "evangelism.view",
        "evangelism.manage",
        "baptism.view",
        "baptism.manage",
        "baptism.verify",
        "baptism.complete",
        "foundation_school.view",
        "foundation_school.manage_students",
        "foundation_school.manage_classes",
        "foundation_school.record_attendance",
        "foundation_school.verify_completion",
      ]),
    ).toEqual([
      "Dashboard",
      "Cell Ministry",
      "Evangelism",
      "Baptism",
      "Discipleship Schools",
    ]);
  });

  it("shows Cell Ministry to Super Administrators holding cells.view", () => {
    expect(itemTitles(["cells.view_all", "cells.manage_all"])).toEqual([
      "Dashboard",
    ]);
    expect(
      itemTitles(["cells.view", "cells.view_all", "cells.manage_all"]),
    ).toEqual(["Dashboard", "Cell Ministry"]);
  });

  it("keeps the approved module route map intact", () => {
    const hrefs = NAV_GROUPS.flatMap((group) =>
      group.items.map((item) => item.href),
    );
    expect(hrefs).toEqual([
      "/dashboard",
      "/administration",
      "/people",
      "/cell-ministry",
      "/attendance",
      "/evangelism",
      "/baptism",
      "/foundation-school",
      "/programmes",
      "/tasks",
      "/reports",
      "/ai-assistant",
      "/documents",
      "/notifications",
      "/users",
      "/settings",
      "/audit-logs",
    ]);
    expect(new Set(hrefs).size).toBe(hrefs.length);
  });

  it("gates every non-dashboard item behind a permission key", () => {
    for (const group of NAV_GROUPS) {
      for (const item of group.items) {
        if (item.href === "/dashboard") {
          expect(item.permission).toBeUndefined();
        } else {
          expect(item.permission).toMatch(/^[a-z_]+\.[a-z_]+$/);
        }
      }
    }
  });

  it("finds a navigation item by route", () => {
    expect(findNavItem("/audit-logs")?.title).toBe("Audit Logs");
    expect(findNavItem("/missing")).toBeUndefined();
  });
});
