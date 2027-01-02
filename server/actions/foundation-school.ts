"use server";

import { revalidatePath } from "next/cache";

import { zodToFieldErrors, type ActionResult } from "@/lib/action-result";
import {
  canConfirmStudentEnrolment,
  canManageDiscipleshipClasses,
  hasPermission,
  isDiscipleshipSchoolManager,
} from "@/lib/auth/permissions";
import { getActionUser } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import {
  MINISTRY_REGISTRATION_SCOPE_ERROR,
  canRegisterMinistryPerson,
} from "@/server/ministry-registration";
import {
  fsAssessmentSchema,
  fsAttendanceSchema,
  fsClassSchema,
  fsCompletionSchema,
  fsConfirmStudentEnrolmentSchema,
  fsGraduateSchema,
  fsLessonSchema,
  fsNewStudentEnrolmentSchema,
  fsStudentSchema,
  fsVerifyCompletionSchema,
} from "@/lib/validation/foundation-school";

function clean(value: string | undefined | null): string | null {
  const trimmed = (value ?? "").trim();
  return trimmed === "" ? null : trimmed;
}

function revalidateFs(personId?: string) {
  revalidatePath("/foundation-school");
  revalidatePath("/cells");
  revalidatePath("/dashboard");
  if (personId) revalidatePath(`/people/${personId}`);
}

export async function saveFsClassAction(
  input: unknown,
): Promise<ActionResult<{ id: string }>> {
  const auth = await getActionUser("foundation_school.manage_classes");
  if (!auth.user) return { ok: false, message: auth.error };
  if (!canManageDiscipleshipClasses(auth.user)) {
    return {
      ok: false,
      message:
        "Only the Discipleship and Foundation School Manager can create or edit classes.",
    };
  }

  const parsed = fsClassSchema.safeParse(input);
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
    school_type: data.schoolType,
    class_name: data.className,
    class_level: data.classLevel,
    description: clean(data.description),
    facilitator_id: clean(data.facilitatorId),
    start_date: data.startDate,
    end_date: clean(data.endDate),
    status: data.status,
  };

  if (data.id) {
    const { error } = await supabase
      .from("foundation_school_classes")
      .update(payload)
      .eq("id", data.id);
    if (error) {
      return { ok: false, message: error.message || "Could not update class." };
    }
    revalidateFs();
    return { ok: true, message: "Class updated.", data: { id: data.id } };
  }

  const { data: created, error } = await supabase
    .from("foundation_school_classes")
    .insert(payload)
    .select("id")
    .single();

  if (error || !created) {
    return { ok: false, message: error?.message || "Could not create class." };
  }

  revalidateFs();
  return { ok: true, message: "Class cohort created.", data: { id: created.id } };
}

export async function saveFsStudentAction(
  input: unknown,
): Promise<ActionResult<{ id: string }>> {
  const auth = await getActionUser([
    "foundation_school.manage_students",
    "foundation_school.enrol_students",
  ]);
  if (!auth.user) return { ok: false, message: auth.error };

  const parsed = fsStudentSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      message: "Please check the highlighted fields.",
      fieldErrors: zodToFieldErrors(parsed.error),
    };
  }

  const data = parsed.data;
  if (data.id && !hasPermission(auth.user, "foundation_school.manage_students")) {
    return {
      ok: false,
      message:
        "Only the Discipleship and Foundation School Manager or an administrator can edit student records.",
    };
  }

  const supabase = await createClient();

  // The Discipleship and Foundation School Manager can edit any student,
  // including new non-member students enrolled through the new-student flow.
  // New existing-person enrolments still follow the Cell Ministry scope.
  const scopeAllowed =
    (data.id && isDiscipleshipSchoolManager(auth.user)) ||
    (await canRegisterMinistryPerson(supabase, auth.user, data.personId));

  if (!scopeAllowed) {
    return { ok: false, message: MINISTRY_REGISTRATION_SCOPE_ERROR };
  }

  if (data.id) {
    const { error } = await supabase
      .from("foundation_school_students")
      .update({
        enrolment_date: data.enrolmentDate,
        class_id: data.classId,
        student_status: data.studentStatus,
        completion_status: data.completionStatus,
        notes: clean(data.notes),
      })
      .eq("id", data.id);
    if (error) {
      return { ok: false, message: error.message || "Could not update student." };
    }
    revalidateFs(data.personId);
    return { ok: true, message: "Student record updated.", data: { id: data.id } };
  }

  const { data: created, error } = await supabase
    .from("foundation_school_students")
    .insert({
      person_id: data.personId,
      class_id: data.classId,
      enrolment_date: data.enrolmentDate,
      student_status: data.studentStatus,
      completion_status: data.completionStatus,
      notes: clean(data.notes),
    })
    .select("id")
    .single();

  if (error || !created) {
    const msg = /duplicate key|unique/i.test(error?.message ?? "")
      ? "This person is already enrolled in the selected class cohort."
      : error?.message || "Could not enrol student.";
    return { ok: false, message: msg };
  }

  revalidateFs(data.personId);
  const needsConfirmation = !isDiscipleshipSchoolManager(auth.user);
  return {
    ok: true,
    message: needsConfirmation
      ? "Student enrolled. Pending Discipleship Manager confirmation."
      : "Student enrolled.",
    data: { id: created.id },
  };
}

