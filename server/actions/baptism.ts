"use server";

import { revalidatePath } from "next/cache";

import { zodToFieldErrors, type ActionResult } from "@/lib/action-result";
import { getActionUser } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import {
  MINISTRY_REGISTRATION_SCOPE_ERROR,
  canRegisterMinistryPerson,
} from "@/server/ministry-registration";
import {
  baptismCandidateSchema,
  baptismRecordSchema,
  baptismRegistrationSchema,
  baptismSessionSchema,
  confirmBaptismRegistrationSchema,
  verifyBaptismRecordSchema,
} from "@/lib/validation/baptism";

function clean(value: string | undefined | null): string | null {
  const trimmed = (value ?? "").trim();
  return trimmed === "" ? null : trimmed;
}

function revalidateBaptism(personId?: string) {
  revalidatePath("/baptism");
  revalidatePath("/dashboard");
  if (personId) revalidatePath(`/people/${personId}`);
}

export async function saveBaptismCandidateAction(
  input: unknown,
): Promise<ActionResult<{ id: string }>> {
  const auth = await getActionUser("baptism.manage");
  if (!auth.user) return { ok: false, message: auth.error };

  const parsed = baptismCandidateSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      message: "Please check the highlighted fields.",
      fieldErrors: zodToFieldErrors(parsed.error),
    };
  }

  const data = parsed.data;
  const supabase = await createClient();
  if (
    !(await canRegisterMinistryPerson(supabase, auth.user, data.personId))
  ) {
    return { ok: false, message: MINISTRY_REGISTRATION_SCOPE_ERROR };
  }
  const payload = {
    person_id: data.personId,
    application_date: data.applicationDate,
    readiness_status: data.readinessStatus,
    administrative_status: data.administrativeStatus,
    notes: clean(data.notes),
  };

  if (data.id) {
    const { error } = await supabase
      .from("baptism_candidates")
      .update(payload)
      .eq("id", data.id);
    if (error) {
      return { ok: false, message: error.message || "Could not update candidate." };
    }
    revalidateBaptism(data.personId);
    return { ok: true, message: "Candidate updated.", data: { id: data.id } };
  }

  const { data: created, error } = await supabase
    .from("baptism_candidates")
    .insert(payload)
    .select("id")
    .single();

  if (error || !created) {
    const msg = /duplicate key|unique/i.test(error?.message ?? "")
      ? "This person is already registered as a baptism candidate."
      : error?.message || "Could not register candidate.";
    return { ok: false, message: msg };
  }

  revalidateBaptism(data.personId);
  return { ok: true, message: "Baptism candidate registered.", data: { id: created.id } };
}

export async function saveBaptismSessionAction(
  input: unknown,
): Promise<ActionResult<{ id: string }>> {
  const auth = await getActionUser("baptism.manage");
  if (!auth.user) return { ok: false, message: auth.error };

  const parsed = baptismSessionSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      message: "Please check the highlighted fields.",
      fieldErrors: zodToFieldErrors(parsed.error),
    };
  }

  const data = parsed.data;
  const supabase = await createClient();
  const payload = {
    session_title: data.sessionTitle,
    baptism_date: data.baptismDate,
    venue: clean(data.venue),
    coordinator_id: clean(data.coordinatorId),
    session_status: data.sessionStatus,
    notes: clean(data.notes),
  };

  if (data.id) {
    const { error } = await supabase
      .from("baptism_sessions")
      .update(payload)
      .eq("id", data.id);
    if (error) {
      return { ok: false, message: error.message || "Could not update session." };
    }
    revalidateBaptism();
    return { ok: true, message: "Baptism session updated.", data: { id: data.id } };
  }

  const { data: created, error } = await supabase
    .from("baptism_sessions")
    .insert(payload)
    .select("id")
    .single();

  if (error || !created) {
    return { ok: false, message: error?.message || "Could not create session." };
  }

  revalidateBaptism();
  return { ok: true, message: "Baptism session scheduled.", data: { id: created.id } };
}

