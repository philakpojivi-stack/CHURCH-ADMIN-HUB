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

  it("keeps the approved module route map intact", () => {
    const hrefs = NAV_GROUPS.flatMap((group) =>
      group.items.map((item) => item.href),
    );
    expect(hrefs).toEqual([
      "/dashboard",
      "/administration",
      "/people",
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
