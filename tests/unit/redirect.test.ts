import { describe, expect, it } from "vitest";

import { sanitizeNextPath } from "@/lib/auth/redirect";

describe("sanitizeNextPath", () => {
  it("falls back to the dashboard for empty values", () => {
    expect(sanitizeNextPath(null)).toBe("/dashboard");
    expect(sanitizeNextPath(undefined)).toBe("/dashboard");
    expect(sanitizeNextPath("")).toBe("/dashboard");
  });

  it("accepts internal absolute paths", () => {
    expect(sanitizeNextPath("/people")).toBe("/people");
    expect(sanitizeNextPath("/audit-logs?page=2")).toBe("/audit-logs?page=2");
  });

  it("rejects protocol-relative and external URLs", () => {
    expect(sanitizeNextPath("//evil.example")).toBe("/dashboard");
    expect(sanitizeNextPath("https://evil.example")).toBe("/dashboard");
    expect(sanitizeNextPath("javascript:alert(1)")).toBe("/dashboard");
    expect(sanitizeNextPath("/\\evil.example")).toBe("/dashboard");
  });

  it("loops auth pages back to the dashboard", () => {
    expect(sanitizeNextPath("/login")).toBe("/dashboard");
    expect(sanitizeNextPath("/auth/callback")).toBe("/dashboard");
    expect(sanitizeNextPath("/login?next=/users")).toBe("/dashboard");
  });
});
