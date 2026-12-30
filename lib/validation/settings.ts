import { z } from "zod";

import {
  optionalEmailSchema,
  optionalPhoneSchema,
  optionalTrimmedString,
} from "./common";

const TIME_PATTERN = /^([01]\d|2[0-3]):[0-5]\d$/;
const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

const optionalText = (max: number, message?: string) =>
  z.string().trim().max(max, message ?? "This value is too long.").optional().default("");

const optionalTime = z
  .string()
  .trim()
  .refine(
    (value) => value === "" || TIME_PATTERN.test(value),
    "Enter a valid time (HH:MM).",
  )
  .optional()
  .default("");

const optionalUuid = z
  .string()
  .trim()
  .refine(
    (value) => value === "" || UUID_PATTERN.test(value),
    "Select a valid option.",
  )
  .optional()
  .default("");

const optionalWebsite = z
  .string()
  .trim()
  .max(200, "Website address is too long.")
  .refine(
    (value) =>
      value === "" || /^https?:\/\/[^\s.]+\.[^\s]{2,}$/i.test(value),
    "Enter a full website URL starting with http:// or https://.",
  )
  .optional()
  .default("");

export const churchInformationSchema = z.object({
  churchName: z
    .string()
    .trim()
    .min(2, "Enter the church name.")
    .max(140, "Church name is too long."),
  addressLine1: optionalText(160, "Address line is too long."),
  addressLine2: optionalText(160, "Address line is too long."),
  city: optionalText(80, "City is too long."),
  state: optionalText(80, "State or region is too long."),
  country: optionalText(80, "Country is too long."),
  phone: optionalPhoneSchema.default(""),
  email: optionalEmailSchema.default(""),
  website: optionalWebsite,
});

export type ChurchInformationInput = z.infer<typeof churchInformationSchema>;

export const attendanceSettingsSchema = z
  .object({
    defaultServiceTypeId: optionalUuid,
    defaultStartTime: optionalTime,
    defaultEndTime: optionalTime,
    defaultVenue: optionalText(200, "Venue is too long."),
  })
  .superRefine((data, ctx) => {
    if (
      data.defaultStartTime &&
      data.defaultEndTime &&
      data.defaultEndTime <= data.defaultStartTime
    ) {
      ctx.addIssue({
        code: "custom",
        path: ["defaultEndTime"],
        message: "End time must be after the start time.",
      });
    }
  });

export type AttendanceSettingsInput = z.infer<typeof attendanceSettingsSchema>;

export const foundationSchoolSettingsSchema = z.object({
  defaultClassLevel: z
    .string()
    .trim()
    .min(1, "Enter a default class level.")
    .max(80, "Class level is too long."),
  defaultStudentStatus: z.enum(["enrolled", "active"]).default("enrolled"),
});

export type FoundationSchoolSettingsInput = z.infer<
  typeof foundationSchoolSettingsSchema
>;

export const notificationSettingsSchema = z.object({
  taskAssignmentEnabled: z.boolean(),
});

export const aiSettingsSchema = z.object({
  synthesisEnabled: z.boolean(),
  recommendationsEnabled: z.boolean(),
});

export const serviceTypeSchema = z.object({
  id: z
    .string()
    .trim()
    .refine(
      (value) => value === "" || UUID_PATTERN.test(value),
      "Invalid service type reference.",
    )
    .optional()
    .default(""),
  name: z
    .string()
    .trim()
    .min(2, "Enter a service type name of at least 2 characters.")
    .max(80, "Service type name is too long."),
  description: optionalTrimmedString(300, "Description is too long."),
  isActive: z.boolean().default(true),
});

export type ServiceTypeInput = z.infer<typeof serviceTypeSchema>;

export const serviceTypeIdSchema = z.object({
  id: z
    .string()
    .trim()
    .refine((value) => UUID_PATTERN.test(value), "Invalid service type reference."),
});
