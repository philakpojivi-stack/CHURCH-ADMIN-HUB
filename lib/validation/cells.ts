import { z } from "zod";

import { dateOnlySchema, optionalEmailSchema, optionalPhoneSchema, optionalTrimmedString } from "./common";
import { CELL_SERVICE_TYPE_VALUES } from "@/lib/cells-types";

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
  fullName: z
    .string()
    .trim()
    .min(2, "Enter the member's full name.")
    .max(120, "Name is too long."),
  phone: optionalPhoneSchema,
  email: optionalEmailSchema,
  notes: optionalTrimmedString(500, "Notes are too long."),
});

export const updateCellMemberSchema = z.object({
  cellId: z.string().uuid("Invalid cell reference."),
  memberId: z.string().uuid("Invalid cell member reference."),
  fullName: z
    .string()
    .trim()
    .min(2, "Enter the member's full name.")
    .max(120, "Name is too long."),
  phone: optionalPhoneSchema,
  email: optionalEmailSchema,
  notes: optionalTrimmedString(500, "Notes are too long."),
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
