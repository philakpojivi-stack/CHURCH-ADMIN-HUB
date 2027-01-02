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

const optionalPhone = z
  .string()
  .trim()
  .max(30, "Phone number is too long.")
  .regex(/^[0-9+()\-\s]*$/, "Phone number contains invalid characters.")
  .refine(
    (v) => v === "" || v.replace(/\D/g, "").length >= 7,
    "Enter a valid phone number.",
  )
  .optional()
  .default("");

const optionalEmail = z
  .string()
  .trim()
  .toLowerCase()
  .max(254, "Email address is too long.")
  .refine(
    (v) => v === "" || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v),
    "Enter a valid email address.",
  )
  .optional()
  .default("");

export const evangelismActivitySchema = z.object({
  id: z.string().uuid().optional(),
  activityName: z.string().trim().min(2, "Enter an activity name.").max(180),
  activityDate: z
    .string()
    .trim()
    .regex(isoDateRegex, "Enter a valid activity date."),
  activityType: z.enum([
    "outreach",
    "cell_evangelism",
    "crusade",
    "street_evangelism",
    "personal",
    "follow_up_visit",
    "other",
  ]),
  location: optionalText(180),
  coordinatorId: optionalUuid,
  objectives: optionalText(2000),
  activityStatus: z
    .enum(["planned", "in_progress", "completed", "cancelled"])
    .default("planned"),
  notes: optionalText(2000),
});

export const evangelismContactSchema = z.object({
  id: z.string().uuid().optional(),
  fullName: z
    .string()
    .trim()
    .min(2, "Enter the person's full name.")
    .max(120, "Name is too long."),
  phone: optionalPhone,
  email: optionalEmail,
  activityId: optionalUuid,
  contactDate: z
    .string()
    .trim()
    .regex(isoDateRegex, "Enter a valid contact date."),
  contactMethod: z.enum([
    "in_person",
    "phone",
    "whatsapp",
    "referral",
    "service_visit",
    "other",
  ]),
  response: optionalText(1000),
  interestLevel: z.enum([
    "high",
    "interested",
    "undecided",
    "not_interested",
    "already_connected",
  ]),
  status: z.enum([
    "new_contact",
    "follow_up_required",
    "follow_up_in_progress",
    "connected",
    "referred",
    "closed",
  ]),
  notes: optionalText(2000),
});

export const pushEvangelismContactSchema = z.object({
  contactId: z.string().uuid("Invalid contact reference."),
  cellId: z.string().uuid("Select a cell."),
});

export const followUpAssignmentSchema = z.object({
  id: z.string().uuid().optional(),
  personId: z.string().uuid("Select a church member."),
  assignedTo: z.string().uuid("Select an assignee."),
  assignmentDate: z
    .string()
    .trim()
    .regex(isoDateRegex, "Enter a valid assignment date."),
  dueDate: optionalDate,
  status: z
    .enum(["assigned", "in_progress", "completed", "reassigned", "cancelled"])
    .default("assigned"),
  completionDate: optionalDate,
  notes: optionalText(2000),
});

export const followUpRecordSchema = z.object({
  personId: z.string().uuid("Select a church member."),
  assignmentId: optionalUuid,
  followUpDate: z
    .string()
    .trim()
    .regex(isoDateRegex, "Enter a valid follow-up date."),
  followUpMethod: z.enum([
    "phone_call",
    "in_person",
    "home_visit",
    "whatsapp",
    "sms",
    "church_service",
    "other",
  ]),
  outcome: z.string().trim().min(2, "Enter the follow-up outcome.").max(2000),
  nextAction: optionalText(1000),
  nextActionDate: optionalDate,
  markAssignmentCompleted: z.boolean().optional().default(false),
});
