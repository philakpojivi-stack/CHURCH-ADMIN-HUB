import { z } from "zod";

const isoDateRegex = /^\d{4}-\d{2}-\d{2}$/;

const optionalText = (max: number) =>
  z.string().trim().max(max, `Keep under ${max} characters.`).optional().default("");

const optionalDate = z
  .string()
  .trim()
  .refine((v) => v === "" || isoDateRegex.test(v), "Enter a valid date.")
  .optional()
  .default("");

const optionalUuid = z
  .string()
  .trim()
  .refine(
    (v) => v === "" || z.string().uuid().safeParse(v).success,
    "Select a valid item.",
  )
  .optional()
  .default("");

export const programmeSchema = z.object({
  id: z.string().uuid().optional(),
  programmeName: z.string().trim().min(2, "Enter programme name.").max(180),
  description: optionalText(2000),
  programmeType: z.enum([
    "church_service",
    "conference",
    "outreach",
    "training",
    "meeting",
    "special_programme",
    "other",
  ]),
  startDate: z.string().trim().min(10, "Enter start date."),
  endDate: optionalText(32),
  venue: optionalText(180),
  programmeStatus: z
    .enum(["planned", "in_progress", "completed", "cancelled"])
    .default("planned"),
  coordinatingOffice: optionalText(180),
  coordinatorId: optionalUuid,
  notes: optionalText(2000),
});

export const programmeAssignmentSchema = z.object({
  id: z.string().uuid().optional(),
  programmeId: z.string().uuid("Select a programme."),
  assignedUserId: z.string().uuid("Select an administrator."),
  responsibility: z.string().trim().min(2, "Enter responsibility.").max(300),
  status: z
    .enum(["assigned", "in_progress", "completed", "cancelled"])
    .default("assigned"),
});

export const taskSchema = z.object({
  id: z.string().uuid().optional(),
  title: z.string().trim().min(2, "Enter task title.").max(200),
  description: optionalText(2000),
  module: z
    .enum([
      "general",
      "administration",
      "people",
      "attendance",
      "evangelism",
      "baptism",
      "foundation_school",
      "programmes",
      "documents",
      "reports",
    ])
    .default("general"),
  assignedTo: optionalUuid,
  priority: z.enum(["low", "medium", "high", "urgent"]).default("medium"),
  dueDate: optionalDate,
  status: z
    .enum([
      "not_started",
      "in_progress",
      "awaiting_review",
      "completed",
      "cancelled",
    ])
    .default("not_started"),
});

export const taskStatusSchema = z.object({
  id: z.string().uuid("Invalid task."),
  status: z.enum([
    "not_started",
    "in_progress",
    "awaiting_review",
    "completed",
    "cancelled",
  ]),
});

export const taskCommentSchema = z.object({
  taskId: z.string().uuid("Invalid task."),
  comment: z.string().trim().min(1, "Enter a comment.").max(2000),
});
