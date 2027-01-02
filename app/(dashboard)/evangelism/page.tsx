import type { Metadata } from "next";

import { EvangelismWorkspace } from "@/components/evangelism/evangelism-workspace";
import { PageHeader } from "@/components/layout/page-header";
import { hasPermission } from "@/lib/auth/permissions";
import { requirePermission } from "@/lib/auth/session";
import { isFollowUpOverdue } from "@/lib/evangelism";
import type {
  EvangelismActivityRow,
  EvangelismActivityStatus,
  EvangelismActivityType,
  EvangelismCellOption,
  EvangelismContactMethod,
  EvangelismContactRow,
  EvangelismContactStatus,
  EvangelismInterestLevel,
  FollowUpAssignmentRow,
  FollowUpAssignmentStatus,
  FollowUpMemberOption,
  FollowUpMethod,
  FollowUpRecordRow,
  UserOption,
} from "@/lib/evangelism-types";
import { createClient } from "@/lib/supabase/server";
import { todayDateOnly } from "@/lib/validation/common";

export const metadata: Metadata = { title: "Evangelism & Follow-up" };

type NameJoin = { full_name: string } | { full_name: string }[] | null;
type PersonJoin =
  | { first_name: string; last_name: string; phone: string | null }
  | { first_name: string; last_name: string; phone: string | null }[]
  | null;
type ActivityJoin =
  | { activity_name: string }
  | { activity_name: string }[]
  | null;

function single<T>(val: T | T[] | null | undefined): T | null {
  if (!val) return null;
  return Array.isArray(val) ? (val[0] ?? null) : val;
}

