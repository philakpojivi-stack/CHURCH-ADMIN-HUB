"use server";

import { revalidatePath } from "next/cache";
import type { SupabaseClient } from "@supabase/supabase-js";

import { zodToFieldErrors, type ActionResult } from "@/lib/action-result";
import { hasPermission } from "@/lib/auth/permissions";
import { getActionUser } from "@/lib/auth/session";
import {
  buildRegisterCsv,
  buildRegisterFileName,
  buildReportCsv,
  buildReportFileName,
} from "@/lib/attendance-csv";
import {
  mapAttendanceRecordJoin,
  mapOverviewRow,
  mapSessionSummaryRow,
  type RawOverviewRow,
  type RawSessionSummaryRow,
} from "@/lib/attendance-mappers";
import type {
  AttendanceExportResult,
  AddVisitorAttendanceResult,
  AttendanceSessionSummary,
  ServiceSessionStatus,
} from "@/lib/attendance-types";
import type { DuplicateCandidate } from "@/lib/people-types";
import { createClient } from "@/lib/supabase/server";
import {
  addAttendanceRecordSchema,
  addVisitorAttendanceSchema,
  attendanceGoalIdSchema,
  attendanceHeadcountSchema,
  attendanceReportFiltersSchema,
  attendanceSessionIdSchema,
  createServiceSessionSchema,
  recordAttendanceBatchSchema,
  removeAttendanceRecordSchema,
  saveAttendanceGoalSchema,
  sessionWorkflowSchema,
  updateAttendanceRecordSchema,
  updateServiceSessionSchema,
} from "@/lib/validation/attendance";

function clean(value: string | undefined | null): string | null {
  const trimmed = (value ?? "").trim();
  return trimmed === "" ? null : trimmed;
}

function revalidateAttendance(personId?: string) {
  revalidatePath("/attendance");
  revalidatePath("/attendance/sessions");
  revalidatePath("/attendance/register");
  revalidatePath("/attendance/reports");
  revalidatePath("/dashboard");
  if (personId) revalidatePath(`/people/${personId}`);
}

function friendlyDbError(message: string | undefined, fallback: string): string {
  if (!message) return fallback;
  if (/duplicate key value|attendance_records_unique/i.test(message)) {
    return "That person already has an attendance entry on this register.";
  }
  return message;
}

// ---------------------------------------------------------------------------
// Service sessions
// ---------------------------------------------------------------------------

export async function createServiceSessionAction(
  input: unknown,
): Promise<ActionResult<{ sessionId: string }>> {
  const auth = await getActionUser("attendance.create_session");
  if (!auth.user) return { ok: false, message: auth.error };

  const parsed = createServiceSessionSchema.safeParse(input);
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
    .from("service_sessions")
    .insert({
      service_type_id: data.serviceTypeId,
      service_date: data.serviceDate,
      service_title: data.serviceTitle,
      start_time: clean(data.startTime),
      end_time: clean(data.endTime),
      venue: clean(data.venue),
      notes: clean(data.notes),
      attendance_status: "draft",
    })
    .select("id")
    .single();

  if (error || !created) {
    return {
      ok: false,
      message: `Could not create the service session: ${friendlyDbError(error?.message, "unknown error")}`,
    };
  }

  revalidateAttendance();
  return {
    ok: true,
    message: "Service session created as a draft register.",
    data: { sessionId: created.id as string },
  };
}

export async function updateServiceSessionAction(
  input: unknown,
): Promise<ActionResult> {
  const auth = await getActionUser("attendance.create_session");
  if (!auth.user) return { ok: false, message: auth.error };

  const parsed = updateServiceSessionSchema.safeParse(input);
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
    .from("service_sessions")
    .update({
      service_type_id: data.serviceTypeId,
      service_date: data.serviceDate,
      service_title: data.serviceTitle,
      start_time: clean(data.startTime),
      end_time: clean(data.endTime),
      venue: clean(data.venue),
      notes: clean(data.notes),
    })
    .eq("id", data.sessionId)
    .select("id");

  if (error) {
    return {
      ok: false,
      message: `Could not update the service session: ${friendlyDbError(error.message, "unknown error")}`,
    };
  }
  if (!updated || updated.length === 0) {
    return {
      ok: false,
      message: "That service session could not be found or cannot be edited.",
    };
  }

  revalidateAttendance();
  return { ok: true, message: "Service session details updated." };
}

