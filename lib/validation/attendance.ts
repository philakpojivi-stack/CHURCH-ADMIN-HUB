import { z } from "zod";

import {
  dateOnlySchema,
  optionalDateSchema,
  optionalEmailSchema,
  optionalPhoneSchema,
  optionalTrimmedString,
} from "./common";

export const SERVICE_SESSION_STATUS_VALUES = [
  "draft",
  "submitted",
  "complete",
  "cancelled",
] as const;
export const ATTENDANCE_STATUS_VALUES = ["present", "absent", "excused"] as const;
export const ATTENDANCE_ENTRY_METHOD_VALUES = ["manual", "batch", "import"] as const;
export const ATTENDANCE_GOAL_METRIC_VALUES = [
  "total",
  "male",
  "female",
  "teens",
  "children",
  "first_timers",
] as const;
export const SESSION_WORKFLOW_ACTION_VALUES = [
  "submit",
  "verify",
  "return",
  "reopen",
  "cancel",
] as const;

const TIME_PATTERN = /^([01]\d|2[0-3]):[0-5]\d$/;

const optionalTimeSchema = z
  .string()
  .trim()
  .refine(
    (value) => value === "" || TIME_PATTERN.test(value),
    "Enter a valid time (HH:MM).",
  )
  .optional();

const sessionFields = {
  serviceTypeId: z.string().uuid("Select a service type."),
  serviceDate: dateOnlySchema,
  serviceTitle: z
    .string()
    .trim()
    .min(2, "Enter a session title of at least 2 characters.")
    .max(200, "Session title is too long."),
  startTime: optionalTimeSchema,
  endTime: optionalTimeSchema,
  venue: optionalTrimmedString(200, "Venue is too long."),
  notes: optionalTrimmedString(2000, "Notes are too long."),
};

function refineSessionTimes(
  data: { startTime?: string; endTime?: string },
  ctx: z.RefinementCtx,
) {
  if (data.startTime && data.endTime && data.endTime <= data.startTime) {
    ctx.addIssue({
      code: "custom",
      path: ["endTime"],
      message: "End time must be after the start time.",
    });
  }
}

export const createServiceSessionSchema = z
  .object(sessionFields)
  .superRefine(refineSessionTimes);

export const updateServiceSessionSchema = z
  .object({
    sessionId: z.string().uuid("Invalid service session reference."),
    ...sessionFields,
  })
  .superRefine(refineSessionTimes);

export const sessionWorkflowSchema = z.object({
  sessionId: z.string().uuid("Invalid service session reference."),
  action: z.enum(SESSION_WORKFLOW_ACTION_VALUES),
});

export const addAttendanceRecordSchema = z.object({
  sessionId: z.string().uuid("Invalid service session reference."),
  personId: z.string().uuid("Select a person."),
  attendanceStatus: z.enum(ATTENDANCE_STATUS_VALUES),
  notes: optionalTrimmedString(1000, "Notes are too long."),
});

export const updateAttendanceRecordSchema = z.object({
  recordId: z.string().uuid("Invalid attendance record."),
  attendanceStatus: z.enum(ATTENDANCE_STATUS_VALUES),
});

export const removeAttendanceRecordSchema = z.object({
  recordId: z.string().uuid("Invalid attendance record."),
});

export const recordAttendanceBatchSchema = z.object({
  sessionId: z.string().uuid("Invalid service session reference."),
  personIds: z
    .array(z.string().uuid("Invalid person reference."))
    .min(1, "Select at least one person.")
    .max(500, "Select at most 500 people at once."),
  attendanceStatus: z.enum(ATTENDANCE_STATUS_VALUES),
  entryMethod: z.enum(["batch", "import"]),
  batchName: z
    .string()
    .trim()
    .min(2, "Enter a batch name of at least 2 characters.")
    .max(160, "Batch name is too long."),
});

export const addVisitorAttendanceSchema = z.object({
  sessionId: z.string().uuid("Invalid service session reference."),
  firstName: z
    .string()
    .trim()
    .min(1, "Enter the first name.")
    .max(80, "First name is too long."),
  lastName: z
    .string()
    .trim()
    .min(1, "Enter the last name.")
    .max(80, "Last name is too long."),
  phone: optionalPhoneSchema,
  email: optionalEmailSchema,
  confirmDuplicate: z.boolean().optional(),
});

export const attendanceSessionIdSchema = z.object({
  sessionId: z.string().uuid("Invalid service session reference."),
});

const headcountValueSchema = z
  .number("Enter a whole number.")
  .int("Enter a whole number.")
  .min(0, "Count cannot be negative.")
  .max(1_000_000, "Count is too large.");

export const attendanceHeadcountSchema = z
  .object({
    sessionId: z.string().uuid("Invalid service session reference."),
    maleCount: headcountValueSchema,
    femaleCount: headcountValueSchema,
    teensCount: headcountValueSchema,
    childrenCount: headcountValueSchema,
    firstTimersCount: headcountValueSchema.nullable().optional(),
  })
  .superRefine((data, ctx) => {
    const total =
      data.maleCount + data.femaleCount + data.teensCount + data.childrenCount;
    if (
      data.firstTimersCount !== null &&
      data.firstTimersCount !== undefined &&
      data.firstTimersCount > total
    ) {
      ctx.addIssue({
        code: "custom",
        path: ["firstTimersCount"],
        message: "First timers cannot exceed the total headcount.",
      });
    }
  });

export const saveAttendanceGoalSchema = z.object({
  serviceTypeId: z
    .union([z.literal(""), z.string().uuid("Select a valid service type.")])
    .optional(),
  metric: z.enum(ATTENDANCE_GOAL_METRIC_VALUES),
  targetValue: z
    .number("Enter a whole number.")
    .int("Enter a whole number.")
    .min(1, "Target must be at least 1.")
    .max(100_000_000, "Target is too large."),
  notes: optionalTrimmedString(500, "Notes are too long."),
});

export const attendanceGoalIdSchema = z.object({
  goalId: z.string().uuid("Invalid attendance goal."),
});

export const attendanceReportFiltersSchema = z
  .object({
    dateFrom: optionalDateSchema,
    dateTo: optionalDateSchema,
    serviceTypeId: z
      .union([z.literal(""), z.string().uuid("Select a valid service type.")])
      .optional(),
  })
  .superRefine((data, ctx) => {
    if (data.dateFrom && data.dateTo && data.dateFrom > data.dateTo) {
      ctx.addIssue({
        code: "custom",
        path: ["dateTo"],
        message: "The start date must be on or before the end date.",
      });
    }
  });

export type AttendanceHeadcountInput = z.infer<typeof attendanceHeadcountSchema>;
export type SaveAttendanceGoalInput = z.infer<typeof saveAttendanceGoalSchema>;
export type CreateServiceSessionInput = z.infer<typeof createServiceSessionSchema>;
export type UpdateServiceSessionInput = z.infer<typeof updateServiceSessionSchema>;
export type AddAttendanceRecordInput = z.infer<typeof addAttendanceRecordSchema>;
export type RecordAttendanceBatchInput = z.infer<typeof recordAttendanceBatchSchema>;
export type AddVisitorAttendanceInput = z.infer<typeof addVisitorAttendanceSchema>;
export type AttendanceReportFiltersInput = z.infer<typeof attendanceReportFiltersSchema>;
