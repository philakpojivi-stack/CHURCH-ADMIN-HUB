"use server";

import { revalidatePath } from "next/cache";

import { zodToFieldErrors, type ActionResult } from "@/lib/action-result";
import { getActionUser } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import {
  addCellMemberSchema,
  createCellSchema,
  deleteCellAttendanceSchema,
  removeCellMemberSchema,
  saveCellAttendanceSchema,
  updateCellMemberSchema,
  updateCellSchema,
} from "@/lib/validation/cells";

const CELL_MANAGE_PERMISSIONS = ["cells.manage", "cells.manage_all"] as const;

function clean(value: string | undefined | null): string | null {
  const trimmed = (value ?? "").trim();
  return trimmed === "" ? null : trimmed;
}

function revalidateCells(cellId?: string) {
  revalidatePath("/cell-ministry");
  revalidatePath("/dashboard");
  if (cellId) revalidatePath(`/cell-ministry/${cellId}`);
}

function friendlyDbError(message: string | undefined, fallback: string): string {
  if (!message) return fallback;
  if (/duplicate key value|cell_attendance_unique_entry/i.test(message)) {
    return "Attendance for that service type and date has already been recorded. Edit the existing entry instead.";
  }
  if (/cells_leader_name_unique/i.test(message)) {
    return "You already have a cell with this name.";
  }
  return message;
}

export async function createCellAction(
  input: unknown,
): Promise<ActionResult<{ cellId: string }>> {
  const auth = await getActionUser(CELL_MANAGE_PERMISSIONS);
  if (!auth.user) return { ok: false, message: auth.error };

  const parsed = createCellSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      message: "Please check the highlighted fields.",
      fieldErrors: zodToFieldErrors(parsed.error),
    };
  }

  const supabase = await createClient();
  const { data: created, error } = await supabase
    .from("cells")
    .insert({
      name: parsed.data.name,
      description: clean(parsed.data.description),
      leader_user_id: auth.user.id,
      created_by: auth.user.id,
    })
    .select("id")
    .single();

  if (error || !created) {
    return {
      ok: false,
      message: `Could not create the cell: ${friendlyDbError(error?.message, "unknown error")}`,
      fieldErrors:
        error?.code === "23505"
          ? { name: "You already have a cell with this name." }
          : undefined,
    };
  }

  const cellId = created.id as string;
  revalidateCells(cellId);
  return {
    ok: true,
    message: `Cell “${parsed.data.name}” created.`,
    data: { cellId },
  };
}

export async function updateCellAction(input: unknown): Promise<ActionResult> {
  const auth = await getActionUser(CELL_MANAGE_PERMISSIONS);
  if (!auth.user) return { ok: false, message: auth.error };

  const parsed = updateCellSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      message: "Please check the highlighted fields.",
      fieldErrors: zodToFieldErrors(parsed.error),
    };
  }

  const supabase = await createClient();
  const { data: updated, error } = await supabase
    .from("cells")
    .update({
      name: parsed.data.name,
      description: clean(parsed.data.description),
    })
    .eq("id", parsed.data.cellId)
    .select("id");

  if (error) {
    return {
      ok: false,
      message: `Could not update the cell: ${friendlyDbError(error.message, "unknown error")}`,
      fieldErrors:
        error.code === "23505"
          ? { name: "You already have a cell with this name." }
          : undefined,
    };
  }
  if (!updated || updated.length === 0) {
    return {
      ok: false,
      message: "That cell could not be found or you cannot edit it.",
    };
  }

  revalidateCells(parsed.data.cellId);
  return { ok: true, message: "Cell details updated." };
}

export async function addCellMemberAction(input: unknown): Promise<ActionResult> {
  const auth = await getActionUser(CELL_MANAGE_PERMISSIONS);
  if (!auth.user) return { ok: false, message: auth.error };

  const parsed = addCellMemberSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      message: "Please check the highlighted fields.",
      fieldErrors: zodToFieldErrors(parsed.error),
    };
  }

  const data = parsed.data;
  const supabase = await createClient();
  const { error } = await supabase.from("cell_members").insert({
    cell_id: data.cellId,
    full_name: data.fullName,
    phone: clean(data.phone),
    email: clean(data.email),
    birthday: clean(data.birthday),
    sex: clean(data.sex),
    category: clean(data.category),
    occupation: clean(data.occupation),
    notes: clean(data.notes),
    added_by: auth.user.id,
  });

  if (error) {
    return {
      ok: false,
      message: `Could not add the member: ${friendlyDbError(error.message, "unknown error")}`,
    };
  }

  revalidateCells(data.cellId);
  return { ok: true, message: `${data.fullName} added to the cell.` };
}