const WORKFLOW_TARGET: Record<
  "submit" | "verify" | "return" | "reopen" | "cancel",
  { status: ServiceSessionStatus; permission: string; message: string }
> = {
  submit: {
    status: "submitted",
    permission: "attendance.record",
    message: "Register submitted for verification.",
  },
  verify: {
    status: "complete",
    permission: "attendance.verify",
    message: "Register verified and marked complete.",
  },
  return: {
    status: "draft",
    permission: "attendance.verify",
    message: "Register returned to draft for correction.",
  },
  reopen: {
    status: "submitted",
    permission: "attendance.verify",
    message: "Verified register reopened for correction (returned to submitted).",
  },
  cancel: {
    status: "cancelled",
    permission: "attendance.create_session",
    message: "Service session cancelled.",
  },
};

export async function changeSessionStatusAction(
  input: unknown,
): Promise<ActionResult> {
  const auth = await getActionUser("attendance.view");
  if (!auth.user) return { ok: false, message: auth.error };

  const parsed = sessionWorkflowSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      message: "Please check the highlighted fields.",
      fieldErrors: zodToFieldErrors(parsed.error),
    };
  }

  const target = WORKFLOW_TARGET[parsed.data.action];
  if (!hasPermission(auth.user, target.permission)) {
    return { ok: false, message: "You do not have permission to perform this action." };
  }

  const supabase = await createClient();
  const { data: updated, error } = await supabase
    .from("service_sessions")
    .update({ attendance_status: target.status })
    .eq("id", parsed.data.sessionId)
    .select("id");

  if (error) {
    return {
      ok: false,
      message: `Could not change the register status: ${friendlyDbError(error.message, "unknown error")}`,
    };
  }
  if (!updated || updated.length === 0) {
    return {
      ok: false,
      message: "That service session could not be found or cannot be changed by your role.",
    };
  }

  revalidateAttendance();
  return { ok: true, message: target.message };
}

// ---------------------------------------------------------------------------
// Headcount capture and attendance goals
// ---------------------------------------------------------------------------

export async function saveAttendanceHeadcountAction(
  input: unknown,
): Promise<ActionResult> {
  const auth = await getActionUser("attendance.record");
  if (!auth.user) return { ok: false, message: auth.error };

  const parsed = attendanceHeadcountSchema.safeParse(input);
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
    .from("service_sessions")
    .update({
      male_count: data.maleCount,
      female_count: data.femaleCount,
      teens_count: data.teensCount,
      children_count: data.childrenCount,
      first_timers_count: data.firstTimersCount ?? null,
    })
    .eq("id", data.sessionId)
    .select("id");

  if (error) {
    return {
      ok: false,
      message: `Could not save the headcount: ${friendlyDbError(error.message, "unknown error")}`,
    };
  }
  if (!updated || updated.length === 0) {
    return {
      ok: false,
      message:
        "That service session could not be found, the register is locked, or your role cannot record attendance.",
    };
  }

  const total =
    data.maleCount + data.femaleCount + data.teensCount + data.childrenCount;
  revalidateAttendance();
  return { ok: true, message: `Headcount saved (${total} total).` };
}

