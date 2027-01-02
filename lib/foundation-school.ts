import type {
  DiscipleshipSchoolType,
  FsAttendanceStatus,
  FsClassStatus,
  FsCompletionState,
  FsEnrolmentStatus,
  FsGraduationStatus,
  FsLessonStatus,
  FsStudentStatus,
  FsVerificationStatus,
} from "@/lib/foundation-school-types";

export const DISCIPLESHIP_SCHOOL_OPTIONS: {
  value: DiscipleshipSchoolType;
  label: string;
}[] = [
  { value: "new_members_school", label: "New Members School" },
  { value: "foundation_school", label: "Foundation School" },
  { value: "school_of_discipleship", label: "School of Discipleship" },
];

export const DISCIPLESHIP_SCHOOL_LABELS: Record<
  DiscipleshipSchoolType,
  string
> = {
  new_members_school: "New Members School",
  foundation_school: "Foundation School",
  school_of_discipleship: "School of Discipleship",
};

export const DISCIPLESHIP_SCHOOL_BADGE: Record<
  DiscipleshipSchoolType,
  string
> = {
  new_members_school: "border-sky-200 bg-sky-50 text-sky-800",
  foundation_school: "border-purple-200 bg-purple-50 text-purple-800",
  school_of_discipleship: "border-amber-200 bg-amber-50 text-amber-800",
};

export function discipleshipSchoolLabel(value: string | null | undefined) {
  return (
    DISCIPLESHIP_SCHOOL_LABELS[value as DiscipleshipSchoolType] ??
    "Foundation School"
  );
}

export const FS_CLASS_STATUS_LABELS: Record<FsClassStatus, string> = {
  planned: "Planned",
  in_progress: "In progress",
  completed: "Completed",
  cancelled: "Cancelled",
};

export const FS_CLASS_STATUS_BADGE: Record<FsClassStatus, string> = {
  planned: "border-amber-200 bg-amber-50 text-amber-800",
  in_progress: "border-sky-200 bg-sky-50 text-sky-800",
  completed: "border-emerald-200 bg-emerald-50 text-emerald-700",
  cancelled: "border-slate-200 bg-slate-100 text-slate-600",
};

export const FS_STUDENT_STATUS_LABELS: Record<FsStudentStatus, string> = {
  enrolled: "Enrolled",
  active: "Active",
  deferred: "Deferred",
  withdrawn: "Withdrawn",
  completed: "Completed",
};

export const FS_STUDENT_STATUS_BADGE: Record<FsStudentStatus, string> = {
  enrolled: "border-purple-200 bg-purple-50 text-purple-800",
  active: "border-sky-200 bg-sky-50 text-sky-800",
  deferred: "border-amber-200 bg-amber-50 text-amber-800",
  withdrawn: "border-slate-200 bg-slate-100 text-slate-600",
  completed: "border-emerald-200 bg-emerald-50 text-emerald-700",
};

export const FS_ENROLMENT_STATUS_LABELS: Record<FsEnrolmentStatus, string> = {
  pending: "Pending confirmation",
  confirmed: "Confirmed",
};

export const FS_ENROLMENT_STATUS_BADGE: Record<FsEnrolmentStatus, string> = {
  pending: "border-amber-200 bg-amber-50 text-amber-800",
  confirmed: "border-emerald-200 bg-emerald-50 text-emerald-700",
};

export const FS_COMPLETION_STATE_LABELS: Record<FsCompletionState, string> = {
  not_started: "Not started",
  in_progress: "In progress",
  completed: "Completed",
  incomplete: "Incomplete",
};

export const FS_LESSON_STATUS_LABELS: Record<FsLessonStatus, string> = {
  scheduled: "Scheduled",
  completed: "Completed",
  cancelled: "Cancelled",
};

export const FS_ATTENDANCE_STATUS_LABELS: Record<FsAttendanceStatus, string> = {
  present: "Present",
  absent: "Absent",
  excused: "Excused",
};

export const FS_ATTENDANCE_STATUS_BADGE: Record<FsAttendanceStatus, string> = {
  present: "border-emerald-200 bg-emerald-50 text-emerald-700",
  absent: "border-rose-200 bg-rose-50 text-rose-700",
  excused: "border-amber-200 bg-amber-50 text-amber-800",
};

export const FS_VERIFICATION_LABELS: Record<FsVerificationStatus, string> = {
  pending: "Pending approval",
  verified: "Verified",
};

export const FS_VERIFICATION_BADGE: Record<FsVerificationStatus, string> = {
  pending: "border-amber-200 bg-amber-50 text-amber-800",
  verified: "border-emerald-200 bg-emerald-50 text-emerald-700",
};

export const FS_GRADUATION_STATUS_LABELS: Record<FsGraduationStatus, string> = {
  graduated: "Graduated",
  deferred: "Deferred",
  revoked: "Revoked",
};
