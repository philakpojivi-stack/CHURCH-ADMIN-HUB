import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { PersonProfileView } from "@/components/people/person-profile-view";
import { hasPermission } from "@/lib/auth/permissions";
import { requirePermission } from "@/lib/auth/session";
import { getCurrentMembership } from "@/lib/people";
import type {
  AttendanceEntryMethod,
  AttendanceEntryStatus,
  PersonAttendanceHistoryItem,
  ServiceSessionStatus,
} from "@/lib/attendance-types";
import type {
  ConsentRecord,
  MembershipRecord,
  MembershipStatus,
  PersonBaptismCandidate,
  PersonBaptismRecord,
  PersonBaptismRegistration,
  PersonCategory,
  PersonCategoryAssignment,
  PersonDetail,
  PersonEvangelismContact,
  PersonFollowUpAssignment,
  PersonFollowUpRecord,
  PersonFoundationEnrolment,
  PersonMinistryHistory,
} from "@/lib/people-types";
import type { BaptismAdministrativeStatus, BaptismReadinessStatus, BaptismRegistrationStatus, BaptismConfirmationStatus, BaptismCompletionStatus, BaptismVerificationStatus } from "@/lib/baptism-types";
import type { EvangelismContactMethod, EvangelismContactStatus, EvangelismInterestLevel, FollowUpAssignmentStatus, FollowUpMethod } from "@/lib/evangelism-types";
import type { FsCompletionState, FsGraduationStatus, FsStudentStatus, FsVerificationStatus } from "@/lib/foundation-school-types";
import { createClient } from "@/lib/supabase/server";
import { todayDateOnly } from "@/lib/validation/common";

export const metadata: Metadata = {
  title: "Person profile",
};

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

type RawCategory = {
  id: string;
  category_name: string;
  description: string | null;
  system_key: string | null;
};

type RawPerson = {
  id: string;
  first_name: string;
  middle_name: string | null;
  last_name: string;
  preferred_name: string | null;
  phone: string | null;
  email: string | null;
  date_of_birth: string | null;
  address: string | null;
  emergency_contact: string | null;
  notes: string | null;
  record_status: string;
  created_at: string;
  updated_at: string;
  person_category_assignments:
    | {
        id: string;
        effective_date: string;
        notes: string | null;
        created_at: string;
        person_categories: RawCategory | RawCategory[] | null;
      }[]
    | null;
  membership_records:
    | {
        id: string;
        membership_status: string;
        confirmation_date: string | null;
        confirmation_authority: string | null;
        notes: string | null;
        created_at: string;
      }[]
    | null;
  consent_records:
    | {
        id: string;
        consent_type: string;
        consent_status: string;
        captured_at: string;
        withdrawal_date: string | null;
        notes: string | null;
      }[]
    | null;
};

type RawAttendanceHistory = {
  id: string;
  attendance_status: string;
  entry_method: string;
  created_at: string;
  service_sessions:
    | {
        id: string;
        service_date: string;
        service_title: string;
        attendance_status: string;
        service_types: { name: string } | { name: string }[] | null;
      }
    | {
        id: string;
        service_date: string;
        service_title: string;
        attendance_status: string;
        service_types: { name: string } | { name: string }[] | null;
      }[]
    | null;
};

type RawUserName = { full_name: string } | { full_name: string }[] | null;

type RawEvangelismContact = {
  id: string;
  contact_date: string;
  contact_method: string;
  interest_level: string;
  status: string;
  response: string | null;
  next_follow_up_date: string | null;
  notes: string | null;
  evangelism_activities:
    | { activity_name: string }
    | { activity_name: string }[]
    | null;
  users: RawUserName;
};

type RawFollowUpAssignment = {
  id: string;
  assignment_date: string;
  due_date: string | null;
  completion_date: string | null;
  status: string;
  notes: string | null;
  users: RawUserName;
};

type RawFollowUpRecord = {
  id: string;
  follow_up_date: string;
  follow_up_method: string;
  outcome: string;
  next_action: string | null;
  next_action_date: string | null;
  users: RawUserName;
};