export async function saveAttendanceGoalAction(
  input: unknown,
): Promise<ActionResult> {
  const auth = await getActionUser("attendance.manage_goals");
  if (!auth.user) return { ok: false, message: auth.error };

  const parsed = saveAttendanceGoalSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      message: "Please check the highlighted fields.",
      fieldErrors: zodToFieldErrors(parsed.error),
    };
  }

  const data = parsed.data;
  const serviceTypeId = clean(data.serviceTypeId);
  const notes = clean(data.notes);
  const supabase = await createClient();

  let existingQuery = supabase
    .from("attendance_goals")
    .select("id")
    .eq("metric", data.metric);
  existingQuery = serviceTypeId
    ? existingQuery.eq("service_type_id", serviceTypeId)
    : existingQuery.is("service_type_id", null);
  const { data: existing, error: existingError } =
    await existingQuery.maybeSingle();

  if (existingError) {
    return {
      ok: false,
      message: `Could not check the existing goal: ${friendlyDbError(existingError.message, "unknown error")}`,
    };
  }

  if (existing) {
    const { data: updated, error } = await supabase
      .from("attendance_goals")
      .update({ target_value: data.targetValue, notes })
      .eq("id", existing.id)
      .select("id");
    if (error) {
      return {
        ok: false,
        message: `Could not update the goal: ${friendlyDbError(error.message, "unknown error")}`,
      };
    }
    if (!updated || updated.length === 0) {
      return { ok: false, message: "That goal could not be updated." };
    }
    revalidateAttendance();
    return { ok: true, message: "Attendance goal updated." };
  }

  const { error } = await supabase.from("attendance_goals").insert({
    service_type_id: serviceTypeId,
    metric: data.metric,
    target_value: data.targetValue,
    notes,
  });
  if (error) {
    return {
      ok: false,
      message: `Could not save the goal: ${friendlyDbError(error.message, "unknown error")}`,
    };
  }

  revalidateAttendance();
  return { ok: true, message: "Attendance goal saved." };
}

export async function deleteAttendanceGoalAction(
  input: unknown,
): Promise<ActionResult> {
  const auth = await getActionUser("attendance.manage_goals");
  if (!auth.user) return { ok: false, message: auth.error };

  const parsed = attendanceGoalIdSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      message: "Please check the highlighted fields.",
      fieldErrors: zodToFieldErrors(parsed.error),
    };
  }

  const supabase = await createClient();
  const { data: removed, error } = await supabase
    .from("attendance_goals")
    .delete()
    .eq("id", parsed.data.goalId)
    .select("id");

  if (error) {
    return {
      ok: false,
      message: `Could not delete the goal: ${friendlyDbError(error.message, "unknown error")}`,
    };
  }
  if (!removed || removed.length === 0) {
    return {
      ok: false,
      message: "That goal could not be found or your role cannot delete goals.",
    };
  }

  revalidateAttendance();
  return { ok: true, message: "Attendance goal deleted." };
}

// ---------------------------------------------------------------------------
// Attendance entries
// ---------------------------------------------------------------------------

export async function addAttendanceRecordAction(
  input: unknown,
): Promise<ActionResult> {
  const auth = await getActionUser("attendance.record");
  if (!auth.user) return { ok: false, message: auth.error };

  const parsed = addAttendanceRecordSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      message: "Please check the highlighted fields.",
      fieldErrors: zodToFieldErrors(parsed.error),
    };
  }

  const data = parsed.data;
  const supabase = await createClient();
  const { error } = await supabase.from("attendance_records").insert({
    service_session_id: data.sessionId,
    person_id: data.personId,
    attendance_status: data.attendanceStatus,
    entry_method: "manual",
    notes: clean(data.notes),
  });

  if (error) {
    return {
      ok: false,
      message: `Could not record attendance: ${friendlyDbError(error.message, "unknown error")}`,
    };
  }

  revalidateAttendance(data.personId);
  return { ok: true, message: "Attendance entry recorded." };
}

export async function updateAttendanceRecordAction(
  input: unknown,
): Promise<ActionResult> {
  const auth = await getActionUser("attendance.edit");
  if (!auth.user) return { ok: false, message: auth.error };

  const parsed = updateAttendanceRecordSchema.safeParse(input);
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
    .from("attendance_records")
    .update({ attendance_status: data.attendanceStatus })
    .eq("id", data.recordId)
    .select("id, person_id");

  if (error) {
    return {
      ok: false,
      message: `Could not update the attendance entry: ${friendlyDbError(error.message, "unknown error")}`,
    };
  }
  if (!updated || updated.length === 0) {
    return {
      ok: false,
      message: "That attendance entry could not be found, or the register is locked.",
    };
  }

  revalidateAttendance(updated[0]?.person_id as string | undefined);
  return { ok: true, message: "Attendance entry updated." };
}

