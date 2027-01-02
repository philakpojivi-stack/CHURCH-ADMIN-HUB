import type { Metadata } from "next";

import { FoundationSchoolWorkspace } from "@/components/foundation-school/foundation-school-workspace";
import { PageHeader } from "@/components/layout/page-header";
import { getCellMinistryMemberProgress } from "@/lib/cells-data";
import { SUPER_ADMIN_ROLE_NAME } from "@/lib/access";
import {
  canConfirmStudentEnrolment,
  canManageDiscipleshipClasses,
  hasAnyPermission,
  hasPermission,
  hasRole,
} from "@/lib/auth/permissions";
import { requirePermission } from "@/lib/auth/session";
import type { UserOption } from "@/lib/evangelism-types";
import type {
  DiscipleshipSchoolType,
  FsAssessmentRow,
  FsAttendanceRow,
  FsAttendanceStatus,
  FsClassRow,
  FsClassStatus,
  FsCompletionRow,
  FsCompletionState,
  FsEnrolmentStatus,
  FsGraduateRow,
  FsGraduationStatus,
  FsLessonRow,
  FsLessonStatus,
  FsStudentRow,
  FsStudentStatus,
  FsVerificationStatus,
} from "@/lib/foundation-school-types";
import { getWorkspaceDefaults } from "@/lib/settings-runtime";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Discipleship Schools" };

type NameJoin = { full_name: string } | { full_name: string }[] | null;
type PersonJoin =
  | { first_name: string; last_name: string; phone: string | null }
  | { first_name: string; last_name: string; phone: string | null }[]
  | null;
type ClassJoin =
  | { class_name: string; school_type: string }
  | { class_name: string; school_type: string }[]
  | null;
type StudentJoin =
  | {
      person_id: string;
      enrolment_number: string;
      person: PersonJoin;
      fs_class: ClassJoin;
    }
  | {
      person_id: string;
      enrolment_number: string;
      person: PersonJoin;
      fs_class: ClassJoin;
    }[]
  | null;
type LessonJoin =
  | { lesson_title: string; lesson_date: string }
  | { lesson_title: string; lesson_date: string }[]
  | null;

function single<T>(val: T | T[] | null | undefined): T | null {
  if (!val) return null;
  return Array.isArray(val) ? (val[0] ?? null) : val;
}