export async function updateCellMemberAction(input: unknown): Promise<ActionResult> {
  const auth = await getActionUser(CELL_MANAGE_PERMISSIONS);
  if (!auth.user) return { ok: false, message: auth.error };

  const parsed = updateCellMemberSchema.safeParse(input);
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
    .from("cell_members")
    .update({
      full_name: data.fullName,
      phone: clean(data.phone),
      email: clean(data.email),
      birthday: clean(data.birthday),
      sex: clean(data.sex),
      category: clean(data.category),
      occupation: clean(data.occupation),
      notes: clean(data.notes),
    })
    .eq("id", data.memberId)
    .eq("cell_id", data.cellId)
    .select("id");

  if (error) {
    return {
      ok: false,
      message: `Could not update the member: ${friendlyDbError(error.message, "unknown error")}`,
    };
  }
  if (!updated || updated.length === 0) {
    return {
      ok: false,
      message: "That member could not be found or you cannot update them.",
    };
  }

  revalidateCells(data.cellId);
  return { ok: true, message: "Member details updated." };
}

export async function removeCellMemberAction(input: unknown): Promise<ActionResult> {
  const auth = await getActionUser(CELL_MANAGE_PERMISSIONS);
  if (!auth.user) return { ok: false, message: auth.error };

  const parsed = removeCellMemberSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, message: "Invalid member reference." };
  }

  const supabase = await createClient();
  const { data: removed, error } = await supabase
    .from("cell_members")
    .delete()
    .eq("id", parsed.data.memberId)
    .eq("cell_id", parsed.data.cellId)
    .select("id");

  if (error) {
    return {
      ok: false,
      message: `Could not remove the member: ${friendlyDbError(error.message, "unknown error")}`,
    };
  }
  if (!removed || removed.length === 0) {
    return {
      ok: false,
      message: "That member could not be found or you cannot remove them.",
    };
  }

  revalidateCells(parsed.data.cellId);
  return { ok: true, message: "Member removed from the cell." };
}

export async function saveCellAttendanceAction(input: unknown): Promise<ActionResult> {
  const auth = await getActionUser(CELL_MANAGE_PERMISSIONS);
  if (!auth.user) return { ok: false, message: auth.error };

  const parsed = saveCellAttendanceSchema.safeParse(input);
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
    male_count: data.maleCount,
    female_count: data.femaleCount,
    teens_count: data.teensCount,
    children_count: data.childrenCount,
    first_timers_count: data.firstTimersCount,
    notes: clean(data.notes),
  };

  const { data: existing, error: existingError } = await supabase
    .from("cell_attendance")
    .select("id")
    .eq("cell_id", data.cellId)
    .eq("service_type", data.serviceType)
    .eq("service_date", data.serviceDate)
    .maybeSingle();

  if (existingError) {
    return {
      ok: false,
      message: `Could not check the attendance record: ${friendlyDbError(existingError.message, "unknown error")}`,
    };
  }

  if (existing) {
    const { data: updated, error } = await supabase
      .from("cell_attendance")
      .update(payload)
      .eq("id", existing.id)
      .eq("cell_id", data.cellId)
      .select("id");
    if (error) {
      return {
        ok: false,
        message: `Could not update the attendance record: ${friendlyDbError(error.message, "unknown error")}`,
      };
    }
    if (!updated || updated.length === 0) {
      return {
        ok: false,
        message: "That attendance record could not be updated by your account.",
      };
    }
    revalidateCells(data.cellId);
    return { ok: true, message: "Cell attendance updated." };
  }

  const { error } = await supabase.from("cell_attendance").insert({
    cell_id: data.cellId,
    service_type: data.serviceType,
    service_date: data.serviceDate,
    recorded_by: auth.user.id,
    ...payload,
  });

  if (error) {
    return {
      ok: false,
      message: `Could not save the attendance record: ${friendlyDbError(error.message, "unknown error")}`,
    };
  }

  revalidateCells(data.cellId);
  return { ok: true, message: "Cell attendance recorded." };
}

export async function deleteCellAttendanceAction(
  input: unknown,
): Promise<ActionResult> {
  const auth = await getActionUser(CELL_MANAGE_PERMISSIONS);
  if (!auth.user) return { ok: false, message: auth.error };

  const parsed = deleteCellAttendanceSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, message: "Invalid attendance record reference." };
  }

  const supabase = await createClient();
  const { data: removed, error } = await supabase
    .from("cell_attendance")
    .delete()
    .eq("id", parsed.data.attendanceId)
    .eq("cell_id", parsed.data.cellId)
    .select("id");

  if (error) {
    return {
      ok: false,
      message: `Could not delete the attendance record: ${friendlyDbError(error.message, "unknown error")}`,
    };
  }
  if (!removed || removed.length === 0) {
    return {
      ok: false,
      message: "That attendance record could not be found or you cannot delete it.",
    };
  }

  revalidateCells(parsed.data.cellId);
  return { ok: true, message: "Cell attendance record deleted." };
}
