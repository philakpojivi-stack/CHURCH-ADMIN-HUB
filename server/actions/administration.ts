"use server";

import { revalidatePath } from "next/cache";

import { zodToFieldErrors, type ActionResult } from "@/lib/action-result";
import { getActionUser } from "@/lib/auth/session";
import { lagosLocalToIso } from "@/lib/format";
import { createClient } from "@/lib/supabase/server";
import {
  addMeetingAttendeeSchema,
  createAdministrativeRecordSchema,
  createCorrespondenceSchema,
  createMeetingSchema,
  removeMeetingAttendeeSchema,
  updateAdministrativeRecordSchema,
  updateCorrespondenceSchema,
  updateMeetingAttendeeSchema,
  updateMeetingSchema,
} from "@/lib/validation/administration";

function clean(value: string | undefined | null): string | null {
  const trimmed = (value ?? "").trim();
  return trimmed === "" ? null : trimmed;
}

function revalidateAdministration() {
  revalidatePath("/administration");
  revalidatePath("/dashboard");
}

// ---------------------------------------------------------------------------
// Administrative records
// ---------------------------------------------------------------------------

export async function createAdministrativeRecordAction(
  input: unknown,
): Promise<ActionResult> {
  const auth = await getActionUser("administration.manage");
  if (!auth.user) return { ok: false, message: auth.error };

  const parsed = createAdministrativeRecordSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      message: "Please check the highlighted fields.",
      fieldErrors: zodToFieldErrors(parsed.error),
    };
  }

  const data = parsed.data;
  const supabase = await createClient();
  const { data: created, error } = await supabase
    .from("administrative_records")
    .insert({
      record_title: data.recordTitle,
      record_category: data.recordCategory,
      record_date: data.recordDate,
      description: clean(data.description),
    })
    .select("reference_number")
    .single();

  if (error || !created) {
    return {
      ok: false,
      message: `Could not save the record: ${error?.message ?? "unknown error"}`,
    };
  }

  revalidateAdministration();
  return {
    ok: true,
    message: `Administrative record ${created.reference_number as string} created.`,
  };
}

export async function updateAdministrativeRecordAction(
  input: unknown,
): Promise<ActionResult> {
  const auth = await getActionUser("administration.manage");
  if (!auth.user) return { ok: false, message: auth.error };

  const parsed = updateAdministrativeRecordSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      message: "Please check the highlighted fields.",
      fieldErrors: zodToFieldErrors(parsed.error),
    };
  }

  const data = parsed.data;
  const supabase = await createClient();
  const { data: updated, error } = await supabase
    .from("administrative_records")
    .update({
      record_title: data.recordTitle,
      record_category: data.recordCategory,
      record_date: data.recordDate,
      description: clean(data.description),
    })
    .eq("id", data.recordId)
    .select("id");

  if (error) {
    return { ok: false, message: `Could not update the record: ${error.message}` };
  }
  if (!updated || updated.length === 0) {
    return { ok: false, message: "That administrative record could not be found." };
  }

  revalidateAdministration();
  return { ok: true, message: "Administrative record updated." };
}

// ---------------------------------------------------------------------------
// Meetings, minutes and attendees
// ---------------------------------------------------------------------------

export async function createMeetingAction(input: unknown): Promise<ActionResult> {
  const auth = await getActionUser("administration.manage");
  if (!auth.user) return { ok: false, message: auth.error };

  const parsed = createMeetingSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      message: "Please check the highlighted fields.",
      fieldErrors: zodToFieldErrors(parsed.error),
    };
  }

  const data = parsed.data;
  const meetingIso = lagosLocalToIso(data.meetingDate);
  if (!meetingIso) {
    return {
      ok: false,
      message: "Please check the highlighted fields.",
      fieldErrors: { meetingDate: "Enter a valid meeting date and time." },
    };
  }

  const supabase = await createClient();
  const { error } = await supabase.from("meetings").insert({
    meeting_title: data.meetingTitle,
    meeting_date: meetingIso,
    venue: clean(data.venue),
    agenda: clean(data.agenda),
    minutes: clean(data.minutes),
    meeting_status: data.meetingStatus,
  });

  if (error) {
    return { ok: false, message: `Could not save the meeting: ${error.message}` };
  }

  revalidateAdministration();
  return { ok: true, message: "Meeting saved." };
}

export async function updateMeetingAction(input: unknown): Promise<ActionResult> {
  const auth = await getActionUser("administration.manage");
  if (!auth.user) return { ok: false, message: auth.error };

  const parsed = updateMeetingSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      message: "Please check the highlighted fields.",
      fieldErrors: zodToFieldErrors(parsed.error),
    };
  }

  const data = parsed.data;
  const meetingIso = lagosLocalToIso(data.meetingDate);
  if (!meetingIso) {
    return {
      ok: false,
      message: "Please check the highlighted fields.",
      fieldErrors: { meetingDate: "Enter a valid meeting date and time." },
    };
  }

  const supabase = await createClient();
  const { data: updated, error } = await supabase
    .from("meetings")
    .update({
      meeting_title: data.meetingTitle,
      meeting_date: meetingIso,
      venue: clean(data.venue),
      agenda: clean(data.agenda),
      minutes: clean(data.minutes),
      meeting_status: data.meetingStatus,
    })
    .eq("id", data.meetingId)
    .select("id");

  if (error) {
    return { ok: false, message: `Could not update the meeting: ${error.message}` };
  }
  if (!updated || updated.length === 0) {
    return { ok: false, message: "That meeting could not be found." };
  }

  revalidateAdministration();
  return { ok: true, message: "Meeting updated." };
}