export async function removeAttendanceRecordAction(
  input: unknown,
): Promise<ActionResult> {
  const auth = await getActionUser("attendance.edit");
  if (!auth.user) return { ok: false, message: auth.error };

  const parsed = removeAttendanceRecordSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      message: "Please check the highlighted fields.",
      fieldErrors: zodToFieldErrors(parsed.error),
    };
  }

  const supabase = await createClient();
  const { data: removed, error } = await supabase
    .from("attendance_records")
    .delete()
    .eq("id", parsed.data.recordId)
    .select("id");

  if (error) {
    return {
      ok: false,
      message: `Could not remove the attendance entry: ${friendlyDbError(error.message, "unknown error")}`,
    };
  }
  if (!removed || removed.length === 0) {
    return {
      ok: false,
      message: "That attendance entry could not be found, or the register is locked.",
    };
  }

  revalidateAttendance();
  return { ok: true, message: "Attendance entry removed." };
}

export async function recordAttendanceBatchAction(
  input: unknown,
): Promise<
  ActionResult<{ batchId: string; insertedCount: number; skippedCount: number }>
> {
  const auth = await getActionUser("attendance.record");
  if (!auth.user) return { ok: false, message: auth.error };

  const parsed = recordAttendanceBatchSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      message: "Please check the highlighted fields.",
      fieldErrors: zodToFieldErrors(parsed.error),
    };
  }

  const data = parsed.data;
  const supabase = await createClient();
  const { data: result, error } = await supabase.rpc("record_attendance_batch", {
    p_service_session_id: data.sessionId,
    p_person_ids: data.personIds,
    p_attendance_status: data.attendanceStatus,
    p_batch_name: data.batchName,
    p_entry_method: data.entryMethod,
  });

  if (error) {
    return {
      ok: false,
      message: `Could not record the batch: ${friendlyDbError(error.message, "unknown error")}`,
    };
  }

  const rows = (Array.isArray(result) ? result : result ? [result] : []) as {
    batch_id: string;
    inserted_count: number | string;
    skipped_count: number | string;
  }[];
  const row = rows[0];
  if (!row) {
    return { ok: false, message: "The batch was not recorded." };
  }

  const insertedCount = Number(row.inserted_count ?? 0);
  const skippedCount = Number(row.skipped_count ?? 0);
  revalidateAttendance();
  return {
    ok: true,
    message:
      skippedCount > 0
        ? `Added ${insertedCount} attendance ${insertedCount === 1 ? "entry" : "entries"}; ${skippedCount} already on the register ${skippedCount === 1 ? "was" : "were"} skipped.`
        : `Added ${insertedCount} attendance ${insertedCount === 1 ? "entry" : "entries"}.`,
    data: {
      batchId: row.batch_id,
      insertedCount,
      skippedCount,
    },
  };
}

// ---------------------------------------------------------------------------
// New visitor: duplicate check, create person, record attendance
// ---------------------------------------------------------------------------

type RawDuplicate = {
  person_id: string;
  first_name: string;
  last_name: string;
  preferred_name: string | null;
  phone: string | null;
  email: string | null;
  date_of_birth: string | null;
  record_status: string;
  match_reasons: string[] | null;
  match_score: number;
};

async function lookupDuplicates(
  supabase: SupabaseClient,
  input: { firstName?: string; lastName?: string; phone?: string; email?: string },
): Promise<{ duplicates?: DuplicateCandidate[]; error?: string }> {
  const { data, error } = await supabase.rpc("find_person_duplicates", {
    p_first_name: clean(input.firstName),
    p_last_name: clean(input.lastName),
    p_phone: clean(input.phone),
    p_email: clean(input.email),
  });

  if (error) {
    console.error("Duplicate lookup failed:", error.message);
    return { error: "Possible duplicates could not be checked right now." };
  }

  const rows = (data ?? []) as RawDuplicate[];
  return {
    duplicates: rows.map((row) => ({
      personId: row.person_id,
      firstName: row.first_name,
      lastName: row.last_name,
      preferredName: row.preferred_name,
      phone: row.phone,
      email: row.email,
      dateOfBirth: row.date_of_birth,
      recordStatus: row.record_status,
      matchReasons: row.match_reasons ?? [],
      matchScore: row.match_score,
    })),
  };
}

