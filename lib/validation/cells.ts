import { z } from "zod";

import {
  dateOnlySchema,
  isValidDateOnly,
  optionalEmailSchema,
  optionalTrimmedString,
  requiredPhoneSchema,
  todayDateOnly,
} from "./common";
import {
  CELL_BAPTISM_STATUS_VALUES,
  CELL_MEMBER_ATTENDANCE_STATUS_VALUES,
  CELL_MEMBER_CATEGORY_VALUES,
  CELL_MEMBER_SEX_VALUES,
  CELL_SERVICE_TYPE_VALUES,
  CELL_WORKFLOW_STATUS_VALUES,
} from "@/lib/cells-types";

const cellNameSchema = z
  .string()
  .trim()
  .min(2, "Enter a cell name of at least 2 characters.")
  .max(120, "Cell name is too long.");

const birthdaySchema = z
  .string()
  .trim()
  .min(1, "Birthday is required.")
  .refine(isValidDateOnly, "Enter a valid birthday.")
  .refine(
    (value) => value >= "1900-01-01",
    "Birthday must be on or after 1 January 1900.",
  )
  .refine(
    (value) => value <= todayDateOnly(),
    "Birthday cannot be in the future.",
  );

const memberSexSchema = z
  .enum(CELL_MEMBER_SEX_VALUES)
  .optional()
  .or(z.literal(""));

const memberCategorySchema = z
  .enum(CELL_MEMBER_CATEGORY_VALUES)
  .optional()
  .or(z.literal(""));

const occupationSchema = optionalTrimmedString(120, "Occupation is too long.");

const cellMemberDetailsShape = {
  fullName: z
    .string()
    .trim()
    .min(2, "Enter the member's full name.")
    .max(120, "Name is too long."),
  phone: requiredPhoneSchema,
  email: optionalEmailSchema,
  birthday: birthdaySchema,
  sex: memberSexSchema,
  category: memberCategorySchema,
  occupation: occupationSchema,
  notes: optionalTrimmedString(500, "Notes are too long."),
};

export const createCellSchema = z.object({
  name: cellNameSchema,
  description: optionalTrimmedString(500, "Description is too long."),
});

export const updateCellSchema = z.object({
  cellId: z.string().uuid("Invalid cell reference."),
  name: cellNameSchema,
  description: optionalTrimmedString(500, "Description is too long."),
});

export const deleteCellSchema = z.object({
  cellId: z.string().uuid("Invalid cell reference."),
});

export const addCellMemberSchema = z.object({
  cellId: z.string().uuid("Invalid cell reference."),
  ...cellMemberDetailsShape,
});

export const updateCellMemberSchema = z.object({
  cellId: z.string().uuid("Invalid cell reference."),
  memberId: z.string().uuid("Invalid cell member reference."),
  ...cellMemberDetailsShape,
  newMembersSchoolCompleted: z.boolean().optional(),
  foundationSchoolCompleted: z.boolean().optional(),
  discipleshipSchoolCompleted: z.boolean().optional(),
});

export const removeCellMemberSchema = z.object({
  cellId: z.string().uuid("Invalid cell reference."),
  memberId: z.string().uuid("Invalid cell member reference."),
});

export const reviewCellMemberSchema = z.object({
  cellId: z.string().uuid("Invalid cell reference."),
  memberId: z.string().uuid("Invalid cell member reference."),
});

export const saveCellMemberProgressSchema = z.object({
  cellId: z.string().uuid("Invalid cell reference."),
  memberId: z.string().uuid("Invalid cell member reference."),
  newMembersSchoolStatus: z.enum(CELL_WORKFLOW_STATUS_VALUES),
  foundationSchoolStatus: z.enum(CELL_WORKFLOW_STATUS_VALUES),
  discipleshipClassStatus: z.enum(CELL_WORKFLOW_STATUS_VALUES),
  baptismStatus: z.enum(CELL_BAPTISM_STATUS_VALUES),
});

export const saveCellMemberAttendanceSchema = z
  .object({
    cellId: z.string().uuid("Invalid cell reference."),
    serviceType: z.enum(CELL_SERVICE_TYPE_VALUES),
    serviceDate: dateOnlySchema,
    entries: z
      .array(
        z.object({
          memberId: z.string().uuid("Invalid member reference."),
          status: z.enum(CELL_MEMBER_ATTENDANCE_STATUS_VALUES),
        }),
      )
      .min(1, "Add at least one member before tracking attendance.")
      .max(2000, "Too many members in one attendance entry."),
  })
  .superRefine((data, ctx) => {
    const seen = new Set<string>();
    data.entries.forEach((entry, index) => {
      if (seen.has(entry.memberId)) {
        ctx.addIssue({
          code: "custom",
          path: ["entries", index, "memberId"],
          message: "Each member can only be marked once.",
        });
      }
      seen.add(entry.memberId);
    });
  });

export const deleteCellAttendanceSummarySchema = z.object({
  cellId: z.string().uuid("Invalid cell reference."),
  serviceType: z.enum(CELL_SERVICE_TYPE_VALUES),
  serviceDate: dateOnlySchema,
});

export type CreateCellInput = z.infer<typeof createCellSchema>;
export type UpdateCellInput = z.infer<typeof updateCellSchema>;
export type DeleteCellInput = z.infer<typeof deleteCellSchema>;
export type AddCellMemberInput = z.infer<typeof addCellMemberSchema>;
export type UpdateCellMemberInput = z.infer<typeof updateCellMemberSchema>;
export type RemoveCellMemberInput = z.infer<typeof removeCellMemberSchema>;
export type ReviewCellMemberInput = z.infer<typeof reviewCellMemberSchema>;
export type SaveCellMemberProgressInput = z.infer<
  typeof saveCellMemberProgressSchema
>;
export type SaveCellMemberAttendanceInput = z.infer<
  typeof saveCellMemberAttendanceSchema
>;
export type DeleteCellAttendanceSummaryInput = z.infer<
  typeof deleteCellAttendanceSummarySchema
>;
