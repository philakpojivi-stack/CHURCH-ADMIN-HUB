import { z } from "zod";

import {
  dateOnlySchema,
  isValidDateOnly,
  optionalEmailSchema,
  optionalPhoneSchema,
  optionalTrimmedString,
  todayDateOnly,
} from "./common";
import {
  CELL_MEMBER_CATEGORY_VALUES,
  CELL_MEMBER_SEX_VALUES,
  CELL_SERVICE_TYPE_VALUES,
} from "@/lib/cells-types";

const countSchema = z
  .number("Enter a whole number.")
  .int("Enter a whole number.")
  .min(0, "Count cannot be negative.")
  .max(1_000_000, "Count is too large.");

const cellNameSchema = z
  .string()
  .trim()
  .min(2, "Enter a cell name of at least 2 characters.")
  .max(120, "Cell name is too long.");

const birthdaySchema = z
  .string()
  .trim()
  .refine(
    (value) => value === "" || isValidDateOnly(value),
    "Enter a valid birthday.",
  )
  .refine(
    (value) => value === "" || value >= "1900-01-01",
    "Birthday must be on or after 1 January 1900.",
  )
  .refine(
    (value) => value === "" || value <= todayDateOnly(),
    "Birthday cannot be in the future.",
  )
  .optional();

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
  phone: optionalPhoneSchema,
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

export const addCellMemberSchema = z.object({
  cellId: z.string().uuid("Invalid cell reference."),
  ...cellMemberDetailsShape,
});

export const updateCellMemberSchema = z.object({
  cellId: z.string().uuid("Invalid cell reference."),
  memberId: z.string().uuid("Invalid cell member reference."),
  ...cellMemberDetailsShape,
});

export const removeCellMemberSchema = z.object({
  cellId: z.string().uuid("Invalid cell reference."),
  memberId: z.string().uuid("Invalid cell member reference."),
});

export const saveCellAttendanceSchema = z
  .object({
    cellId: z.string().uuid("Invalid cell reference."),
    serviceType: z.enum(CELL_SERVICE_TYPE_VALUES),
    serviceDate: dateOnlySchema,
    maleCount: countSchema,
    femaleCount: countSchema,
    teensCount: countSchema,
    childrenCount: countSchema,
    firstTimersCount: countSchema,
    notes: optionalTrimmedString(500, "Notes are too long."),
  })
  .superRefine((data, ctx) => {
    const total =
      data.maleCount + data.femaleCount + data.teensCount + data.childrenCount;
    if (data.firstTimersCount > total) {
      ctx.addIssue({
        code: "custom",
        path: ["firstTimersCount"],
        message: "First timers cannot exceed the total attendance.",
      });
    }
  });

export const deleteCellAttendanceSchema = z.object({
  cellId: z.string().uuid("Invalid cell reference."),
  attendanceId: z.string().uuid("Invalid attendance record reference."),
});

export type CreateCellInput = z.infer<typeof createCellSchema>;
export type UpdateCellInput = z.infer<typeof updateCellSchema>;
export type AddCellMemberInput = z.infer<typeof addCellMemberSchema>;
export type UpdateCellMemberInput = z.infer<typeof updateCellMemberSchema>;
export type RemoveCellMemberInput = z.infer<typeof removeCellMemberSchema>;
export type SaveCellAttendanceInput = z.infer<typeof saveCellAttendanceSchema>;
export type DeleteCellAttendanceInput = z.infer<typeof deleteCellAttendanceSchema>;
