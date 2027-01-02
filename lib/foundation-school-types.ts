export const DISCIPLESHIP_SCHOOL_TYPES = [
  "new_members_school",
  "foundation_school",
  "school_of_discipleship",
] as const;

export type DiscipleshipSchoolType =
  (typeof DISCIPLESHIP_SCHOOL_TYPES)[number];

export type FsClassStatus = "planned" | "in_progress" | "completed" | "cancelled";

export type FsStudentStatus =
  | "enrolled"
  | "active"
  | "deferred"
  | "withdrawn"
  | "completed";

export type FsEnrolmentStatus = "pending" | "confirmed";

export type FsCompletionState =
  | "not_started"
  | "in_progress"
  | "completed"
  | "incomplete";

export type FsLessonStatus = "scheduled" | "completed" | "cancelled";

export type FsAttendanceStatus = "present" | "absent" | "excused";

export type FsVerificationStatus = "pending" | "verified";

export type FsGraduationStatus = "graduated" | "deferred" | "revoked";

export type FsClassRow = {
  id: string;
  className: string;
  classLevel: string;
  schoolType: DiscipleshipSchoolType;
  description: string | null;
  facilitatorId: string | null;
  facilitatorName: string | null;
  startDate: string;
  endDate: string | null;
  status: FsClassStatus;
  createdAt: string;
};

export type FsStudentRow = {
  id: string;
  personId: string;
  schoolType: DiscipleshipSchoolType;
  personName: string;
  personPhone: string | null;
  enrolmentNumber: string;
  enrolmentDate: string;
  classId: string;
  className: string;
  studentStatus: FsStudentStatus;
  completionStatus: FsCompletionState;
  enrolmentStatus: FsEnrolmentStatus;
  enrolledByName: string | null;
  confirmedByName: string | null;
  confirmedAt: string | null;
  notes: string | null;
  createdAt: string;
};

export type FsLessonRow = {
  id: string;
  classId: string;
  className: string;
  schoolType: DiscipleshipSchoolType;
  lessonTitle: string;
  lessonDate: string;
  facilitatorId: string | null;
  facilitatorName: string | null;
  lessonStatus: FsLessonStatus;
  notes: string | null;
  createdAt: string;
};

export type FsAttendanceRow = {
  id: string;
  studentId: string;
  schoolType: DiscipleshipSchoolType;
  studentName: string;
  enrolmentNumber: string;
  lessonId: string;
  lessonTitle: string;
  lessonDate: string;
  attendanceStatus: FsAttendanceStatus;
  notes: string | null;
  createdAt: string;
};

export type FsAssessmentRow = {
  id: string;
  studentId: string;
  studentName: string;
  classId: string;
  className: string;
  schoolType: DiscipleshipSchoolType;
  assessmentName: string;
  assessmentDate: string;
  score: string | null;
  remarks: string | null;
  createdAt: string;
};

export type FsCompletionRow = {
  id: string;
  studentId: string;
  personId: string;
  studentName: string;
  enrolmentNumber: string;
  className: string;
  schoolType: DiscipleshipSchoolType;
  completionDate: string;
  completionStatus: "completed" | "incomplete";
  verificationStatus: FsVerificationStatus;
  approvedByName: string | null;
  approvedAt: string | null;
  remarks: string | null;
  createdAt: string;
};

export type FsGraduateRow = {
  id: string;
  studentId: string;
  personId: string;
  studentName: string;
  enrolmentNumber: string;
  className: string;
  schoolType: DiscipleshipSchoolType;
  graduationDate: string;
  graduationStatus: FsGraduationStatus;
  certificateReference: string | null;
  createdAt: string;
};
