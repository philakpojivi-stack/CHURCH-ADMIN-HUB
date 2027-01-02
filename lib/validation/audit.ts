import { z } from "zod";

import { isValidDateOnly } from "./common";

export const AUDIT_ACTIONS = ["insert", "update", "delete", "login", "logout"] as const;

export const AUDIT_MODULES = [
  "access",
  "administration",
  "ai",
  "attendance",
  "auth",
  "baptism",
  "cells",
  "documents",
  "evangelism",
  "foundation_school",
  "membership",
  "people",
  "programmes",
  "reports",
  "settings",
  "tasks",
  "users",
] as const;

export type AuditAction = (typeof AUDIT_ACTIONS)[number];

const optionalDate = z
  .string()
  .trim()
  .optional()
  .transform((value) => (value ? value : undefined))
  .refine(
    (value) => value === undefined || isValidDateOnly(value),
    "Enter a valid date.",
  );

export const auditFilterSchema = z.object({
  module: z
    .string()
    .trim()
    .max(60)
    .optional()
    .transform((value) => (value ? value : undefined)),
  action: z
    .string()
    .trim()
    .optional()
    .transform((value) => (value ? value : undefined))
    .refine(
      (value) =>
        value === undefined || (AUDIT_ACTIONS as readonly string[]).includes(value),
      "Select a valid action.",
    ),
  actor: z
    .string()
    .trim()
    .max(100, "Search term is too long.")
    .optional()
    .transform((value) => (value ? value : undefined)),
  from: optionalDate,
  to: optionalDate,
});

export type AuditFilters = {
  module?: string;
  action?: string;
  actor?: string;
  from?: string;
  to?: string;
};
