import type { Metadata } from "next";

import { BaptismWorkspace } from "@/components/baptism/baptism-workspace";
import { PageHeader } from "@/components/layout/page-header";
import { getCellMinistryMemberProgress } from "@/lib/cells-data";
import { hasPermission } from "@/lib/auth/permissions";
import { requirePermission } from "@/lib/auth/session";
import type {
  BaptismAdministrativeStatus,
  BaptismCandidateRow,
  BaptismCompletionStatus,
  BaptismConfirmationStatus,
  BaptismReadinessStatus,
  BaptismRecordRow,
  BaptismRegistrationRow,
  BaptismRegistrationStatus,
  BaptismSessionRow,
  BaptismSessionStatus,
  BaptismVerificationStatus,
} from "@/lib/baptism-types";
import type { UserOption } from "@/lib/evangelism-types";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Baptism" };

type NameJoin = { full_name: string } | { full_name: string }[] | null;
type PersonJoin =
  | { first_name: string; last_name: string; phone: string | null }
  | { first_name: string; last_name: string; phone: string | null }[]
  | null;
type CandidateJoin =
  | { person_id: string; person: PersonJoin }
  | { person_id: string; person: PersonJoin }[]
  | null;
type SessionJoin =
  | { session_title: string; baptism_date: string }
  | { session_title: string; baptism_date: string }[]
  | null;

function single<T>(val: T | T[] | null | undefined): T | null {
  if (!val) return null;
  return Array.isArray(val) ? (val[0] ?? null) : val;
}

export default async function BaptismPage() {
  const user = await requirePermission("baptism.view");
  const supabase = await createClient();
  const todayIso = new Date().toISOString().slice(0, 10);
  const canViewPeople = hasPermission(user, "people.view");

  const [
    candidatesRes,
    sessionsRes,
    registrationsRes,
    recordsRes,
    peopleRes,
    usersRes,
    cellMembers,
  ] = await Promise.all([
    supabase
      .from("baptism_candidates")
      .select(
        "id, person_id, application_date, readiness_status, administrative_status, notes, created_at, person:persons(first_name, last_name, phone), registrar:users!baptism_candidates_registered_by_fkey(full_name)",
      )
      .order("application_date", { ascending: false })
      .limit(300),
    supabase
      .from("baptism_sessions")
      .select(
        "id, session_title, baptism_date, venue, coordinator_id, session_status, notes, created_at, coordinator:users!baptism_sessions_coordinator_id_fkey(full_name)",
      )
      .order("baptism_date", { ascending: false })
      .limit(100),
    supabase
      .from("baptism_registrations")
      .select(
        "id, candidate_id, baptism_session_id, registration_status, confirmation_status, confirmed_at, notes, created_at, candidate:baptism_candidates(person_id, person:persons(first_name, last_name, phone)), session:baptism_sessions(session_title, baptism_date), confirmer:users!baptism_registrations_confirmed_by_fkey(full_name)",
      )
      .order("created_at", { ascending: false })
      .limit(300),
    supabase
      .from("baptism_records")
      .select(
        "id, candidate_id, baptism_date, session_id, completion_status, verification_status, verified_at, notes, created_at, candidate:baptism_candidates(person_id, person:persons(first_name, last_name, phone)), session:baptism_sessions(session_title, baptism_date), recorder:users!baptism_records_recorded_by_fkey(full_name), verifier:users!baptism_records_verified_by_fkey(full_name)",
      )
      .order("baptism_date", { ascending: false })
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

  const candidates: BaptismCandidateRow[] = (candidatesRes.data ?? []).map(
    (r) => {
      const p = single(r.person as PersonJoin);
      return {
        id: r.id,
        personId: r.person_id,
        personName: p
          ? `${p.first_name} ${p.last_name}`.trim()
          : "Unknown person",
        personPhone: p?.phone ?? null,
        applicationDate: r.application_date,
        readinessStatus: r.readiness_status as BaptismReadinessStatus,
        administrativeStatus:
          r.administrative_status as BaptismAdministrativeStatus,
        notes: r.notes,
        registeredByName: single(r.registrar as NameJoin)?.full_name ?? null,
        createdAt: r.created_at,
      };
    },
  );

  const sessions: BaptismSessionRow[] = (sessionsRes.data ?? []).map((r) => ({
    id: r.id,
    sessionTitle: r.session_title,
    baptismDate: r.baptism_date,
    venue: r.venue,
    coordinatorId: r.coordinator_id,
    coordinatorName: single(r.coordinator as NameJoin)?.full_name ?? null,
    sessionStatus: r.session_status as BaptismSessionStatus,
    notes: r.notes,
    createdAt: r.created_at,
  }));

  const registrations: BaptismRegistrationRow[] = (
    registrationsRes.data ?? []
  ).map((r) => {
    const c = single(r.candidate as CandidateJoin);
    const p = single(c?.person);
    const s = single(r.session as SessionJoin);
    return {
      id: r.id,
      candidateId: r.candidate_id,
      personId: c?.person_id ?? "",
      personName: p
        ? `${p.first_name} ${p.last_name}`.trim()
        : "Unknown person",
      baptismSessionId: r.baptism_session_id,
      sessionTitle: s?.session_title ?? "Session",
      baptismDate: s?.baptism_date ?? "",
      registrationStatus: r.registration_status as BaptismRegistrationStatus,
      confirmationStatus: r.confirmation_status as BaptismConfirmationStatus,
      confirmedByName: single(r.confirmer as NameJoin)?.full_name ?? null,
      confirmedAt: r.confirmed_at,
      notes: r.notes,
      createdAt: r.created_at,
    };
  });

  const records: BaptismRecordRow[] = (recordsRes.data ?? []).map((r) => {
    const c = single(r.candidate as CandidateJoin);
    const p = single(c?.person);
    const s = single(r.session as SessionJoin);
    return {
      id: r.id,
      candidateId: r.candidate_id,
      personId: c?.person_id ?? "",
      personName: p
        ? `${p.first_name} ${p.last_name}`.trim()
        : "Unknown person",
      baptismDate: r.baptism_date,
      sessionId: r.session_id,
      sessionTitle: s?.session_title ?? null,
      completionStatus: r.completion_status as BaptismCompletionStatus,
      recordedByName: single(r.recorder as NameJoin)?.full_name ?? null,
      verificationStatus: r.verification_status as BaptismVerificationStatus,
      verifiedByName: single(r.verifier as NameJoin)?.full_name ?? null,
      verifiedAt: r.verified_at,
      notes: r.notes,
      createdAt: r.created_at,
    };
  });

  // Administrators with People access can pick any active person. Restricted
  // ministry users (Cell Leaders, Discipleship & Foundation School Manager)
  // register only from their visible Cell Ministry members.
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
        title="Baptism Administration"
        description="Manage baptism candidates, sessions, authorised confirmations and completion records."
      />
      <BaptismWorkspace
        candidates={candidates}
        sessions={sessions}
        registrations={registrations}
        records={records}
        people={people}
        users={users}
        cellMembers={cellMembers}
        canViewPeople={canViewPeople}
        canManage={hasPermission(user, "baptism.manage")}
        canVerify={hasPermission(user, "baptism.verify")}
        canComplete={hasPermission(user, "baptism.complete")}
        todayIso={todayIso}
      />
    </div>
  );
}