export default async function EvangelismPage() {
  const user = await requirePermission("evangelism.view");
  const supabase = await createClient();
  const todayIso = todayDateOnly();
  const canViewCells = hasPermission(user, "cells.view");

  const [
    activitiesRes,
    contactsRes,
    assignmentsRes,
    recordsRes,
    usersRes,
    cellsRes,
    membersRes,
  ] = await Promise.all([
    supabase
      .from("evangelism_activities")
      .select(
        "id, activity_name, activity_date, activity_type, location, coordinator_id, objectives, activity_status, notes, created_at, coordinator:users!evangelism_activities_coordinator_id_fkey(full_name)",
      )
      .order("activity_date", { ascending: false })
      .limit(200),
    supabase
      .from("evangelism_contacts")
      .select(
        "id, person_id, full_name, phone, email, activity_id, contact_date, contact_method, response, interest_level, status, notes, pushed_to_cell_at, pushed_cell_id, created_at, person:persons(first_name, last_name, phone), activity:evangelism_activities(activity_name)",
      )
      .order("contact_date", { ascending: false })
      .limit(300),
    supabase
      .from("follow_up_assignments")
      .select(
        "id, person_id, evangelism_contact_id, assigned_to, assigned_by, assignment_date, due_date, status, completion_date, notes, created_at, person:persons(first_name, last_name, phone), assignee:users!follow_up_assignments_assigned_to_fkey(full_name), assigner:users!follow_up_assignments_assigned_by_fkey(full_name)",
      )
      .order("assignment_date", { ascending: false })
      .limit(300),
    supabase
      .from("follow_up_records")
      .select(
        "id, person_id, evangelism_contact_id, assignment_id, assigned_to, follow_up_date, follow_up_method, outcome, next_action, next_action_date, created_at, person:persons(first_name, last_name, phone), actor:users!follow_up_records_assigned_to_fkey(full_name)",
      )
      .order("follow_up_date", { ascending: false })
      .limit(200),
    supabase
      .from("users")
      .select("id, full_name, email")
      .eq("account_status", "active")
      .order("full_name", { ascending: true })
      .limit(200),
    canViewCells
      ? supabase
          .from("cells")
          .select("id, name, leader_user_id")
          .order("name", { ascending: true })
          .limit(500)
      : Promise.resolve({ data: [], error: null }),
    canViewCells
      ? supabase
          .from("cell_members")
          .select("id, cell_id, person_id, full_name, phone")
          .not("person_id", "is", null)
          .order("full_name", { ascending: true })
          .limit(3000)
      : Promise.resolve({ data: [], error: null }),
  ]);

  const cellRows = (cellsRes.data ?? []) as {
    id: string;
    name: string;
    leader_user_id: string;
  }[];
  const cellNameById = new Map(cellRows.map((c) => [c.id, c.name]));

  const activities: EvangelismActivityRow[] = (activitiesRes.data ?? []).map(
    (r) => ({
      id: r.id,
      activityName: r.activity_name,
      activityDate: r.activity_date,
      activityType: r.activity_type as EvangelismActivityType,
      location: r.location,
      coordinatorId: r.coordinator_id,
      coordinatorName: single(r.coordinator as NameJoin)?.full_name ?? null,
      objectives: r.objectives,
      activityStatus: r.activity_status as EvangelismActivityStatus,
      notes: r.notes,
      createdAt: r.created_at,
    }),
  );

  const contacts: EvangelismContactRow[] = (contactsRes.data ?? []).map((r) => {
    const p = single(r.person as PersonJoin);
    return {
      id: r.id,
      personId: r.person_id,
      personName:
        r.full_name?.trim() ||
        (p ? `${p.first_name} ${p.last_name}`.trim() : "Unknown person"),
      personPhone: r.phone || p?.phone || null,
      personEmail: r.email ?? null,
      activityId: r.activity_id,
      activityName:
        single(r.activity as ActivityJoin)?.activity_name ?? null,
      contactDate: r.contact_date,
      contactMethod: r.contact_method as EvangelismContactMethod,
      response: r.response,
      interestLevel: r.interest_level as EvangelismInterestLevel,
      status: r.status as EvangelismContactStatus,
      notes: r.notes,
      pushedToCellAt: r.pushed_to_cell_at ?? null,
      pushedCellId: r.pushed_cell_id ?? null,
      pushedCellName: r.pushed_cell_id
        ? (cellNameById.get(r.pushed_cell_id) ?? null)
        : null,
      createdAt: r.created_at,
    };
  });

  const assignments: FollowUpAssignmentRow[] = (assignmentsRes.data ?? []).map(
    (r) => {
      const p = single(r.person as PersonJoin);
      return {
        id: r.id,
        personId: r.person_id,
        personName: p
          ? `${p.first_name} ${p.last_name}`.trim()
          : "Unknown person",
        personPhone: p?.phone ?? null,
        evangelismContactId: r.evangelism_contact_id,
        assignedTo: r.assigned_to,
        assignedToName: single(r.assignee as NameJoin)?.full_name ?? null,
        assignedBy: r.assigned_by,
        assignedByName: single(r.assigner as NameJoin)?.full_name ?? null,
        assignmentDate: r.assignment_date,
        dueDate: r.due_date,
        status: r.status as FollowUpAssignmentStatus,
        completionDate: r.completion_date,
        notes: r.notes,
        createdAt: r.created_at,
      };
    },
  );

  const followUpRecords: FollowUpRecordRow[] = (recordsRes.data ?? []).map(
    (r) => {
      const p = single(r.person as PersonJoin);
      return {
        id: r.id,
        personId: r.person_id,
        personName: p
          ? `${p.first_name} ${p.last_name}`.trim()
          : "Unknown person",
        personPhone: p?.phone ?? null,
        evangelismContactId: r.evangelism_contact_id,
        assignmentId: r.assignment_id,
        assignedTo: r.assigned_to,
        assignedToName: single(r.actor as NameJoin)?.full_name ?? null,
        followUpDate: r.follow_up_date,
        followUpMethod: r.follow_up_method as FollowUpMethod,
        outcome: r.outcome,
        nextAction: r.next_action,
        nextActionDate: r.next_action_date,
        createdAt: r.created_at,
      };
    },
  );

  const members: FollowUpMemberOption[] = (
    (membersRes.data ?? []) as {
      id: string;
      cell_id: string;
      person_id: string | null;
      full_name: string;
      phone: string | null;
    }[]
  )
    .filter((m) => Boolean(m.person_id))
    .map((m) => ({
      memberId: m.id,
      personId: m.person_id as string,
      fullName: m.full_name,
      phone: m.phone,
      cellId: m.cell_id,
      cellName: cellNameById.get(m.cell_id) ?? "Cell",
    }));

  const canRegisterMembers = hasPermission(user, "cells.register_members");
  const canManageAllCells = hasPermission(user, "cells.manage_all");
  const canManageOwnCell = hasPermission(user, "cells.manage");
  let pushCells: EvangelismCellOption[] = [];
  if (canRegisterMembers) {
    if (canManageAllCells) {
      pushCells = cellRows.map((c) => ({ id: c.id, name: c.name }));
    } else if (canManageOwnCell) {
      pushCells = cellRows
        .filter((c) => c.leader_user_id === user.id)
        .map((c) => ({ id: c.id, name: c.name }));
    }
  }
  const canPushToCellMinistry =
    canRegisterMembers && (canManageAllCells || canManageOwnCell);

  const users: UserOption[] = (usersRes.data ?? []).map((u) => ({
    id: u.id,
    fullName: u.full_name,
    email: u.email,
  }));

  const openFollowUps = assignments.filter(
    (a) => a.status === "assigned" || a.status === "in_progress",
  ).length;
  const overdueFollowUps = assignments.filter((a) =>
    isFollowUpOverdue(a.dueDate, a.status, todayIso),
  ).length;
  const inCellMinistryCount = contacts.filter((c) =>
    Boolean(c.pushedToCellAt),
  ).length;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Evangelism & Follow-up"
        description="Record new people met during outreach, push them into Cell Ministry when they start attending, and follow up church members."
      />
      <EvangelismWorkspace
        activities={activities}
        contacts={contacts}
        assignments={assignments}
        followUpRecords={followUpRecords}
        stats={{
          totalActivities: activities.length,
          totalContacts: contacts.length,
          inCellMinistryCount,
          openFollowUps,
          overdueFollowUps,
        }}
        members={members}
        users={users}
        pushCells={pushCells}
        canPushToCellMinistry={canPushToCellMinistry}
        canViewPeople={hasPermission(user, "people.view")}
        canManage={hasPermission(user, "evangelism.manage")}
        canAssignFollowUp={hasPermission(user, "evangelism.assign_followup")}
        todayIso={todayIso}
      />
    </div>
  );
}