type RawBaptismCandidate = {
  id: string;
  application_date: string;
  readiness_status: string;
  administrative_status: string;
  notes: string | null;
  baptism_registrations:
    | {
        id: string;
        registration_status: string;
        confirmation_status: string;
        notes: string | null;
        created_at: string;
        baptism_sessions:
          | { session_title: string; baptism_date: string }
          | { session_title: string; baptism_date: string }[]
          | null;
      }[]
    | null;
  baptism_records:
    | {
        id: string;
        baptism_date: string;
        completion_status: string;
        verification_status: string;
        notes: string | null;
        baptism_sessions:
          | { session_title: string }
          | { session_title: string }[]
          | null;
      }
    | {
        id: string;
        baptism_date: string;
        completion_status: string;
        verification_status: string;
        notes: string | null;
        baptism_sessions:
          | { session_title: string }
          | { session_title: string }[]
          | null;
      }[]
    | null;
};

type RawFoundationStudent = {
  id: string;
  enrolment_number: string;
  enrolment_date: string;
  student_status: string;
  completion_status: string;
  foundation_school_classes:
    | { class_name: string; class_level: string; school_type: string }
    | { class_name: string; class_level: string; school_type: string }[]
    | null;
  foundation_school_completions:
    | {
        completion_date: string;
        completion_status: string;
        verification_status: string;
      }
    | {
        completion_date: string;
        completion_status: string;
        verification_status: string;
      }[]
    | null;
  foundation_school_graduates:
    | {
        graduation_date: string;
        graduation_status: string;
        certificate_reference: string | null;
      }
    | {
        graduation_date: string;
        graduation_status: string;
        certificate_reference: string | null;
      }[]
    | null;
};

function single<T>(value: T | T[] | null | undefined): T | null {
  if (value == null) return null;
  return Array.isArray(value) ? (value[0] ?? null) : value;
}

function many<T>(value: T | T[] | null | undefined): T[] {
  if (value == null) return [];
  return Array.isArray(value) ? value : [value];
}