export async function enrolNewFsStudentAction(
  input: unknown,
): Promise<ActionResult<{ id: string }>> {
  const auth = await getActionUser([
    "foundation_school.manage_students",
    "foundation_school.enrol_students",
  ]);
  if (!auth.user) return { ok: false, message: auth.error };

  const parsed = fsNewStudentEnrolmentSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      message: "Please check the highlighted fields.",
      fieldErrors: zodToFieldErrors(parsed.error),
    };
  }

  const data = parsed.data;
  const supabase = await createClient();
  const { data: created, error } = await supabase.rpc("enrol_new_fs_student", {
    p_first_name: data.firstName,
    p_last_name: data.lastName,
    p_phone: clean(data.phone) ?? "",
    p_email: clean(data.email) ?? "",
    p_class_id: data.classId,
    p_enrolment_date: data.enrolmentDate,
    p_notes: clean(data.notes) ?? "",
  });

  if (error || !created) {
    return {
      ok: false,
      message: error?.message || "Could not enrol new student.",
    };
  }

  revalidateFs();
  const needsConfirmation = !isDiscipleshipSchoolManager(auth.user);
  return {
    ok: true,
    message: needsConfirmation
      ? "New student enrolled. Pending Discipleship Manager confirmation."
      : "New student enrolled.",
    data: { id: String(created) },
  };
}

export async function confirmFsStudentEnrolmentAction(
  input: unknown,
): Promise<ActionResult> {
  const auth = await getActionUser("foundation_school.manage_students");
  if (!auth.user) return { ok: false, message: auth.error };
  if (!canConfirmStudentEnrolment(auth.user)) {
    return {
      ok: false,
      message:
        "Only the Discipleship and Foundation School Manager can confirm student enrolments.",
    };
  }

  const parsed = fsConfirmStudentEnrolmentSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, message: "Invalid student enrolment." };
  }

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("foundation_school_students")
    .update({ enrolment_status: "confirmed" })
    .eq("id", parsed.data.id)
    .eq("enrolment_status", "pending")
    .select("id")
    .maybeSingle();

  if (error) {
    return {
      ok: false,
      message: error.message || "Could not confirm student enrolment.",
    };
  }
  if (!data) {
    return {
      ok: false,
      message: "This enrolment is already confirmed or no longer exists.",
    };
  }

  revalidateFs();
  return { ok: true, message: "Student enrolment confirmed." };
}

export async function saveFsLessonAction(
  input: unknown,
): Promise<ActionResult<{ id: string }>> {
  const auth = await getActionUser("foundation_school.manage_classes");
  if (!auth.user) return { ok: false, message: auth.error };
  if (!canManageDiscipleshipClasses(auth.user)) {
    return {
      ok: false,
      message:
        "Only the Discipleship and Foundation School Manager can create or edit lessons.",
    };
  }

  const parsed = fsLessonSchema.safeParse(input);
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
    class_id: data.classId,
    lesson_title: data.lessonTitle,
    lesson_date: data.lessonDate,
    facilitator_id: clean(data.facilitatorId),
    lesson_status: data.lessonStatus,
    notes: clean(data.notes),
  };

  if (data.id) {
    const { error } = await supabase
      .from("foundation_school_lessons")
      .update(payload)
      .eq("id", data.id);
    if (error) {
      return { ok: false, message: error.message || "Could not update lesson." };
    }
    revalidateFs();
    return { ok: true, message: "Lesson updated.", data: { id: data.id } };
  }

  const { data: created, error } = await supabase
    .from("foundation_school_lessons")
    .insert(payload)
    .select("id")
    .single();

  if (error || !created) {
    return { ok: false, message: error?.message || "Could not create lesson." };
  }

  revalidateFs();
  return { ok: true, message: "Lesson scheduled.", data: { id: created.id } };
}

