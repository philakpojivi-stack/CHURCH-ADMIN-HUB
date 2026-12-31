import { describe, expect, it } from "vitest";

import {
  groupPermissionsByModule,
  permissionModuleLabel,
  PERMISSION_MODULE_ORDER,
} from "@/lib/access";
import {
  AUDIT_EXPORT_LIMIT,
  AUDIT_PAGE_SIZE,
  auditActionLabel,
  auditModuleLabel,
  buildAuditCsv,
  buildAuditHref,
  lagosDayEnd,
  lagosDayStart,
  parseAuditPage,
  parseAuditSearchParams,
} from "@/lib/audit";
import { rolePermissionUpdateSchema } from "@/lib/validation/users";

describe("audit log filters", () => {
  it("parses valid filters and ignores blank values", () => {
    const parsed = parseAuditSearchParams({
      module: "people",
      action: "update",
      actor: "  grace ",
      from: "2026-12-01",
      to: "2026-12-31",
      page: "3",
    });
    expect(parsed.errors).toEqual([]);
    expect(parsed.page).toBe(3);
    expect(parsed.filters).toEqual({
      module: "people",
      action: "update",
      actor: "grace",
      from: "2026-12-01",
      to: "2026-12-31",
    });

    const blank = parseAuditSearchParams({
      module: "",
      action: "",
      actor: "   ",
      from: "",
      to: "",
    });
    expect(blank.errors).toEqual([]);
    expect(blank.filters).toEqual({
      module: undefined,
      action: undefined,
      actor: undefined,
      from: undefined,
      to: undefined,
    });
    expect(blank.page).toBe(1);
  });

  it("rejects invalid dates, actions and pages", () => {
    const parsed = parseAuditSearchParams({
      action: "drop_table",
      from: "2026-02-30",
      to: "not-a-date",
      page: "-5",
    });
    expect(parsed.errors.length).toBeGreaterThan(0);
    expect(parsed.filters).toEqual({});
    expect(parsed.page).toBe(1);
    expect(parseAuditPage("9999999")).toBe(100000);
    expect(parseAuditPage("2")).toBe(2);
    expect(parseAuditPage(undefined)).toBe(1);
  });

  it("builds page hrefs with only the active parameters", () => {
    expect(buildAuditHref({}, 1)).toBe("/audit-logs");
    expect(
      buildAuditHref({ module: "auth", action: "login", actor: "Philip" }, 2),
    ).toBe("/audit-logs?module=auth&action=login&actor=Philip&page=2");
  });

  it("uses Lagos day boundaries for date-only filters", () => {
    expect(lagosDayStart("2026-12-31")).toBe("2026-12-30T23:00:00.000Z");
    expect(lagosDayEnd("2026-12-31")).toBe("2026-12-31T22:59:59.999Z");
  });

  it("formats module and action labels", () => {
    expect(auditModuleLabel("foundation_school")).toBe("Foundation School");
    expect(auditModuleLabel("custom_module")).toBe("Custom Module");
    expect(auditActionLabel("insert")).toBe("Insert");
    expect(auditActionLabel("login")).toBe("Login");
    expect(auditActionLabel("")).toBe("—");
  });

  it("exports CSV with escaped cells and JSON payloads", () => {
    const csv = buildAuditCsv([
      {
        created_at: "2026-12-31T10:00:00.000Z",
        action: "update",
        module: "people",
        record_type: "persons",
        record_id: "abc",
        actorName: 'Grace "G" Okoro, Jr',
        actorEmail: "g@example.com",
        previous_values: { a: 1 },
        new_values: { a: 2, b: "x,y" },
      },
    ]);
    const lines = csv.split("\r\n");
    expect(lines).toHaveLength(2);
    expect(lines[0]).toBe(
      "When (Africa/Lagos),Actor,Actor email,Action,Module,Record type,Record ID,Previous values,New values",
    );
    expect(lines[1]?.startsWith("2026-12-31 11:00:00,")).toBe(true);
    expect(lines[1]).toContain('"Grace ""G"" Okoro, Jr"');
    expect(lines[1]).toContain('"{""a"":1}"');
    expect(lines[1]).toContain('"{""a"":2,""b"":""x,y""}"');
    expect(AUDIT_PAGE_SIZE).toBe(50);
    expect(AUDIT_EXPORT_LIMIT).toBe(5000);
  });

  it("neutralises spreadsheet formulas in exported cells", () => {
    const csv = buildAuditCsv([
      {
        created_at: "not-a-date",
        action: "insert",
        module: "people",
        record_type: "=HYPERLINK(\"http://evil\")",
        record_id: "+1234",
        actorName: "@SUM(A1)",
        actorEmail: null,
        previous_values: null,
        new_values: null,
      },
    ]);
    const cells = csv.split("\r\n")[1];
    expect(cells).toContain("'=HYPERLINK");
    expect(cells).toContain("'+1234");
    expect(cells).toContain("'@SUM(A1)");
    expect(cells?.startsWith("not-a-date,")).toBe(true);
  });
});

describe("permission matrix helpers", () => {
  const permissions = [
    { id: "1", key: "tasks.view", module: "tasks", description: null },
    { id: "2", key: "people.view", module: "people", description: null },
    { id: "3", key: "people.edit", module: "people", description: null },
    { id: "4", key: "system.configure", module: "system", description: null },
    { id: "5", key: "custom.view", module: "custom_module", description: null },
  ];

  it("groups permissions by module in matrix order", () => {
    const groups = groupPermissionsByModule(permissions);
    expect(groups.map((group) => group.module)).toEqual([
      "system",
      "people",
      "tasks",
      "custom_module",
    ]);
    const people = groups.find((group) => group.module === "people")!;
    expect(people.permissions.map((permission) => permission.key)).toEqual([
      "people.edit",
      "people.view",
    ]);
    expect(groups[0].label).toBe("System configuration");
    expect(groups[3].label).toBe("Custom Module");
    expect(PERMISSION_MODULE_ORDER[0]).toBe("system");
    expect(permissionModuleLabel("audit_logs")).toBe("Audit logs");
  });

  it("validates role permission updates", () => {
    const roleId = "11111111-1111-4111-8111-111111111111";
    const permissionId = "22222222-2222-4222-8222-222222222222";
    expect(
      rolePermissionUpdateSchema.safeParse({
        roleId,
        permissionIds: [],
      }).success,
    ).toBe(true);
    expect(
      rolePermissionUpdateSchema.safeParse({
        roleId,
        permissionIds: [permissionId],
      }).success,
    ).toBe(true);
    expect(
      rolePermissionUpdateSchema.safeParse({
        roleId: "bad",
        permissionIds: ["bad"],
      }).success,
    ).toBe(false);
  });
});
