"use server";

import { revalidatePath } from "next/cache";

import { zodToFieldErrors, type ActionResult } from "@/lib/action-result";
import { hasPermission } from "@/lib/auth/permissions";
import { getActionUser } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import {
  evangelismActivitySchema,
  evangelismContactSchema,
  followUpAssignmentSchema,
  followUpRecordSchema,
} from "@/lib/validation/evangelism";

function clean(value: string | undefined | null): string | null {
  const trimmed = (value ?? "").trim();
  return trimmed === "" ? null : trimmed;
}

function revalidateEvangelism(personId?: string) {
  revalidatePath("/evangelism");
  revalidatePath("/dashboard");
  if (personId) revalidatePath(`/people/${personId}`);
}

export async function saveEvangelismActivityAction(
  input: unknown,
): Promise<ActionResult<{ id: string }>> {
  const auth = await getActionUser("evangelism.manage");
  if (!auth.user) return { ok: false, message: auth.error };

  const parsed = evangelismActivitySchema.safeParse(input);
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
    activity_name: data.activityName,
    activity_date: data.activityDate,
    activity_type: data.activityType,
    location: clean(data.location),
    coordinator_id: clean(data.coordinatorId),
    objectives: clean(data.objectives),
    activity_status: data.activityStatus,
    notes: clean(data.notes),
  };

  if (data.id) {
    const { error } = await supabase
      .from("evangelism_activities")
      .update(payload)
      .eq("id", data.id);
    if (error) {
      return { ok: false, message: error.message || "Could not update activity." };
    }
    revalidateEvangelism();
    return { ok: true, message: "Activity updated.", data: { id: data.id } };
  }

  const { data: created, error } = await supabase
    .from("evangelism_activities")
    .insert(payload)
    .select("id")
    .single();

  if (error || !created) {
    return { ok: false, message: error?.message || "Could not create activity." };
  }

  revalidateEvangelism();
  return { ok: true, message: "Activity created.", data: { id: created.id } };
}

export async function saveEvangelismContactAction(
  input: unknown,
): Promise<ActionResult<{ id: string }>> {
  const auth = await getActionUser("evangelism.manage");
  if (!auth.user) return { ok: false, message: auth.error };

  const parsed = evangelismContactSchema.safeParse(input);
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
    person_id: data.personId,
    activity_id: clean(data.activityId),
    contact_date: data.contactDate,
    contact_method: data.contactMethod,
    response: clean(data.response),
    interest_level: data.interestLevel,
    assigned_follow_up_user: clean(data.assignedFollowUpUser),
    next_follow_up_date: clean(data.nextFollowUpDate),
    status: data.status,
    notes: clean(data.notes),
  };

  if (data.id) {
    const { error } = await supabase
      .from("evangelism_contacts")
      .update(payload)
      .eq("id", data.id);
    if (error) {
      return { ok: false, message: error.message || "Could not update contact." };
    }
    revalidateEvangelism(data.personId);
    return { ok: true, message: "Contact updated.", data: { id: data.id } };
  }

  const { data: created, error } = await supabase
    .from("evangelism_contacts")
    .insert(payload)
    .select("id")
    .single();

  if (error || !created) {
    return { ok: false, message: error?.message || "Could not register contact." };
  }

  revalidateEvangelism(data.personId);
  return { ok: true, message: "Contact registered.", data: { id: created.id } };
}

export async function saveFollowUpAssignmentAction(
  input: unknown,
): Promise<ActionResult<{ id: string }>> {
  const auth = await getActionUser("evangelism.assign_followup");
  if (!auth.user) {
    // Allow evangelism.manage as fallback if assign_followup is not held separately
    const fallback = await getActionUser("evangelism.manage");
    if (!fallback.user) return { ok: false, message: auth.error };
  }

  const parsed = followUpAssignmentSchema.safeParse(input);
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
    person_id: data.personId,
    evangelism_contact_id: clean(data.evangelismContactId),
    assigned_to: data.assignedTo,
    assignment_date: data.assignmentDate,
    due_date: clean(data.dueDate),
    status: data.status,
    completion_date:
      data.status === "completed"
        ? clean(data.completionDate) || new Date().toISOString().slice(0, 10)
        : clean(data.completionDate),
    notes: clean(data.notes),
  };

  if (data.id) {
    const { error } = await supabase
      .from("follow_up_assignments")
      .update(payload)
      .eq("id", data.id);
    if (error) {
      return { ok: false, message: error.message || "Could not update assignment." };
    }
    revalidateEvangelism(data.personId);
    return { ok: true, message: "Follow-up assignment updated.", data: { id: data.id } };
  }

  const { data: created, error } = await supabase
    .from("follow_up_assignments")
    .insert(payload)
    .select("id")
    .single();

  if (error || !created) {
    return { ok: false, message: error?.message || "Could not create assignment." };
  }

  // Also sync contact assignment/date if linked
  if (clean(data.evangelismContactId)) {
    await supabase
      .from("evangelism_contacts")
      .update({
        assigned_follow_up_user: data.assignedTo,
        next_follow_up_date: clean(data.dueDate),
        status: "follow_up_in_progress",
      })
      .eq("id", clean(data.evangelismContactId)!);
  }

  revalidateEvangelism(data.personId);
  return { ok: true, message: "Follow-up assigned.", data: { id: created.id } };
}

export async function recordFollowUpOutcomeAction(
  input: unknown,
): Promise<ActionResult<{ id: string }>> {
  const auth = await getActionUser("evangelism.view");
  if (!auth.user) return { ok: false, message: auth.error };

  const canRecord =
    hasPermission(auth.user, "evangelism.assign_followup") ||
    hasPermission(auth.user, "evangelism.manage");
  if (!canRecord) {
    return {
      ok: false,
      message: "You do not have permission to record follow-up outcomes.",
    };
  }

  const parsed = followUpRecordSchema.safeParse(input);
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
    .from("follow_up_records")
    .insert({
      person_id: data.personId,
      evangelism_contact_id: clean(data.evangelismContactId),
      assignment_id: clean(data.assignmentId),
      follow_up_date: data.followUpDate,
      follow_up_method: data.followUpMethod,
      outcome: data.outcome,
      next_action: clean(data.nextAction),
      next_action_date: clean(data.nextActionDate),
    })
    .select("id")
    .single();

  if (error || !created) {
    return { ok: false, message: error?.message || "Could not record follow-up." };
  }

  if (data.markAssignmentCompleted && clean(data.assignmentId)) {
    await supabase
      .from("follow_up_assignments")
      .update({
        status: "completed",
        completion_date: data.followUpDate,
      })
      .eq("id", clean(data.assignmentId)!);
  }

  if (clean(data.evangelismContactId)) {
    const contactUpdates: Record<string, string | null> = {};
    if (data.updateContactStatus) {
      contactUpdates.status = data.updateContactStatus;
    }
    if (clean(data.nextActionDate)) {
      contactUpdates.next_follow_up_date = clean(data.nextActionDate);
    }
    if (Object.keys(contactUpdates).length > 0) {
      await supabase
        .from("evangelism_contacts")
        .update(contactUpdates)
        .eq("id", clean(data.evangelismContactId)!);
    }
  }

  revalidateEvangelism(data.personId);
  return { ok: true, message: "Follow-up outcome recorded.", data: { id: created.id } };
}
