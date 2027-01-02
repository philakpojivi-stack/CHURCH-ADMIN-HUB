"use client";

import { useRouter } from "next/navigation";
import { useMemo, useState, useTransition } from "react";
import {
  Award,
  BookOpen,
  CheckCircle2,
  ClipboardCheck,
  Eye,
  GraduationCap,
  Pencil,
  Plus,
  Search,
  UserPlus,
} from "lucide-react";
import { toast } from "sonner";

import {
  BaptismStatusBadge,
  WorkflowStatusBadge,
} from "@/components/cells/member-progress-badges";
import { PersonReference } from "@/components/people/person-reference";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Textarea } from "@/components/ui/textarea";
import { formatDateShort } from "@/lib/format";
import {
  DISCIPLESHIP_SCHOOL_BADGE,
  DISCIPLESHIP_SCHOOL_LABELS,
  DISCIPLESHIP_SCHOOL_OPTIONS,
  FS_ATTENDANCE_STATUS_BADGE,
  FS_ATTENDANCE_STATUS_LABELS,
  FS_CLASS_STATUS_BADGE,
  FS_CLASS_STATUS_LABELS,
  FS_COMPLETION_STATE_LABELS,
  FS_ENROLMENT_STATUS_BADGE,
  FS_ENROLMENT_STATUS_LABELS,
  FS_GRADUATION_STATUS_LABELS,
  FS_LESSON_STATUS_LABELS,
  FS_STUDENT_STATUS_BADGE,
  FS_STUDENT_STATUS_LABELS,
  FS_VERIFICATION_BADGE,
  FS_VERIFICATION_LABELS,
  discipleshipSchoolLabel,
} from "@/lib/foundation-school";
import type {
  DiscipleshipSchoolType,
  FsAssessmentRow,
  FsAttendanceRow,
  FsAttendanceStatus,
  FsClassRow,
  FsClassStatus,
  FsCompletionRow,
  FsCompletionState,
  FsGraduateRow,
  FsGraduationStatus,
  FsLessonRow,
  FsLessonStatus,
  FsStudentRow,
  FsStudentStatus,
} from "@/lib/foundation-school-types";
import type { CellMinistryMemberProgress } from "@/lib/cells-types";
import type { UserOption } from "@/lib/evangelism-types";
import type { FoundationSchoolSettings } from "@/lib/settings-types";
import {
  confirmFsStudentEnrolmentAction,
  enrolNewFsStudentAction,
  recordFsAssessmentAction,
  recordFsAttendanceAction,
  recordFsCompletionAction,
  recordFsGraduateAction,
  saveFsClassAction,
  saveFsLessonAction,
  saveFsStudentAction,
  verifyFsCompletionAction,
} from "@/server/actions/foundation-school";

type PersonOption = {
  id: string;
  fullName: string;
  phone: string | null;
};

type TabKey =
  | "overview"
  | "backend"
  | "cell_members"
  | "classes"
  | "students"
  | "lessons"
  | "attendance"
  | "assessments"
  | "completions";

type Props = {
  classes: FsClassRow[];
  students: FsStudentRow[];
  lessons: FsLessonRow[];
  attendance: FsAttendanceRow[];
  assessments: FsAssessmentRow[];
  completions: FsCompletionRow[];
  graduates: FsGraduateRow[];
  people: PersonOption[];
  users: UserOption[];
  cellMembers: CellMinistryMemberProgress[];
  canViewPeople: boolean;
  isSuperAdmin: boolean;
  canManageClasses: boolean;
  canManageStudents: boolean;
  canEnrolStudents: boolean;
  canConfirmEnrolments: boolean;
  canRecordAttendance: boolean;
  canVerifyCompletion: boolean;
  defaultSettings: FoundationSchoolSettings;
  todayIso: string;
};

function matchesSchoolFilter(
  filter: DiscipleshipSchoolType | "all",
  school: DiscipleshipSchoolType,
): boolean {
  return filter === "all" || filter === school;
}

function SchoolBadge({ school }: { school: DiscipleshipSchoolType }) {
  return (
    <Badge
      variant="outline"
      className={`font-normal ${DISCIPLESHIP_SCHOOL_BADGE[school]}`}
    >
      {DISCIPLESHIP_SCHOOL_LABELS[school]}
    </Badge>
  );
}

const TABS: Array<{ key: TabKey; label: string }> = [
  { key: "overview", label: "Overview" },
  { key: "backend", label: "Member Backend" },
  { key: "cell_members", label: "Cell Members" },
  { key: "classes", label: "Classes" },
  { key: "students", label: "Students" },
  { key: "lessons", label: "Lessons" },
  { key: "attendance", label: "Attendance" },
  { key: "assessments", label: "Assessments" },
  { key: "completions", label: "Completions & Graduates" },
];

