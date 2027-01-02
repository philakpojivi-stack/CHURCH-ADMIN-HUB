"use server";

import { revalidatePath } from "next/cache";

import { zodToFieldErrors, type ActionResult } from "@/lib/action-result";
import { hasPermission } from "@/lib/auth/permissions";
import { getActionUser } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import {
  addCellMemberSchema,
  createCellSchema,
  deleteCellAttendanceSummarySchema,
  deleteCellSchema,
  removeCellMemberSchema,
  reviewCellMemberSchema,
  saveCellMemberAttendanceSchema,
  saveCellMemberProgressSchema,
  updateCellMemberSchema,
  updateCellSchema,
} from "@/lib/validation/cells";

const CELL_MANAGE_PERMISSIONS = ["cells.manage", "cells.manage_all"] as const;
const CELL_REGISTER_MEMBER_PERMISSION = "cells.register_members";
const CELL_PROGRESS_PERMISSION = "cells.manage_progress";
const CELL_ATTENDANCE_PERMISSION = "cells.record_attendance";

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
  if (/duplicate key value|cell_member_attendance_unique_entry/i.test(message)) {
    return "Attendance for that member, service type and date has already been recorded. Edit the existing summary instead.";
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

export async function deleteCellAction(input: unknown): Promise<ActionResult> {
  const auth = await getActionUser(CELL_MANAGE_PERMISSIONS);
  if (!auth.user) return { ok: false, message: auth.error };

  const parsed = deleteCellSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, message: "Invalid cell reference." };
  }

  const supabase = await createClient();
  const { data: removed, error } = await supabase
    .from("cells")
    .delete()
    .eq("id", parsed.data.cellId)
    .select("id");

  if (error) {
    return {
      ok: false,
      message: `Could not delete the cell: ${friendlyDbError(error.message, "unknown error")}`,
    };
  }
  if (!removed || removed.length === 0) {
    return {
      ok: false,
      message: "That cell could not be found or you cannot delete it.",
    };
  }

  revalidateCells();
  return { ok: true, message: "Cell and its members were deleted." };
}

export async function addCellMemberAction(input: unknown): Promise<ActionResult> {
  const auth = await getActionUser(CELL_REGISTER_MEMBER_PERMISSION);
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

function nextSchoolStatus(
  current: string | null | undefined,
  completed: boolean | undefined,
): string {
  const existing = current ?? "not_started";
  if (completed === undefined) return existing;
  if (completed) return "completed";
  return existing === "completed" ? "not_started" : existing;
}

export async function updateCellMemberAction(input: unknown): Promise<ActionResult> {
  const auth = await getActionUser(CELL_REGISTER_MEMBER_PERMISSION);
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
  const hasSchoolFlags =
    data.newMembersSchoolCompleted !== undefined ||
    data.foundationSchoolCompleted !== undefined ||
    data.discipleshipSchoolCompleted !== undefined;

  if (hasSchoolFlags && !hasPermission(auth.user, CELL_PROGRESS_PERMISSION)) {
    return {
      ok: false,
      message: "You do not have permission to update school completion.",
    };
  }

  const supabase = await createClient();

  let progress:
    | {
        new_members_school_status: string;
        foundation_school_status: string;
        discipleship_class_status: string;
        baptism_status: string;
      }
    | null = null;

  if (hasSchoolFlags) {
    const { data: progressRow, error: progressError } = await supabase
      .from("cell_member_progress")
      .select(
        "new_members_school_status, foundation_school_status, discipleship_class_status, baptism_status",
      )
      .eq("member_id", data.memberId)
      .eq("cell_id", data.cellId)
      .maybeSingle();

    if (progressError) {
      return {
        ok: false,
        message: `Could not load member school progress: ${friendlyDbError(progressError.message, "unknown error")}`,
      };
    }
    progress = progressRow ?? null;
  }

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
      verified_at: null,
      verified_by: null,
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

  if (hasSchoolFlags) {
    const { error: progressError } = await supabase
      .from("cell_member_progress")
      .upsert(
        {
          member_id: data.memberId,
          cell_id: data.cellId,
          new_members_school_status: nextSchoolStatus(
            progress?.new_members_school_status,
            data.newMembersSchoolCompleted,
          ),
          foundation_school_status: nextSchoolStatus(
            progress?.foundation_school_status,
            data.foundationSchoolCompleted,
          ),
          discipleship_class_status: nextSchoolStatus(
            progress?.discipleship_class_status,
            data.discipleshipSchoolCompleted,
          ),
          baptism_status: progress?.baptism_status ?? "not_baptised",
          updated_by: auth.user.id,
        },
        { onConflict: "member_id" },
      );

    if (progressError) {
      return {
        ok: false,
        message: `Member details were updated, but school completion could not be saved: ${friendlyDbError(progressError.message, "unknown error")}`,
      };
    }

    revalidateCells(data.cellId);
    return { ok: true, message: "Member details and school completion updated." };
  }

  revalidateCells(data.cellId);
  return { ok: true, message: "Member details updated." };
}

export async function removeCellMemberAction(input: unknown): Promise<ActionResult> {
  const auth = await getActionUser(CELL_REGISTER_MEMBER_PERMISSION);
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

/**
 * Cell Ministry oversight (Super Administrator or Cell Ministry Manager):
 * confirms a cell member record. Confirmation and verification are review
 * steps over the cell leader's member records.
 */
export async function confirmCellMemberAction(
  input: unknown,
): Promise<ActionResult> {
  const auth = await getActionUser("cells.manage_all");
  if (!auth.user) return { ok: false, message: auth.error };

  const parsed = reviewCellMemberSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, message: "Invalid member reference." };
  }

  const data = parsed.data;
  const supabase = await createClient();
  const { data: updated, error } = await supabase
    .from("cell_members")
    .update({
      confirmed_at: new Date().toISOString(),
      confirmed_by: auth.user.id,
    })
    .eq("id", data.memberId)
    .eq("cell_id", data.cellId)
    .select("id");

  if (error) {
    return {
      ok: false,
      message: `Could not confirm the member: ${friendlyDbError(error.message, "unknown error")}`,
    };
  }
  if (!updated || updated.length === 0) {
    return {
      ok: false,
      message: "That member could not be found or you cannot confirm them.",
    };
  }

  revalidateCells(data.cellId);
  return { ok: true, message: "Member confirmed." };
}

