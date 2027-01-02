"use client";

import { useRouter } from "next/navigation";
import { useMemo, useState, useTransition } from "react";
import {
  AlertTriangle,
  ArrowRight,
  ClipboardList,
  MapPin,
  Pencil,
  Plus,
  Search,
  UserPlus,
} from "lucide-react";
import { toast } from "sonner";

import { PersonReference } from "@/components/people/person-reference";
import { PhoneActions } from "@/components/people/phone-actions";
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
  ACTIVITY_STATUS_BADGE,
  ACTIVITY_STATUS_LABELS,
  ACTIVITY_TYPE_LABELS,
  ASSIGNMENT_STATUS_BADGE,
  ASSIGNMENT_STATUS_LABELS,
  CONTACT_METHOD_LABELS,
  CONTACT_STATUS_BADGE,
  CONTACT_STATUS_LABELS,
  FOLLOW_UP_METHOD_LABELS,
  INTEREST_LEVEL_LABELS,
  isFollowUpOverdue,
} from "@/lib/evangelism";
import type {
  EvangelismActivityRow,
  EvangelismActivityStatus,
  EvangelismActivityType,
  EvangelismCellOption,
  EvangelismContactMethod,
  EvangelismContactRow,
  EvangelismContactStatus,
  EvangelismInterestLevel,
  EvangelismOverviewStats,
  FollowUpAssignmentRow,
  FollowUpAssignmentStatus,
  FollowUpMemberOption,
  FollowUpMethod,
  FollowUpRecordRow,
  UserOption,
} from "@/lib/evangelism-types";
import { formatDateShort } from "@/lib/format";
import {
  pushEvangelismContactToCellAction,
  recordFollowUpOutcomeAction,
  saveEvangelismActivityAction,
  saveEvangelismContactAction,
  saveFollowUpAssignmentAction,
} from "@/server/actions/evangelism";

type TabKey = "overview" | "activities" | "contacts" | "followups";

type Props = {
  activities: EvangelismActivityRow[];
  contacts: EvangelismContactRow[];
  assignments: FollowUpAssignmentRow[];
  followUpRecords: FollowUpRecordRow[];
  stats: EvangelismOverviewStats;
  members: FollowUpMemberOption[];
  users: UserOption[];
  pushCells: EvangelismCellOption[];
  canPushToCellMinistry: boolean;
  canViewPeople: boolean;
  canManage: boolean;
  canAssignFollowUp: boolean;
  todayIso: string;
};

const TABS: Array<{ key: TabKey; label: string }> = [
  { key: "overview", label: "Overview" },
  { key: "activities", label: "Activities" },
  { key: "contacts", label: "New People" },
  { key: "followups", label: "Member Follow-up" },
];