export default async function PersonProfilePage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const currentUser = await requirePermission("people.view");
  const { id } = await params;
  if (!UUID_PATTERN.test(id)) {
    notFound();
  }

  const supabase = await createClient();
  const canViewAttendance = hasPermission(currentUser, "attendance.view");
  const canViewEvangelism = hasPermission(currentUser, "evangelism.view");
  const canViewBaptism = hasPermission(currentUser, "baptism.view");
  const canViewFoundationSchool = hasPermission(
    currentUser,
    "foundation_school.view",
  );

  const [
    personResult,
    categoriesResult,
    attendanceResult,
    evangelismContactsResult,
    followUpAssignmentsResult,
    followUpRecordsResult,
    baptismResult,
    foundationResult,
  ] = await Promise.all([
    supabase
      .from("persons")
      .select(
        `id, first_name, middle_name, last_name, preferred_name, phone, email,
         date_of_birth, address, emergency_contact, notes, record_status,
         created_at, updated_at,
         person_category_assignments (
           id, effective_date, notes, created_at,
           person_categories ( id, category_name, description, system_key )
         ),
         membership_records (
           id, membership_status, confirmation_date, confirmation_authority,
           notes, created_at
         ),
         consent_records (
           id, consent_type, consent_status, captured_at, withdrawal_date, notes
         )`,
      )
      .eq("id", id)
      .order("created_at", {
        referencedTable: "membership_records",
        ascending: false,
      })
      .order("captured_at", {
        referencedTable: "consent_records",
        ascending: false,
      })
      .maybeSingle(),
    supabase
      .from("person_categories")
      .select("id, category_name, description, system_key")
      .order("category_name", { ascending: true }),
    canViewAttendance
      ? supabase
          .from("attendance_records")
          .select(
            `id, attendance_status, entry_method, created_at,
             service_sessions!inner (
               id, service_date, service_title, attendance_status,
               service_types ( name )
             )`,
          )
          .eq("person_id", id)
          .order("created_at", { ascending: false })
          .limit(200)
      : Promise.resolve({ data: [], error: null }),
    canViewEvangelism
      ? supabase
          .from("evangelism_contacts")
          .select(
            `id, contact_date, contact_method, interest_level, status, response,
             next_follow_up_date, notes,
             evangelism_activities ( activity_name ),
             users!evangelism_contacts_assigned_follow_up_user_fkey ( full_name )`,
          )
          .eq("person_id", id)
          .order("contact_date", { ascending: false })
          .limit(20)
      : Promise.resolve({ data: [], error: null }),
    canViewEvangelism
      ? supabase
          .from("follow_up_assignments")
          .select(
            `id, assignment_date, due_date, completion_date, status, notes,
             users!follow_up_assignments_assigned_to_fkey ( full_name )`,
          )
          .eq("person_id", id)
          .order("assignment_date", { ascending: false })
          .limit(20)
      : Promise.resolve({ data: [], error: null }),
    canViewEvangelism
      ? supabase
          .from("follow_up_records")
          .select(
            `id, follow_up_date, follow_up_method, outcome, next_action,
             next_action_date,
             users!follow_up_records_assigned_to_fkey ( full_name )`,
          )
          .eq("person_id", id)
          .order("follow_up_date", { ascending: false })
          .limit(20)
      : Promise.resolve({ data: [], error: null }),
    canViewBaptism
      ? supabase
          .from("baptism_candidates")
          .select(
            `id, application_date, readiness_status, administrative_status, notes,
             baptism_registrations (
               id, registration_status, confirmation_status, notes, created_at,
               baptism_sessions ( session_title, baptism_date )
             ),
             baptism_records (
               id, baptism_date, completion_status, verification_status, notes,
               baptism_sessions ( session_title )
             )`,
          )
          .eq("person_id", id)
          .maybeSingle()
      : Promise.resolve({ data: null, error: null }),
    canViewFoundationSchool
      ? supabase
          .from("foundation_school_students")
          .select(
            `id, enrolment_number, enrolment_date, student_status, completion_status,
             foundation_school_classes ( class_name, class_level, school_type ),
             foundation_school_completions ( completion_date, completion_status, verification_status ),
             foundation_school_graduates ( graduation_date, graduation_status, certificate_reference )`,
          )
          .eq("person_id", id)
          .order("enrolment_date", { ascending: false })
          .limit(20)
      : Promise.resolve({ data: [], error: null }),
  ]);

  if (personResult.error) {
    console.error("Failed to load person:", personResult.error.message);
    throw new Error("The person record could not be loaded.");
  }
  if (!personResult.data) {
    notFound();
  }
  if (categoriesResult.error) {
    console.error(
      "Failed to load person categories:",
      categoriesResult.error.message,
    );
  }
  if (attendanceResult.error) {
    console.error(
      "Failed to load attendance history:",
      attendanceResult.error.message,
    );
  }
  if (evangelismContactsResult.error) {
    console.error(
      "Failed to load evangelism contacts:",
      evangelismContactsResult.error.message,
    );
  }
  if (followUpAssignmentsResult.error) {
    console.error(
      "Failed to load follow-up assignments:",
      followUpAssignmentsResult.error.message,
    );
  }
  if (followUpRecordsResult.error) {
    console.error(
      "Failed to load follow-up outcomes:",
      followUpRecordsResult.error.message,
    );
  }
  if (baptismResult.error) {
    console.error(
      "Failed to load baptism history:",
      baptismResult.error.message,
    );
  }
  if (foundationResult.error) {
    console.error(
      "Failed to load Foundation School history:",
      foundationResult.error.message,
    );
  }

  const raw = personResult.data as unknown as RawPerson;

  const categories: PersonCategory[] = (
    (categoriesResult.data ?? []) as RawCategory[]
  ).map((row) => ({
    id: row.id,
    name: row.category_name,
    description: row.description,
    systemKey: row.system_key,
  }));

  const assignments: PersonCategoryAssignment[] = (
    raw.person_category_assignments ?? []
  ).flatMap((assignment) => {
    const category = single(assignment.person_categories);
    if (!category) return [];
    return [
      {
        assignmentId: assignment.id,
        categoryId: category.id,
        categoryName: category.category_name,
        systemKey: category.system_key,
        effectiveDate: assignment.effective_date,
        notes: assignment.notes,
        assignedAt: assignment.created_at,
      },
    ];
  });

  const memberships: MembershipRecord[] = (raw.membership_records ?? []).map(
    (record) => ({
      id: record.id,
      status: record.membership_status as MembershipStatus,
      confirmationDate: record.confirmation_date,
      confirmationAuthority: record.confirmation_authority,
      notes: record.notes,
      recordedAt: record.created_at,
    }),
  );

  const consents: ConsentRecord[] = (raw.consent_records ?? []).map((record) => ({
    id: record.id,
    consentType: record.consent_type,
    status: record.consent_status,
    capturedAt: record.captured_at,
    withdrawalDate: record.withdrawal_date,
    notes: record.notes,
  }));

  const person: PersonDetail = {
    id: raw.id,
    firstName: raw.first_name,
    middleName: raw.middle_name,
    lastName: raw.last_name,
    preferredName: raw.preferred_name,
    phone: raw.phone,
    email: raw.email,
    dateOfBirth: raw.date_of_birth,
    address: raw.address,
    emergencyContact: raw.emergency_contact,
    notes: raw.notes,
    recordStatus: raw.record_status,
    createdAt: raw.created_at,
    updatedAt: raw.updated_at,
    categories: assignments.sort((a, b) => a.categoryName.localeCompare(b.categoryName)),
    memberships: memberships.sort(
      (a, b) => new Date(b.recordedAt).getTime() - new Date(a.recordedAt).getTime(),
    ),
    consents,
  };

  const currentMembership = getCurrentMembership(person.memberships);

  const attendanceHistory: PersonAttendanceHistoryItem[] = (
    (attendanceResult.data ?? []) as unknown as RawAttendanceHistory[]
  )
    .map((row) => {
      const session = single(row.service_sessions);
      if (!session) return null;
      const serviceType = single(session.service_types);
      return {
        recordId: row.id,
        sessionId: session.id,
        serviceDate: session.service_date,
        serviceTitle: session.service_title,
        serviceTypeName: serviceType?.name ?? "Service",
        sessionStatus: session.attendance_status as ServiceSessionStatus,
        attendanceStatus: row.attendance_status as AttendanceEntryStatus,
        entryMethod: row.entry_method as AttendanceEntryMethod,
        recordedAt: row.created_at,
      } satisfies PersonAttendanceHistoryItem;
    })
    .filter((item): item is PersonAttendanceHistoryItem => item !== null)
    .sort((a, b) => {
      if (a.serviceDate !== b.serviceDate) {
        return a.serviceDate < b.serviceDate ? 1 : -1;
      }
      return new Date(b.recordedAt).getTime() - new Date(a.recordedAt).getTime();
    });

  const evangelismContacts: PersonEvangelismContact[] = (
    (evangelismContactsResult.data ?? []) as unknown as RawEvangelismContact[]
  ).map((row) => ({
    id: row.id,
    contactDate: row.contact_date,
    contactMethod: row.contact_method as EvangelismContactMethod,
    interestLevel: row.interest_level as EvangelismInterestLevel,
    status: row.status as EvangelismContactStatus,
    response: row.response,
    nextFollowUpDate: row.next_follow_up_date,
    notes: row.notes,
    activityName: single(row.evangelism_activities)?.activity_name ?? null,
    assignedFollowUpUserName: single(row.users)?.full_name ?? null,
  }));

  const followUpAssignments: PersonFollowUpAssignment[] = (
    (followUpAssignmentsResult.data ?? []) as unknown as RawFollowUpAssignment[]
  ).map((row) => ({
    id: row.id,
    assignmentDate: row.assignment_date,
    dueDate: row.due_date,
    completionDate: row.completion_date,
    status: row.status as FollowUpAssignmentStatus,
    notes: row.notes,
    assignedToName: single(row.users)?.full_name ?? null,
  }));

  const followUpRecords: PersonFollowUpRecord[] = (
    (followUpRecordsResult.data ?? []) as unknown as RawFollowUpRecord[]
  ).map((row) => ({
    id: row.id,
    followUpDate: row.follow_up_date,
    followUpMethod: row.follow_up_method as FollowUpMethod,
    outcome: row.outcome,
    nextAction: row.next_action,
    nextActionDate: row.next_action_date,
    assignedToName: single(row.users)?.full_name ?? null,
  }));

  const rawBaptism = baptismResult.data as unknown as RawBaptismCandidate | null;
  const baptismCandidate: PersonBaptismCandidate | null = rawBaptism
    ? {
        id: rawBaptism.id,
        applicationDate: rawBaptism.application_date,
        readinessStatus: rawBaptism.readiness_status as BaptismReadinessStatus,
        administrativeStatus:
          rawBaptism.administrative_status as BaptismAdministrativeStatus,
        notes: rawBaptism.notes,
      }
    : null;

  const baptismRegistrations: PersonBaptismRegistration[] = many(
    rawBaptism?.baptism_registrations,
  )
    .flatMap((row) => {
      const session = single(row.baptism_sessions);
      if (!session) return [];
      return [
        {
          id: row.id,
          sessionTitle: session.session_title,
          baptismDate: session.baptism_date,
          registrationStatus:
            row.registration_status as BaptismRegistrationStatus,
          confirmationStatus:
            row.confirmation_status as BaptismConfirmationStatus,
          notes: row.notes,
        },
      ];
    })
    .sort((a, b) => (a.baptismDate < b.baptismDate ? 1 : -1));

  const baptismRecords: PersonBaptismRecord[] = many(
    rawBaptism?.baptism_records,
  )
    .map((row) => ({
      id: row.id,
      baptismDate: row.baptism_date,
      sessionTitle: single(row.baptism_sessions)?.session_title ?? null,
      completionStatus: row.completion_status as BaptismCompletionStatus,
      verificationStatus: row.verification_status as BaptismVerificationStatus,
      notes: row.notes,
    }))
    .sort((a, b) => (a.baptismDate < b.baptismDate ? 1 : -1));

  const foundationEnrolments: PersonFoundationEnrolment[] = (
    (foundationResult.data ?? []) as unknown as RawFoundationStudent[]
  ).map((row) => {
    const fsClass = single(row.foundation_school_classes);
    const completion = single(row.foundation_school_completions);
    const graduate = single(row.foundation_school_graduates);
    return {
      id: row.id,
      enrolmentNumber: row.enrolment_number,
      enrolmentDate: row.enrolment_date,
      schoolType:
        (fsClass?.school_type as PersonFoundationEnrolment["schoolType"]) ??
        "foundation_school",
      className: fsClass?.class_name ?? "Discipleship School class",
      classLevel: fsClass?.class_level ?? "—",
      studentStatus: row.student_status as FsStudentStatus,
      completionState: row.completion_status as FsCompletionState,
      completionRecordState:
        (completion?.completion_status as FsCompletionState | undefined) ?? null,
      completionVerificationStatus:
        (completion?.verification_status as FsVerificationStatus | undefined) ??
        null,
      completionDate: completion?.completion_date ?? null,
      graduationStatus:
        (graduate?.graduation_status as FsGraduationStatus | undefined) ?? null,
      graduationDate: graduate?.graduation_date ?? null,
      certificateReference: graduate?.certificate_reference ?? null,
    };
  });

  const ministryHistory: PersonMinistryHistory = {
    evangelismContacts,
    followUpAssignments,
    followUpRecords,
    baptismCandidate,
    baptismRegistrations,
    baptismRecords,
    foundationEnrolments,
  };

  return (
    <PersonProfileView
      person={person}
      currentMembership={currentMembership?.status ?? null}
      categories={categories}
      today={todayDateOnly()}
      canEdit={hasPermission(currentUser, "people.edit")}
      canManageCategories={hasPermission(currentUser, "people.manage_categories")}
      canUpdateMembership={hasPermission(currentUser, "membership.update_status")}
      canViewAttendance={canViewAttendance}
      attendanceHistory={attendanceHistory}
      canViewEvangelism={canViewEvangelism}
      canViewBaptism={canViewBaptism}
      canViewFoundationSchool={canViewFoundationSchool}
      ministryHistory={ministryHistory}
    />
  );
}