/**
 * Cell Ministry oversight (Super Administrator or Cell Ministry Manager):
 * verifies a confirmed cell member record. Any later edit by a cell leader
 * clears this verification so it can be repeated.
 */
export async function verifyCellMemberAction(
  input: unknown,
): Promise<ActionResult> {
  const auth = await getActionUser("cells.manage_all");
  if (!auth.user) return { ok: false, message: auth.error };

  const parsed = reviewCellMemberSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, message: "Invalid member reference." };
  }

  const data = parsed.data;
  const supabase = await createClient();
  const { data: member, error: memberError } = await supabase
    .from("cell_members")
    .select("confirmed_at")
    .eq("id", data.memberId)
    .eq("cell_id", data.cellId)
    .maybeSingle();

  if (memberError) {
    return {
      ok: false,
      message: `Could not load the member: ${friendlyDbError(memberError.message, "unknown error")}`,
    };
  }
  if (!member) {
    return {
      ok: false,
      message: "That member could not be found or you cannot verify them.",
    };
  }
  if (!member.confirmed_at) {
    return {
      ok: false,
      message: "Confirm this member before verifying their record.",
    };
  }

  const { data: updated, error } = await supabase
    .from("cell_members")
    .update({
      verified_at: new Date().toISOString(),
      verified_by: auth.user.id,
    })
    .eq("id", data.memberId)
    .eq("cell_id", data.cellId)
    .select("id");

  if (error) {
    return {
      ok: false,
      message: `Could not verify the member: ${friendlyDbError(error.message, "unknown error")}`,
    };
  }
  if (!updated || updated.length === 0) {
    return {
      ok: false,
      message: "That member could not be found or you cannot verify them.",
    };
  }

  revalidateCells(data.cellId);
  return { ok: true, message: "Member verified." };
}

/**
 * Updates a member's Foundation School, Discipleship Class and Baptism
 * progress. Baptism and Foundation School records also sync these statuses
 * automatically through database triggers.
 */
