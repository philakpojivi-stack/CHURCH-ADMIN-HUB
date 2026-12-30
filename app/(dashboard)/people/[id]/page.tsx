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
  PersonCategory,
  PersonCategoryAssignment,
  PersonDetail,
} from "@/lib/people-types";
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

function single<T>(value: T | T[] | null | undefined): T | null {
  if (value == null) return null;
  return Array.isArray(value) ? (value[0] ?? null) : value;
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

  const [personResult, categoriesResult, attendanceResult] = await Promise.all([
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
    />
  );
}