export default async function DiscipleshipSchoolsPage() {
  const user = await requirePermission("foundation_school.view");
  const supabase = await createClient();
  const todayIso = new Date().toISOString().slice(0, 10);
  const canViewPeople = hasPermission(user, "people.view");
  const isSuperAdmin = hasRole(user, SUPER_ADMIN_ROLE_NAME);
  const workspaceDefaults = await getWorkspaceDefaults(supabase);

  const [
    classesRes,
    studentsRes,
    lessonsRes,
    attendanceRes,
    assessmentsRes,
    completionsRes,
    graduatesRes,
    peopleRes,
    usersRes,
    cellMembers,
  ] = await Promise.all([
    supabase
      .from("foundation_school_classes")
      .select(
        "id, class_name, class_level, school_type, description, facilitator_id, start_date, end_date, status, created_at, facilitator:users!foundation_school_classes_facilitator_id_fkey(full_name)",
      )
      .order("start_date", { ascending: false })
      .limit(100),
    supabase
      .from("foundation_school_students")
      .select(
        "id, person_id, enrolment_number, enrolment_date, class_id, student_status, completion_status, enrolment_status, enrolled_by, confirmed_by, confirmed_at, notes, created_at, person:persons(first_name, last_name, phone), fs_class:foundation_school_classes(class_name, school_type), enrolled_by_user:users!foundation_school_students_enrolled_by_fkey(full_name), confirmed_by_user:users!foundation_school_students_confirmed_by_fkey(full_name)",
      )
      .order("enrolment_date", { ascending: false })
      .limit(500),
    supabase
      .from("foundation_school_lessons")
      .select(
        "id, class_id, lesson_title, lesson_date, facilitator_id, lesson_status, notes, created_at, fs_class:foundation_school_classes(class_name, school_type), facilitator:users!foundation_school_lessons_facilitator_id_fkey(full_name)",
      )
      .order("lesson_date", { ascending: false })
      .limit(300),
    supabase
      .from("foundation_school_attendance")
      .select(
        "id, student_id, lesson_id, attendance_status, notes, created_at, student:foundation_school_students(person_id, enrolment_number, person:persons(first_name, last_name, phone), fs_class:foundation_school_classes(class_name, school_type)), lesson:foundation_school_lessons(lesson_title, lesson_date)",
      )
      .order("created_at", { ascending: false })
      .limit(500),
    supabase
      .from("foundation_school_assessments")
      .select(
        "id, student_id, class_id, assessment_name, assessment_date, score, remarks, created_at, student:foundation_school_students(person_id, enrolment_number, person:persons(first_name, last_name, phone)), fs_class:foundation_school_classes(class_name, school_type)",
      )
      .order("assessment_date", { ascending: false })
      .limit(300),
    supabase
      .from("foundation_school_completions")
      .select(
        "id, student_id, completion_date, completion_status, verification_status, approved_at, remarks, created_at, student:foundation_school_students(person_id, enrolment_number, person:persons(first_name, last_name, phone), fs_class:foundation_school_classes(class_name, school_type)), approver:users!foundation_school_completions_approved_by_fkey(full_name)",
      )
      .order("completion_date", { ascending: false })
      .limit(300),
    supabase
      .from("foundation_school_graduates")
      .select(
        "id, student_id, graduation_date, graduation_status, certificate_reference, created_at, student:foundation_school_students(person_id, enrolment_number, person:persons(first_name, last_name, phone), fs_class:foundation_school_classes(class_name, school_type))",
      )
      .order("graduation_date", { ascending: false })
      .limit(300),
    canViewPeople
      ? supabase
          .from("persons")
          .select("id, first_name, last_name, phone")
          .eq("record_status", "active")
          .order("first_name", { ascending: true })
          .limit(1000)
      : Promise.resolve({ data: [], error: null }),
    supabase
      .from("users")
      .select("id, full_name, email")
      .eq("account_status", "active")
      .order("full_name", { ascending: true })
      .limit(200),
    getCellMinistryMemberProgress(),
  ]);

  const classes: FsClassRow[] = (classesRes.data ?? []).map((r) => ({
    id: r.id,
    className: r.class_name,
    classLevel: r.class_level,
    schoolType: (r.school_type as DiscipleshipSchoolType) ?? "foundation_school",
    description: r.description,
    facilitatorId: r.facilitator_id,
    facilitatorName: single(r.facilitator as NameJoin)?.full_name ?? null,
    startDate: r.start_date,
    endDate: r.end_date,
    status: r.status as FsClassStatus,
    createdAt: r.created_at,
  }));

  const students: FsStudentRow[] = (studentsRes.data ?? []).map((r) => {
    const p = single(r.person as PersonJoin);
    const c = single(r.fs_class as ClassJoin);
    return {
      id: r.id,
      personId: r.person_id,
      schoolType: (c?.school_type as DiscipleshipSchoolType) ?? "foundation_school",
      personName: p
        ? `${p.first_name} ${p.last_name}`.trim()
        : "Unknown person",
      personPhone: p?.phone ?? null,
      enrolmentNumber: r.enrolment_number,
      enrolmentDate: r.enrolment_date,
      classId: r.class_id,
      className: c?.class_name ?? "Class",
      studentStatus: r.student_status as FsStudentStatus,
      completionStatus: r.completion_status as FsCompletionState,
      enrolmentStatus:
        (r.enrolment_status as FsEnrolmentStatus | undefined) ?? "confirmed",
      enrolledByName: single(r.enrolled_by_user as NameJoin)?.full_name ?? null,
      confirmedByName: single(r.confirmed_by_user as NameJoin)?.full_name ?? null,
      confirmedAt: r.confirmed_at ?? null,
      notes: r.notes,
      createdAt: r.created_at,
    };
  });

  const lessons: FsLessonRow[] = (lessonsRes.data ?? []).map((r) => {
    const c = single(r.fs_class as ClassJoin);
    return {
    id: r.id,
    classId: r.class_id,
    className: c?.class_name ?? "Class",
    schoolType: (c?.school_type as DiscipleshipSchoolType) ?? "foundation_school",
    lessonTitle: r.lesson_title,
    lessonDate: r.lesson_date,
    facilitatorId: r.facilitator_id,
    facilitatorName: single(r.facilitator as NameJoin)?.full_name ?? null,
    lessonStatus: r.lesson_status as FsLessonStatus,
    notes: r.notes,
    createdAt: r.created_at,
  };
  });

  const attendance: FsAttendanceRow[] = (attendanceRes.data ?? []).map((r) => {
    const s = single(r.student as StudentJoin);
    const p = single(s?.person);
    const l = single(r.lesson as LessonJoin);
    const c = single(s?.fs_class);
    return {
      id: r.id,
      studentId: r.student_id,
      schoolType: (c?.school_type as DiscipleshipSchoolType) ?? "foundation_school",
      studentName: p
        ? `${p.first_name} ${p.last_name}`.trim()
        : "Unknown student",
      enrolmentNumber: s?.enrolment_number ?? "—",
      lessonId: r.lesson_id,
      lessonTitle: l?.lesson_title ?? "Lesson",
      lessonDate: l?.lesson_date ?? "",
      attendanceStatus: r.attendance_status as FsAttendanceStatus,
      notes: r.notes,
      createdAt: r.created_at,
    };
  });

  const assessments: FsAssessmentRow[] = (assessmentsRes.data ?? []).map(
    (r) => {
      const s = single(r.student as StudentJoin);
      const p = single(s?.person);
      const c = single(r.fs_class as ClassJoin);
      return {
        id: r.id,
        studentId: r.student_id,
        studentName: p
          ? `${p.first_name} ${p.last_name}`.trim()
          : "Unknown student",
        classId: r.class_id,
        className: c?.class_name ?? "Class",
        schoolType: (c?.school_type as DiscipleshipSchoolType) ?? "foundation_school",
        assessmentName: r.assessment_name,
        assessmentDate: r.assessment_date,
        score: r.score,
        remarks: r.remarks,
        createdAt: r.created_at,
      };
    },
  );

  const completions: FsCompletionRow[] = (completionsRes.data ?? []).map(
    (r) => {
      const s = single(r.student as StudentJoin);
      const p = single(s?.person);
      const c = single(s?.fs_class);
      return {
        id: r.id,
        studentId: r.student_id,
        personId: s?.person_id ?? "",
        studentName: p
          ? `${p.first_name} ${p.last_name}`.trim()
          : "Unknown student",
        enrolmentNumber: s?.enrolment_number ?? "—",
        className: c?.class_name ?? "Class",
        schoolType: (c?.school_type as DiscipleshipSchoolType) ?? "foundation_school",
        completionDate: r.completion_date,
        completionStatus: r.completion_status as "completed" | "incomplete",
        verificationStatus: r.verification_status as FsVerificationStatus,
        approvedByName: single(r.approver as NameJoin)?.full_name ?? null,
        approvedAt: r.approved_at,
        remarks: r.remarks,
        createdAt: r.created_at,
      };
    },
  );

  const graduates: FsGraduateRow[] = (graduatesRes.data ?? []).map((r) => {
    const s = single(r.student as StudentJoin);
    const p = single(s?.person);
    const c = single(s?.fs_class);
    return {
      id: r.id,
      studentId: r.student_id,
      personId: s?.person_id ?? "",
      studentName: p
        ? `${p.first_name} ${p.last_name}`.trim()
        : "Unknown student",
      enrolmentNumber: s?.enrolment_number ?? "—",
      className: c?.class_name ?? "Class",
      schoolType: (c?.school_type as DiscipleshipSchoolType) ?? "foundation_school",
      graduationDate: r.graduation_date,
      graduationStatus: r.graduation_status as FsGraduationStatus,
      certificateReference: r.certificate_reference,
      createdAt: r.created_at,
    };
  });

  // Administrators with People access can pick any active person. Restricted
  // ministry users (Cell Leaders, Discipleship & Foundation School Manager)
  // enrol only from their visible Cell Ministry members.
  const people = canViewPeople
    ? (peopleRes.data ?? []).map((p) => ({
        id: p.id,
        fullName: `${p.first_name} ${p.last_name}`.trim(),
        phone: p.phone,
      }))
    : cellMembers
        .flatMap((m) =>
          m.personId
            ? [
                {
                  id: m.personId,
                  fullName: m.fullName,
                  phone: m.phone,
                },
              ]
            : [],
        )
        .sort((a, b) => a.fullName.localeCompare(b.fullName));

  const users: UserOption[] = (usersRes.data ?? []).map((u) => ({
    id: u.id,
    fullName: u.full_name,
    email: u.email,
  }));

  return (
    <div className="space-y-6">
      <PageHeader
        title="Discipleship Schools"
        description="Manage New Members School, Foundation School and School of Discipleship classes, enrolments, lessons, attendance, assessments, completions and graduates."
      />
      <FoundationSchoolWorkspace
        classes={classes}
        students={students}
        lessons={lessons}
        attendance={attendance}
        assessments={assessments}
        completions={completions}
        graduates={graduates}
        people={people}
        users={users}
        cellMembers={cellMembers}
        canViewPeople={canViewPeople}
        isSuperAdmin={isSuperAdmin}
        canManageClasses={canManageDiscipleshipClasses(user)}
        canManageStudents={hasPermission(
          user,
          "foundation_school.manage_students",
        )}
        canEnrolStudents={hasAnyPermission(user, [
          "foundation_school.manage_students",
          "foundation_school.enrol_students",
        ])}
        canConfirmEnrolments={canConfirmStudentEnrolment(user)}
        canRecordAttendance={hasPermission(
          user,
          "foundation_school.record_attendance",
        )}
        canVerifyCompletion={hasPermission(
          user,
          "foundation_school.verify_completion",
        )}
        defaultSettings={workspaceDefaults.foundationSchool}
        todayIso={todayIso}
      />
    </div>
  );
}