export async function saveCellMemberProgressAction(
  input: unknown,
): Promise<ActionResult> {
  const auth = await getActionUser(CELL_PROGRESS_PERMISSION);
  if (!auth.user) return { ok: false, message: auth.error };

  const parsed = saveCellMemberProgressSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      message: "Please check the selected progress statuses.",
      fieldErrors: zodToFieldErrors(parsed.error),
    };
  }

  const data = parsed.data;
  const supabase = await createClient();
  const { data: member, error: memberError } = await supabase
    .from("cell_members")
    .select("id")
    .eq("id", data.memberId)
    .eq("cell_id", data.cellId)
    .maybeSingle();

  if (memberError) {
    return {
      ok: false,
      message: `Could not load the member: ${friendlyDbError(memberError.message, "unknown error")}`,
    };
  }
  if (!member) {
    return {
      ok: false,
      message: "That member could not be found or you cannot update them.",
    };
  }

  const { error } = await supabase.from("cell_member_progress").upsert(
    {
      member_id: data.memberId,
      cell_id: data.cellId,
      new_members_school_status: data.newMembersSchoolStatus,
      foundation_school_status: data.foundationSchoolStatus,
      discipleship_class_status: data.discipleshipClassStatus,
      baptism_status: data.baptismStatus,
      updated_by: auth.user.id,
    },
    { onConflict: "member_id" },
  );

  if (error) {
    return {
      ok: false,
      message: `Could not update member progress: ${friendlyDbError(error.message, "unknown error")}`,
    };
  }

  revalidateCells(data.cellId);
  revalidatePath("/baptism");
  revalidatePath("/foundation-school");
  return { ok: true, message: "Member ministry progress updated." };
}

/**
 * Tracks attendance for each cell member for one service type and date.
 * Every current member must be marked present or absent so the attendance
 * summary is complete. Existing entries for the same member, service and
 * date are updated in place. Requires cells.record_attendance, which is
 * granted to Cell Leaders and Super Administrators so Super Administrators
 * can manually input attendance figures while other oversight roles view
 * summaries only.
 */
export async function saveCellMemberAttendanceAction(
  input: unknown,
): Promise<ActionResult> {
  const auth = await getActionUser(CELL_ATTENDANCE_PERMISSION);
  if (!auth.user) return { ok: false, message: auth.error };

  const parsed = saveCellMemberAttendanceSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      message: "Please check the highlighted fields.",
      fieldErrors: zodToFieldErrors(parsed.error),
    };
  }

  const data = parsed.data;
  const supabase = await createClient();

  const { data: memberRows, error: memberError } = await supabase
    .from("cell_members")
    .select("id")
    .eq("cell_id", data.cellId);

  if (memberError) {
    return {
      ok: false,
      message: `Could not load the cell members: ${friendlyDbError(memberError.message, "unknown error")}`,
    };
  }

  const currentMemberIds = new Set(
    ((memberRows ?? []) as { id: string }[]).map((row) => row.id),
  );
  const submittedMemberIds = new Set(data.entries.map((entry) => entry.memberId));

  if (
    currentMemberIds.size === 0 ||
    currentMemberIds.size !== submittedMemberIds.size ||
    [...currentMemberIds].some((id) => !submittedMemberIds.has(id))
  ) {
    return {
      ok: false,
      message:
        "The cell's member list has changed. Refresh the page and mark every current member.",
    };
  }

  const rows = data.entries.map((entry) => ({
    cell_id: data.cellId,
    member_id: entry.memberId,
    service_type: data.serviceType,
    service_date: data.serviceDate,
    status: entry.status,
    recorded_by: auth.user.id,
  }));

  const { error } = await supabase
    .from("cell_member_attendance")
    .upsert(rows, { onConflict: "member_id,service_type,service_date" });

  if (error) {
    return {
      ok: false,
      message: `Could not save the attendance summary: ${friendlyDbError(error.message, "unknown error")}`,
    };
  }

  revalidateCells(data.cellId);
  return { ok: true, message: "Attendance summary saved." };
}

export async function deleteCellAttendanceSummaryAction(
  input: unknown,
): Promise<ActionResult> {
  const auth = await getActionUser(CELL_ATTENDANCE_PERMISSION);
  if (!auth.user) return { ok: false, message: auth.error };

  const parsed = deleteCellAttendanceSummarySchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, message: "Invalid attendance summary reference." };
  }

  const data = parsed.data;
  const supabase = await createClient();
  const { data: removed, error } = await supabase
    .from("cell_member_attendance")
    .delete()
    .eq("cell_id", data.cellId)
    .eq("service_type", data.serviceType)
    .eq("service_date", data.serviceDate)
    .select("id");

  if (error) {
    return {
      ok: false,
      message: `Could not delete the attendance summary: ${friendlyDbError(error.message, "unknown error")}`,
    };
  }
  if (!removed || removed.length === 0) {
    return {
      ok: false,
      message: "That attendance summary could not be found or you cannot delete it.",
    };
  }

  revalidateCells(data.cellId);
  return { ok: true, message: "Attendance summary deleted." };
}