export async function addMeetingAttendeeAction(
  input: unknown,
): Promise<ActionResult> {
  const auth = await getActionUser("administration.manage");
  if (!auth.user) return { ok: false, message: auth.error };

  const parsed = addMeetingAttendeeSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      message: "Please check the highlighted fields.",
      fieldErrors: zodToFieldErrors(parsed.error),
    };
  }

  const supabase = await createClient();
  const { error } = await supabase.from("meeting_attendees").insert({
    meeting_id: parsed.data.meetingId,
    person_id: parsed.data.personId,
    attendance_status: parsed.data.attendanceStatus,
  });

  if (error) {
    if (error.code === "23505") {
      return { ok: false, message: "This person is already on the attendee list." };
    }
    if (error.code === "23503") {
      return { ok: false, message: "That meeting or person could not be found." };
    }
    return { ok: false, message: `Could not add the attendee: ${error.message}` };
  }

  revalidateAdministration();
  return { ok: true, message: "Attendee added." };
}

export async function updateMeetingAttendeeAction(
  input: unknown,
): Promise<ActionResult> {
  const auth = await getActionUser("administration.manage");
  if (!auth.user) return { ok: false, message: auth.error };

  const parsed = updateMeetingAttendeeSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, message: "Select a valid attendance status." };
  }

  const supabase = await createClient();
  const { data: updated, error } = await supabase
    .from("meeting_attendees")
    .update({ attendance_status: parsed.data.attendanceStatus })
    .eq("id", parsed.data.attendeeId)
    .select("id");

  if (error) {
    return { ok: false, message: `Could not update attendance: ${error.message}` };
  }
  if (!updated || updated.length === 0) {
    return { ok: false, message: "That attendee could not be found." };
  }

  revalidateAdministration();
  return { ok: true, message: "Attendance updated." };
}

export async function removeMeetingAttendeeAction(
  input: unknown,
): Promise<ActionResult> {
  const auth = await getActionUser("administration.manage");
  if (!auth.user) return { ok: false, message: auth.error };

  const parsed = removeMeetingAttendeeSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, message: "Invalid attendee reference." };
  }

  const supabase = await createClient();
  const { data: deleted, error } = await supabase
    .from("meeting_attendees")
    .delete()
    .eq("id", parsed.data.attendeeId)
    .select("id");

  if (error) {
    return { ok: false, message: `Could not remove the attendee: ${error.message}` };
  }
  if (!deleted || deleted.length === 0) {
    return { ok: false, message: "That attendee could not be found." };
  }

  revalidateAdministration();
  return { ok: true, message: "Attendee removed from the meeting." };
}

// ---------------------------------------------------------------------------
// Correspondence
// ---------------------------------------------------------------------------

export async function createCorrespondenceAction(
  input: unknown,
): Promise<ActionResult> {
  const auth = await getActionUser("administration.manage");
  if (!auth.user) return { ok: false, message: auth.error };

  const parsed = createCorrespondenceSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      message: "Please check the highlighted fields.",
      fieldErrors: zodToFieldErrors(parsed.error),
    };
  }

  const data = parsed.data;
  const supabase = await createClient();
  const { data: created, error } = await supabase
    .from("correspondence")
    .insert({
      subject: data.subject,
      correspondence_type: data.correspondenceType,
      sender: clean(data.sender),
      recipient: clean(data.recipient),
      received_date: data.receivedDate,
      response_deadline: clean(data.responseDeadline),
      status: data.status,
      notes: clean(data.notes),
    })
    .select("reference_number")
    .single();

  if (error || !created) {
    return {
      ok: false,
      message: `Could not log the correspondence: ${error?.message ?? "unknown error"}`,
    };
  }

  revalidateAdministration();
  return {
    ok: true,
    message: `Correspondence ${created.reference_number as string} logged.`,
  };
}

export async function updateCorrespondenceAction(
  input: unknown,
): Promise<ActionResult> {
  const auth = await getActionUser("administration.manage");
  if (!auth.user) return { ok: false, message: auth.error };

  const parsed = updateCorrespondenceSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      message: "Please check the highlighted fields.",
      fieldErrors: zodToFieldErrors(parsed.error),
    };
  }

  const data = parsed.data;
  const supabase = await createClient();
  const { data: updated, error } = await supabase
    .from("correspondence")
    .update({
      subject: data.subject,
      correspondence_type: data.correspondenceType,
      sender: clean(data.sender),
      recipient: clean(data.recipient),
      received_date: data.receivedDate,
      response_deadline: clean(data.responseDeadline),
      status: data.status,
      notes: clean(data.notes),
    })
    .eq("id", data.correspondenceId)
    .select("id");

  if (error) {
    return {
      ok: false,
      message: `Could not update the correspondence: ${error.message}`,
    };
  }
  if (!updated || updated.length === 0) {
    return { ok: false, message: "That correspondence record could not be found." };
  }

  revalidateAdministration();
  return { ok: true, message: "Correspondence updated." };
}
