import { z } from "zod";

import {
  dateOnlySchema,
  isValidDateOnly,
  optionalDateSchema,
  optionalEmailSchema,
  optionalPhoneSchema,
  optionalTrimmedString,
  todayDateOnly,
} from "./common";

export const MEMBERSHIP_STATUS_VALUES = [
  "visitor",
  "returning_visitor",
  "interested_person",
  "confirmed_member",
  "inactive_member",
  "transferred_out",
] as const;

export const membershipStatusSchema = z.enum(MEMBERSHIP_STATUS_VALUES);
export type MembershipStatus = z.infer<typeof membershipStatusSchema>;

const optionalNameSchema = optionalTrimmedString(80, "Name is too long.");

const dateOfBirthSchema = z
  .string()
  .trim()
  .refine(
    (value) => value === "" || isValidDateOnly(value),
    "Enter a valid date of birth.",
  )
  .refine(
    (value) =>
      value === "" || (value >= "1900-01-01" && value <= todayDateOnly()),
    "Enter a valid date of birth.",
  )
  .optional();

const personFields = {
  firstName: z
    .string()
    .trim()
    .min(1, "Enter the first name.")
    .max(80, "First name is too long."),
  middleName: optionalNameSchema,
  lastName: z
    .string()
    .trim()
    .min(1, "Enter the last name.")
    .max(80, "Last name is too long."),
  preferredName: optionalNameSchema,
  phone: optionalPhoneSchema,
  email: optionalEmailSchema,
  dateOfBirth: dateOfBirthSchema,
  address: optionalTrimmedString(300, "Address is too long."),
  emergencyContact: optionalTrimmedString(200, "Emergency contact is too long."),
  notes: optionalTrimmedString(2000, "Notes are too long."),
};

export const createPersonSchema = z.object({
  ...personFields,
  categoryId: z
    .union([z.literal(""), z.string().uuid("Select a valid category.")])
    .optional(),
  confirmDuplicate: z.boolean().optional(),
});

export const updatePersonSchema = z.object({
  personId: z.string().uuid("Invalid person reference."),
  ...personFields,
  recordStatus: z.enum(["active", "archived"]),
});

export const duplicateLookupSchema = z.object({
  firstName: optionalNameSchema,
  lastName: optionalNameSchema,
  phone: optionalPhoneSchema,
  email: optionalEmailSchema,
});

export const categoryNameSchema = z
  .string()
  .trim()
  .min(2, "Enter a category name of at least 2 characters.")
  .max(80, "Category name is too long.");

export const createCategorySchema = z.object({
  categoryName: categoryNameSchema,
  description: optionalTrimmedString(300, "Description is too long."),
});

export const updateCategorySchema = createCategorySchema.extend({
  categoryId: z.string().uuid("Invalid category reference."),
});

export const deleteCategorySchema = z.object({
  categoryId: z.string().uuid("Invalid category reference."),
});

export const assignCategorySchema = z.object({
  personId: z.string().uuid("Invalid person reference."),
  categoryId: z.string().uuid("Select a category."),
  effectiveDate: optionalDateSchema,
  notes: optionalTrimmedString(500, "Notes are too long."),
});

export const removeCategoryAssignmentSchema = z.object({
  personId: z.string().uuid("Invalid person reference."),
  assignmentId: z.string().uuid("Invalid category assignment."),
});

export const updateMembershipStatusSchema = z
  .object({
    personId: z.string().uuid("Invalid person reference."),
    membershipStatus: membershipStatusSchema,
    confirmationDate: optionalDateSchema,
    confirmationAuthority: optionalTrimmedString(
      200,
      "Confirmation authority is too long.",
    ),
    notes: optionalTrimmedString(1000, "Notes are too long."),
  })
  .superRefine((data, ctx) => {
    if (data.membershipStatus === "confirmed_member") {
      if (!data.confirmationDate) {
        ctx.addIssue({
          code: "custom",
          path: ["confirmationDate"],
          message: "Enter the confirmation date.",
        });
      } else if (data.confirmationDate > todayDateOnly()) {
        ctx.addIssue({
          code: "custom",
          path: ["confirmationDate"],
          message: "Confirmation date cannot be in the future.",
        });
      }
      if (!data.confirmationAuthority) {
        ctx.addIssue({
          code: "custom",
          path: ["confirmationAuthority"],
          message: "Enter the confirming person or authority.",
        });
      }
    } else {
      if (data.confirmationDate) {
        ctx.addIssue({
          code: "custom",
          path: ["confirmationDate"],
          message: "Confirmation details apply only to confirmed members.",
        });
      }
      if (data.confirmationAuthority) {
        ctx.addIssue({
          code: "custom",
          path: ["confirmationAuthority"],
          message: "Confirmation details apply only to confirmed members.",
        });
      }
    }
  });

export const consentStatusSchema = z.enum(["granted", "declined", "withdrawn"]);

export const recordConsentSchema = z
  .object({
    personId: z.string().uuid("Invalid person reference."),
    consentType: z
      .string()
      .trim()
      .min(2, "Describe the purpose of the consent.")
      .max(120, "Consent type is too long."),
    consentStatus: consentStatusSchema,
    withdrawalDate: optionalDateSchema,
    notes: optionalTrimmedString(1000, "Notes are too long."),
  })
  .superRefine((data, ctx) => {
    if (data.consentStatus === "withdrawn") {
      if (!data.withdrawalDate) {
        ctx.addIssue({
          code: "custom",
          path: ["withdrawalDate"],
          message: "Enter the withdrawal date.",
        });
      } else if (data.withdrawalDate > todayDateOnly()) {
        ctx.addIssue({
          code: "custom",
          path: ["withdrawalDate"],
          message: "Withdrawal date cannot be in the future.",
        });
      }
    } else if (data.withdrawalDate) {
      ctx.addIssue({
        code: "custom",
        path: ["withdrawalDate"],
        message: "A withdrawal date applies only to withdrawn consent.",
      });
    }
  });

export const withdrawConsentSchema = z.object({
  personId: z.string().uuid("Invalid person reference."),
  consentId: z.string().uuid("Invalid consent record."),
  withdrawalDate: dateOnlySchema.refine(
    (value) => value <= todayDateOnly(),
    "Withdrawal date cannot be in the future.",
  ),
});

export type CreatePersonInput = z.infer<typeof createPersonSchema>;
export type UpdatePersonInput = z.infer<typeof updatePersonSchema>;
export type CreateCategoryInput = z.infer<typeof createCategorySchema>;
export type UpdateCategoryInput = z.infer<typeof updateCategorySchema>;
export type AssignCategoryInput = z.infer<typeof assignCategorySchema>;
export type UpdateMembershipStatusInput = z.infer<
  typeof updateMembershipStatusSchema
>;
export type RecordConsentInput = z.infer<typeof recordConsentSchema>;
export type WithdrawConsentInput = z.infer<typeof withdrawConsentSchema>;
