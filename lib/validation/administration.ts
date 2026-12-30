import { z } from "zod";

import { isValidLagosLocalDateTime } from "@/lib/format";

import {
  dateOnlySchema,
  optionalDateSchema,
  optionalTrimmedString,
} from "./common";

export const MEETING_STATUS_VALUES = ["scheduled", "held", "cancelled"] as const;
export const MEETING_ATTENDANCE_VALUES = [
  "invited",
  "present",
  "absent",
  "excused",
] as const;
export const CORRESPONDENCE_TYPE_VALUES = ["incoming", "outgoing"] as const;
export const CORRESPONDENCE_STATUS_VALUES = [
  "open",
  "in_progress",
  "responded",
  "closed",
] as const;

export const createAdministrativeRecordSchema = z.object({
  recordTitle: z
    .string()
    .trim()
    .min(2, "Enter a record title of at least 2 characters.")
    .max(200, "Record title is too long."),
  recordCategory: z
    .string()
    .trim()
    .min(2, "Enter a record category.")
    .max(80, "Record category is too long."),
  recordDate: dateOnlySchema,
  description: optionalTrimmedString(4000, "Description is too long."),
});

export const updateAdministrativeRecordSchema =
  createAdministrativeRecordSchema.extend({
    recordId: z.string().uuid("Invalid record reference."),
  });

const meetingFields = {
  meetingTitle: z
    .string()
    .trim()
    .min(2, "Enter a meeting title of at least 2 characters.")
    .max(200, "Meeting title is too long."),
  meetingDate: z
    .string()
    .trim()
    .refine(
      isValidLagosLocalDateTime,
      "Enter a valid meeting date and time.",
    ),
  venue: optionalTrimmedString(200, "Venue is too long."),
  agenda: optionalTrimmedString(4000, "Agenda is too long."),
  minutes: optionalTrimmedString(20000, "Minutes are too long."),
  meetingStatus: z.enum(MEETING_STATUS_VALUES),
};

export const createMeetingSchema = z.object(meetingFields);

export const updateMeetingSchema = z.object({
  meetingId: z.string().uuid("Invalid meeting reference."),
  ...meetingFields,
});

export const addMeetingAttendeeSchema = z.object({
  meetingId: z.string().uuid("Invalid meeting reference."),
  personId: z.string().uuid("Select a person."),
  attendanceStatus: z.enum(MEETING_ATTENDANCE_VALUES),
});

export const updateMeetingAttendeeSchema = z.object({
  attendeeId: z.string().uuid("Invalid attendee reference."),
  attendanceStatus: z.enum(MEETING_ATTENDANCE_VALUES),
});

export const removeMeetingAttendeeSchema = z.object({
  attendeeId: z.string().uuid("Invalid attendee reference."),
});

const correspondenceFields = {
  subject: z
    .string()
    .trim()
    .min(2, "Enter a subject of at least 2 characters.")
    .max(200, "Subject is too long."),
  correspondenceType: z.enum(CORRESPONDENCE_TYPE_VALUES),
  sender: optionalTrimmedString(200, "Sender is too long."),
  recipient: optionalTrimmedString(200, "Recipient is too long."),
  receivedDate: dateOnlySchema,
  responseDeadline: optionalDateSchema,
  status: z.enum(CORRESPONDENCE_STATUS_VALUES),
  notes: optionalTrimmedString(2000, "Notes are too long."),
};

function refineCorrespondenceDeadline(
  data: { receivedDate: string; responseDeadline?: string },
  ctx: z.RefinementCtx,
) {
  if (data.responseDeadline && data.responseDeadline < data.receivedDate) {
    ctx.addIssue({
      code: "custom",
      path: ["responseDeadline"],
      message: "Response deadline cannot be before the received date.",
    });
  }
}

export const createCorrespondenceSchema = z
  .object(correspondenceFields)
  .superRefine(refineCorrespondenceDeadline);

export const updateCorrespondenceSchema = z
  .object({
    correspondenceId: z.string().uuid("Invalid correspondence reference."),
    ...correspondenceFields,
  })
  .superRefine(refineCorrespondenceDeadline);

export type CreateAdministrativeRecordInput = z.infer<
  typeof createAdministrativeRecordSchema
>;
export type UpdateAdministrativeRecordInput = z.infer<
  typeof updateAdministrativeRecordSchema
>;
export type CreateMeetingInput = z.infer<typeof createMeetingSchema>;
export type UpdateMeetingInput = z.infer<typeof updateMeetingSchema>;
export type AddMeetingAttendeeInput = z.infer<
  typeof addMeetingAttendeeSchema
>;
export type UpdateMeetingAttendeeInput = z.infer<
  typeof updateMeetingAttendeeSchema
>;
export type CreateCorrespondenceInput = z.infer<
  typeof createCorrespondenceSchema
>;
export type UpdateCorrespondenceInput = z.infer<
  typeof updateCorrespondenceSchema
>;
