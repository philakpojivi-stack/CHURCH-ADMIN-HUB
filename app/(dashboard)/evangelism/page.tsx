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
  EvangelismContactMethod,
  EvangelismContactRow,
  EvangelismContactStatus,
  EvangelismInterestLevel,
  FollowUpAssignmentRow,
  FollowUpAssignmentStatus,
  FollowUpMethod,
  FollowUpRecordRow,
  UserOption,
} from "@/lib/evangelism-types";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Evangelism" };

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
  const todayIso = new Date().toISOString().slice(0, 10);

  const [
    activitiesRes,
    contactsRes,
    assignmentsRes,
    recordsRes,
    peopleRes,
    usersRes,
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
        "id, person_id, activity_id, contact_date, contact_method, response, interest_level, assigned_follow_up_user, next_follow_up_date, status, notes, created_at, person:persons(first_name, last_name, phone), activity:evangelism_activities(activity_name), assignee:users!evangelism_contacts_assigned_follow_up_user_fkey(full_name)",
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
    hasPermission(user, "people.view") ||
      hasPermission(user, "people.reference_view")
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
  ]);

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
      personName: p ? `${p.first_name} ${p.last_name}`.trim() : "Unknown person",
      personPhone: p?.phone ?? null,
      activityId: r.activity_id,
      activityName:
        single(r.activity as ActivityJoin)?.activity_name ?? null,
      contactDate: r.contact_date,
      contactMethod: r.contact_method as EvangelismContactMethod,
      response: r.response,
      interestLevel: r.interest_level as EvangelismInterestLevel,
      assignedFollowUpUser: r.assigned_follow_up_user,
      assignedFollowUpUserName:
        single(r.assignee as NameJoin)?.full_name ?? null,
      nextFollowUpDate: r.next_follow_up_date,
      status: r.status as EvangelismContactStatus,
      notes: r.notes,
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

  const people = (peopleRes.data ?? []).map((p) => ({
    id: p.id,
    fullName: `${p.first_name} ${p.last_name}`.trim(),
    phone: p.phone,
  }));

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
  const connectedCount = contacts.filter((c) => c.status === "connected").length;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Evangelism & Follow-up"
        description="Coordinate evangelism activities, register contacts linked to the central people register, and track follow-up assignments and outcomes."
      />
      <EvangelismWorkspace
        activities={activities}
        contacts={contacts}
        assignments={assignments}
        followUpRecords={followUpRecords}
        stats={{
          totalActivities: activities.length,
          totalContacts: contacts.length,
          openFollowUps,
          overdueFollowUps,
          connectedCount,
        }}
        people={people}
        users={users}
        canViewPeople={hasPermission(user, "people.view")}
        canManage={hasPermission(user, "evangelism.manage")}
        canAssignFollowUp={hasPermission(user, "evangelism.assign_followup")}
        todayIso={todayIso}
      />
    </div>
  );
}
