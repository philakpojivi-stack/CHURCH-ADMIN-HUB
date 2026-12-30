import { z } from "zod";

const isoDateRegex = /^\d{4}-\d{2}-\d{2}$/;

const optionalText = (max: number) =>
  z.string().trim().max(max, `Keep under ${max} characters.`).optional().default("");

const optionalUuid = z
  .string()
  .trim()
  .refine(
    (v) => v === "" || z.string().uuid().safeParse(v).success,
    "Select a valid item.",
  )
  .optional()
  .default("");

export const baptismCandidateSchema = z.object({
  id: z.string().uuid().optional(),
  personId: z.string().uuid("Select a person."),
  applicationDate: z
    .string()
    .trim()
    .regex(isoDateRegex, "Enter a valid application date."),
  readinessStatus: z.enum([
    "pending_review",
    "requirements_in_progress",
    "administratively_ready",
    "deferred",
  ]),
  administrativeStatus: z.enum([
    "registered",
    "scheduled",
    "baptised",
    "withdrawn",
  ]),
  notes: optionalText(2000),
});

export const baptismSessionSchema = z.object({
  id: z.string().uuid().optional(),
  sessionTitle: z.string().trim().min(2, "Enter a session title.").max(180),
  baptismDate: z
    .string()
    .trim()
    .regex(isoDateRegex, "Enter a valid baptism date."),
  venue: optionalText(180),
  coordinatorId: optionalUuid,
  sessionStatus: z.enum(["scheduled", "in_progress", "completed", "cancelled"]),
  notes: optionalText(2000),
});

export const baptismRegistrationSchema = z.object({
  id: z.string().uuid().optional(),
  candidateId: z.string().uuid("Select a candidate."),
  baptismSessionId: z.string().uuid("Select a baptism session."),
  registrationStatus: z
    .enum(["registered", "attended", "absent", "cancelled"])
    .default("registered"),
  notes: optionalText(1000),
});

export const confirmBaptismRegistrationSchema = z.object({
  id: z.string().uuid("Invalid registration."),
  confirmationStatus: z.enum(["pending", "confirmed", "declined"]),
});

export const baptismRecordSchema = z.object({
  candidateId: z.string().uuid("Select a candidate."),
  baptismDate: z
    .string()
    .trim()
    .regex(isoDateRegex, "Enter a valid baptism date."),
  sessionId: optionalUuid,
  completionStatus: z.enum(["completed", "voided"]).default("completed"),
  notes: optionalText(2000),
});

export const verifyBaptismRecordSchema = z.object({
  id: z.string().uuid("Invalid baptism record."),
  verificationStatus: z.enum(["pending", "verified"]),
});