export async function addVisitorAttendanceAction(
  input: unknown,
): Promise<AddVisitorAttendanceResult> {
  const auth = await getActionUser("people.create");
  if (!auth.user) return { ok: false, message: auth.error };
  if (!hasPermission(auth.user, "attendance.record")) {
    return {
      ok: false,
      message: "You need both people.create and attendance.record to add a new visitor.",
    };
  }

  const parsed = addVisitorAttendanceSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      message: "Please check the highlighted fields.",
      fieldErrors: zodToFieldErrors(parsed.error),
    };
  }

  const data = parsed.data;
  const supabase = await createClient();

  // The session must be visible and open for attendance entry.
  const { data: session, error: sessionError } = await supabase
    .from("service_sessions")
    .select("id, attendance_status")
    .eq("id", data.sessionId)
    .maybeSingle();

  if (sessionError) {
    return { ok: false, message: `Could not check the service session: ${sessionError.message}` };
  }
  if (!session) {
    return { ok: false, message: "That service session could not be found." };
  }
  if (session.attendance_status !== "draft" && session.attendance_status !== "submitted") {
    return {
      ok: false,
      message: "This attendance register is locked because the session is complete or cancelled.",
    };
  }

  // Always check on the server; the confirmation flag only lets the
  // administrator proceed after seeing the candidates.
  const duplicateCheck = await lookupDuplicates(supabase, data);
  if (duplicateCheck.error) return { ok: false, message: duplicateCheck.error };
  const duplicates = duplicateCheck.duplicates ?? [];
  if (duplicates.length > 0 && !data.confirmDuplicate) {
    return {
      ok: false,
      code: "possible_duplicates",
      message:
        "Possible duplicate records found. Review them before adding a new person.",
      duplicates,
    };
  }

  const { data: created, error: insertError } = await supabase
    .from("persons")
    .insert({
      first_name: data.firstName,
      last_name: data.lastName,
      phone: clean(data.phone),
      email: clean(data.email),
    })
    .select("id")
    .single();

  if (insertError || !created) {
    return {
      ok: false,
      message: `Could not register the person: ${insertError?.message ?? "unknown error"}`,
    };
  }

  const personId = created.id as string;
  const { error: attendanceError } = await supabase.from("attendance_records").insert({
    service_session_id: data.sessionId,
    person_id: personId,
    attendance_status: "present",
    entry_method: "manual",
  });

  if (attendanceError) {
    revalidatePath("/people");
    revalidatePath(`/people/${personId}`);
    revalidatePath("/dashboard");
    return {
      ok: false,
      code: "partial",
      personId,
      message: `${data.firstName} ${data.lastName} was registered, but attendance could not be recorded: ${attendanceError.message}. Add them to the register from the attendee list or their profile.`,
    };
  }

  revalidateAttendance(personId);
  revalidatePath("/people");
  return {
    ok: true,
    message: `${data.firstName} ${data.lastName} added as a new person and recorded present. Membership was not changed.`,
    personId,
  };
}

// ---------------------------------------------------------------------------
// CSV exports (permission-gated server actions)
// ---------------------------------------------------------------------------

