"use client";

import { useRouter } from "next/navigation";
import { useMemo, useState, useTransition } from "react";
import {
  Award,
  BookOpen,
  CheckCircle2,
  ClipboardCheck,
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
  FS_ATTENDANCE_STATUS_BADGE,
  FS_ATTENDANCE_STATUS_LABELS,
  FS_CLASS_STATUS_BADGE,
  FS_CLASS_STATUS_LABELS,
  FS_COMPLETION_STATE_LABELS,
  FS_GRADUATION_STATUS_LABELS,
  FS_LESSON_STATUS_LABELS,
  FS_STUDENT_STATUS_BADGE,
  FS_STUDENT_STATUS_LABELS,
  FS_VERIFICATION_BADGE,
  FS_VERIFICATION_LABELS,
} from "@/lib/foundation-school";
import type {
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
  canManageClasses: boolean;
  canManageStudents: boolean;
  canRecordAttendance: boolean;
  canVerifyCompletion: boolean;
  defaultSettings: FoundationSchoolSettings;
  todayIso: string;
};

const TABS: Array<{ key: TabKey; label: string }> = [
  { key: "overview", label: "Overview" },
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
  canManageClasses,
  canManageStudents,
  canRecordAttendance,
  canVerifyCompletion,
  defaultSettings,
  todayIso,
}: Props) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [tab, setTab] = useState<TabKey>("overview");
  const [search, setSearch] = useState("");

  const [classOpen, setClassOpen] = useState(false);
  const [editingClass, setEditingClass] = useState<FsClassRow | null>(null);

  const [studentOpen, setStudentOpen] = useState(false);
  const [editingStudent, setEditingStudent] = useState<FsStudentRow | null>(
    null,
  );
  const [studentDefaultPersonId, setStudentDefaultPersonId] = useState("");

  const [lessonOpen, setLessonOpen] = useState(false);
  const [editingLesson, setEditingLesson] = useState<FsLessonRow | null>(null);

  const [attOpen, setAttOpen] = useState(false);
  const [assessOpen, setAssessOpen] = useState(false);
  const [compOpen, setCompOpen] = useState(false);
  const [gradOpen, setGradOpen] = useState(false);

  const needle = search.trim().toLowerCase();

  const filteredStudents = useMemo(
    () =>
      students.filter(
        (s) =>
          !needle ||
          s.personName.toLowerCase().includes(needle) ||
          s.enrolmentNumber.toLowerCase().includes(needle) ||
          s.className.toLowerCase().includes(needle),
      ),
    [students, needle],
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

  const studentByPerson = useMemo(() => {
    const map = new Map<string, FsStudentRow>();
    for (const student of students) {
      if (!map.has(student.personId)) map.set(student.personId, student);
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
      canManageStudents && (canViewPeople || cellMemberPersonIds.has(personId))
    );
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
          {TABS.map((t) => (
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
          {canManageStudents && (
            <Button
              size="sm"
              onClick={() => {
                setStudentDefaultPersonId("");
                setEditingStudent(null);
                setStudentOpen(true);
              }}
            >
              <UserPlus className="mr-1.5 size-4" />
              Enrol student
            </Button>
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
            Your role reviews and verifies Foundation School records. Cell
            Leaders and the Discipleship &amp; Foundation School Manager enrol
            Cell Ministry members for Foundation School.
          </AlertDescription>
        </Alert>
      ) : null}

      {tab === "overview" && (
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
              {completions.filter((c) => c.verificationStatus === "pending").length}{" "}
              completions pending approval
            </CardContent>
          </Card>
        </div>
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

      {tab === "cell_members" && (
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Cell Ministry Members</CardTitle>
            <CardDescription>
              Every member added in Cell Ministry is linked to the central
              people register and appears here. Foundation School, Discipleship
              Class and Baptism progress stays in sync with enrolled student
              records and completions.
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
                      <TableHead>Foundation School</TableHead>
                      <TableHead>Discipleship Class</TableHead>
                      <TableHead>Baptism</TableHead>
                      <TableHead>Enrolment</TableHead>
                      {canManageStudents && (
                        <TableHead className="w-16" />
                      )}
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {filteredCellMembers.map((m) => {
                      const student = m.personId
                        ? studentByPerson.get(m.personId)
                        : undefined;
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
                              status={m.foundationSchoolStatus}
                            />
                          </TableCell>
                          <TableCell>
                            <WorkflowStatusBadge
                              status={m.discipleshipClassStatus}
                            />
                          </TableCell>
                          <TableCell>
                            <BaptismStatusBadge status={m.baptismStatus} />
                          </TableCell>
                          <TableCell>
                            {student ? (
                              <div className="space-y-1">
                                <div className="text-sm text-foreground">
                                  {student.className}
                                </div>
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
                              </div>
                            ) : (
                              <span className="text-xs text-muted-foreground">
                                Not enrolled
                              </span>
                            )}
                          </TableCell>
                          {canManageStudents && (
                            <TableCell>
                              {student ? (
                                <Button
                                  variant="ghost"
                                  size="icon"
                                  onClick={() => {
                                    setStudentDefaultPersonId("");
                                    setEditingStudent(student);
                                    setStudentOpen(true);
                                  }}
                                  title="Edit student enrolment"
                                >
                                  <Pencil className="size-4" />
                                </Button>
                              ) : (
                                <Button
                                  variant="outline"
                                  size="sm"
                                  disabled={!m.personId || classes.length === 0}
                                  title={
                                    classes.length === 0
                                      ? "Create a class cohort first"
                                      : undefined
                                  }
                                  onClick={() => {
                                    setStudentDefaultPersonId(
                                      m.personId ?? "",
                                    );
                                    setEditingStudent(null);
                                    setStudentOpen(true);
                                  }}
                                >
                                  Enrol
                                </Button>
                              )}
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
              Foundation School cohorts and assigned facilitators.
            </CardDescription>
          </CardHeader>
          <CardContent>
            {classes.length === 0 ? (
              <p className="py-6 text-center text-sm text-muted-foreground">
                No Foundation School classes created yet.
              </p>
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Class Name</TableHead>
                    <TableHead>Level</TableHead>
                    <TableHead>Dates</TableHead>
                    <TableHead>Facilitator</TableHead>
                    <TableHead>Status</TableHead>
                    {canManageClasses && <TableHead className="w-16" />}
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {classes.map((c) => (
                    <TableRow key={c.id}>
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
                    <TableHead>Enrolment #</TableHead>
                    <TableHead>Student</TableHead>
                    <TableHead>Class Cohort</TableHead>
                    <TableHead>Present Lessons</TableHead>
                    <TableHead>Student Status</TableHead>
                    <TableHead>Completion</TableHead>
                    {canManageStudents && <TableHead className="w-16" />}
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filteredStudents.map((s) => (
                    <TableRow key={s.id}>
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
                        {FS_COMPLETION_STATE_LABELS[s.completionStatus]}
                      </TableCell>
                      {canEditStudent(s.personId) && (
                        <TableCell>
                          <Button
                            variant="ghost"
                            size="icon"
                            onClick={() => {
                              setStudentDefaultPersonId("");
                              setEditingStudent(s);
                              setStudentOpen(true);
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

      {tab === "lessons" && (
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Lessons</CardTitle>
            <CardDescription>
              Scheduled and completed lessons per class cohort.
            </CardDescription>
          </CardHeader>
          <CardContent>
            {lessons.length === 0 ? (
              <p className="py-6 text-center text-sm text-muted-foreground">
                No lessons scheduled yet.
              </p>
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Lesson</TableHead>
                    <TableHead>Class</TableHead>
                    <TableHead>Date</TableHead>
                    <TableHead>Facilitator</TableHead>
                    <TableHead>Status</TableHead>
                    {canManageClasses && <TableHead className="w-16" />}
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {lessons.map((l) => (
                    <TableRow key={l.id}>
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
            {attendance.length === 0 ? (
              <p className="py-6 text-center text-sm text-muted-foreground">
                No lesson attendance recorded yet.
              </p>
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Student</TableHead>
                    <TableHead>Lesson</TableHead>
                    <TableHead>Date</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead>Notes</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {attendance
                    .filter(
                      (a) =>
                        !needle ||
                        a.studentName.toLowerCase().includes(needle) ||
                        a.lessonTitle.toLowerCase().includes(needle),
                    )
                    .map((a) => (
                      <TableRow key={a.id}>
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
            {assessments.length === 0 ? (
              <p className="py-6 text-center text-sm text-muted-foreground">
                No assessments recorded yet.
              </p>
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Student</TableHead>
                    <TableHead>Class</TableHead>
                    <TableHead>Assessment</TableHead>
                    <TableHead>Date</TableHead>
                    <TableHead>Score</TableHead>
                    <TableHead>Remarks</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {assessments.map((a) => (
                    <TableRow key={a.id}>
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
              {completions.length === 0 ? (
                <p className="py-6 text-center text-sm text-muted-foreground">
                  No completion records yet.
                </p>
              ) : (
                <Table>
                  <TableHeader>
                    <TableRow>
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
                    {completions.map((c) => (
                      <TableRow key={c.id}>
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
                  Authorised Foundation School graduate records.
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
              {graduates.length === 0 ? (
                <p className="py-6 text-center text-sm text-muted-foreground">
                  No graduate records yet.
                </p>
              ) : (
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Student</TableHead>
                      <TableHead>Enrolment #</TableHead>
                      <TableHead>Class</TableHead>
                      <TableHead>Graduation Date</TableHead>
                      <TableHead>Status</TableHead>
                      <TableHead>Certificate Ref</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {graduates.map((g) => (
                      <TableRow key={g.id}>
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
            ? `new-stu-${studentDefaultPersonId}`
            : "closed-stu")
        }
        open={studentOpen}
        onOpenChange={setStudentOpen}
        student={editingStudent}
        initialPersonId={studentDefaultPersonId}
        people={people}
        classes={classes}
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
    </div>
  );
}

// ---------------------------------------------------------------------------
// Dialogs
// ---------------------------------------------------------------------------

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
            {fsClass ? "Edit class cohort" : "New Foundation School class"}
          </DialogTitle>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="space-y-4">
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
  people,
  classes,
  defaultStudentStatus,
  todayIso,
  onSaved,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  student: FsStudentRow | null;
  initialPersonId: string;
  people: PersonOption[];
  classes: FsClassRow[];
  defaultStudentStatus: FsStudentStatus;
  todayIso: string;
  onSaved: () => void;
}) {
  const [pending, startTransition] = useTransition();
  const [personId, setPersonId] = useState(
    student?.personId ?? initialPersonId,
  );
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

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    startTransition(async () => {
      const res = await saveFsStudentAction({
        id: student?.id,
        personId,
        classId,
        enrolmentDate,
        studentStatus,
        completionStatus,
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
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>
            {student ? "Edit student enrolment" : "Enrol student"}
          </DialogTitle>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-1.5">
            <Label>Person</Label>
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
          </div>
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
                      {c.className}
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
          <div className="space-y-1.5">
            <Label htmlFor="fs-snotes">Notes</Label>
            <Textarea
              id="fs-snotes"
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
              disabled={pending || !personId || !classId}
            >
              {pending ? "Saving..." : "Save student"}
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
