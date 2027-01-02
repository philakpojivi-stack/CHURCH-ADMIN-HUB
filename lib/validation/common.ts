import { z } from "zod";

const DATE_ONLY_PATTERN = /^\d{4}-\d{2}-\d{2}$/;
const CHURCH_TIME_ZONE = "Africa/Lagos";

export function isValidDateOnly(value: string): boolean {
  if (!DATE_ONLY_PATTERN.test(value)) return false;
  const [year, month, day] = value.split("-").map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  return (
    date.getUTCFullYear() === year &&
    date.getUTCMonth() === month - 1 &&
    date.getUTCDate() === day
  );
}

/** Today's date in the church time zone (Africa/Lagos) as YYYY-MM-DD. */
export function todayDateOnly(): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: CHURCH_TIME_ZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
}

export const dateOnlySchema = z
  .string()
  .trim()
  .refine(isValidDateOnly, "Enter a valid date.");

export const optionalDateSchema = z
  .string()
  .trim()
  .refine((value) => value === "" || isValidDateOnly(value), "Enter a valid date.")
  .optional();

export const optionalPhoneSchema = z
  .string()
  .trim()
  .max(30, "Phone number is too long.")
  .regex(/^[0-9+()\-\s]*$/, "Phone number contains invalid characters.")
  .optional();

export const requiredPhoneSchema = z
  .string()
  .trim()
  .min(1, "Phone number is required.")
  .max(30, "Phone number is too long.")
  .regex(/^[0-9+()\-\s]+$/, "Phone number contains invalid characters.");

export const optionalEmailSchema = z
  .string()
  .trim()
  .toLowerCase()
  .max(254, "Email address is too long.")
  .refine(
    (value) => value === "" || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value),
    "Enter a valid email address.",
  )
  .optional();

/** Normalises optional form strings: trims and returns "" for blanks. */
export function optionalTrimmedString(max: number, message?: string) {
  return z.string().trim().max(max, message ?? "This value is too long.").optional();
}