export function FoundationSchoolWorkspace({
  classes,
  students,
  lessons,
  attendance,
  assessments,
  completions,
  graduates,
  people,
  users,
  cellMembers,
  canViewPeople,
  isSuperAdmin,
  canManageClasses,
  canManageStudents,
  canEnrolStudents,
  canConfirmEnrolments,
  canRecordAttendance,
  canVerifyCompletion,
  defaultSettings,
  todayIso,
}: Props) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [tab, setTab] = useState<TabKey>("overview");
  const [search, setSearch] = useState("");
  const [schoolFilter, setSchoolFilter] = useState<
    DiscipleshipSchoolType | "all"
  >("all");

  const [classOpen, setClassOpen] = useState(false);
  const [editingClass, setEditingClass] = useState<FsClassRow | null>(null);

  const [studentOpen, setStudentOpen] = useState(false);
  const [editingStudent, setEditingStudent] = useState<FsStudentRow | null>(
    null,
  );
  const [studentDefaultPersonId, setStudentDefaultPersonId] = useState("");
  const [studentDialogMode, setStudentDialogMode] = useState<
    "existing" | "new"
  >("existing");

  const [lessonOpen, setLessonOpen] = useState(false);
  const [editingLesson, setEditingLesson] = useState<FsLessonRow | null>(null);

  const [attOpen, setAttOpen] = useState(false);
  const [assessOpen, setAssessOpen] = useState(false);
  const [compOpen, setCompOpen] = useState(false);
  const [gradOpen, setGradOpen] = useState(false);
  const [backendStudent, setBackendStudent] = useState<FsStudentRow | null>(
    null,
  );

  const visibleTabs = useMemo(
    () =>
      isSuperAdmin
        ? TABS
        : TABS.filter((item) => item.key !== "backend"),
    [isSuperAdmin],
  );
  const isCellLeaderEnroller =
    canEnrolStudents &&
    !canManageClasses &&
    !canManageStudents &&
    !canRecordAttendance &&
    !canVerifyCompletion;
  const isViewOnlyTracker =
    !canEnrolStudents &&
    !canManageClasses &&
    !canManageStudents &&
    !canRecordAttendance &&
    !canVerifyCompletion;

  const needle = search.trim().toLowerCase();

  const filteredClasses = useMemo(
    () =>
      classes.filter(
        (c) =>
          matchesSchoolFilter(schoolFilter, c.schoolType) &&
          (!needle ||
            c.className.toLowerCase().includes(needle) ||
            c.classLevel.toLowerCase().includes(needle) ||
            (c.facilitatorName ?? "").toLowerCase().includes(needle)),
      ),
    [classes, schoolFilter, needle],
  );

  const filteredStudents = useMemo(
    () =>
      students.filter(
        (s) =>
          matchesSchoolFilter(schoolFilter, s.schoolType) &&
          (!needle ||
            s.personName.toLowerCase().includes(needle) ||
            s.enrolmentNumber.toLowerCase().includes(needle) ||
            s.className.toLowerCase().includes(needle)),
      ),
    [students, schoolFilter, needle],
  );

  const filteredLessons = useMemo(
    () =>
      lessons.filter(
        (l) =>
          matchesSchoolFilter(schoolFilter, l.schoolType) &&
          (!needle ||
            l.lessonTitle.toLowerCase().includes(needle) ||
            l.className.toLowerCase().includes(needle)),
      ),
    [lessons, schoolFilter, needle],
  );

  const filteredAttendance = useMemo(
    () =>
      attendance.filter(
        (a) =>
          matchesSchoolFilter(schoolFilter, a.schoolType) &&
          (!needle ||
            a.studentName.toLowerCase().includes(needle) ||
            a.lessonTitle.toLowerCase().includes(needle)),
      ),
    [attendance, schoolFilter, needle],
  );

  const filteredAssessments = useMemo(
    () =>
      assessments.filter(
        (a) =>
          matchesSchoolFilter(schoolFilter, a.schoolType) &&
          (!needle ||
            a.studentName.toLowerCase().includes(needle) ||
            a.className.toLowerCase().includes(needle) ||
            a.assessmentName.toLowerCase().includes(needle)),
      ),
    [assessments, schoolFilter, needle],
  );

  const filteredCompletions = useMemo(
    () =>
      completions.filter(
        (c) =>
          matchesSchoolFilter(schoolFilter, c.schoolType) &&
          (!needle ||
            c.studentName.toLowerCase().includes(needle) ||
            c.className.toLowerCase().includes(needle)),
      ),
    [completions, schoolFilter, needle],
  );

  const filteredGraduates = useMemo(
    () =>
      graduates.filter(
        (g) =>
          matchesSchoolFilter(schoolFilter, g.schoolType) &&
          (!needle ||
            g.studentName.toLowerCase().includes(needle) ||
            g.className.toLowerCase().includes(needle)),
      ),
    [graduates, schoolFilter, needle],
  );

  const filteredCellMembers = useMemo(
    () =>
      cellMembers.filter(
        (m) =>
          !needle ||
          m.fullName.toLowerCase().includes(needle) ||
          m.cellName.toLowerCase().includes(needle) ||
          (m.phone ?? "").toLowerCase().includes(needle),
      ),
    [cellMembers, needle],
  );

  const studentsByPerson = useMemo(() => {
    const map = new Map<string, FsStudentRow[]>();
    for (const student of students) {
      const list = map.get(student.personId) ?? [];
      list.push(student);
      map.set(student.personId, list);
    }
    return map;
  }, [students]);

  const cellMemberPersonIds = useMemo(
    () =>
      new Set(
        cellMembers
          .map((m) => m.personId)
          .filter((personId): personId is string => Boolean(personId)),
      ),
    [cellMembers],
  );

  function canEditStudent(personId: string): boolean {
    return (
      canManageStudents &&
      (canConfirmEnrolments ||
        canViewPeople ||
        cellMemberPersonIds.has(personId))
    );
  }

  function openStudentEnrolment(options: {
    mode?: "existing" | "new";
    personId?: string;
    student?: FsStudentRow | null;
  }) {
    setStudentDefaultPersonId(options.personId ?? "");
    setEditingStudent(options.student ?? null);
    setStudentDialogMode(options.student ? "existing" : (options.mode ?? "existing"));
    setStudentOpen(true);
  }

  const attendanceCountByStudent = useMemo(() => {
    const map = new Map<string, number>();
    for (const a of attendance) {
      if (a.attendanceStatus === "present") {
        map.set(a.studentId, (map.get(a.studentId) ?? 0) + 1);
      }
    }
    return map;
  }, [attendance]);

  const classLessonCounts = useMemo(() => {
    const map = new Map<string, { total: number; completed: number }>();
    for (const lesson of lessons) {
      if (lesson.lessonStatus === "cancelled") continue;
      const current = map.get(lesson.classId) ?? { total: 0, completed: 0 };
      current.total += 1;
      if (lesson.lessonStatus === "completed") current.completed += 1;
      map.set(lesson.classId, current);
    }
    return map;
  }, [lessons]);

  const assessmentsByStudent = useMemo(() => {
    const map = new Map<string, FsAssessmentRow[]>();
    for (const assessment of assessments) {
      const list = map.get(assessment.studentId) ?? [];
      list.push(assessment);
      map.set(assessment.studentId, list);
    }
    return map;
  }, [assessments]);

  const completionByStudent = useMemo(() => {
    const map = new Map<string, FsCompletionRow>();
    for (const completion of completions) {
      map.set(completion.studentId, completion);
    }
    return map;
  }, [completions]);

  const graduateByStudent = useMemo(() => {
    const map = new Map<string, FsGraduateRow>();
    for (const graduate of graduates) {
      map.set(graduate.studentId, graduate);
    }
    return map;
  }, [graduates]);

  const unenrolledCellMembers = useMemo(
    () =>
      filteredCellMembers.filter(
        (member) =>
          !member.personId || !studentsByPerson.has(member.personId),
      ),
    [filteredCellMembers, studentsByPerson],
  );

  function handleConfirmEnrolment(id: string) {
    startTransition(async () => {
      const res = await confirmFsStudentEnrolmentAction({ id });
      if (!res.ok) {
        toast.error(res.message);
        return;
      }
      toast.success(res.message ?? "Student enrolment confirmed.");
      router.refresh();
    });
  }

  function handleVerifyCompletion(id: string, status: "verified" | "pending") {
    startTransition(async () => {
      const res = await verifyFsCompletionAction({
        id,
        verificationStatus: status,
      });
      if (!res.ok) {
        toast.error(res.message);
        return;
      }
      toast.success(res.message ?? "Verification updated.");
      router.refresh();
    });
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border/80 pb-3">
        <div className="flex flex-wrap gap-1.5">
          {visibleTabs.map((t) => (
            <button
              key={t.key}
              type="button"
              onClick={() => setTab(t.key)}
              className={`rounded-lg px-3 py-2 text-sm font-medium transition-colors ${
                tab === t.key
                  ? "bg-primary text-primary-foreground shadow-xs"
                  : "text-muted-foreground hover:bg-muted hover:text-foreground"
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap gap-2">
          {canManageClasses && (
            <>
              <Button
                variant="outline"
                size="sm"
                onClick={() => {
                  setEditingClass(null);
                  setClassOpen(true);
                }}
              >
                <Plus className="mr-1.5 size-4" />
                New class
              </Button>
              <Button
                variant="outline"
                size="sm"
                onClick={() => {
                  setEditingLesson(null);
                  setLessonOpen(true);
                }}
              >
                <BookOpen className="mr-1.5 size-4" />
                New lesson
              </Button>
            </>
          )}
          {canEnrolStudents && (
            <>
              <Button
                size="sm"
                onClick={() => openStudentEnrolment({ mode: "existing" })}
              >
                <UserPlus className="mr-1.5 size-4" />
                Enrol student
              </Button>
              <Button
                variant="outline"
                size="sm"
                onClick={() => openStudentEnrolment({ mode: "new" })}
              >
                <Plus className="mr-1.5 size-4" />
                New student
              </Button>
            </>
          )}
          {canRecordAttendance && (
            <Button
              variant="outline"
              size="sm"
              onClick={() => setAttOpen(true)}
            >
              <ClipboardCheck className="mr-1.5 size-4" />
              Record attendance
            </Button>
          )}
        </div>
      </div>

      {!canManageStudents && canVerifyCompletion ? (
        <Alert>
          <CheckCircle2 className="size-4" />
          <AlertTitle>Review and approval access</AlertTitle>
          <AlertDescription>
            Your role reviews and verifies Discipleship Schools records. The
            Discipleship &amp; Foundation School Manager creates classes and
            lessons, manages students and confirms enrolments submitted by Cell
            Leaders. Super Administrators can see every enrolled member&apos;s
            backend record and verify completions.
          </AlertDescription>
        </Alert>
      ) : null}

      {isCellLeaderEnroller ? (
        <Alert>
          <CheckCircle2 className="size-4" />
          <AlertTitle>Cell Leader enrolment access</AlertTitle>
          <AlertDescription>
            You can enrol your Cell Ministry members and new students who are
            not yet church members. New classes and lessons are created only by
            the Discipleship &amp; Foundation School Manager, who also confirms
            your enrolments. Attendance, assessments and completions are
            managed by the Discipleship team.
          </AlertDescription>
        </Alert>
      ) : null}

      {isViewOnlyTracker ? (
        <Alert>
          <CheckCircle2 className="size-4" />
          <AlertTitle>View-only progress tracker</AlertTitle>
          <AlertDescription>
            Your role tracks member progress here and in Cell Ministry. Only
            the Discipleship &amp; Foundation School Manager creates classes
            and lessons, manages students, records attendance and assessments,
            and submits completions.
          </AlertDescription>
        </Alert>
      ) : null}

      {tab !== "overview" && tab !== "cell_members" ? (
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => setSchoolFilter("all")}
            className={`rounded-full border px-3 py-1 text-xs font-medium transition-colors ${
              schoolFilter === "all"
                ? "border-primary bg-primary text-primary-foreground"
                : "border-border text-muted-foreground hover:bg-muted"
            }`}
          >
            All schools
          </button>
          {DISCIPLESHIP_SCHOOL_OPTIONS.map((option) => (
            <button
              key={option.value}
              type="button"
              onClick={() => setSchoolFilter(option.value)}
              className={`rounded-full border px-3 py-1 text-xs font-medium transition-colors ${
                schoolFilter === option.value
                  ? "border-primary bg-primary text-primary-foreground"
                  : "border-border text-muted-foreground hover:bg-muted"
              }`}
            >
              {option.label}
            </button>
          ))}
        </div>
      ) : null}

      {tab === "overview" && (
        <>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <Card>
              <CardHeader className="pb-2">
                <CardDescription>Class cohorts</CardDescription>
                <CardTitle className="text-2xl">{classes.length}</CardTitle>
              </CardHeader>
              <CardContent className="text-xs text-muted-foreground">
                {classes.filter((c) => c.status === "in_progress").length} in
                progress
              </CardContent>
            </Card>
            <Card>
              <CardHeader className="pb-2">
                <CardDescription>Enrolled students</CardDescription>
                <CardTitle className="text-2xl">{students.length}</CardTitle>
              </CardHeader>
              <CardContent className="text-xs text-muted-foreground">
                Preserves history across cohorts
              </CardContent>
            </Card>
            <Card>
              <CardHeader className="pb-2">
                <CardDescription>Scheduled lessons</CardDescription>
                <CardTitle className="text-2xl">{lessons.length}</CardTitle>
              </CardHeader>
              <CardContent className="text-xs text-muted-foreground">
                {lessons.filter((l) => l.lessonStatus === "completed").length}{" "}
                completed
              </CardContent>
            </Card>
            <Card>
              <CardHeader className="pb-2">
                <CardDescription>Graduates</CardDescription>
                <CardTitle className="text-2xl">{graduates.length}</CardTitle>
              </CardHeader>
              <CardContent className="text-xs text-muted-foreground">
                {
                  completions.filter(
                    (c) => c.verificationStatus === "pending",
                  ).length
                }{" "}
                completions pending approval
              </CardContent>
            </Card>
          </div>
          <div className="grid gap-4 sm:grid-cols-3">
            {DISCIPLESHIP_SCHOOL_OPTIONS.map((option) => {
              const schoolStudents = students.filter(
                (s) => s.schoolType === option.value,
              );
              return (
                <Card key={option.value}>
                  <CardHeader className="pb-2">
                    <CardDescription>{option.label}</CardDescription>
                    <CardTitle className="text-2xl">
                      {schoolStudents.length}
                    </CardTitle>
                  </CardHeader>
                  <CardContent className="text-xs text-muted-foreground">
                    {
                      schoolStudents.filter(
                        (s) => s.studentStatus === "completed",
                      ).length
                    }{" "}
                    completed ·{" "}
                    {
                      classes.filter(
                        (c) => c.schoolType === option.value,
                      ).length
                    }{" "}
                    classes
                  </CardContent>
                </Card>
              );
            })}
          </div>
        </>
      )}

      {tab !== "overview" && (
        <div className="relative max-w-md">
          <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by member, cell, enrolment # or class..."
            className="pl-9"
          />
        </div>
      )}

      {tab === "backend" && isSuperAdmin && (
        <div className="space-y-6">
          <Card>
            <CardHeader>
              <CardTitle className="text-base">
                Enrolled Members Backend
              </CardTitle>
              <CardDescription>
                Full backend record for every Discipleship Schools enrolment,
                newest first. Completions generated automatically when all
                class lessons are completed and attended remain pending for
                Super Administrator verification.
              </CardDescription>
            </CardHeader>
            <CardContent>
              {filteredStudents.length === 0 ? (
                <p className="py-6 text-center text-sm text-muted-foreground">
                  No enrolled students found.
                </p>
              ) : (
                <div className="overflow-x-auto">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>School</TableHead>
                        <TableHead>Enrolment</TableHead>
                        <TableHead>Member</TableHead>
                        <TableHead>Class</TableHead>
                        <TableHead>Lessons</TableHead>
                        <TableHead>Assessments</TableHead>
                        <TableHead>Student Status</TableHead>
                        <TableHead>Enrolment Confirmation</TableHead>
                        <TableHead>Completion</TableHead>
                        <TableHead>Verification</TableHead>
                        <TableHead>Graduate</TableHead>
                        <TableHead className="text-right">Backend</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {filteredStudents.map((s) => {
                        const lessonCounts = classLessonCounts.get(s.classId) ?? {
                          total: 0,
                          completed: 0,
                        };
                        const presentLessons =
                          attendanceCountByStudent.get(s.id) ?? 0;
                        const completion = completionByStudent.get(s.id);
                        const graduate = graduateByStudent.get(s.id);
                        return (
                          <TableRow key={s.id}>
                            <TableCell>
                              <SchoolBadge school={s.schoolType} />
                            </TableCell>
                            <TableCell>
                              <div className="font-mono text-xs">
                                {s.enrolmentNumber}
                              </div>
                              <div className="text-xs text-muted-foreground">
                                {formatDateShort(s.enrolmentDate)}
                              </div>
                            </TableCell>
                            <TableCell>
                              <PersonReference
                                personId={s.personId}
                                canViewPeople={canViewPeople}
                              >
                                {s.personName}
                              </PersonReference>
                              {s.personPhone ? (
                                <div className="text-xs text-muted-foreground">
                                  {s.personPhone}
                                </div>
                              ) : null}
                            </TableCell>
                            <TableCell>{s.className}</TableCell>
                            <TableCell className="text-xs">
                              <div>{presentLessons} present</div>
                              <div className="text-muted-foreground">
                                {lessonCounts.completed}/{lessonCounts.total}{" "}
                                lessons completed
                              </div>
                            </TableCell>
                            <TableCell>
                              {assessmentsByStudent.get(s.id)?.length ?? 0}
                            </TableCell>
                            <TableCell>
                              <Badge
                                variant="outline"
                                className={
                                  FS_STUDENT_STATUS_BADGE[s.studentStatus]
                                }
                              >
                                {FS_STUDENT_STATUS_LABELS[s.studentStatus]}
                              </Badge>
                            </TableCell>
                            <TableCell>
                              <Badge
                                variant="outline"
                                className={
                                  FS_ENROLMENT_STATUS_BADGE[s.enrolmentStatus]
                                }
                              >
                                {FS_ENROLMENT_STATUS_LABELS[s.enrolmentStatus]}
                              </Badge>
                            </TableCell>
                            <TableCell>
                              {FS_COMPLETION_STATE_LABELS[s.completionStatus]}
                            </TableCell>
                            <TableCell>
                              {completion ? (
                                <Badge
                                  variant="outline"
                                  className={
                                    FS_VERIFICATION_BADGE[
                                      completion.verificationStatus
                                    ]
                                  }
                                >
                                  {
                                    FS_VERIFICATION_LABELS[
                                      completion.verificationStatus
                                    ]
                                  }
                                </Badge>
                              ) : (
                                <span className="text-xs text-muted-foreground">
                                  Not submitted
                                </span>
                              )}
                            </TableCell>
                            <TableCell>
                              {graduate
                                ? FS_GRADUATION_STATUS_LABELS[
                                    graduate.graduationStatus
                                  ]
                                : "—"}
                            </TableCell>
                            <TableCell className="text-right">
                              <Button
                                size="sm"
                                variant="outline"
                                onClick={() => setBackendStudent(s)}
                              >
                                <Eye className="mr-1 size-3.5" />
                                View backend
                              </Button>
                            </TableCell>
                          </TableRow>
                        );
                      })}
                    </TableBody>
                  </Table>
                </div>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="text-base">
                Registered Members Not Yet Through Schools
              </CardTitle>
              <CardDescription>
                Members registered in Cell Ministry who have not enrolled in
                New Members School, Foundation School or School of
                Discipleship yet. Their progress is tracked from registration
                and updates automatically when school records are added.
              </CardDescription>
            </CardHeader>
            <CardContent>
              {unenrolledCellMembers.length === 0 ? (
                <p className="py-6 text-center text-sm text-muted-foreground">
                  Every registered Cell Ministry member is enrolled in a
                  Discipleship School.
                </p>
              ) : (
                <div className="overflow-x-auto">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Member</TableHead>
                        <TableHead>Cell</TableHead>
                        <TableHead>Registered</TableHead>
                        <TableHead>New Members School</TableHead>
                        <TableHead>Foundation School</TableHead>
                        <TableHead>School of Discipleship</TableHead>
                        <TableHead>Overall</TableHead>
                        <TableHead>Baptism</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {unenrolledCellMembers.map((m) => (
                        <TableRow key={m.memberId}>
                          <TableCell>
                            <PersonReference
                              personId={m.personId ?? ""}
                              canViewPeople={canViewPeople}
                            >
                              {m.fullName}
                            </PersonReference>
                            {m.phone ? (
                              <div className="text-xs text-muted-foreground">
                                {m.phone}
                              </div>
                            ) : null}
                          </TableCell>
                          <TableCell className="text-sm text-muted-foreground">
                            {m.cellName}
                          </TableCell>
                          <TableCell className="text-sm text-muted-foreground">
                            {formatDateShort(m.memberSince)}
                          </TableCell>
                          <TableCell>
                            <WorkflowStatusBadge
                              status={m.newMembersSchoolStatus}
                            />
                          </TableCell>
                          <TableCell>
                            <WorkflowStatusBadge
                              status={m.foundationSchoolStatus}
                            />
                          </TableCell>
                          <TableCell>
                            <WorkflowStatusBadge
                              status={m.discipleshipClassStatus}
                            />
                          </TableCell>
                          <TableCell>
                            <WorkflowStatusBadge
                              status={m.discipleshipSchoolsStatus}
                            />
                          </TableCell>
                          <TableCell>
                            <BaptismStatusBadge status={m.baptismStatus} />
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      )}

      {tab === "cell_members" && (
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Cell Ministry Members</CardTitle>
            <CardDescription>
              Every member added in Cell Ministry is linked to the central
              people register and appears here. New Members School, Foundation
              School, School of Discipleship and Baptism progress stays in sync
              with enrolled student records, completions and graduations.
            </CardDescription>
          </CardHeader>
          <CardContent>
            {filteredCellMembers.length === 0 ? (
              <p className="py-6 text-center text-sm text-muted-foreground">
                No Cell Ministry members found.
              </p>
            ) : (
              <div className="overflow-x-auto">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Member</TableHead>
                      <TableHead>Cell</TableHead>
                      <TableHead>New Members School</TableHead>
                      <TableHead>Foundation School</TableHead>
                      <TableHead>School of Discipleship</TableHead>
                      <TableHead>Overall</TableHead>
                      <TableHead>Baptism</TableHead>
                      <TableHead>School Enrolments</TableHead>
                      {canEnrolStudents && <TableHead className="w-32" />}
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {filteredCellMembers.map((m) => {
                      const enrolled = m.personId
                        ? studentsByPerson.get(m.personId) ?? []
                        : [];
                      return (
                        <TableRow key={m.memberId}>
                          <TableCell>
                            <PersonReference
                              personId={m.personId ?? ""}
                              canViewPeople={canViewPeople}
                            >
                              {m.fullName}
                            </PersonReference>
                            {m.phone ? (
                              <div className="text-xs text-muted-foreground">
                                {m.phone}
                              </div>
                            ) : null}
                          </TableCell>
                          <TableCell className="text-sm text-muted-foreground">
                            {m.cellName}
                          </TableCell>
                          <TableCell>
                            <WorkflowStatusBadge
                              status={m.newMembersSchoolStatus}
                            />
                          </TableCell>
                          <TableCell>
                            <WorkflowStatusBadge
                              status={m.foundationSchoolStatus}
                            />
                          </TableCell>
                          <TableCell>
                            <WorkflowStatusBadge
                              status={m.discipleshipClassStatus}
                            />
                          </TableCell>
                          <TableCell>
                            <WorkflowStatusBadge
                              status={m.discipleshipSchoolsStatus}
                            />
                          </TableCell>
                          <TableCell>
                            <BaptismStatusBadge status={m.baptismStatus} />
                          </TableCell>
                          <TableCell>
                            {enrolled.length > 0 ? (
                              <div className="space-y-2">
                                {enrolled.map((student) => (
                                  <div key={student.id} className="space-y-1">
                                    <div className="text-sm text-foreground">
                                      {student.className}
                                    </div>
                                    <div className="flex flex-wrap items-center gap-1">
                                      <SchoolBadge
                                        school={student.schoolType}
                                      />
                                      <Badge
                                        variant="outline"
                                        className={
                                          FS_STUDENT_STATUS_BADGE[
                                            student.studentStatus
                                          ]
                                        }
                                      >
                                        {
                                          FS_STUDENT_STATUS_LABELS[
                                            student.studentStatus
                                          ]
                                        }
                                      </Badge>
                                      {student.enrolmentStatus === "pending" && (
                                        <Badge
                                          variant="outline"
                                          className={
                                            FS_ENROLMENT_STATUS_BADGE.pending
                                          }
                                        >
                                          {
                                            FS_ENROLMENT_STATUS_LABELS[
                                              student.enrolmentStatus
                                            ]
                                          }
                                        </Badge>
                                      )}
                                    </div>
                                  </div>
                                ))}
                              </div>
                            ) : (
                              <span className="text-xs text-muted-foreground">
                                Not enrolled
                              </span>
                            )}
                          </TableCell>
                          {canEnrolStudents && (
                            <TableCell>
                              <div className="flex flex-col gap-1">
                                {enrolled.map((student) =>
                                  canEditStudent(student.personId) ? (
                                    <Button
                                      key={student.id}
                                      variant="ghost"
                                      size="sm"
                                      className="justify-start"
                                      onClick={() =>
                                        openStudentEnrolment({
                                          student,
                                          mode: "existing",
                                        })
                                      }
                                      title={`Edit ${student.className}`}
                                    >
                                      <Pencil className="mr-1 size-3.5" />
                                      {discipleshipSchoolLabel(
                                        student.schoolType,
                                      )}
                                    </Button>
                                  ) : student.enrolmentStatus === "pending" &&
                                    canConfirmEnrolments ? (
                                    <Button
                                      key={student.id}
                                      variant="outline"
                                      size="sm"
                                      className="justify-start"
                                      disabled={pending}
                                      onClick={() =>
                                        handleConfirmEnrolment(student.id)
                                      }
                                      title={`Confirm ${student.className}`}
                                    >
                                      <CheckCircle2 className="mr-1 size-3.5" />
                                      Confirm
                                    </Button>
                                  ) : (
                                    <div
                                      key={student.id}
                                      className="px-2 py-1 text-xs text-muted-foreground"
                                    >
                                      {discipleshipSchoolLabel(
                                        student.schoolType,
                                      )}
                                    </div>
                                  ),
                                )}
                                <Button
                                  variant="outline"
                                  size="sm"
                                  disabled={!m.personId || classes.length === 0}
                                  title={
                                    classes.length === 0
                                      ? "Create a class cohort first"
                                      : undefined
                                  }
                                  onClick={() =>
                                    openStudentEnrolment({
                                      mode: "existing",
                                      personId: m.personId ?? "",
                                    })
                                  }
                                >
                                  <UserPlus className="mr-1 size-3.5" />
                                  Enrol
                                </Button>
                              </div>
                            </TableCell>
                          )}
                        </TableRow>
                      );
                    })}
                  </TableBody>
                </Table>
              </div>
            )}
          </CardContent>
        </Card>
      )}

      {tab === "classes" && (
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Class Cohorts</CardTitle>
            <CardDescription>
              New Members School, Foundation School and School of Discipleship
              cohorts and assigned facilitators.
            </CardDescription>
          </CardHeader>
          <CardContent>
            {filteredClasses.length === 0 ? (
              <p className="py-6 text-center text-sm text-muted-foreground">
                No Discipleship School classes found.
              </p>
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>School</TableHead>
                    <TableHead>Class Name</TableHead>
                    <TableHead>Level</TableHead>
                    <TableHead>Dates</TableHead>
                    <TableHead>Facilitator</TableHead>
                    <TableHead>Status</TableHead>
                    {canManageClasses && <TableHead className="w-16" />}
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filteredClasses.map((c) => (
                    <TableRow key={c.id}>
                      <TableCell>
                        <SchoolBadge school={c.schoolType} />
                      </TableCell>
                      <TableCell className="font-medium">{c.className}</TableCell>
                      <TableCell>{c.classLevel}</TableCell>
                      <TableCell>
                        {formatDateShort(c.startDate)}
                        {c.endDate ? ` – ${formatDateShort(c.endDate)}` : ""}
                      </TableCell>
                      <TableCell>{c.facilitatorName ?? "—"}</TableCell>
                      <TableCell>
                        <Badge
                          variant="outline"
                          className={FS_CLASS_STATUS_BADGE[c.status]}
                        >
                          {FS_CLASS_STATUS_LABELS[c.status]}
                        </Badge>
                      </TableCell>
                      {canManageClasses && (
                        <TableCell>
                          <Button
                            variant="ghost"
                            size="icon"
                            onClick={() => {
                              setEditingClass(c);
                              setClassOpen(true);
                            }}
                          >
                            <Pencil className="size-4" />
                          </Button>
                        </TableCell>
                      )}
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
          </CardContent>
        </Card>
      )}

      {tab === "students" && (
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Students & Progress</CardTitle>
            <CardDescription>
              Each enrolment links to the central people register and preserves
              cohort history.
            </CardDescription>
          </CardHeader>
          <CardContent>
            {filteredStudents.length === 0 ? (
              <p className="py-6 text-center text-sm text-muted-foreground">
                No enrolled students found.
              </p>
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>School</TableHead>
                    <TableHead>Enrolment #</TableHead>
                    <TableHead>Student</TableHead>
                    <TableHead>Class Cohort</TableHead>
                    <TableHead>Present Lessons</TableHead>
                    <TableHead>Student Status</TableHead>
                    <TableHead>Enrolment Confirmation</TableHead>
                    <TableHead>Completion</TableHead>
                    {canManageStudents && <TableHead className="w-16" />}
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filteredStudents.map((s) => (
                    <TableRow key={s.id}>
                      <TableCell>
                        <SchoolBadge school={s.schoolType} />
                      </TableCell>
                      <TableCell className="font-mono text-xs">
                        {s.enrolmentNumber}
                      </TableCell>
                      <TableCell>
                        <PersonReference
                          personId={s.personId}
                          canViewPeople={canViewPeople}
                        >
                          {s.personName}
                        </PersonReference>
                      </TableCell>
                      <TableCell>{s.className}</TableCell>
                      <TableCell>
                        {attendanceCountByStudent.get(s.id) ?? 0}
                      </TableCell>
                      <TableCell>
                        <Badge
                          variant="outline"
                          className={FS_STUDENT_STATUS_BADGE[s.studentStatus]}
                        >
                          {FS_STUDENT_STATUS_LABELS[s.studentStatus]}
                        </Badge>
                      </TableCell>
                      <TableCell>
                        <div className="flex flex-wrap items-center gap-1">
                          <Badge
                            variant="outline"
                            className={
                              FS_ENROLMENT_STATUS_BADGE[s.enrolmentStatus]
                            }
                          >
                            {FS_ENROLMENT_STATUS_LABELS[s.enrolmentStatus]}
                          </Badge>
                          {s.enrolmentStatus === "pending" &&
                            canConfirmEnrolments && (
                              <Button
                                size="sm"
                                variant="outline"
                                disabled={pending}
                                onClick={() => handleConfirmEnrolment(s.id)}
                              >
                                <CheckCircle2 className="mr-1 size-3.5" />
                                Confirm
                              </Button>
                            )}
                        </div>
                      </TableCell>
                      <TableCell>
                        {FS_COMPLETION_STATE_LABELS[s.completionStatus]}
                      </TableCell>
                      {canManageStudents && (
                        <TableCell>
                          {canEditStudent(s.personId) ? (
                            <Button
                              variant="ghost"
                              size="icon"
                              onClick={() =>
                                openStudentEnrolment({
                                  student: s,
                                  mode: "existing",
                                })
                              }
                              title={`Edit ${s.className}`}
                            >
                              <Pencil className="size-4" />
                            </Button>
                          ) : null}
                        </TableCell>
                      )}
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}

            {canEnrolStudents && unenrolledCellMembers.length > 0 && (
              <div className="mt-6 space-y-3 border-t pt-5">
                <div>
                  <h3 className="text-sm font-semibold">
                    Cell Ministry members not yet enrolled
                  </h3>
                  <p className="text-sm text-muted-foreground">
                    Select a Cell Ministry member to enrol them in a
                    Discipleship School class. Students who are not yet church
                    members can be added with “New student”.
                  </p>
                </div>
                <div className="overflow-x-auto">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Member</TableHead>
                        <TableHead>Cell</TableHead>
                        <TableHead>Phone</TableHead>
                        <TableHead className="w-24" />
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {unenrolledCellMembers.map((m) => (
                        <TableRow key={m.memberId}>
                          <TableCell className="font-medium">
                            {m.fullName}
                          </TableCell>
                          <TableCell className="text-muted-foreground">
                            {m.cellName}
                          </TableCell>
                          <TableCell className="text-muted-foreground">
                            {m.phone ?? "—"}
                          </TableCell>
                          <TableCell>
                            <Button
                              variant="outline"
                              size="sm"
                              disabled={!m.personId || classes.length === 0}
                              title={
                                classes.length === 0
                                  ? "The Discipleship & Foundation School Manager must create a class first"
                                  : undefined
                              }
                              onClick={() =>
                                openStudentEnrolment({
                                  mode: "existing",
                                  personId: m.personId ?? "",
                                })
                              }
                            >
                              <UserPlus className="mr-1 size-3.5" />
                              Enrol
                            </Button>
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>
              </div>
            )}
          </CardContent>
        </Card>
      )}

      {tab === "lessons" && (
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Lessons</CardTitle>
            <CardDescription>
              Scheduled and completed lessons per class cohort.
            </CardDescription>
          </CardHeader>
          <CardContent>
            {filteredLessons.length === 0 ? (
              <p className="py-6 text-center text-sm text-muted-foreground">
                No lessons scheduled yet.
              </p>
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>School</TableHead>
                    <TableHead>Lesson</TableHead>
                    <TableHead>Class</TableHead>
                    <TableHead>Date</TableHead>
                    <TableHead>Facilitator</TableHead>
                    <TableHead>Status</TableHead>
                    {canManageClasses && <TableHead className="w-16" />}
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filteredLessons.map((l) => (
                    <TableRow key={l.id}>
                      <TableCell>
                        <SchoolBadge school={l.schoolType} />
                      </TableCell>
                      <TableCell className="font-medium">
                        {l.lessonTitle}
                      </TableCell>
                      <TableCell>{l.className}</TableCell>
                      <TableCell>{formatDateShort(l.lessonDate)}</TableCell>
                      <TableCell>{l.facilitatorName ?? "—"}</TableCell>
                      <TableCell>
                        {FS_LESSON_STATUS_LABELS[l.lessonStatus]}
                      </TableCell>
                      {canManageClasses && (
                        <TableCell>
                          <Button
                            variant="ghost"
                            size="icon"
                            onClick={() => {
                              setEditingLesson(l);
                              setLessonOpen(true);
                            }}
                          >
                            <Pencil className="size-4" />
                          </Button>
                        </TableCell>
                      )}
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
          </CardContent>
        </Card>
      )}

      {tab === "attendance" && (
        <Card>
          <CardHeader className="flex flex-row items-center justify-between gap-2">
            <div>
              <CardTitle className="text-base">Lesson Attendance</CardTitle>
              <CardDescription>
                Recorded attendance per student and lesson.
              </CardDescription>
            </div>
            {canRecordAttendance && (
              <Button size="sm" onClick={() => setAttOpen(true)}>
                Record attendance
              </Button>
            )}
          </CardHeader>
          <CardContent>
            {filteredAttendance.length === 0 ? (
              <p className="py-6 text-center text-sm text-muted-foreground">
                No lesson attendance recorded yet.
              </p>
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>School</TableHead>
                    <TableHead>Student</TableHead>
                    <TableHead>Lesson</TableHead>
                    <TableHead>Date</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead>Notes</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filteredAttendance.map((a) => (
                    <TableRow key={a.id}>
                      <TableCell>
                        <SchoolBadge school={a.schoolType} />
                      </TableCell>
                      <TableCell className="font-medium">
                        {a.studentName}{" "}
                        <span className="font-mono text-xs text-muted-foreground">
                          ({a.enrolmentNumber})
                        </span>
                      </TableCell>
                      <TableCell>{a.lessonTitle}</TableCell>
                      <TableCell>{formatDateShort(a.lessonDate)}</TableCell>
                      <TableCell>
                        <Badge
                          variant="outline"
                          className={
                            FS_ATTENDANCE_STATUS_BADGE[a.attendanceStatus]
                          }
                        >
                          {FS_ATTENDANCE_STATUS_LABELS[a.attendanceStatus]}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-muted-foreground">
                        {a.notes ?? "—"}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
          </CardContent>
        </Card>
      )}

      {tab === "assessments" && (
        <Card>
          <CardHeader className="flex flex-row items-center justify-between gap-2">
            <div>
              <CardTitle className="text-base">Assessments</CardTitle>
              <CardDescription>
                Student evaluations and remarks.
              </CardDescription>
            </div>
            {(canManageStudents || canManageClasses) && (
              <Button size="sm" onClick={() => setAssessOpen(true)}>
                <Plus className="mr-1.5 size-4" />
                Record assessment
              </Button>
            )}
          </CardHeader>
          <CardContent>
            {filteredAssessments.length === 0 ? (
              <p className="py-6 text-center text-sm text-muted-foreground">
                No assessments recorded yet.
              </p>
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>School</TableHead>
                    <TableHead>Student</TableHead>
                    <TableHead>Class</TableHead>
                    <TableHead>Assessment</TableHead>
                    <TableHead>Date</TableHead>
                    <TableHead>Score</TableHead>
                    <TableHead>Remarks</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filteredAssessments.map((a) => (
                    <TableRow key={a.id}>
                      <TableCell>
                        <SchoolBadge school={a.schoolType} />
                      </TableCell>
                      <TableCell className="font-medium">
                        {a.studentName}
                      </TableCell>
                      <TableCell>{a.className}</TableCell>
                      <TableCell>{a.assessmentName}</TableCell>
                      <TableCell>{formatDateShort(a.assessmentDate)}</TableCell>
                      <TableCell>{a.score ?? "—"}</TableCell>
                      <TableCell className="text-muted-foreground">
                        {a.remarks ?? "—"}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
          </CardContent>
        </Card>
      )}

      {tab === "completions" && (
        <div className="space-y-6">
          <Card>
            <CardHeader className="flex flex-row items-center justify-between gap-2">
              <div>
                <CardTitle className="text-base">Completions</CardTitle>
                <CardDescription>
                  Verification requires{" "}
                  <code>foundation_school.verify_completion</code>.
                </CardDescription>
              </div>
              {canManageStudents && (
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => setCompOpen(true)}
                >
                  <CheckCircle2 className="mr-1.5 size-4" />
                  Submit completion
                </Button>
              )}
            </CardHeader>
            <CardContent>
              {filteredCompletions.length === 0 ? (
                <p className="py-6 text-center text-sm text-muted-foreground">
                  No completion records yet.
                </p>
              ) : (
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>School</TableHead>
                      <TableHead>Student</TableHead>
                      <TableHead>Class</TableHead>
                      <TableHead>Date</TableHead>
                      <TableHead>Status</TableHead>
                      <TableHead>Verification</TableHead>
                      {canVerifyCompletion && (
                        <TableHead className="text-right">Action</TableHead>
                      )}
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {filteredCompletions.map((c) => (
                      <TableRow key={c.id}>
                        <TableCell>
                          <SchoolBadge school={c.schoolType} />
                        </TableCell>
                        <TableCell>
                          <PersonReference
                            personId={c.personId}
                            canViewPeople={canViewPeople}
                          >
                            {c.studentName}
                          </PersonReference>
                        </TableCell>
                        <TableCell>{c.className}</TableCell>
                        <TableCell>{formatDateShort(c.completionDate)}</TableCell>
                        <TableCell className="capitalize">
                          {c.completionStatus}
                        </TableCell>
                        <TableCell>
                          <Badge
                            variant="outline"
                            className={
                              FS_VERIFICATION_BADGE[c.verificationStatus]
                            }
                          >
                            {FS_VERIFICATION_LABELS[c.verificationStatus]}
                          </Badge>
                        </TableCell>
                        {canVerifyCompletion && (
                          <TableCell className="text-right">
                            {c.verificationStatus === "pending" ? (
                              <Button
                                size="sm"
                                variant="outline"
                                disabled={pending}
                                onClick={() =>
                                  handleVerifyCompletion(c.id, "verified")
                                }
                              >
                                Verify
                              </Button>
                            ) : (
                              <Button
                                size="sm"
                                variant="ghost"
                                disabled={pending}
                                onClick={() =>
                                  handleVerifyCompletion(c.id, "pending")
                                }
                              >
                                Unverify
                              </Button>
                            )}
                          </TableCell>
                        )}
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="flex flex-row items-center justify-between gap-2">
              <div>
                <CardTitle className="text-base">Graduates</CardTitle>
                <CardDescription>
                  Authorised Discipleship Schools graduate records.
                </CardDescription>
              </div>
              {canVerifyCompletion && (
                <Button size="sm" onClick={() => setGradOpen(true)}>
                  <GraduationCap className="mr-1.5 size-4" />
                  Record graduate
                </Button>
              )}
            </CardHeader>
            <CardContent>
              {filteredGraduates.length === 0 ? (
                <p className="py-6 text-center text-sm text-muted-foreground">
                  No graduate records yet.
                </p>
              ) : (
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>School</TableHead>
                      <TableHead>Student</TableHead>
                      <TableHead>Enrolment #</TableHead>
                      <TableHead>Class</TableHead>
                      <TableHead>Graduation Date</TableHead>
                      <TableHead>Status</TableHead>
                      <TableHead>Certificate Ref</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {filteredGraduates.map((g) => (
                      <TableRow key={g.id}>
                        <TableCell>
                          <SchoolBadge school={g.schoolType} />
                        </TableCell>
                        <TableCell>
                          <PersonReference
                            personId={g.personId}
                            canViewPeople={canViewPeople}
                          >
                            {g.studentName}
                          </PersonReference>
                        </TableCell>
                        <TableCell className="font-mono text-xs">
                          {g.enrolmentNumber}
                        </TableCell>
                        <TableCell>{g.className}</TableCell>
                        <TableCell>{formatDateShort(g.graduationDate)}</TableCell>
                        <TableCell>
                          <Badge
                            variant="outline"
                            className="border-emerald-200 bg-emerald-50 text-emerald-700"
                          >
                            <Award className="mr-1 size-3" />
                            {FS_GRADUATION_STATUS_LABELS[g.graduationStatus]}
                          </Badge>
                        </TableCell>
                        <TableCell className="font-mono text-xs">
                          {g.certificateReference ?? "—"}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              )}
            </CardContent>
          </Card>
        </div>
      )}

      {/* Dialogs */}
      <ClassDialog
        key={editingClass?.id ?? (classOpen ? "new-cls" : "closed-cls")}
        open={classOpen}
        onOpenChange={setClassOpen}
        fsClass={editingClass}
        users={users}
        defaultClassLevel={defaultSettings.defaultClassLevel}
        todayIso={todayIso}
        onSaved={() => router.refresh()}
      />

      <StudentDialog
        key={
          editingStudent?.id ??
          (studentOpen
            ? `new-stu-${studentDialogMode}-${studentDefaultPersonId}`
            : "closed-stu")
        }
        open={studentOpen}
        onOpenChange={setStudentOpen}
        student={editingStudent}
        initialPersonId={studentDefaultPersonId}
        initialMode={studentDialogMode}
        people={people}
        classes={classes}
        canManageStudents={canManageStudents}
        enrolledByCellLeader={!canManageStudents && canEnrolStudents}
        defaultStudentStatus={defaultSettings.defaultStudentStatus}
        todayIso={todayIso}
        onSaved={() => router.refresh()}
      />

      <LessonDialog
        key={editingLesson?.id ?? (lessonOpen ? "new-les" : "closed-les")}
        open={lessonOpen}
        onOpenChange={setLessonOpen}
        lesson={editingLesson}
        classes={classes}
        users={users}
        todayIso={todayIso}
        onSaved={() => router.refresh()}
      />

      <AttendanceDialog
        key={attOpen ? "open-att" : "closed-att"}
        open={attOpen}
        onOpenChange={setAttOpen}
        students={students}
        lessons={lessons}
        onSaved={() => router.refresh()}
      />

      <AssessmentDialog
        key={assessOpen ? "open-ass" : "closed-ass"}
        open={assessOpen}
        onOpenChange={setAssessOpen}
        students={students}
        classes={classes}
        todayIso={todayIso}
        onSaved={() => router.refresh()}
      />

      <CompletionDialog
        key={compOpen ? "open-comp" : "closed-comp"}
        open={compOpen}
        onOpenChange={setCompOpen}
        students={students}
        todayIso={todayIso}
        onSaved={() => router.refresh()}
      />

      <GraduateDialog
        key={gradOpen ? "open-grad" : "closed-grad"}
        open={gradOpen}
        onOpenChange={setGradOpen}
        students={students}
        todayIso={todayIso}
        onSaved={() => router.refresh()}
      />

      {isSuperAdmin && backendStudent ? (
        <BackendStudentDialog
          key={backendStudent.id}
          open
          onOpenChange={(open) => {
            if (!open) setBackendStudent(null);
          }}
          student={backendStudent}
          fsClass={
            classes.find((c) => c.id === backendStudent.classId) ?? null
          }
          lessonCounts={
            classLessonCounts.get(backendStudent.classId) ?? {
              total: 0,
              completed: 0,
            }
          }
          presentLessons={attendanceCountByStudent.get(backendStudent.id) ?? 0}
          assessments={assessmentsByStudent.get(backendStudent.id) ?? []}
          completion={completionByStudent.get(backendStudent.id) ?? null}
          graduate={graduateByStudent.get(backendStudent.id) ?? null}
          canViewPeople={canViewPeople}
        />
      ) : null}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Dialogs
// ---------------------------------------------------------------------------

function BackendStudentDialog({
  open,
  onOpenChange,
  student,
  fsClass,
  lessonCounts,
  presentLessons,
  assessments,
  completion,
  graduate,
  canViewPeople,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  student: FsStudentRow;
  fsClass: FsClassRow | null;
  lessonCounts: { total: number; completed: number };
  presentLessons: number;
  assessments: FsAssessmentRow[];
  completion: FsCompletionRow | null;
  graduate: FsGraduateRow | null;
  canViewPeople: boolean;
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[85vh] max-w-2xl overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Member backend record</DialogTitle>
          <DialogDescription>
            {student.personName} · {student.enrolmentNumber}
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-5">
          <section className="grid gap-3 sm:grid-cols-2">
            <div className="rounded-lg border border-border/70 p-3">
              <div className="text-xs text-muted-foreground">Member</div>
              <div className="mt-1">
                <PersonReference
                  personId={student.personId}
                  canViewPeople={canViewPeople}
                >
                  {student.personName}
                </PersonReference>
              </div>
              {student.personPhone ? (
                <div className="text-xs text-muted-foreground">
                  {student.personPhone}
                </div>
              ) : null}
            </div>
            <div className="rounded-lg border border-border/70 p-3">
              <div className="text-xs text-muted-foreground">School</div>
              <div className="mt-1">
                <SchoolBadge school={student.schoolType} />
              </div>
            </div>
            <div className="rounded-lg border border-border/70 p-3">
              <div className="text-xs text-muted-foreground">Enrolment</div>
              <div className="mt-1 font-mono text-sm">
                {student.enrolmentNumber}
              </div>
              <div className="text-xs text-muted-foreground">
                {formatDateShort(student.enrolmentDate)}
              </div>
            </div>
            <div className="rounded-lg border border-border/70 p-3">
              <div className="text-xs text-muted-foreground">Class</div>
              <div className="mt-1 text-sm font-medium">
                {student.className}
              </div>
              {fsClass ? (
                <div className="text-xs text-muted-foreground">
                  {fsClass.classLevel}
                  {fsClass.facilitatorName
                    ? ` · Facilitator: ${fsClass.facilitatorName}`
                    : ""}
                </div>
              ) : null}
            </div>
          </section>

          <section className="grid gap-3 sm:grid-cols-3">
            <div className="rounded-lg border border-border/70 p-3">
              <div className="text-xs text-muted-foreground">Student status</div>
              <div className="mt-1">
                <Badge
                  variant="outline"
                  className={FS_STUDENT_STATUS_BADGE[student.studentStatus]}
                >
                  {FS_STUDENT_STATUS_LABELS[student.studentStatus]}
                </Badge>
              </div>
            </div>
            <div className="rounded-lg border border-border/70 p-3">
              <div className="text-xs text-muted-foreground">
                Lesson progress
              </div>
              <div className="mt-1 text-sm font-medium">
                {lessonCounts.completed}/{lessonCounts.total} lessons completed
              </div>
              <div className="text-xs text-muted-foreground">
                {presentLessons} present
              </div>
            </div>
            <div className="rounded-lg border border-border/70 p-3">
              <div className="text-xs text-muted-foreground">Completion</div>
              <div className="mt-1 text-sm font-medium">
                {FS_COMPLETION_STATE_LABELS[student.completionStatus]}
              </div>
              {completion ? (
                <Badge
                  variant="outline"
                  className={
                    FS_VERIFICATION_BADGE[completion.verificationStatus]
                  }
                >
                  {FS_VERIFICATION_LABELS[completion.verificationStatus]}
                </Badge>
              ) : (
                <div className="text-xs text-muted-foreground">
                  No completion record
                </div>
              )}
            </div>
          </section>

          {completion ? (
            <section className="rounded-lg border border-border/70 p-3 text-sm">
              <div className="text-xs text-muted-foreground">Completion record</div>
              <div className="mt-1">
                Date: {formatDateShort(completion.completionDate)} ·{" "}
                {completion.completionStatus === "completed"
                  ? "Completed"
                  : "Incomplete"}
              </div>
              {completion.approvedByName ? (
                <div className="text-xs text-muted-foreground">
                  Verified by {completion.approvedByName}
                  {completion.approvedAt
                    ? ` on ${formatDateShort(completion.approvedAt)}`
                    : ""}
                </div>
              ) : null}
              {completion.remarks ? (
                <p className="mt-2 text-xs text-muted-foreground">
                  {completion.remarks}
                </p>
              ) : null}
            </section>
          ) : null}

          {graduate ? (
            <section className="rounded-lg border border-border/70 p-3 text-sm">
              <div className="text-xs text-muted-foreground">Graduation</div>
              <div className="mt-1">
                {FS_GRADUATION_STATUS_LABELS[graduate.graduationStatus]} ·{" "}
                {formatDateShort(graduate.graduationDate)}
                {graduate.certificateReference
                  ? ` · Certificate ${graduate.certificateReference}`
                  : ""}
              </div>
            </section>
          ) : null}

          <section className="space-y-2">
            <div className="text-sm font-semibold">
              Assessments ({assessments.length})
            </div>
            {assessments.length === 0 ? (
              <p className="rounded-lg border border-dashed border-border px-3 py-4 text-center text-xs text-muted-foreground">
                No assessments recorded for this member yet.
              </p>
            ) : (
              <div className="overflow-x-auto rounded-lg border border-border/70">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Assessment</TableHead>
                      <TableHead>Date</TableHead>
                      <TableHead>Score</TableHead>
                      <TableHead>Remarks</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {assessments.map((a) => (
                      <TableRow key={a.id}>
                        <TableCell className="text-sm">
                          {a.assessmentName}
                        </TableCell>
                        <TableCell className="text-xs text-muted-foreground">
                          {formatDateShort(a.assessmentDate)}
                        </TableCell>
                        <TableCell className="text-sm">{a.score ?? "—"}</TableCell>
                        <TableCell className="text-xs text-muted-foreground">
                          {a.remarks ?? "—"}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            )}
          </section>

          {student.notes ? (
            <section className="rounded-lg border border-border/70 p-3 text-sm">
              <div className="text-xs text-muted-foreground">Notes</div>
              <p className="mt-1">{student.notes}</p>
            </section>
          ) : null}
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Close
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function ClassDialog({
  open,
  onOpenChange,
  fsClass,
  users,
  defaultClassLevel,
  todayIso,
  onSaved,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  fsClass: FsClassRow | null;
  users: UserOption[];
  defaultClassLevel: string;
  todayIso: string;
  onSaved: () => void;
}) {
  const [pending, startTransition] = useTransition();
  const [schoolType, setSchoolType] = useState<DiscipleshipSchoolType>(
    fsClass?.schoolType ?? "foundation_school",
  );
  const [className, setClassName] = useState(fsClass?.className ?? "");
  const [classLevel, setClassLevel] = useState(
    fsClass?.classLevel ?? defaultClassLevel,
  );
  const [description, setDescription] = useState(fsClass?.description ?? "");
  const [facilitatorId, setFacilitatorId] = useState(
    fsClass?.facilitatorId ?? "",
  );
  const [startDate, setStartDate] = useState(fsClass?.startDate ?? todayIso);
  const [endDate, setEndDate] = useState(fsClass?.endDate ?? "");
  const [status, setStatus] = useState<FsClassStatus>(
    fsClass?.status ?? "planned",
  );

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    startTransition(async () => {
      const res = await saveFsClassAction({
        id: fsClass?.id,
        schoolType,
        className,
        classLevel,
        description,
        facilitatorId,
        startDate,
        endDate,
        status,
      });
      if (!res.ok) {
        toast.error(res.message);
        return;
      }
      toast.success(res.message ?? "Class saved.");
      onOpenChange(false);
      onSaved();
    });
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>
            {fsClass ? "Edit class cohort" : "New Discipleship School class"}
          </DialogTitle>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-1.5">
            <Label>School</Label>
            <Select
              value={schoolType}
              onValueChange={(v) => setSchoolType(v as DiscipleshipSchoolType)}
            >
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {DISCIPLESHIP_SCHOOL_OPTIONS.map((option) => (
                  <SelectItem key={option.value} value={option.value}>
                    {option.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="fc-name">Class name</Label>
            <Input
              id="fc-name"
              required
              value={className}
              onChange={(e) => setClassName(e.target.value)}
              placeholder="e.g. Q1 2027 Cohort A"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label htmlFor="fc-level">Level</Label>
              <Input
                id="fc-level"
                required
                value={classLevel}
                onChange={(e) => setClassLevel(e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label>Status</Label>
              <Select
                value={status}
                onValueChange={(v) => setStatus(v as FsClassStatus)}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {Object.entries(FS_CLASS_STATUS_LABELS).map(([k, l]) => (
                    <SelectItem key={k} value={k}>
                      {l}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label htmlFor="fc-start">Start date</Label>
              <Input
                id="fc-start"
                type="date"
                required
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="fc-end">End date</Label>
              <Input
                id="fc-end"
                type="date"
                value={endDate}
                onChange={(e) => setEndDate(e.target.value)}
              />
            </div>
          </div>
          <div className="space-y-1.5">
            <Label>Facilitator</Label>
            <Select
              value={facilitatorId || "none"}
              onValueChange={(v) => setFacilitatorId(v === "none" ? "" : v)}
            >
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="none">Unassigned</SelectItem>
                {users.map((u) => (
                  <SelectItem key={u.id} value={u.id}>
                    {u.fullName}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="fc-desc">Description</Label>
            <Textarea
              id="fc-desc"
              rows={2}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
            />
          </div>
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
            >
              Cancel
            </Button>
            <Button type="submit" disabled={pending}>
              {pending ? "Saving..." : "Save class"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function StudentDialog({
  open,
  onOpenChange,
  student,
  initialPersonId,
  initialMode,
  people,
  classes,
  canManageStudents,
  enrolledByCellLeader,
  defaultStudentStatus,
  todayIso,
  onSaved,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  student: FsStudentRow | null;
  initialPersonId: string;
  initialMode: "existing" | "new";
  people: PersonOption[];
  classes: FsClassRow[];
  canManageStudents: boolean;
  enrolledByCellLeader: boolean;
  defaultStudentStatus: FsStudentStatus;
  todayIso: string;
  onSaved: () => void;
}) {
  const [pending, startTransition] = useTransition();
  const isNewStudent = !student && initialMode === "new";
  const [personId, setPersonId] = useState(
    student?.personId ?? initialPersonId,
  );
  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [classId, setClassId] = useState(student?.classId ?? "");
  const [enrolmentDate, setEnrolmentDate] = useState(
    student?.enrolmentDate ?? todayIso,
  );
  const [studentStatus, setStudentStatus] = useState<FsStudentStatus>(
    student?.studentStatus ?? defaultStudentStatus,
  );
  const [completionStatus, setCompletionStatus] = useState<FsCompletionState>(
    student?.completionStatus ?? "in_progress",
  );
  const [notes, setNotes] = useState(student?.notes ?? "");

  const canSubmit = isNewStudent
    ? Boolean(firstName.trim() && lastName.trim() && classId)
    : Boolean(personId && classId);

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    startTransition(async () => {
      if (isNewStudent) {
        const res = await enrolNewFsStudentAction({
          firstName,
          lastName,
          phone,
          email,
          classId,
          enrolmentDate,
          notes,
        });
        if (!res.ok) {
          toast.error(res.message);
          return;
        }
        toast.success(res.message ?? "New student enrolled.");
        onOpenChange(false);
        onSaved();
        return;
      }

      const res = await saveFsStudentAction({
        id: student?.id,
        personId,
        classId,
        enrolmentDate,
        studentStatus: canManageStudents ? studentStatus : defaultStudentStatus,
        completionStatus: canManageStudents ? completionStatus : "in_progress",
        notes,
      });
      if (!res.ok) {
        toast.error(res.message);
        return;
      }
      toast.success(res.message ?? "Student saved.");
      onOpenChange(false);
      onSaved();
    });
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>
            {student
              ? "Edit student enrolment"
              : isNewStudent
                ? "Enrol a new student (not a church member)"
                : "Enrol student"}
          </DialogTitle>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="space-y-4">
          {isNewStudent ? (
            <>
              <p className="text-sm text-muted-foreground">
                Use this when the student is not yet a member of the church or
                not in Cell Ministry. A central person record is created
                automatically and linked to this enrolment.
              </p>
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <Label htmlFor="fs-sfirst">First name</Label>
                  <Input
                    id="fs-sfirst"
                    required
                    value={firstName}
                    onChange={(e) => setFirstName(e.target.value)}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="fs-slast">Last name</Label>
                  <Input
                    id="fs-slast"
                    required
                    value={lastName}
                    onChange={(e) => setLastName(e.target.value)}
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <Label htmlFor="fs-sphone">Phone</Label>
                  <Input
                    id="fs-sphone"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="fs-semail">Email</Label>
                  <Input
                    id="fs-semail"
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                  />
                </div>
              </div>
            </>
          ) : (
            <div className="space-y-1.5">
              <Label>Person</Label>
              {people.length === 0 ? (
                <p className="rounded-md border border-dashed p-3 text-sm text-muted-foreground">
                  No Cell Ministry members are available to select. Use “New
                  student” to enrol someone who is not yet a church member.
                </p>
              ) : (
                <Select
                  value={personId}
                  onValueChange={setPersonId}
                  disabled={Boolean(student)}
                >
                  <SelectTrigger>
                    <SelectValue placeholder="Select person..." />
                  </SelectTrigger>
                  <SelectContent>
                    {people.map((p) => (
                      <SelectItem key={p.id} value={p.id}>
                        {p.fullName} {p.phone ? `(${p.phone})` : ""}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              )}
            </div>
          )}
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label>Class cohort</Label>
              <Select value={classId} onValueChange={setClassId}>
                <SelectTrigger>
                  <SelectValue placeholder="Select class..." />
                </SelectTrigger>
                <SelectContent>
                  {classes.map((c) => (
                    <SelectItem key={c.id} value={c.id}>
                      {c.className} · {discipleshipSchoolLabel(c.schoolType)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="fs-edate">Enrolment date</Label>
              <Input
                id="fs-edate"
                type="date"
                required
                value={enrolmentDate}
                onChange={(e) => setEnrolmentDate(e.target.value)}
              />
            </div>
          </div>
          {classes.length === 0 && (
            <p className="text-sm text-amber-700">
              No class cohorts exist yet. The Discipleship &amp; Foundation
              School Manager must create a class before students can be
              enrolled.
            </p>
          )}
          {canManageStudents && (
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label>Student status</Label>
                <Select
                  value={studentStatus}
                  onValueChange={(v) => setStudentStatus(v as FsStudentStatus)}
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {Object.entries(FS_STUDENT_STATUS_LABELS).map(([k, l]) => (
                      <SelectItem key={k} value={k}>
                        {l}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label>Completion state</Label>
                <Select
                  value={completionStatus}
                  onValueChange={(v) =>
                    setCompletionStatus(v as FsCompletionState)
                  }
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {Object.entries(FS_COMPLETION_STATE_LABELS).map(([k, l]) => (
                      <SelectItem key={k} value={k}>
                        {l}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>
          )}
          <div className="space-y-1.5">
            <Label htmlFor="fs-snotes">Notes</Label>
            <Textarea
              id="fs-snotes"
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
            />
          </div>
          {enrolledByCellLeader && (
            <p className="text-sm text-muted-foreground">
              Your enrolment is saved as pending. The Discipleship &amp;
              Foundation School Manager will confirm it before attendance and
              assessments are recorded.
            </p>
          )}
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
            >
              Cancel
            </Button>
            <Button type="submit" disabled={pending || !canSubmit}>
              {pending
                ? "Saving..."
                : isNewStudent
                  ? "Enrol new student"
                  : "Save student"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function LessonDialog({
  open,
  onOpenChange,
  lesson,
  classes,
  users,
  todayIso,
  onSaved,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  lesson: FsLessonRow | null;
  classes: FsClassRow[];
  users: UserOption[];
  todayIso: string;
  onSaved: () => void;
}) {
  const [pending, startTransition] = useTransition();
  const [classId, setClassId] = useState(lesson?.classId ?? "");
  const [lessonTitle, setLessonTitle] = useState(lesson?.lessonTitle ?? "");
  const [lessonDate, setLessonDate] = useState(lesson?.lessonDate ?? todayIso);
  const [facilitatorId, setFacilitatorId] = useState(
    lesson?.facilitatorId ?? "",
  );
  const [lessonStatus, setLessonStatus] = useState<FsLessonStatus>(
    lesson?.lessonStatus ?? "scheduled",
  );
  const [notes, setNotes] = useState(lesson?.notes ?? "");

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    startTransition(async () => {
      const res = await saveFsLessonAction({
        id: lesson?.id,
        classId,
        lessonTitle,
        lessonDate,
        facilitatorId,
        lessonStatus,
        notes,
      });
      if (!res.ok) {
        toast.error(res.message);
        return;
      }
      toast.success(res.message ?? "Lesson saved.");
      onOpenChange(false);
      onSaved();
    });
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>
            {lesson ? "Edit lesson" : "Schedule Foundation School lesson"}
          </DialogTitle>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-1.5">
            <Label>Class cohort</Label>
            <Select value={classId} onValueChange={setClassId}>
              <SelectTrigger>
                <SelectValue placeholder="Select class..." />
              </SelectTrigger>
              <SelectContent>
                {classes.map((c) => (
                  <SelectItem key={c.id} value={c.id}>
                    {c.className}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="fl-title">Lesson title</Label>
            <Input
              id="fl-title"
              required
              value={lessonTitle}
              onChange={(e) => setLessonTitle(e.target.value)}
              placeholder="e.g. Lesson 1: The New Creation"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label htmlFor="fl-date">Date</Label>
              <Input
                id="fl-date"
                type="date"
                required
                value={lessonDate}
                onChange={(e) => setLessonDate(e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label>Status</Label>
              <Select
                value={lessonStatus}
                onValueChange={(v) => setLessonStatus(v as FsLessonStatus)}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {Object.entries(FS_LESSON_STATUS_LABELS).map(([k, l]) => (
                    <SelectItem key={k} value={k}>
                      {l}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>
          <div className="space-y-1.5">
            <Label>Facilitator</Label>
            <Select
              value={facilitatorId || "none"}
              onValueChange={(v) => setFacilitatorId(v === "none" ? "" : v)}
            >
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="none">Unassigned</SelectItem>
                {users.map((u) => (
                  <SelectItem key={u.id} value={u.id}>
                    {u.fullName}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="fl-notes">Notes</Label>
            <Textarea
              id="fl-notes"
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
            />
          </div>
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
            >
              Cancel
            </Button>
            <Button type="submit" disabled={pending || !classId}>
              {pending ? "Saving..." : "Save lesson"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function AttendanceDialog({
  open,
  onOpenChange,
  students,
  lessons,
  onSaved,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  students: FsStudentRow[];
  lessons: FsLessonRow[];
  onSaved: () => void;
}) {
  const [pending, startTransition] = useTransition();
  const [studentId, setStudentId] = useState("");
  const [lessonId, setLessonId] = useState("");
  const [attendanceStatus, setAttendanceStatus] =
    useState<FsAttendanceStatus>("present");
  const [notes, setNotes] = useState("");

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    startTransition(async () => {
      const res = await recordFsAttendanceAction({
        studentId,
        lessonId,
        attendanceStatus,
        notes,
      });
      if (!res.ok) {
        toast.error(res.message);
        return;
      }
      toast.success(res.message ?? "Attendance saved.");
      onOpenChange(false);
      onSaved();
    });
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>Record lesson attendance</DialogTitle>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-1.5">
            <Label>Student</Label>
            <Select value={studentId} onValueChange={setStudentId}>
              <SelectTrigger>
                <SelectValue placeholder="Select student..." />
              </SelectTrigger>
              <SelectContent>
                {students.map((s) => (
                  <SelectItem key={s.id} value={s.id}>
                    {s.personName} ({s.enrolmentNumber})
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1.5">
            <Label>Lesson</Label>
            <Select value={lessonId} onValueChange={setLessonId}>
              <SelectTrigger>
                <SelectValue placeholder="Select lesson..." />
              </SelectTrigger>
              <SelectContent>
                {lessons.map((l) => (
                  <SelectItem key={l.id} value={l.id}>
                    {l.lessonTitle} ({formatDateShort(l.lessonDate)})
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1.5">
            <Label>Attendance status</Label>
            <Select
              value={attendanceStatus}
              onValueChange={(v) =>
                setAttendanceStatus(v as FsAttendanceStatus)
              }
            >
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {Object.entries(FS_ATTENDANCE_STATUS_LABELS).map(([k, l]) => (
                  <SelectItem key={k} value={k}>
                    {l}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="fa-notes">Notes</Label>
            <Textarea
              id="fa-notes"
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
            />
          </div>
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              disabled={pending || !studentId || !lessonId}
            >
              {pending ? "Saving..." : "Save attendance"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function AssessmentDialog({
  open,
  onOpenChange,
  students,
  classes,
  todayIso,
  onSaved,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  students: FsStudentRow[];
  classes: FsClassRow[];
  todayIso: string;
  onSaved: () => void;
}) {
  const [pending, startTransition] = useTransition();
  const [studentId, setStudentId] = useState("");
  const [classId, setClassId] = useState("");
  const [assessmentName, setAssessmentName] = useState("");
  const [assessmentDate, setAssessmentDate] = useState(todayIso);
  const [score, setScore] = useState("");
  const [remarks, setRemarks] = useState("");

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    startTransition(async () => {
      const res = await recordFsAssessmentAction({
        studentId,
        classId,
        assessmentName,
        assessmentDate,
        score,
        remarks,
      });
      if (!res.ok) {
        toast.error(res.message);
        return;
      }
      toast.success(res.message ?? "Assessment recorded.");
      onOpenChange(false);
      onSaved();
    });
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>Record assessment</DialogTitle>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-1.5">
            <Label>Student</Label>
            <Select
              value={studentId}
              onValueChange={(v) => {
                setStudentId(v);
                const found = students.find((s) => s.id === v);
                if (found) setClassId(found.classId);
              }}
            >
              <SelectTrigger>
                <SelectValue placeholder="Select student..." />
              </SelectTrigger>
              <SelectContent>
                {students.map((s) => (
                  <SelectItem key={s.id} value={s.id}>
                    {s.personName} ({s.enrolmentNumber})
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1.5">
            <Label>Class</Label>
            <Select value={classId} onValueChange={setClassId}>
              <SelectTrigger>
                <SelectValue placeholder="Select class..." />
              </SelectTrigger>
              <SelectContent>
                {classes.map((c) => (
                  <SelectItem key={c.id} value={c.id}>
                    {c.className}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label htmlFor="fas-name">Assessment name</Label>
              <Input
                id="fas-name"
                required
                value={assessmentName}
                onChange={(e) => setAssessmentName(e.target.value)}
                placeholder="e.g. Final Exam"
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="fas-date">Date</Label>
              <Input
                id="fas-date"
                type="date"
                required
                value={assessmentDate}
                onChange={(e) => setAssessmentDate(e.target.value)}
              />
            </div>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="fas-score">Score (optional)</Label>
            <Input
              id="fas-score"
              value={score}
              onChange={(e) => setScore(e.target.value)}
              placeholder="e.g. 85% or Pass"
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="fas-rem">Remarks</Label>
            <Textarea
              id="fas-rem"
              rows={2}
              value={remarks}
              onChange={(e) => setRemarks(e.target.value)}
            />
          </div>
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              disabled={pending || !studentId || !classId}
            >
              {pending ? "Saving..." : "Save assessment"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function CompletionDialog({
  open,
  onOpenChange,
  students,
  todayIso,
  onSaved,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  students: FsStudentRow[];
  todayIso: string;
  onSaved: () => void;
}) {
  const [pending, startTransition] = useTransition();
  const [studentId, setStudentId] = useState("");
  const [completionDate, setCompletionDate] = useState(todayIso);
  const [completionStatus, setCompletionStatus] = useState<
    "completed" | "incomplete"
  >("completed");
  const [remarks, setRemarks] = useState("");

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    startTransition(async () => {
      const res = await recordFsCompletionAction({
        studentId,
        completionDate,
        completionStatus,
        remarks,
      });
      if (!res.ok) {
        toast.error(res.message);
        return;
      }
      toast.success(res.message ?? "Completion submitted.");
      onOpenChange(false);
      onSaved();
    });
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>Submit student completion</DialogTitle>
          <DialogDescription>
            Submitted completions require verification by an authorised user.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-1.5">
            <Label>Student</Label>
            <Select value={studentId} onValueChange={setStudentId}>
              <SelectTrigger>
                <SelectValue placeholder="Select student..." />
              </SelectTrigger>
              <SelectContent>
                {students.map((s) => (
                  <SelectItem key={s.id} value={s.id}>
                    {s.personName} ({s.enrolmentNumber})
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label htmlFor="fco-date">Completion date</Label>
              <Input
                id="fco-date"
                type="date"
                required
                value={completionDate}
                onChange={(e) => setCompletionDate(e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label>Outcome</Label>
              <Select
                value={completionStatus}
                onValueChange={(v) =>
                  setCompletionStatus(v as "completed" | "incomplete")
                }
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="completed">Completed</SelectItem>
                  <SelectItem value="incomplete">Incomplete</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="fco-rem">Remarks</Label>
            <Textarea
              id="fco-rem"
              rows={2}
              value={remarks}
              onChange={(e) => setRemarks(e.target.value)}
            />
          </div>
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
            >
              Cancel
            </Button>
            <Button type="submit" disabled={pending || !studentId}>
              {pending ? "Saving..." : "Submit completion"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function GraduateDialog({
  open,
  onOpenChange,
  students,
  todayIso,
  onSaved,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  students: FsStudentRow[];
  todayIso: string;
  onSaved: () => void;
}) {
  const [pending, startTransition] = useTransition();
  const [studentId, setStudentId] = useState("");
  const [graduationDate, setGraduationDate] = useState(todayIso);
  const [graduationStatus, setGraduationStatus] =
    useState<FsGraduationStatus>("graduated");
  const [certificateReference, setCertificateReference] = useState("");

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    startTransition(async () => {
      const res = await recordFsGraduateAction({
        studentId,
        graduationDate,
        graduationStatus,
        certificateReference,
      });
      if (!res.ok) {
        toast.error(res.message);
        return;
      }
      toast.success(res.message ?? "Graduate recorded.");
      onOpenChange(false);
      onSaved();
    });
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>Record Foundation School graduate</DialogTitle>
          <DialogDescription>
            Requires <code>foundation_school.verify_completion</code>.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-1.5">
            <Label>Student</Label>
            <Select value={studentId} onValueChange={setStudentId}>
              <SelectTrigger>
                <SelectValue placeholder="Select student..." />
              </SelectTrigger>
              <SelectContent>
                {students.map((s) => (
                  <SelectItem key={s.id} value={s.id}>
                    {s.personName} ({s.enrolmentNumber})
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label htmlFor="fgr-date">Graduation date</Label>
              <Input
                id="fgr-date"
                type="date"
                required
                value={graduationDate}
                onChange={(e) => setGraduationDate(e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label>Status</Label>
              <Select
                value={graduationStatus}
                onValueChange={(v) =>
                  setGraduationStatus(v as FsGraduationStatus)
                }
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {Object.entries(FS_GRADUATION_STATUS_LABELS).map(([k, l]) => (
                    <SelectItem key={k} value={k}>
                      {l}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="fgr-cert">Certificate reference (optional)</Label>
            <Input
              id="fgr-cert"
              value={certificateReference}
              onChange={(e) => setCertificateReference(e.target.value)}
              placeholder="e.g. CERT-2027-001"
            />
          </div>
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
            >
              Cancel
            </Button>
            <Button type="submit" disabled={pending || !studentId}>
              {pending ? "Saving..." : "Record graduate"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