export async function saveBaptismRegistrationAction(
  input: unknown,
): Promise<ActionResult<{ id: string }>> {
  const auth = await getActionUser("baptism.manage");
  if (!auth.user) return { ok: false, message: auth.error };

  const parsed = baptismRegistrationSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      message: "Please check the highlighted fields.",
      fieldErrors: zodToFieldErrors(parsed.error),
    };
  }

  const data = parsed.data;
  const supabase = await createClient();

  if (data.id) {
    const { error } = await supabase
      .from("baptism_registrations")
      .update({
        registration_status: data.registrationStatus,
        notes: clean(data.notes),
      })
      .eq("id", data.id);
    if (error) {
      return { ok: false, message: error.message || "Could not update registration." };
    }
    revalidateBaptism();
    return { ok: true, message: "Registration updated.", data: { id: data.id } };
  }

  const { data: candidate, error: candidateError } = await supabase
    .from("baptism_candidates")
    .select("person_id")
    .eq("id", data.candidateId)
    .maybeSingle();

  if (candidateError || !candidate) {
    return {
      ok: false,
      message: "That baptism candidate could not be found.",
    };
  }

  if (
    !(await canRegisterMinistryPerson(
      supabase,
      auth.user,
      candidate.person_id,
    ))
  ) {
    return { ok: false, message: MINISTRY_REGISTRATION_SCOPE_ERROR };
  }

  const { data: created, error } = await supabase
    .from("baptism_registrations")
    .insert({
      candidate_id: data.candidateId,
      baptism_session_id: data.baptismSessionId,
      registration_status: data.registrationStatus,
      notes: clean(data.notes),
    })
    .select("id")
    .single();

  if (error || !created) {
    const msg = /duplicate key|unique/i.test(error?.message ?? "")
      ? "This candidate is already registered for the selected session."
      : error?.message || "Could not register candidate for session.";
    return { ok: false, message: msg };
  }

  // Mark candidate as scheduled if currently registered
  await supabase
    .from("baptism_candidates")
    .update({ administrative_status: "scheduled" })
    .eq("id", data.candidateId)
    .eq("administrative_status", "registered");

  revalidateBaptism();
  return { ok: true, message: "Candidate registered for session.", data: { id: created.id } };
}

export async function confirmBaptismRegistrationAction(
  input: unknown,
): Promise<ActionResult> {
  const auth = await getActionUser("baptism.verify");
  if (!auth.user) return { ok: false, message: auth.error };

  const parsed = confirmBaptismRegistrationSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, message: "Invalid confirmation request." };
  }

  const supabase = await createClient();
  const { error } = await supabase
    .from("baptism_registrations")
    .update({ confirmation_status: parsed.data.confirmationStatus })
    .eq("id", parsed.data.id);

  if (error) {
    return { ok: false, message: error.message || "Could not update confirmation." };
  }

  revalidateBaptism();
  return { ok: true, message: "Registration confirmation updated." };
}

export async function recordBaptismCompletionAction(
  input: unknown,
): Promise<ActionResult<{ id: string }>> {
  const auth = await getActionUser("baptism.complete");
  if (!auth.user) return { ok: false, message: auth.error };

  const parsed = baptismRecordSchema.safeParse(input);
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
    .from("baptism_records")
    .insert({
      candidate_id: data.candidateId,
      baptism_date: data.baptismDate,
      session_id: clean(data.sessionId),
      completion_status: data.completionStatus,
      notes: clean(data.notes),
    })
    .select("id")
    .single();

  if (error || !created) {
    const msg = /duplicate key|unique/i.test(error?.message ?? "")
      ? "A baptism completion record already exists for this candidate."
      : error?.message || "Could not record baptism completion.";
    return { ok: false, message: msg };
  }

  revalidateBaptism();
  return { ok: true, message: "Baptism completion recorded.", data: { id: created.id } };
}

export async function verifyBaptismRecordAction(
  input: unknown,
): Promise<ActionResult> {
  const auth = await getActionUser("baptism.verify");
  if (!auth.user) return { ok: false, message: auth.error };

  const parsed = verifyBaptismRecordSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, message: "Invalid verification request." };
  }

  const supabase = await createClient();
  const { error } = await supabase
    .from("baptism_records")
    .update({ verification_status: parsed.data.verificationStatus })
    .eq("id", parsed.data.id);

  if (error) {
    return { ok: false, message: error.message || "Could not verify baptism record." };
  }

  revalidateBaptism();
  return { ok: true, message: "Baptism record verification updated." };
}
