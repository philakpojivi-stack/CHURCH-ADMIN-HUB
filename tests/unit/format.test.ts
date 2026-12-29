import { describe, expect, it } from "vitest";

import { getInitials, summarizeAuditPayload } from "@/lib/format";

describe("format helpers", () => {
  it("derives initials from names", () => {
    expect(getInitials("Philip Akpojivi")).toBe("PA");
    expect(getInitials("  grace  ")).toBe("GR");
    expect(getInitials("Mary Jane Watson")).toBe("MW");
    expect(getInitials("")).toBe("?");
  });

  it("summarises audit payloads while ignoring timestamps", () => {
    expect(summarizeAuditPayload(null)).toBe("—");
    expect(
      summarizeAuditPayload({
        full_name: "Grace Okoro",
        updated_at: "2026-01-01T00:00:00Z",
      }),
    ).toBe("full_name: Grace Okoro");
    expect(summarizeAuditPayload({ account_status: "suspended" })).toBe(
      "account_status: suspended",
    );
  });

  it("clips long values and renders nested objects", () => {
    const summary = summarizeAuditPayload({
      role_ids: ["11111111-1111-4111-8111-111111111111"],
      long: "x".repeat(80),
    });
    expect(summary).toContain("…");
    expect(summary).toContain("role_ids:");
  });
});