export async function exportRegisterCsvAction(
  input: unknown,
): Promise<AttendanceExportResult> {
  const auth = await getActionUser("attendance.export");
  if (!auth.user) return { ok: false, message: auth.error };

  const parsed = attendanceSessionIdSchema.safeParse(input);
  if (!parsed.success) return { ok: false, message: "Invalid service session reference." };

  const supabase = await createClient();
  const { data: session, error: sessionError } = await supabase
    .from("service_sessions")
    .select(
      "id, service_date, service_title, attendance_status, service_types ( name )",
    )
    .eq("id", parsed.data.sessionId)
    .maybeSingle();

  if (sessionError) {
    return { ok: false, message: `Could not load the service session: ${sessionError.message}` };
  }
  if (!session) return { ok: false, message: "That service session could not be found." };

  const { data: recordRows, error: recordsError } = await supabase
    .from("attendance_records")
    .select(
      `id, service_session_id, person_id, attendance_status, entry_method,
       batch_id, notes, created_at, updated_at,
       persons!attendance_records_person_id_fkey ( first_name, middle_name, last_name, phone )`,
    )
    .eq("service_session_id", parsed.data.sessionId)
    .order("created_at", { ascending: true });

  if (recordsError) {
    return { ok: false, message: `Could not load the register entries: ${recordsError.message}` };
  }

  const records = ((recordRows ?? []) as unknown as Parameters<typeof mapAttendanceRecordJoin>[0][]).map(
    mapAttendanceRecordJoin,
  );
  records.sort((a, b) => a.personName.localeCompare(b.personName));

  const rawSession = session as unknown as {
    service_date: string;
    service_title: string;
    attendance_status: string;
    service_types: { name: string } | { name: string }[] | null;
  };
  const serviceType = Array.isArray(rawSession.service_types)
    ? rawSession.service_types[0]
    : rawSession.service_types;
  const serviceTypeName = serviceType?.name ?? "Service";

  const csv = buildRegisterCsv({
    serviceDate: rawSession.service_date,
    serviceTypeName,
    serviceTitle: rawSession.service_title,
    sessionStatus: rawSession.attendance_status,
    records: records.map((record) => ({
      personName: record.personName,
      personPhone: record.personPhone,
      attendanceStatus: record.attendanceStatus,
      entryMethod: record.entryMethod,
      notes: record.notes,
      createdAt: record.createdAt,
    })),
  });

  return {
    ok: true,
    fileName: buildRegisterFileName(rawSession.service_date, serviceTypeName),
    csv,
  };
}

export async function exportAttendanceReportAction(
  input: unknown,
): Promise<AttendanceExportResult> {
  const auth = await getActionUser("attendance.export");
  if (!auth.user) return { ok: false, message: auth.error };

  const parsed = attendanceReportFiltersSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      message: parsed.error.issues[0]?.message ?? "Check the report filters.",
    };
  }

  const dateFrom = clean(parsed.data.dateFrom);
  const dateTo = clean(parsed.data.dateTo);
  const serviceTypeId = clean(parsed.data.serviceTypeId);
  const supabase = await createClient();

  let serviceTypeName: string | null = null;
  if (serviceTypeId) {
    const { data: serviceType, error: typeError } = await supabase
      .from("service_types")
      .select("name")
      .eq("id", serviceTypeId)
      .maybeSingle();
    if (typeError) return { ok: false, message: `Could not load the service type: ${typeError.message}` };
    if (!serviceType) return { ok: false, message: "That service type could not be found." };
    serviceTypeName = serviceType.name as string;
  }

  const [overviewResult, sessionsResult] = await Promise.all([
    supabase.rpc("get_attendance_overview", {
      p_date_from: dateFrom,
      p_date_to: dateTo,
      p_service_type_id: serviceTypeId,
    }),
    supabase.rpc("get_attendance_session_summaries", {
      p_date_from: dateFrom,
      p_date_to: dateTo,
      p_service_type_id: serviceTypeId,
      p_status: "complete",
      p_limit: null,
    }),
  ]);

  if (overviewResult.error) {
    return { ok: false, message: `Could not build the report: ${overviewResult.error.message}` };
  }
  if (sessionsResult.error) {
    return { ok: false, message: `Could not load report sessions: ${sessionsResult.error.message}` };
  }

  const overviewRow = ((overviewResult.data ?? []) as RawOverviewRow[])[0] ?? null;
  const summary = mapOverviewRow(overviewRow);
  const sessions: AttendanceSessionSummary[] = (
    (sessionsResult.data ?? []) as RawSessionSummaryRow[]
  ).map(mapSessionSummaryRow);

  const csv = buildReportCsv({
    dateFrom,
    dateTo,
    serviceTypeName,
    generatedAt: new Date().toISOString(),
    summary,
    sessions,
  });

  return {
    ok: true,
    fileName: buildReportFileName(dateFrom, dateTo),
    csv,
  };
}
