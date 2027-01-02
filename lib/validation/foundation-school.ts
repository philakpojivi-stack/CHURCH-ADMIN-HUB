import { z } from "zod";

import { DISCIPLESHIP_SCHOOL_TYPES } from "@/lib/foundation-school-types";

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

export const fsClassSchema = z
  .object({
    id: z.string().uuid().optional(),
    schoolType: z.enum(DISCIPLESHIP_SCHOOL_TYPES),
    className: z.string().trim().min(2, "Enter a class name.").max(180),
    classLevel: z.string().trim().min(1, "Enter a class level.").max(80),
    description: optionalText(1000),
    facilitatorId: optionalUuid,
    startDate: z
      .string()
      .trim()
      .regex(isoDateRegex, "Enter a valid start date."),
    endDate: optionalDate,
    status: z.enum(["planned", "in_progress", "completed", "cancelled"]),
  })
  .refine((d) => !d.endDate || d.endDate >= d.startDate, {
    message: "End date must be on or after start date.",
    path: ["endDate"],
  });

export const fsStudentSchema = z.object({
  id: z.string().uuid().optional(),
  personId: z.string().uuid("Select a person."),
  classId: z.string().uuid("Select a class cohort."),
  enrolmentDate: z
    .string()
    .trim()
    .regex(isoDateRegex, "Enter a valid enrolment date."),
  studentStatus: z
    .enum(["enrolled", "active", "deferred", "withdrawn", "completed"])
    .default("enrolled"),
  completionStatus: z
    .enum(["not_started", "in_progress", "completed", "incomplete"])
    .default("in_progress"),
  notes: optionalText(2000),
});

export const fsNewStudentEnrolmentSchema = z.object({
  firstName: z.string().trim().min(1, "Enter a first name.").max(80),
  lastName: z.string().trim().min(1, "Enter a last name.").max(80),
  phone: optionalText(40),
  email: z
    .string()
    .trim()
    .max(180)
    .refine(
      (v) => v === "" || z.string().email().safeParse(v).success,
      "Enter a valid email address.",
    )
    .optional()
    .default(""),
  classId: z.string().uuid("Select a class cohort."),
  enrolmentDate: z
    .string()
    .trim()
    .regex(isoDateRegex, "Enter a valid enrolment date."),
  notes: optionalText(2000),
});

export const fsConfirmStudentEnrolmentSchema = z.object({
  id: z.string().uuid("Invalid student enrolment."),
});

export const fsLessonSchema = z.object({
  id: z.string().uuid().optional(),
  classId: z.string().uuid("Select a class."),
  lessonTitle: z.string().trim().min(2, "Enter a lesson title.").max(180),
  lessonDate: z
    .string()
    .trim()
    .regex(isoDateRegex, "Enter a valid lesson date."),
  facilitatorId: optionalUuid,
  lessonStatus: z.enum(["scheduled", "completed", "cancelled"]).default("scheduled"),
  notes: optionalText(2000),
});

export const fsAttendanceSchema = z.object({
  studentId: z.string().uuid("Select a student."),
  lessonId: z.string().uuid("Select a lesson."),
  attendanceStatus: z.enum(["present", "absent", "excused"]),
  notes: optionalText(1000),
});

export const fsAssessmentSchema = z.object({
  studentId: z.string().uuid("Select a student."),
  classId: z.string().uuid("Select a class."),
  assessmentName: z.string().trim().min(2, "Enter assessment name.").max(180),
  assessmentDate: z
    .string()
    .trim()
    .regex(isoDateRegex, "Enter a valid assessment date."),
  score: optionalText(50),
  remarks: optionalText(1000),
});

export const fsCompletionSchema = z.object({
  studentId: z.string().uuid("Select a student."),
  completionDate: z
    .string()
    .trim()
    .regex(isoDateRegex, "Enter a valid completion date."),
  completionStatus: z.enum(["completed", "incomplete"]).default("completed"),
  remarks: optionalText(1000),
});

export const fsVerifyCompletionSchema = z.object({
  id: z.string().uuid("Invalid completion record."),
  verificationStatus: z.enum(["pending", "verified"]),
});

export const fsGraduateSchema = z.object({
  studentId: z.string().uuid("Select a student."),
  graduationDate: z
    .string()
    .trim()
    .regex(isoDateRegex, "Enter a valid graduation date."),
  graduationStatus: z.enum(["graduated", "deferred", "revoked"]).default("graduated"),
  certificateReference: optionalText(120),
});