export async function recordFsAttendanceAction(
  input: unknown,
): Promise<ActionResult> {
  const auth = await getActionUser("foundation_school.record_attendance");
  if (!auth.user) return { ok: false, message: auth.error };

  const parsed = fsAttendanceSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      message: "Please check the highlighted fields.",
      fieldErrors: zodToFieldErrors(parsed.error),
    };
  }

  const data = parsed.data;
  const supabase = await createClient();
  const { error } = await supabase.from("foundation_school_attendance").upsert(
    {
      student_id: data.studentId,
      lesson_id: data.lessonId,
      attendance_status: data.attendanceStatus,
      notes: clean(data.notes),
    },
    { onConflict: "student_id,lesson_id" },
  );

  if (error) {
    return { ok: false, message: error.message || "Could not save attendance." };
  }

  revalidateFs();
  return { ok: true, message: "Lesson attendance saved." };
}

export async function recordFsAssessmentAction(
  input: unknown,
): Promise<ActionResult<{ id: string }>> {
  const auth = await getActionUser("foundation_school.view");
  if (!auth.user) return { ok: false, message: auth.error };

  const allowed =
    hasPermission(auth.user, "foundation_school.manage_students") ||
    hasPermission(auth.user, "foundation_school.manage_classes");
  if (!allowed) {
    return {
      ok: false,
      message: "You do not have permission to record assessments.",
    };
  }

  const parsed = fsAssessmentSchema.safeParse(input);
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
    .from("foundation_school_assessments")
    .insert({
      student_id: data.studentId,
      class_id: data.classId,
      assessment_name: data.assessmentName,
      assessment_date: data.assessmentDate,
      score: clean(data.score),
      remarks: clean(data.remarks),
    })
    .select("id")
    .single();

  if (error || !created) {
    return { ok: false, message: error?.message || "Could not save assessment." };
  }

  revalidateFs();
  return { ok: true, message: "Assessment recorded.", data: { id: created.id } };
}

export async function recordFsCompletionAction(
  input: unknown,
): Promise<ActionResult<{ id: string }>> {
  const auth = await getActionUser("foundation_school.manage_students");
  if (!auth.user) return { ok: false, message: auth.error };

  const parsed = fsCompletionSchema.safeParse(input);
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
    .from("foundation_school_completions")
    .insert({
      student_id: data.studentId,
      completion_date: data.completionDate,
      completion_status: data.completionStatus,
      remarks: clean(data.remarks),
    })
    .select("id")
    .single();

  if (error || !created) {
    const msg = /duplicate key|unique/i.test(error?.message ?? "")
      ? "A completion record already exists for this student."
      : error?.message || "Could not record completion.";
    return { ok: false, message: msg };
  }

  revalidateFs();
  return { ok: true, message: "Completion submitted for verification.", data: { id: created.id } };
}

export async function verifyFsCompletionAction(
  input: unknown,
): Promise<ActionResult> {
  const auth = await getActionUser("foundation_school.verify_completion");
  if (!auth.user) return { ok: false, message: auth.error };

  const parsed = fsVerifyCompletionSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, message: "Invalid verification request." };
  }

  const supabase = await createClient();
  const { error } = await supabase
    .from("foundation_school_completions")
    .update({ verification_status: parsed.data.verificationStatus })
    .eq("id", parsed.data.id);

  if (error) {
    return { ok: false, message: error.message || "Could not verify completion." };
  }

  revalidateFs();
  return { ok: true, message: "Completion verification updated." };
}

export async function recordFsGraduateAction(
  input: unknown,
): Promise<ActionResult<{ id: string }>> {
  const auth = await getActionUser("foundation_school.verify_completion");
  if (!auth.user) return { ok: false, message: auth.error };

  const parsed = fsGraduateSchema.safeParse(input);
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
    .from("foundation_school_graduates")
    .insert({
      student_id: data.studentId,
      graduation_date: data.graduationDate,
      graduation_status: data.graduationStatus,
      certificate_reference: clean(data.certificateReference),
    })
    .select("id")
    .single();

  if (error || !created) {
    const msg = /duplicate key|unique/i.test(error?.message ?? "")
      ? "A graduate record already exists for this student enrolment."
      : error?.message || "Could not record graduate.";
    return { ok: false, message: msg };
  }

  revalidateFs();
  return { ok: true, message: "Graduate recorded.", data: { id: created.id } };
}
