"use client";

import { useRouter } from "next/navigation";
import { useMemo, useState, useTransition } from "react";
import {
  Calendar,
  CheckCircle2,
  Pencil,
  Plus,
  Search,
  ShieldCheck,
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
import {
  ADMIN_STATUS_BADGE,
  ADMIN_STATUS_LABELS,
  COMPLETION_STATUS_LABELS,
  CONFIRMATION_STATUS_BADGE,
  CONFIRMATION_STATUS_LABELS,
  READINESS_STATUS_BADGE,
  READINESS_STATUS_LABELS,
  REGISTRATION_STATUS_LABELS,
  SESSION_STATUS_BADGE,
  SESSION_STATUS_LABELS,
  VERIFICATION_STATUS_BADGE,
  VERIFICATION_STATUS_LABELS,
} from "@/lib/baptism";
import type {
  BaptismAdministrativeStatus,
  BaptismCandidateRow,
  BaptismCompletionStatus,
  BaptismReadinessStatus,
  BaptismRecordRow,
  BaptismRegistrationRow,
  BaptismRegistrationStatus,
  BaptismSessionRow,
  BaptismSessionStatus,
} from "@/lib/baptism-types";
import type { CellMinistryMemberProgress } from "@/lib/cells-types";
import type { UserOption } from "@/lib/evangelism-types";
import { formatDateShort } from "@/lib/format";
import {
  confirmBaptismRegistrationAction,
  recordBaptismCompletionAction,
  saveBaptismCandidateAction,
  saveBaptismRegistrationAction,
  saveBaptismSessionAction,
  verifyBaptismRecordAction,
} from "@/server/actions/baptism";

type PersonOption = {
  id: string;
  fullName: string;
  phone: string | null;
};

type TabKey =
  | "overview"
  | "cell_members"
  | "candidates"
  | "sessions"
  | "registrations"
  | "completed";

type Props = {
  candidates: BaptismCandidateRow[];
  sessions: BaptismSessionRow[];
  registrations: BaptismRegistrationRow[];
  records: BaptismRecordRow[];
  people: PersonOption[];
  users: UserOption[];
  cellMembers: CellMinistryMemberProgress[];
  canViewPeople: boolean;
  canManage: boolean;
  canVerify: boolean;
  canComplete: boolean;
  todayIso: string;
};

const TABS: Array<{ key: TabKey; label: string }> = [
  { key: "overview", label: "Overview" },
  { key: "cell_members", label: "Cell Members" },
  { key: "candidates", label: "Candidates" },
  { key: "sessions", label: "Sessions" },
  { key: "registrations", label: "Registrations" },
  { key: "completed", label: "Completed Baptisms" },
];

export function BaptismWorkspace({
  candidates,
  sessions,
  registrations,
  records,
  people,
  users,
  cellMembers,
  canViewPeople,
  canManage,
  canVerify,
  canComplete,
  todayIso,
}: Props) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [tab, setTab] = useState<TabKey>("overview");
  const [search, setSearch] = useState("");

  const [candidateOpen, setCandidateOpen] = useState(false);
  const [editingCandidate, setEditingCandidate] =
    useState<BaptismCandidateRow | null>(null);
  const [candidateDefaultPersonId, setCandidateDefaultPersonId] = useState("");

  const [sessionOpen, setSessionOpen] = useState(false);
  const [editingSession, setEditingSession] =
    useState<BaptismSessionRow | null>(null);

  const [registrationOpen, setRegistrationOpen] = useState(false);
  const [completionOpen, setCompletionOpen] = useState(false);

  const needle = search.trim().toLowerCase();

  const filteredCandidates = useMemo(
    () =>
      candidates.filter(
        (c) =>
          !needle ||
          c.personName.toLowerCase().includes(needle) ||
          (c.personPhone ?? "").toLowerCase().includes(needle),
      ),
    [candidates, needle],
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

  const candidateByPerson = useMemo(
    () => new Map(candidates.map((c) => [c.personId, c])),
    [candidates],
  );

  const cellMemberPersonIds = useMemo(
    () =>
      new Set(
        cellMembers
          .map((m) => m.personId)
          .filter((personId): personId is string => Boolean(personId)),
      ),
    [cellMembers],
  );

  const manageableCandidates = useMemo(
    () =>
      canViewPeople
        ? candidates
        : candidates.filter((c) => cellMemberPersonIds.has(c.personId)),
    [canViewPeople, candidates, cellMemberPersonIds],
  );

  function canEditCandidate(personId: string): boolean {
    return canManage && (canViewPeople || cellMemberPersonIds.has(personId));
  }

  const upcomingSessions = useMemo(
    () =>
      sessions.filter(
        (s) => s.sessionStatus === "scheduled" || s.sessionStatus === "in_progress",
      ),
    [sessions],
  );

  function handleConfirm(id: string, status: "confirmed" | "declined") {
    startTransition(async () => {
      const res = await confirmBaptismRegistrationAction({
        id,
        confirmationStatus: status,
      });
      if (!res.ok) {
        toast.error(res.message);
        return;
      }
      toast.success(res.message ?? "Confirmation updated.");
      router.refresh();
    });
  }

  function handleVerifyRecord(id: string, status: "verified" | "pending") {
    startTransition(async () => {
      const res = await verifyBaptismRecordAction({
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
              className={`rounded-lg px-3.5 py-2 text-sm font-medium transition-colors ${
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
          {canManage && (
            <>
              <Button
                variant="outline"
                size="sm"
                onClick={() => {
                  setEditingSession(null);
                  setSessionOpen(true);
                }}
              >
                <Calendar className="mr-1.5 size-4" />
                Schedule session
              </Button>
              <Button
                variant="outline"
                size="sm"
                onClick={() => setRegistrationOpen(true)}
              >
                <Plus className="mr-1.5 size-4" />
                Assign to session
              </Button>
              <Button
                size="sm"
                onClick={() => {
                  setCandidateDefaultPersonId("");
                  setEditingCandidate(null);
                  setCandidateOpen(true);
                }}
              >
                <UserPlus className="mr-1.5 size-4" />
                Register candidate
              </Button>
            </>
          )}
          {canComplete && (
            <Button
              variant="secondary"
              size="sm"
              onClick={() => setCompletionOpen(true)}
            >
              <CheckCircle2 className="mr-1.5 size-4" />
              Record completion
            </Button>
          )}
        </div>
      </div>

      {!canManage && (canVerify || canComplete) ? (
        <Alert>
          <ShieldCheck className="size-4" />
          <AlertTitle>Review and approval access</AlertTitle>
          <AlertDescription>
            Your role reviews and approves Baptism records. Cell Leaders and the
            Discipleship &amp; Foundation School Manager register Cell Ministry
            members for Baptism.
          </AlertDescription>
        </Alert>
      ) : null}

      {tab === "overview" && (
        <div className="space-y-6">
          <Alert>
            <ShieldCheck className="size-4" />
            <AlertTitle>Administrative tracking only</AlertTitle>
            <AlertDescription>
              Baptism records document administrative readiness, session
              scheduling, authorised confirmations and completions. Spiritual
              eligibility and pastoral decisions remain with church leadership.
            </AlertDescription>
          </Alert>

          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <Card>
              <CardHeader className="pb-2">
                <CardDescription>Total candidates</CardDescription>
                <CardTitle className="text-2xl">{candidates.length}</CardTitle>
              </CardHeader>
              <CardContent className="text-xs text-muted-foreground">
                Linked to central people register
              </CardContent>
            </Card>
            <Card>
              <CardHeader className="pb-2">
                <CardDescription>Upcoming sessions</CardDescription>
                <CardTitle className="text-2xl">
                  {upcomingSessions.length}
                </CardTitle>
              </CardHeader>
              <CardContent className="text-xs text-muted-foreground">
                Scheduled or in progress
              </CardContent>
            </Card>
            <Card>
              <CardHeader className="pb-2">
                <CardDescription>Session registrations</CardDescription>
                <CardTitle className="text-2xl">{registrations.length}</CardTitle>
              </CardHeader>
              <CardContent className="text-xs text-muted-foreground">
                {registrations.filter((r) => r.confirmationStatus === "pending").length}{" "}
                pending confirmation
              </CardContent>
            </Card>
            <Card>
              <CardHeader className="pb-2">
                <CardDescription>Completed baptisms</CardDescription>
                <CardTitle className="text-2xl">
                  {records.filter((r) => r.completionStatus === "completed").length}
                </CardTitle>
              </CardHeader>
              <CardContent className="text-xs text-muted-foreground">
                {records.filter((r) => r.verificationStatus === "verified").length}{" "}
                verified
              </CardContent>
            </Card>
          </div>
        </div>
      )}

      {tab !== "overview" && (
        <div className="relative max-w-md">
          <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by member, cell or phone..."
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
              people register. Their Foundation School, Discipleship Class and
              Baptism progress is shown here and stays in sync with Baptism
              candidate records.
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
                      <TableHead>Baptism Candidate</TableHead>
                      {canManage && <TableHead className="w-16" />}
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {filteredCellMembers.map((m) => {
                      const candidate = m.personId
                        ? candidateByPerson.get(m.personId)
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
                            {candidate ? (
                              <Badge
                                variant="outline"
                                className={
                                  ADMIN_STATUS_BADGE[
                                    candidate.administrativeStatus
                                  ]
                                }
                              >
                                {
                                  ADMIN_STATUS_LABELS[
                                    candidate.administrativeStatus
                                  ]
                                }
                              </Badge>
                            ) : (
                              <span className="text-xs text-muted-foreground">
                                Not registered
                              </span>
                            )}
                          </TableCell>
                          {canManage && (
                            <TableCell>
                              {candidate ? (
                                <Button
                                  variant="ghost"
                                  size="icon"
                                  onClick={() => {
                                    setCandidateDefaultPersonId("");
                                    setEditingCandidate(candidate);
                                    setCandidateOpen(true);
                                  }}
                                  title="Edit baptism candidate"
                                >
                                  <Pencil className="size-4" />
                                </Button>
                              ) : (
                                <Button
                                  variant="outline"
                                  size="sm"
                                  disabled={!m.personId}
                                  onClick={() => {
                                    setCandidateDefaultPersonId(
                                      m.personId ?? "",
                                    );
                                    setEditingCandidate(null);
                                    setCandidateOpen(true);
                                  }}
                                >
                                  Register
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

      {tab === "candidates" && (
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Baptism Candidates</CardTitle>
            <CardDescription>
              Registered candidates and their administrative readiness.
            </CardDescription>
          </CardHeader>
          <CardContent>
            {filteredCandidates.length === 0 ? (
              <p className="py-6 text-center text-sm text-muted-foreground">
                No baptism candidates found.
              </p>
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Person</TableHead>
                    <TableHead>Application Date</TableHead>
                    <TableHead>Readiness</TableHead>
                    <TableHead>Administrative Status</TableHead>
                    <TableHead>Notes</TableHead>
                    {canManage && <TableHead className="w-16" />}
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filteredCandidates.map((c) => (
                    <TableRow key={c.id}>
                      <TableCell>
                        <PersonReference
                          personId={c.personId}
                          canViewPeople={canViewPeople}
                        >
                          {c.personName}
                        </PersonReference>
                      </TableCell>
                      <TableCell>{formatDateShort(c.applicationDate)}</TableCell>
                      <TableCell>
                        <Badge
                          variant="outline"
                          className={READINESS_STATUS_BADGE[c.readinessStatus]}
                        >
                          {READINESS_STATUS_LABELS[c.readinessStatus]}
                        </Badge>
                      </TableCell>
                      <TableCell>
                        <Badge
                          variant="outline"
                          className={ADMIN_STATUS_BADGE[c.administrativeStatus]}
                        >
                          {ADMIN_STATUS_LABELS[c.administrativeStatus]}
                        </Badge>
                      </TableCell>
                      <TableCell className="max-w-xs truncate text-muted-foreground">
                        {c.notes ?? "—"}
                      </TableCell>
                      {canEditCandidate(c.personId) && (
                        <TableCell>
                          <Button
                            variant="ghost"
                            size="icon"
                            onClick={() => {
                              setCandidateDefaultPersonId("");
                              setEditingCandidate(c);
                              setCandidateOpen(true);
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

      {tab === "sessions" && (
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Baptism Sessions</CardTitle>
            <CardDescription>
              Scheduled and completed baptism services.
            </CardDescription>
          </CardHeader>
          <CardContent>
            {sessions.length === 0 ? (
              <p className="py-6 text-center text-sm text-muted-foreground">
                No baptism sessions scheduled yet.
              </p>
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Session</TableHead>
                    <TableHead>Date</TableHead>
                    <TableHead>Venue</TableHead>
                    <TableHead>Coordinator</TableHead>
                    <TableHead>Status</TableHead>
                    {canManage && <TableHead className="w-16" />}
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {sessions.map((s) => (
                    <TableRow key={s.id}>
                      <TableCell className="font-medium">
                        {s.sessionTitle}
                      </TableCell>
                      <TableCell>{formatDateShort(s.baptismDate)}</TableCell>
                      <TableCell>{s.venue ?? "—"}</TableCell>
                      <TableCell>{s.coordinatorName ?? "—"}</TableCell>
                      <TableCell>
                        <Badge
                          variant="outline"
                          className={SESSION_STATUS_BADGE[s.sessionStatus]}
                        >
                          {SESSION_STATUS_LABELS[s.sessionStatus]}
                        </Badge>
                      </TableCell>
                      {canManage && (
                        <TableCell>
                          <Button
                            variant="ghost"
                            size="icon"
                            onClick={() => {
                              setEditingSession(s);
                              setSessionOpen(true);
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

      {tab === "registrations" && (
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Session Registrations</CardTitle>
            <CardDescription>
              Authorised confirmation requires the <code>baptism.verify</code>{" "}
              permission.
            </CardDescription>
          </CardHeader>
          <CardContent>
            {registrations.length === 0 ? (
              <p className="py-6 text-center text-sm text-muted-foreground">
                No session registrations yet.
              </p>
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Candidate</TableHead>
                    <TableHead>Session</TableHead>
                    <TableHead>Registration</TableHead>
                    <TableHead>Confirmation</TableHead>
                    {canVerify && <TableHead className="text-right">Verify</TableHead>}
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {registrations
                    .filter(
                      (r) =>
                        !needle || r.personName.toLowerCase().includes(needle),
                    )
                    .map((r) => (
                      <TableRow key={r.id}>
                        <TableCell>
                          <PersonReference
                            personId={r.personId}
                            canViewPeople={canViewPeople}
                          >
                            {r.personName}
                          </PersonReference>
                        </TableCell>
                        <TableCell>
                          <div>{r.sessionTitle}</div>
                          <div className="text-xs text-muted-foreground">
                            {formatDateShort(r.baptismDate)}
                          </div>
                        </TableCell>
                        <TableCell>
                          {REGISTRATION_STATUS_LABELS[r.registrationStatus]}
                        </TableCell>
                        <TableCell>
                          <Badge
                            variant="outline"
                            className={
                              CONFIRMATION_STATUS_BADGE[r.confirmationStatus]
                            }
                          >
                            {CONFIRMATION_STATUS_LABELS[r.confirmationStatus]}
                          </Badge>
                        </TableCell>
                        {canVerify && (
                          <TableCell className="text-right">
                            <div className="flex justify-end gap-1.5">
                              {r.confirmationStatus !== "confirmed" && (
                                <Button
                                  size="sm"
                                  variant="outline"
                                  disabled={pending}
                                  onClick={() =>
                                    handleConfirm(r.id, "confirmed")
                                  }
                                >
                                  Confirm
                                </Button>
                              )}
                              {r.confirmationStatus !== "declined" && (
                                <Button
                                  size="sm"
                                  variant="ghost"
                                  disabled={pending}
                                  onClick={() => handleConfirm(r.id, "declined")}
                                >
                                  Decline
                                </Button>
                              )}
                            </div>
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

      {tab === "completed" && (
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Completed Baptisms</CardTitle>
            <CardDescription>
              Authorised completion and verification register.
            </CardDescription>
          </CardHeader>
          <CardContent>
            {records.length === 0 ? (
              <p className="py-6 text-center text-sm text-muted-foreground">
                No completed baptisms recorded yet.
              </p>
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Person</TableHead>
                    <TableHead>Baptism Date</TableHead>
                    <TableHead>Session</TableHead>
                    <TableHead>Completion</TableHead>
                    <TableHead>Verification</TableHead>
                    {canVerify && <TableHead className="text-right">Action</TableHead>}
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {records
                    .filter(
                      (r) =>
                        !needle || r.personName.toLowerCase().includes(needle),
                    )
                    .map((r) => (
                      <TableRow key={r.id}>
                        <TableCell>
                          <PersonReference
                            personId={r.personId}
                            canViewPeople={canViewPeople}
                          >
                            {r.personName}
                          </PersonReference>
                        </TableCell>
                        <TableCell>{formatDateShort(r.baptismDate)}</TableCell>
                        <TableCell>{r.sessionTitle ?? "—"}</TableCell>
                        <TableCell>
                          {COMPLETION_STATUS_LABELS[r.completionStatus]}
                        </TableCell>
                        <TableCell>
                          <Badge
                            variant="outline"
                            className={
                              VERIFICATION_STATUS_BADGE[r.verificationStatus]
                            }
                          >
                            {VERIFICATION_STATUS_LABELS[r.verificationStatus]}
                          </Badge>
                        </TableCell>
                        {canVerify && (
                          <TableCell className="text-right">
                            {r.verificationStatus === "pending" ? (
                              <Button
                                size="sm"
                                variant="outline"
                                disabled={pending}
                                onClick={() =>
                                  handleVerifyRecord(r.id, "verified")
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
                                  handleVerifyRecord(r.id, "pending")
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
      )}

      {/* Dialogs */}
      <CandidateDialog
        key={
          editingCandidate?.id ??
          (candidateOpen
            ? `new-cand-${candidateDefaultPersonId}`
            : "closed-cand")
        }
        open={candidateOpen}
        onOpenChange={setCandidateOpen}
        candidate={editingCandidate}
        initialPersonId={candidateDefaultPersonId}
        people={people}
        todayIso={todayIso}
        onSaved={() => router.refresh()}
      />

      <SessionDialog
        key={editingSession?.id ?? (sessionOpen ? "new-sess" : "closed-sess")}
        open={sessionOpen}
        onOpenChange={setSessionOpen}
        session={editingSession}
        users={users}
        todayIso={todayIso}
        onSaved={() => router.refresh()}
      />

      <RegistrationDialog
        key={registrationOpen ? "open-reg" : "closed-reg"}
        open={registrationOpen}
        onOpenChange={setRegistrationOpen}
        candidates={manageableCandidates}
        sessions={sessions}
        onSaved={() => router.refresh()}
      />

      <CompletionDialog
        key={completionOpen ? "open-comp" : "closed-comp"}
        open={completionOpen}
        onOpenChange={setCompletionOpen}
        candidates={candidates}
        sessions={sessions}
        todayIso={todayIso}
        onSaved={() => router.refresh()}
      />
    </div>
  );
}

// ---------------------------------------------------------------------------
// Dialogs
// ---------------------------------------------------------------------------

function CandidateDialog({
  open,
  onOpenChange,
  candidate,
  initialPersonId,
  people,
  todayIso,
  onSaved,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  candidate: BaptismCandidateRow | null;
  initialPersonId: string;
  people: PersonOption[];
  todayIso: string;
  onSaved: () => void;
}) {
  const [pending, startTransition] = useTransition();
  const [personId, setPersonId] = useState(
    candidate?.personId ?? initialPersonId,
  );
  const [applicationDate, setApplicationDate] = useState(
    candidate?.applicationDate ?? todayIso,
  );
  const [readinessStatus, setReadinessStatus] =
    useState<BaptismReadinessStatus>(
      candidate?.readinessStatus ?? "pending_review",
    );
  const [administrativeStatus, setAdministrativeStatus] =
    useState<BaptismAdministrativeStatus>(
      candidate?.administrativeStatus ?? "registered",
    );
  const [notes, setNotes] = useState(candidate?.notes ?? "");

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    startTransition(async () => {
      const res = await saveBaptismCandidateAction({
        id: candidate?.id,
        personId,
        applicationDate,
        readinessStatus,
        administrativeStatus,
        notes,
      });
      if (!res.ok) {
        toast.error(res.message);
        return;
      }
      toast.success(res.message ?? "Candidate saved.");
      onOpenChange(false);
      onSaved();
    });
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>
            {candidate ? "Edit baptism candidate" : "Register baptism candidate"}
          </DialogTitle>
          <DialogDescription>
            Link a person from the central register.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-1.5">
            <Label>Person</Label>
            <Select
              value={personId}
              onValueChange={setPersonId}
              disabled={Boolean(candidate)}
            >
              <SelectTrigger>
                <SelectValue placeholder="Select a person..." />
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
          <div className="space-y-1.5">
            <Label htmlFor="cand-date">Application date</Label>
            <Input
              id="cand-date"
              type="date"
              required
              value={applicationDate}
              onChange={(e) => setApplicationDate(e.target.value)}
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label>Readiness status</Label>
              <Select
                value={readinessStatus}
                onValueChange={(v) =>
                  setReadinessStatus(v as BaptismReadinessStatus)
                }
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {Object.entries(READINESS_STATUS_LABELS).map(([k, l]) => (
                    <SelectItem key={k} value={k}>
                      {l}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label>Administrative status</Label>
              <Select
                value={administrativeStatus}
                onValueChange={(v) =>
                  setAdministrativeStatus(v as BaptismAdministrativeStatus)
                }
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {Object.entries(ADMIN_STATUS_LABELS).map(([k, l]) => (
                    <SelectItem key={k} value={k}>
                      {l}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="cand-notes">Notes</Label>
            <Textarea
              id="cand-notes"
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
            <Button type="submit" disabled={pending || !personId}>
              {pending ? "Saving..." : "Save candidate"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function SessionDialog({
  open,
  onOpenChange,
  session,
  users,
  todayIso,
  onSaved,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  session: BaptismSessionRow | null;
  users: UserOption[];
  todayIso: string;
  onSaved: () => void;
}) {
  const [pending, startTransition] = useTransition();
  const [sessionTitle, setSessionTitle] = useState(
    session?.sessionTitle ?? "",
  );
  const [baptismDate, setBaptismDate] = useState(
    session?.baptismDate ?? todayIso,
  );
  const [venue, setVenue] = useState(session?.venue ?? "");
  const [coordinatorId, setCoordinatorId] = useState(
    session?.coordinatorId ?? "",
  );
  const [sessionStatus, setSessionStatus] = useState<BaptismSessionStatus>(
    session?.sessionStatus ?? "scheduled",
  );
  const [notes, setNotes] = useState(session?.notes ?? "");

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    startTransition(async () => {
      const res = await saveBaptismSessionAction({
        id: session?.id,
        sessionTitle,
        baptismDate,
        venue,
        coordinatorId,
        sessionStatus,
        notes,
      });
      if (!res.ok) {
        toast.error(res.message);
        return;
      }
      toast.success(res.message ?? "Session saved.");
      onOpenChange(false);
      onSaved();
    });
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>
            {session ? "Edit baptism session" : "Schedule baptism session"}
          </DialogTitle>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="bs-title">Session title</Label>
            <Input
              id="bs-title"
              required
              value={sessionTitle}
              onChange={(e) => setSessionTitle(e.target.value)}
              placeholder="e.g. Q1 Water Baptism Service"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label htmlFor="bs-date">Baptism date</Label>
              <Input
                id="bs-date"
                type="date"
                required
                value={baptismDate}
                onChange={(e) => setBaptismDate(e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label>Status</Label>
              <Select
                value={sessionStatus}
                onValueChange={(v) =>
                  setSessionStatus(v as BaptismSessionStatus)
                }
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {Object.entries(SESSION_STATUS_LABELS).map(([k, l]) => (
                    <SelectItem key={k} value={k}>
                      {l}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="bs-venue">Venue</Label>
            <Input
              id="bs-venue"
              value={venue}
              onChange={(e) => setVenue(e.target.value)}
            />
          </div>
          <div className="space-y-1.5">
            <Label>Coordinator</Label>
            <Select
              value={coordinatorId || "none"}
              onValueChange={(v) => setCoordinatorId(v === "none" ? "" : v)}
            >
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="none">None assigned</SelectItem>
                {users.map((u) => (
                  <SelectItem key={u.id} value={u.id}>
                    {u.fullName}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="bs-notes">Notes</Label>
            <Textarea
              id="bs-notes"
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
            <Button type="submit" disabled={pending}>
              {pending ? "Saving..." : "Save session"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function RegistrationDialog({
  open,
  onOpenChange,
  candidates,
  sessions,
  onSaved,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  candidates: BaptismCandidateRow[];
  sessions: BaptismSessionRow[];
  onSaved: () => void;
}) {
  const [pending, startTransition] = useTransition();
  const [candidateId, setCandidateId] = useState("");
  const [baptismSessionId, setBaptismSessionId] = useState("");
  const [registrationStatus] = useState<BaptismRegistrationStatus>("registered");
  const [notes, setNotes] = useState("");

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    startTransition(async () => {
      const res = await saveBaptismRegistrationAction({
        candidateId,
        baptismSessionId,
        registrationStatus,
        notes,
      });
      if (!res.ok) {
        toast.error(res.message);
        return;
      }
      toast.success(res.message ?? "Registration saved.");
      onOpenChange(false);
      onSaved();
    });
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>Register candidate for session</DialogTitle>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-1.5">
            <Label>Candidate</Label>
            <Select value={candidateId} onValueChange={setCandidateId}>
              <SelectTrigger>
                <SelectValue placeholder="Select candidate..." />
              </SelectTrigger>
              <SelectContent>
                {candidates.map((c) => (
                  <SelectItem key={c.id} value={c.id}>
                    {c.personName}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1.5">
            <Label>Baptism session</Label>
            <Select
              value={baptismSessionId}
              onValueChange={setBaptismSessionId}
            >
              <SelectTrigger>
                <SelectValue placeholder="Select session..." />
              </SelectTrigger>
              <SelectContent>
                {sessions.map((s) => (
                  <SelectItem key={s.id} value={s.id}>
                    {s.sessionTitle} ({formatDateShort(s.baptismDate)})
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="br-notes">Notes</Label>
            <Textarea
              id="br-notes"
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
              disabled={pending || !candidateId || !baptismSessionId}
            >
              {pending ? "Saving..." : "Register"}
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
  candidates,
  sessions,
  todayIso,
  onSaved,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  candidates: BaptismCandidateRow[];
  sessions: BaptismSessionRow[];
  todayIso: string;
  onSaved: () => void;
}) {
  const [pending, startTransition] = useTransition();
  const [candidateId, setCandidateId] = useState("");
  const [sessionId, setSessionId] = useState("");
  const [baptismDate, setBaptismDate] = useState(todayIso);
  const [completionStatus] = useState<BaptismCompletionStatus>("completed");
  const [notes, setNotes] = useState("");

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    startTransition(async () => {
      const res = await recordBaptismCompletionAction({
        candidateId,
        sessionId,
        baptismDate,
        completionStatus,
        notes,
      });
      if (!res.ok) {
        toast.error(res.message);
        return;
      }
      toast.success(res.message ?? "Completion recorded.");
      onOpenChange(false);
      onSaved();
    });
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>Record baptism completion</DialogTitle>
          <DialogDescription>
            Requires <code>baptism.complete</code> permission.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-1.5">
            <Label>Candidate</Label>
            <Select value={candidateId} onValueChange={setCandidateId}>
              <SelectTrigger>
                <SelectValue placeholder="Select candidate..." />
              </SelectTrigger>
              <SelectContent>
                {candidates.map((c) => (
                  <SelectItem key={c.id} value={c.id}>
                    {c.personName}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label htmlFor="bc-date">Baptism date</Label>
              <Input
                id="bc-date"
                type="date"
                required
                value={baptismDate}
                onChange={(e) => setBaptismDate(e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label>Session (optional)</Label>
              <Select
                value={sessionId || "none"}
                onValueChange={(v) => setSessionId(v === "none" ? "" : v)}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">No linked session</SelectItem>
                  {sessions.map((s) => (
                    <SelectItem key={s.id} value={s.id}>
                      {s.sessionTitle}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="bc-notes">Notes</Label>
            <Textarea
              id="bc-notes"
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
            <Button type="submit" disabled={pending || !candidateId}>
              {pending ? "Saving..." : "Record completion"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