export function EvangelismWorkspace({
  activities,
  contacts,
  assignments,
  followUpRecords,
  stats,
  members,
  users,
  pushCells,
  canPushToCellMinistry,
  canViewPeople,
  canManage,
  canAssignFollowUp,
  todayIso,
}: Props) {
  const router = useRouter();
  const [tab, setTab] = useState<TabKey>("overview");
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<string>("all");

  // Dialog states
  const [activityOpen, setActivityOpen] = useState(false);
  const [editingActivity, setEditingActivity] =
    useState<EvangelismActivityRow | null>(null);

  const [contactOpen, setContactOpen] = useState(false);
  const [editingContact, setEditingContact] =
    useState<EvangelismContactRow | null>(null);

  const [assignmentOpen, setAssignmentOpen] = useState(false);
  const [editingAssignment, setEditingAssignment] =
    useState<FollowUpAssignmentRow | null>(null);

  const [outcomeOpen, setOutcomeOpen] = useState(false);
  const [outcomeTarget, setOutcomeTarget] = useState<{
    personId: string;
    personName: string;
    personPhone?: string | null;
    assignmentId?: string;
  } | null>(null);

  const [pushOpen, setPushOpen] = useState(false);
  const [pushTarget, setPushTarget] = useState<EvangelismContactRow | null>(
    null,
  );

  const needle = search.trim().toLowerCase();

  const filteredActivities = useMemo(() => {
    return activities.filter((a) => {
      if (statusFilter !== "all" && a.activityStatus !== statusFilter) {
        return false;
      }
      if (!needle) return true;
      return (
        a.activityName.toLowerCase().includes(needle) ||
        (a.location ?? "").toLowerCase().includes(needle) ||
        (a.coordinatorName ?? "").toLowerCase().includes(needle)
      );
    });
  }, [activities, statusFilter, needle]);

  const filteredContacts = useMemo(() => {
    return contacts.filter((c) => {
      if (statusFilter !== "all" && c.status !== statusFilter) return false;
      if (!needle) return true;
      return (
        c.personName.toLowerCase().includes(needle) ||
        (c.personPhone ?? "").toLowerCase().includes(needle) ||
        (c.activityName ?? "").toLowerCase().includes(needle)
      );
    });
  }, [contacts, statusFilter, needle]);

  const overdueAssignments = useMemo(
    () =>
      assignments.filter((a) =>
        isFollowUpOverdue(a.dueDate, a.status, todayIso),
      ),
    [assignments, todayIso],
  );

  function switchTab(next: TabKey) {
    setTab(next);
    setStatusFilter("all");
  }

  function openOutcome(target: {
    personId: string;
    personName: string;
    personPhone?: string | null;
    assignmentId?: string;
  }) {
    setOutcomeTarget(target);
    setOutcomeOpen(true);
  }

  return (
    <div className="space-y-6">
      {/* Navigation tabs + primary actions */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border/80 pb-3">
        <div className="flex flex-wrap gap-1.5">
          {TABS.map((t) => (
            <button
              key={t.key}
              type="button"
              onClick={() => switchTab(t.key)}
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
                  setEditingActivity(null);
                  setActivityOpen(true);
                }}
              >
                <Plus className="mr-1.5 size-4" />
                New activity
              </Button>
              <Button
                size="sm"
                onClick={() => {
                  setEditingContact(null);
                  setContactOpen(true);
                }}
              >
                <UserPlus className="mr-1.5 size-4" />
                Add new person
              </Button>
            </>
          )}
          {(canAssignFollowUp || canManage) && (
            <Button
              variant="outline"
              size="sm"
              onClick={() => {
                setEditingAssignment(null);
                setAssignmentOpen(true);
              }}
            >
              <ClipboardList className="mr-1.5 size-4" />
              Assign follow-up
            </Button>
          )}
        </div>
      </div>

      {/* Overview Tab */}
      {tab === "overview" && (
        <div className="space-y-6">
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <Card>
              <CardHeader className="pb-2">
                <CardDescription>Evangelism activities</CardDescription>
                <CardTitle className="text-2xl">{stats.totalActivities}</CardTitle>
              </CardHeader>
              <CardContent className="text-xs text-muted-foreground">
                Outreaches, cell evangelism & visits
              </CardContent>
            </Card>
            <Card>
              <CardHeader className="pb-2">
                <CardDescription>New people reached</CardDescription>
                <CardTitle className="text-2xl">{stats.totalContacts}</CardTitle>
              </CardHeader>
              <CardContent className="text-xs text-muted-foreground">
                Registered from outreach
              </CardContent>
            </Card>
            <Card>
              <CardHeader className="pb-2">
                <CardDescription>In Cell Ministry</CardDescription>
                <CardTitle className="text-2xl">
                  {stats.inCellMinistryCount}
                </CardTitle>
              </CardHeader>
              <CardContent className="text-xs text-muted-foreground">
                Pushed into cell membership
              </CardContent>
            </Card>
            <Card>
              <CardHeader className="pb-2">
                <CardDescription>Open member follow-ups</CardDescription>
                <CardTitle className="text-2xl">{stats.openFollowUps}</CardTitle>
              </CardHeader>
              <CardContent className="text-xs text-muted-foreground">
                {stats.overdueFollowUps > 0 ? (
                  <span className="font-medium text-rose-600">
                    {stats.overdueFollowUps} overdue
                  </span>
                ) : (
                  "None overdue"
                )}
              </CardContent>
            </Card>
          </div>

          {overdueAssignments.length > 0 && (
            <Card className="border-amber-200 bg-amber-50/50">
              <CardHeader className="pb-3">
                <CardTitle className="flex items-center gap-2 text-base text-amber-900">
                  <AlertTriangle className="size-4 text-amber-700" />
                  Overdue member follow-up queue ({overdueAssignments.length})
                </CardTitle>
                <CardDescription>
                  Member follow-up assignments whose due date has passed
                  without completion.
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-2">
                {overdueAssignments.slice(0, 6).map((a) => (
                  <div
                    key={a.id}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-amber-200/80 bg-white px-3 py-2 text-sm"
                  >
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <PersonReference
                          personId={a.personId}
                          canViewPeople={canViewPeople}
                        >
                          {a.personName}
                        </PersonReference>
                        {a.personPhone ? (
                          <span className="text-xs text-muted-foreground">
                            {a.personPhone}
                          </span>
                        ) : null}
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        <PhoneActions phone={a.personPhone} />
                        <span className="text-xs text-muted-foreground">
                          Assigned to {a.assignedToName ?? "Unassigned"} · Due{" "}
                          {a.dueDate ? formatDateShort(a.dueDate) : "—"}
                        </span>
                      </div>
                    </div>
                    {(canAssignFollowUp || canManage) && (
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() =>
                          openOutcome({
                            personId: a.personId,
                            personName: a.personName,
                            personPhone: a.personPhone,
                            assignmentId: a.id,
                          })
                        }
                      >
                        Record outcome
                      </Button>
                    )}
                  </div>
                ))}
              </CardContent>
            </Card>
          )}

          <div className="grid gap-4 lg:grid-cols-2">
            <Card>
              <CardHeader>
                <CardTitle className="text-base">Recent activities</CardTitle>
                <CardDescription>Latest evangelism outreaches</CardDescription>
              </CardHeader>
              <CardContent className="space-y-2">
                {activities.length === 0 ? (
                  <p className="text-sm text-muted-foreground">
                    No evangelism activities recorded yet.
                  </p>
                ) : (
                  activities.slice(0, 5).map((a) => (
                    <div
                      key={a.id}
                      className="flex items-center justify-between gap-2 rounded-lg border border-border/70 px-3 py-2 text-sm"
                    >
                      <div className="min-w-0">
                        <p className="truncate font-medium">{a.activityName}</p>
                        <p className="text-xs text-muted-foreground">
                          {formatDateShort(a.activityDate)} ·{" "}
                          {ACTIVITY_TYPE_LABELS[a.activityType]}
                          {a.location ? ` · ${a.location}` : ""}
                        </p>
                      </div>
                      <Badge
                        variant="outline"
                        className={ACTIVITY_STATUS_BADGE[a.activityStatus]}
                      >
                        {ACTIVITY_STATUS_LABELS[a.activityStatus]}
                      </Badge>
                    </div>
                  ))
                )}
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle className="text-base">
                  Recent member follow-up outcomes
                </CardTitle>
                <CardDescription>
                  Latest documented follow-ups for church members
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-2">
                {followUpRecords.length === 0 ? (
                  <p className="text-sm text-muted-foreground">
                    No follow-up outcomes recorded yet.
                  </p>
                ) : (
                  followUpRecords.slice(0, 5).map((r) => (
                    <div
                      key={r.id}
                      className="rounded-lg border border-border/70 px-3 py-2 text-sm"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <PersonReference
                          personId={r.personId}
                          canViewPeople={canViewPeople}
                        >
                          {r.personName}
                        </PersonReference>
                        <span className="text-xs text-muted-foreground">
                          {formatDateShort(r.followUpDate)} ·{" "}
                          {FOLLOW_UP_METHOD_LABELS[r.followUpMethod]}
                        </span>
                      </div>
                      <p className="mt-1 line-clamp-2 text-xs text-muted-foreground">
                        {r.outcome}
                      </p>
                    </div>
                  ))
                )}
              </CardContent>
            </Card>
          </div>
        </div>
      )}

      {/* Search bar for list tabs */}
      {tab !== "overview" && (
        <div className="flex flex-wrap items-center gap-3">
          <div className="relative min-w-[240px] flex-1">
            <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search by name, phone, location or activity..."
              className="pl-9"
            />
          </div>
          {tab === "activities" && (
            <Select value={statusFilter} onValueChange={setStatusFilter}>
              <SelectTrigger className="w-44">
                <SelectValue placeholder="All statuses" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All statuses</SelectItem>
                <SelectItem value="planned">Planned</SelectItem>
                <SelectItem value="in_progress">In progress</SelectItem>
                <SelectItem value="completed">Completed</SelectItem>
                <SelectItem value="cancelled">Cancelled</SelectItem>
              </SelectContent>
            </Select>
          )}
          {tab === "contacts" && (
            <Select value={statusFilter} onValueChange={setStatusFilter}>
              <SelectTrigger className="w-48">
                <SelectValue placeholder="All statuses" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All statuses</SelectItem>
                {Object.entries(CONTACT_STATUS_LABELS).map(([k, label]) => (
                  <SelectItem key={k} value={k}>
                    {label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          )}
        </div>
      )}

      {/* Activities Tab */}
      {tab === "activities" && (
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Evangelism Activities</CardTitle>
            <CardDescription>
              Outreaches, cell evangelism, crusades and other outreach events
              where new people are met.
            </CardDescription>
          </CardHeader>
          <CardContent>
            {filteredActivities.length === 0 ? (
              <p className="py-6 text-center text-sm text-muted-foreground">
                No matching activities found.
              </p>
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Activity</TableHead>
                    <TableHead>Type</TableHead>
                    <TableHead>Date</TableHead>
                    <TableHead>Location</TableHead>
                    <TableHead>Coordinator</TableHead>
                    <TableHead>Status</TableHead>
                    {canManage && <TableHead className="w-16" />}
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filteredActivities.map((a) => (
                    <TableRow key={a.id}>
                      <TableCell className="font-medium">
                        {a.activityName}
                      </TableCell>
                      <TableCell>{ACTIVITY_TYPE_LABELS[a.activityType]}</TableCell>
                      <TableCell>{formatDateShort(a.activityDate)}</TableCell>
                      <TableCell className="text-muted-foreground">
                        {a.location ? (
                          <span className="inline-flex items-center gap-1">
                            <MapPin className="size-3.5" />
                            {a.location}
                          </span>
                        ) : (
                          "—"
                        )}
                      </TableCell>
                      <TableCell>{a.coordinatorName ?? "—"}</TableCell>
                      <TableCell>
                        <Badge
                          variant="outline"
                          className={ACTIVITY_STATUS_BADGE[a.activityStatus]}
                        >
                          {ACTIVITY_STATUS_LABELS[a.activityStatus]}
                        </Badge>
                      </TableCell>
                      {canManage && (
                        <TableCell>
                          <Button
                            variant="ghost"
                            size="icon"
                            onClick={() => {
                              setEditingActivity(a);
                              setActivityOpen(true);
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

      {/* New People Tab (Evangelism contacts) */}
      {tab === "contacts" && (
        <Card>
          <CardHeader>
            <CardTitle className="text-base">
              New People from Outreach
            </CardTitle>
            <CardDescription>
              New people met during evangelism who are not yet church members.
              Call or text them, and push them into Cell Ministry when they
              start coming to church.
            </CardDescription>
          </CardHeader>
          <CardContent>
            {filteredContacts.length === 0 ? (
              <p className="py-6 text-center text-sm text-muted-foreground">
                No matching new people found.
              </p>
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>New person</TableHead>
                    <TableHead>Activity</TableHead>
                    <TableHead>Contact Date</TableHead>
                    <TableHead>Method / Interest</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead>Cell Ministry</TableHead>
                    <TableHead className="text-right">Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filteredContacts.map((c) => (
                    <TableRow key={c.id}>
                      <TableCell>
                        {c.personId ? (
                          <PersonReference
                            personId={c.personId}
                            canViewPeople={canViewPeople}
                          >
                            {c.personName}
                          </PersonReference>
                        ) : (
                          <span className="font-medium">{c.personName}</span>
                        )}
                        {c.personPhone ? (
                          <div className="text-xs text-muted-foreground">
                            {c.personPhone}
                          </div>
                        ) : null}
                        <PhoneActions phone={c.personPhone} className="mt-1" />
                      </TableCell>
                      <TableCell>{c.activityName ?? "Direct contact"}</TableCell>
                      <TableCell>{formatDateShort(c.contactDate)}</TableCell>
                      <TableCell>
                        <div>{CONTACT_METHOD_LABELS[c.contactMethod]}</div>
                        <div className="text-xs text-muted-foreground">
                          {INTEREST_LEVEL_LABELS[c.interestLevel]}
                        </div>
                      </TableCell>
                      <TableCell>
                        <Badge
                          variant="outline"
                          className={CONTACT_STATUS_BADGE[c.status]}
                        >
                          {CONTACT_STATUS_LABELS[c.status]}
                        </Badge>
                      </TableCell>
                      <TableCell>
                        {c.pushedToCellAt ? (
                          <div className="space-y-1">
                            <Badge
                              variant="outline"
                              className="border-emerald-200 bg-emerald-50 text-emerald-700"
                            >
                              In Cell Ministry
                            </Badge>
                            <div className="text-xs text-muted-foreground">
                              {c.pushedCellName ?? "Cell member"} ·{" "}
                              {formatDateShort(c.pushedToCellAt)}
                            </div>
                          </div>
                        ) : (
                          <span className="text-xs text-muted-foreground">
                            Not yet
                          </span>
                        )}
                      </TableCell>
                      <TableCell className="text-right">
                        <div className="flex flex-wrap items-center justify-end gap-1">
                          {canPushToCellMinistry &&
                            canManage &&
                            !c.pushedToCellAt && (
                              <Button
                                variant="outline"
                                size="sm"
                                onClick={() => {
                                  setPushTarget(c);
                                  setPushOpen(true);
                                }}
                              >
                                <ArrowRight className="size-3.5" />
                                Push to Cell
                              </Button>
                            )}
                          {canManage && (
                            <Button
                              variant="ghost"
                              size="icon"
                              onClick={() => {
                                setEditingContact(c);
                                setContactOpen(true);
                              }}
                            >
                              <Pencil className="size-4" />
                            </Button>
                          )}
                        </div>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
          </CardContent>
        </Card>
      )}

      {/* Member Follow-up Tab */}
      {tab === "followups" && (
        <div className="space-y-6">
          <Card>
            <CardHeader>
              <CardTitle className="text-base">
                Member Follow-up Assignments
              </CardTitle>
              <CardDescription>
                Follow-up tasks for church members. Members come from Cell
                Ministry.
              </CardDescription>
            </CardHeader>
            <CardContent>
              {assignments.length === 0 ? (
                <p className="py-6 text-center text-sm text-muted-foreground">
                  No member follow-up assignments yet. Use Assign follow-up to
                  schedule one for a cell member.
                </p>
              ) : (
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Member</TableHead>
                      <TableHead>Assigned To</TableHead>
                      <TableHead>Assigned</TableHead>
                      <TableHead>Due Date</TableHead>
                      <TableHead>Status</TableHead>
                      <TableHead className="text-right">Actions</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {assignments
                      .filter(
                        (a) =>
                          !needle ||
                          a.personName.toLowerCase().includes(needle) ||
                          (a.personPhone ?? "").toLowerCase().includes(needle) ||
                          (a.assignedToName ?? "").toLowerCase().includes(needle),
                      )
                      .map((a) => {
                        const overdue = isFollowUpOverdue(
                          a.dueDate,
                          a.status,
                          todayIso,
                        );
                        return (
                          <TableRow key={a.id}>
                            <TableCell>
                              <PersonReference
                                personId={a.personId}
                                canViewPeople={canViewPeople}
                              >
                                {a.personName}
                              </PersonReference>
                              {a.personPhone ? (
                                <div className="text-xs text-muted-foreground">
                                  {a.personPhone}
                                </div>
                              ) : null}
                              <PhoneActions
                                phone={a.personPhone}
                                className="mt-1"
                              />
                            </TableCell>
                            <TableCell>{a.assignedToName ?? "—"}</TableCell>
                            <TableCell>{formatDateShort(a.assignmentDate)}</TableCell>
                            <TableCell>
                              {a.dueDate ? (
                                <span
                                  className={
                                    overdue
                                      ? "font-medium text-rose-600"
                                      : undefined
                                  }
                                >
                                  {formatDateShort(a.dueDate)}
                                  {overdue ? " (Overdue)" : ""}
                                </span>
                              ) : (
                                "—"
                              )}
                            </TableCell>
                            <TableCell>
                              <Badge
                                variant="outline"
                                className={ASSIGNMENT_STATUS_BADGE[a.status]}
                              >
                                {ASSIGNMENT_STATUS_LABELS[a.status]}
                              </Badge>
                            </TableCell>
                            <TableCell className="text-right">
                              {(canAssignFollowUp || canManage) && (
                                <div className="flex justify-end gap-1">
                                  <Button
                                    variant="outline"
                                    size="sm"
                                    onClick={() =>
                                      openOutcome({
                                        personId: a.personId,
                                        personName: a.personName,
                                        personPhone: a.personPhone,
                                        assignmentId: a.id,
                                      })
                                    }
                                  >
                                    Record outcome
                                  </Button>
                                  <Button
                                    variant="ghost"
                                    size="icon"
                                    onClick={() => {
                                      setEditingAssignment(a);
                                      setAssignmentOpen(true);
                                    }}
                                  >
                                    <Pencil className="size-4" />
                                  </Button>
                                </div>
                              )}
                            </TableCell>
                          </TableRow>
                        );
                      })}
                  </TableBody>
                </Table>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="text-base">
                Member Follow-up History
              </CardTitle>
              <CardDescription>
                Chronological log of recorded follow-up outcomes and next
                actions for church members.
              </CardDescription>
            </CardHeader>
            <CardContent>
              {followUpRecords.length === 0 ? (
                <p className="py-6 text-center text-sm text-muted-foreground">
                  No follow-up outcomes recorded yet.
                </p>
              ) : (
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Member</TableHead>
                      <TableHead>Date</TableHead>
                      <TableHead>Method</TableHead>
                      <TableHead>Outcome</TableHead>
                      <TableHead>Next Action</TableHead>
                      <TableHead>Recorded By</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {followUpRecords.map((r) => (
                      <TableRow key={r.id}>
                        <TableCell>
                          <PersonReference
                            personId={r.personId}
                            canViewPeople={canViewPeople}
                          >
                            {r.personName}
                          </PersonReference>
                          {r.personPhone ? (
                            <div className="text-xs text-muted-foreground">
                              {r.personPhone}
                            </div>
                          ) : null}
                          <PhoneActions
                            phone={r.personPhone}
                            className="mt-1"
                          />
                        </TableCell>
                        <TableCell>{formatDateShort(r.followUpDate)}</TableCell>
                        <TableCell>
                          {FOLLOW_UP_METHOD_LABELS[r.followUpMethod]}
                        </TableCell>
                        <TableCell className="max-w-xs whitespace-normal">
                          {r.outcome}
                        </TableCell>
                        <TableCell className="text-muted-foreground">
                          {r.nextAction ?? "—"}
                          {r.nextActionDate
                            ? ` (${formatDateShort(r.nextActionDate)})`
                            : ""}
                        </TableCell>
                        <TableCell>{r.assignedToName ?? "—"}</TableCell>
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
      <ActivityDialog
        key={editingActivity?.id ?? (activityOpen ? "new-act" : "closed-act")}
        open={activityOpen}
        onOpenChange={setActivityOpen}
        activity={editingActivity}
        users={users}
        todayIso={todayIso}
        onSaved={() => router.refresh()}
      />

      <ContactDialog
        key={editingContact?.id ?? (contactOpen ? "new-con" : "closed-con")}
        open={contactOpen}
        onOpenChange={setContactOpen}
        contact={editingContact}
        activities={activities}
        todayIso={todayIso}
        onSaved={() => router.refresh()}
      />

      <AssignmentDialog
        key={editingAssignment?.id ?? (assignmentOpen ? "new-asg" : "closed-asg")}
        open={assignmentOpen}
        onOpenChange={setAssignmentOpen}
        assignment={editingAssignment}
        members={members}
        users={users}
        todayIso={todayIso}
        onSaved={() => router.refresh()}
      />

      <OutcomeDialog
        key={
          outcomeTarget
            ? `${outcomeTarget.personId}-${outcomeTarget.assignmentId ?? "x"}`
            : "closed-out"
        }
        open={outcomeOpen}
        onOpenChange={setOutcomeOpen}
        target={outcomeTarget}
        todayIso={todayIso}
        onSaved={() => router.refresh()}
      />

      <PushToCellDialog
        key={pushTarget?.id ?? "closed-push"}
        open={pushOpen}
        onOpenChange={(v) => {
          setPushOpen(v);
          if (!v) setPushTarget(null);
        }}
        contact={pushTarget}
        cells={pushCells}
        onSaved={() => router.refresh()}
      />
    </div>
  );
}

// ---------------------------------------------------------------------------
// Dialogs
// ---------------------------------------------------------------------------

function ActivityDialog({
  open,
  onOpenChange,
  activity,
  users,
  todayIso,
  onSaved,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  activity: EvangelismActivityRow | null;
  users: UserOption[];
  todayIso: string;
  onSaved: () => void;
}) {
  const [pending, startTransition] = useTransition();
  const [activityName, setActivityName] = useState(activity?.activityName ?? "");
  const [activityDate, setActivityDate] = useState(
    activity?.activityDate ?? todayIso,
  );
  const [activityType, setActivityType] = useState<EvangelismActivityType>(
    activity?.activityType ?? "outreach",
  );
  const [location, setLocation] = useState(activity?.location ?? "");
  const [coordinatorId, setCoordinatorId] = useState(
    activity?.coordinatorId ?? "",
  );
  const [objectives, setObjectives] = useState(activity?.objectives ?? "");
  const [activityStatus, setActivityStatus] =
    useState<EvangelismActivityStatus>(activity?.activityStatus ?? "planned");
  const [notes, setNotes] = useState(activity?.notes ?? "");

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    startTransition(async () => {
      const res = await saveEvangelismActivityAction({
        id: activity?.id,
        activityName,
        activityDate,
        activityType,
        location,
        coordinatorId,
        objectives,
        activityStatus,
        notes,
      });
      if (!res.ok) {
        toast.error(res.message);
        return;
      }
      toast.success(res.message ?? "Activity saved.");
      onOpenChange(false);
      onSaved();
    });
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>
            {activity ? "Edit evangelism activity" : "New evangelism activity"}
          </DialogTitle>
          <DialogDescription>
            Record outreach details, date, location and coordinator.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="act-name">Activity name</Label>
            <Input
              id="act-name"
              required
              value={activityName}
              onChange={(e) => setActivityName(e.target.value)}
              placeholder="e.g. Saturday Community Outreach"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label htmlFor="act-date">Date</Label>
              <Input
                id="act-date"
                type="date"
                required
                value={activityDate}
                onChange={(e) => setActivityDate(e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label>Type</Label>
              <Select
                value={activityType}
                onValueChange={(v) => setActivityType(v as EvangelismActivityType)}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {Object.entries(ACTIVITY_TYPE_LABELS).map(([k, l]) => (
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
              <Label htmlFor="act-loc">Location</Label>
              <Input
                id="act-loc"
                value={location}
                onChange={(e) => setLocation(e.target.value)}
                placeholder="Area or venue"
              />
            </div>
            <div className="space-y-1.5">
              <Label>Status</Label>
              <Select
                value={activityStatus}
                onValueChange={(v) =>
                  setActivityStatus(v as EvangelismActivityStatus)
                }
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {Object.entries(ACTIVITY_STATUS_LABELS).map(([k, l]) => (
                    <SelectItem key={k} value={k}>
                      {l}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>
          <div className="space-y-1.5">
            <Label>Coordinator</Label>
            <Select
              value={coordinatorId || "none"}
              onValueChange={(v) => setCoordinatorId(v === "none" ? "" : v)}
            >
              <SelectTrigger>
                <SelectValue placeholder="Optional coordinator" />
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
            <Label htmlFor="act-obj">Objectives</Label>
            <Textarea
              id="act-obj"
              rows={2}
              value={objectives}
              onChange={(e) => setObjectives(e.target.value)}
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="act-notes">Notes</Label>
            <Textarea
              id="act-notes"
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
              {pending ? "Saving..." : "Save activity"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function ContactDialog({
  open,
  onOpenChange,
  contact,
  activities,
  todayIso,
  onSaved,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  contact: EvangelismContactRow | null;
  activities: EvangelismActivityRow[];
  todayIso: string;
  onSaved: () => void;
}) {
  const [pending, startTransition] = useTransition();
  const [fullName, setFullName] = useState(contact?.personName ?? "");
  const [phone, setPhone] = useState(contact?.personPhone ?? "");
  const [email, setEmail] = useState(contact?.personEmail ?? "");
  const [activityId, setActivityId] = useState(contact?.activityId ?? "");
  const [contactDate, setContactDate] = useState(
    contact?.contactDate ?? todayIso,
  );
  const [contactMethod, setContactMethod] = useState<EvangelismContactMethod>(
    contact?.contactMethod ?? "in_person",
  );
  const [interestLevel, setInterestLevel] = useState<EvangelismInterestLevel>(
    contact?.interestLevel ?? "interested",
  );
  const [status, setStatus] = useState<EvangelismContactStatus>(
    contact?.status ?? "new_contact",
  );
  const [response, setResponse] = useState(contact?.response ?? "");
  const [notes, setNotes] = useState(contact?.notes ?? "");

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    startTransition(async () => {
      const res = await saveEvangelismContactAction({
        id: contact?.id,
        fullName,
        phone,
        email,
        activityId,
        contactDate,
        contactMethod,
        response,
        interestLevel,
        status,
        notes,
      });
      if (!res.ok) {
        toast.error(res.message);
        return;
      }
      toast.success(res.message ?? "New person saved.");
      onOpenChange(false);
      onSaved();
    });
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>
            {contact ? "Edit new person" : "Add new person from outreach"}
          </DialogTitle>
          <DialogDescription>
            Capture someone met during evangelism. They can be pushed into Cell
            Ministry when they start coming to church.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="con-name">Full name</Label>
            <Input
              id="con-name"
              required
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              placeholder="e.g. Grace Adebayo"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label htmlFor="con-phone">Phone number</Label>
              <Input
                id="con-phone"
                type="tel"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="e.g. 08012345678"
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="con-email">Email (optional)</Label>
              <Input
                id="con-email"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="Optional email"
              />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label>Activity (optional)</Label>
              <Select
                value={activityId || "none"}
                onValueChange={(v) => setActivityId(v === "none" ? "" : v)}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">Direct / no activity</SelectItem>
                  {activities.map((a) => (
                    <SelectItem key={a.id} value={a.id}>
                      {a.activityName}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="con-date">Contact date</Label>
              <Input
                id="con-date"
                type="date"
                required
                value={contactDate}
                onChange={(e) => setContactDate(e.target.value)}
              />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label>Contact method</Label>
              <Select
                value={contactMethod}
                onValueChange={(v) =>
                  setContactMethod(v as EvangelismContactMethod)
                }
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {Object.entries(CONTACT_METHOD_LABELS).map(([k, l]) => (
                    <SelectItem key={k} value={k}>
                      {l}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label>Interest level</Label>
              <Select
                value={interestLevel}
                onValueChange={(v) =>
                  setInterestLevel(v as EvangelismInterestLevel)
                }
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {Object.entries(INTEREST_LEVEL_LABELS).map(([k, l]) => (
                    <SelectItem key={k} value={k}>
                      {l}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>
          <div className="space-y-1.5">
            <Label>Outreach status</Label>
            <Select
              value={status}
              onValueChange={(v) => setStatus(v as EvangelismContactStatus)}
            >
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {Object.entries(CONTACT_STATUS_LABELS).map(([k, l]) => (
                  <SelectItem key={k} value={k}>
                    {l}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="con-resp">Response / Notes</Label>
            <Textarea
              id="con-resp"
              rows={2}
              value={response}
              onChange={(e) => setResponse(e.target.value)}
              placeholder="Summary of conversation..."
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="con-notes">Additional notes</Label>
            <Textarea
              id="con-notes"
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
            <Button type="submit" disabled={pending || !fullName.trim()}>
              {pending ? "Saving..." : "Save"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function AssignmentDialog({
  open,
  onOpenChange,
  assignment,
  members,
  users,
  todayIso,
  onSaved,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  assignment: FollowUpAssignmentRow | null;
  members: FollowUpMemberOption[];
  users: UserOption[];
  todayIso: string;
  onSaved: () => void;
}) {
  const [pending, startTransition] = useTransition();
  const [personId, setPersonId] = useState(assignment?.personId ?? "");
  const [assignedTo, setAssignedTo] = useState(assignment?.assignedTo ?? "");
  const [assignmentDate, setAssignmentDate] = useState(
    assignment?.assignmentDate ?? todayIso,
  );
  const [dueDate, setDueDate] = useState(assignment?.dueDate ?? "");
  const [status, setStatus] = useState<FollowUpAssignmentStatus>(
    assignment?.status ?? "assigned",
  );
  const [notes, setNotes] = useState(assignment?.notes ?? "");

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    startTransition(async () => {
      const res = await saveFollowUpAssignmentAction({
        id: assignment?.id,
        personId,
        assignedTo,
        assignmentDate,
        dueDate,
        status,
        notes,
      });
      if (!res.ok) {
        toast.error(res.message);
        return;
      }
      toast.success(res.message ?? "Assignment saved.");
      onOpenChange(false);
      onSaved();
    });
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>
            {assignment ? "Update member follow-up" : "Assign member follow-up"}
          </DialogTitle>
          <DialogDescription>
            Follow-up is for church members in Cell Ministry. Assign a team
            member and set a due date.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="space-y-4">
          {assignment ? (
            <div className="space-y-1.5">
              <Label>Church member</Label>
              <div className="rounded-lg border border-border bg-muted/30 px-3 py-2 text-sm font-medium">
                {assignment.personName}
              </div>
            </div>
          ) : (
            <div className="space-y-1.5">
              <Label>Church member</Label>
              <Select
                value={personId}
                onValueChange={setPersonId}
                disabled={members.length === 0}
              >
                <SelectTrigger>
                  <SelectValue
                    placeholder={
                      members.length === 0
                        ? "No cell members available"
                        : "Select a member..."
                    }
                  />
                </SelectTrigger>
                <SelectContent>
                  {members.map((m) => (
                    <SelectItem key={m.personId} value={m.personId}>
                      {m.fullName} · {m.cellName}
                      {m.phone ? ` (${m.phone})` : ""}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              {members.length === 0 ? (
                <p className="text-xs text-muted-foreground">
                  Add members in Cell Ministry first. Follow-up is only for
                  church members.
                </p>
              ) : null}
            </div>
          )}
          <div className="space-y-1.5">
            <Label>Assign to</Label>
            <Select value={assignedTo} onValueChange={setAssignedTo}>
              <SelectTrigger>
                <SelectValue placeholder="Select administrator..." />
              </SelectTrigger>
              <SelectContent>
                {users.map((u) => (
                  <SelectItem key={u.id} value={u.id}>
                    {u.fullName}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label htmlFor="asg-date">Assignment date</Label>
              <Input
                id="asg-date"
                type="date"
                required
                value={assignmentDate}
                onChange={(e) => setAssignmentDate(e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="asg-due">Due date</Label>
              <Input
                id="asg-due"
                type="date"
                value={dueDate}
                onChange={(e) => setDueDate(e.target.value)}
              />
            </div>
          </div>
          {assignment && (
            <div className="space-y-1.5">
              <Label>Status</Label>
              <Select
                value={status}
                onValueChange={(v) => setStatus(v as FollowUpAssignmentStatus)}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {Object.entries(ASSIGNMENT_STATUS_LABELS).map(([k, l]) => (
                    <SelectItem key={k} value={k}>
                      {l}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          )}
          <div className="space-y-1.5">
            <Label htmlFor="asg-notes">Notes</Label>
            <Textarea
              id="asg-notes"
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
              disabled={pending || !personId || !assignedTo}
            >
              {pending ? "Saving..." : "Save assignment"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function OutcomeDialog({
  open,
  onOpenChange,
  target,
  todayIso,
  onSaved,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  target: {
    personId: string;
    personName: string;
    personPhone?: string | null;
    assignmentId?: string;
  } | null;
  todayIso: string;
  onSaved: () => void;
}) {
  const [pending, startTransition] = useTransition();
  const [followUpDate, setFollowUpDate] = useState(todayIso);
  const [followUpMethod, setFollowUpMethod] =
    useState<FollowUpMethod>("phone_call");
  const [outcome, setOutcome] = useState("");
  const [nextAction, setNextAction] = useState("");
  const [nextActionDate, setNextActionDate] = useState("");
  const [markCompleted, setMarkCompleted] = useState(true);

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!target) return;
    startTransition(async () => {
      const res = await recordFollowUpOutcomeAction({
        personId: target.personId,
        assignmentId: target.assignmentId ?? "",
        followUpDate,
        followUpMethod,
        outcome,
        nextAction,
        nextActionDate,
        markAssignmentCompleted: Boolean(target.assignmentId && markCompleted),
      });
      if (!res.ok) {
        toast.error(res.message);
        return;
      }
      toast.success(res.message ?? "Outcome recorded.");
      onOpenChange(false);
      onSaved();
    });
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>Record member follow-up outcome</DialogTitle>
          <DialogDescription>
            Document the follow-up for{" "}
            <span className="font-medium text-foreground">
              {target?.personName}
            </span>
            .
          </DialogDescription>
        </DialogHeader>
        {target?.personPhone ? (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border/70 bg-muted/30 px-3 py-2 text-sm">
            <span>{target.personPhone}</span>
            <PhoneActions phone={target.personPhone} />
          </div>
        ) : null}
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label htmlFor="out-date">Follow-up date</Label>
              <Input
                id="out-date"
                type="date"
                required
                value={followUpDate}
                onChange={(e) => setFollowUpDate(e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label>Method</Label>
              <Select
                value={followUpMethod}
                onValueChange={(v) => setFollowUpMethod(v as FollowUpMethod)}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {Object.entries(FOLLOW_UP_METHOD_LABELS).map(([k, l]) => (
                    <SelectItem key={k} value={k}>
                      {l}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="out-text">Outcome</Label>
            <Textarea
              id="out-text"
              required
              rows={3}
              value={outcome}
              onChange={(e) => setOutcome(e.target.value)}
              placeholder="What was discussed or agreed?"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label htmlFor="out-next">Next action</Label>
              <Input
                id="out-next"
                value={nextAction}
                onChange={(e) => setNextAction(e.target.value)}
                placeholder="Optional next step"
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="out-next-date">Next action date</Label>
              <Input
                id="out-next-date"
                type="date"
                value={nextActionDate}
                onChange={(e) => setNextActionDate(e.target.value)}
              />
            </div>
          </div>
          {target?.assignmentId && (
            <label className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={markCompleted}
                onChange={(e) => setMarkCompleted(e.target.checked)}
                className="size-4 rounded border-input"
              />
              Mark this follow-up assignment as completed
            </label>
          )}
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
            >
              Cancel
            </Button>
            <Button type="submit" disabled={pending}>
              {pending ? "Saving..." : "Save outcome"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function PushToCellDialog({
  open,
  onOpenChange,
  contact,
  cells,
  onSaved,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  contact: EvangelismContactRow | null;
  cells: EvangelismCellOption[];
  onSaved: () => void;
}) {
  const [pending, startTransition] = useTransition();
  const [cellId, setCellId] = useState(cells.length === 1 ? cells[0].id : "");

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!contact) return;
    startTransition(async () => {
      const res = await pushEvangelismContactToCellAction({
        contactId: contact.id,
        cellId,
      });
      if (!res.ok) {
        toast.error(res.message);
        return;
      }
      toast.success(res.message ?? "Added to Cell Ministry.");
      onOpenChange(false);
      onSaved();
    });
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>Push to Cell Ministry</DialogTitle>
          <DialogDescription>
            {contact
              ? `Add ${contact.personName} as a cell member so they can be followed up, baptized and enrolled in Discipleship Schools.`
              : "Add this person as a cell member."}
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="space-y-4">
          {contact?.personPhone ? (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border/70 bg-muted/30 px-3 py-2 text-sm">
              <span>{contact.personPhone}</span>
              <PhoneActions phone={contact.personPhone} />
            </div>
          ) : null}
          {cells.length === 0 ? (
            <p className="rounded-lg border border-dashed border-border p-3 text-sm text-muted-foreground">
              You do not have a manageable cell yet. Create or update your cell
              in Cell Ministry first.
            </p>
          ) : (
            <div className="space-y-1.5">
              <Label>Cell</Label>
              <Select value={cellId} onValueChange={setCellId}>
                <SelectTrigger>
                  <SelectValue placeholder="Select a cell..." />
                </SelectTrigger>
                <SelectContent>
                  {cells.map((cell) => (
                    <SelectItem key={cell.id} value={cell.id}>
                      {cell.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <p className="text-xs text-muted-foreground">
                {contact?.personName} will be added to this cell&apos;s
                membership and will appear in member follow-up.
              </p>
            </div>
          )}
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
              disabled={pending || !cellId || cells.length === 0}
            >
              {pending ? "Adding..." : "Add to Cell Ministry"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
