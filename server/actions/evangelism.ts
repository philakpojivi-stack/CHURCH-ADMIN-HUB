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
  pushEvangelismContactSchema,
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
    full_name: data.fullName,
    phone: clean(data.phone),
    email: clean(data.email),
    activity_id: clean(data.activityId),
    contact_date: data.contactDate,
    contact_method: data.contactMethod,
    response: clean(data.response),
    interest_level: data.interestLevel,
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
    revalidateEvangelism();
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

  revalidateEvangelism();
  return { ok: true, message: "New person registered.", data: { id: created.id } };
}

export async function pushEvangelismContactToCellAction(
  input: unknown,
): Promise<ActionResult<{ memberId: string }>> {
  const auth = await getActionUser([
    "evangelism.manage",
    "cells.register_members",
  ]);
  if (!auth.user) return { ok: false, message: auth.error };

  if (
    !hasPermission(auth.user, "evangelism.manage") ||
    !hasPermission(auth.user, "cells.register_members")
  ) {
    return {
      ok: false,
      message: "You do not have permission to push contacts to Cell Ministry.",
    };
  }

  const parsed = pushEvangelismContactSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      message: "Select a cell to add this person to.",
      fieldErrors: zodToFieldErrors(parsed.error),
    };
  }

  const supabase = await createClient();
  const { data: memberId, error } = await supabase.rpc(
    "push_evangelism_contact_to_cell",
    {
      p_contact_id: parsed.data.contactId,
      p_cell_id: parsed.data.cellId,
    },
  );

  if (error || !memberId) {
    return {
      ok: false,
      message: error?.message || "Could not add this person to Cell Ministry.",
    };
  }

  revalidatePath("/evangelism");
  revalidatePath("/cell-ministry");
  revalidatePath(`/cell-ministry/${parsed.data.cellId}`);
  revalidatePath("/dashboard");
  return {
    ok: true,
    message: "Added to Cell Ministry.",
    data: { memberId: memberId as string },
  };
}

export async function saveFollowUpAssignmentAction(
  input: unknown,
): Promise<ActionResult<{ id: string }>> {
  const auth = await getActionUser([
    "evangelism.assign_followup",
    "evangelism.manage",
  ]);
  if (!auth.user) return { ok: false, message: auth.error };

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

  let existingPersonId: string | null = null;
  if (data.id) {
    const { data: existing, error: existingError } = await supabase
      .from("follow_up_assignments")
      .select("person_id")
      .eq("id", data.id)
      .maybeSingle();
    if (existingError) {
      return {
        ok: false,
        message: existingError.message || "Could not load the follow-up assignment.",
      };
    }
    if (!existing) {
      return {
        ok: false,
        message: "That follow-up assignment could not be found or you cannot edit it.",
      };
    }
    existingPersonId = existing.person_id as string;
  }

  // Follow-up is for church members: the target must be a Cell Ministry member
  // the signed-in user can access. Legacy assignments keep their existing target.
  if (!data.id || existingPersonId !== data.personId) {
    const { data: member, error: memberError } = await supabase
      .from("cell_members")
      .select("id")
      .eq("person_id", data.personId)
      .maybeSingle();
    if (memberError) {
      return { ok: false, message: "Could not verify the selected member." };
    }
    if (!member) {
      return {
        ok: false,
        message:
          "Follow-up is for church members. Select a member from Cell Ministry.",
      };
    }
  }

  const payload = {
    person_id: data.personId,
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
  const assignmentId = clean(data.assignmentId);

  if (assignmentId) {
    const { data: assignment, error: assignmentError } = await supabase
      .from("follow_up_assignments")
      .select("id, person_id")
      .eq("id", assignmentId)
      .maybeSingle();
    if (assignmentError) {
      return {
        ok: false,
        message: assignmentError.message || "Could not load the follow-up assignment.",
      };
    }
    if (!assignment) {
      return {
        ok: false,
        message: "That follow-up assignment could not be found or you cannot access it.",
      };
    }
    if (assignment.person_id !== data.personId) {
      return {
        ok: false,
        message: "This outcome does not match the selected member.",
      };
    }
  } else {
    const { data: member, error: memberError } = await supabase
      .from("cell_members")
      .select("id")
      .eq("person_id", data.personId)
      .maybeSingle();
    if (memberError) {
      return { ok: false, message: "Could not verify the selected member." };
    }
    if (!member) {
      return {
        ok: false,
        message:
          "Follow-up is for church members. Select a member from Cell Ministry.",
      };
    }
  }

  const { data: created, error } = await supabase
    .from("follow_up_records")
    .insert({
      person_id: data.personId,
      assignment_id: assignmentId,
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

  if (data.markAssignmentCompleted && assignmentId) {
    await supabase
      .from("follow_up_assignments")
      .update({
        status: "completed",
        completion_date: data.followUpDate,
      })
      .eq("id", assignmentId);
  }

  revalidateEvangelism(data.personId);
  return { ok: true, message: "Follow-up outcome recorded.", data: { id: created.id } };
}
