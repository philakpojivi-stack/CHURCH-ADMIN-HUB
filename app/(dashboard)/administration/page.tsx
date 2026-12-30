import type { Metadata } from "next";

import { AdministrationView } from "@/components/administration/administration-view";
import { hasPermission } from "@/lib/auth/permissions";
import { requirePermission } from "@/lib/auth/session";
import type {
  AdministrativeRecordRow,
  CorrespondenceRow,
  MeetingRow,
  PersonOption,
} from "@/lib/administration-types";
import { personFullName } from "@/lib/people";
import { createClient } from "@/lib/supabase/server";
import { todayDateOnly } from "@/lib/validation/common";

export const metadata: Metadata = {
  title: "Administration",
};

type RawRecord = {
  id: string;
  record_title: string;
  record_category: string;
  reference_number: string;
  record_date: string;
  description: string | null;
  created_at: string;
  updated_at: string;
};

type RawMeeting = {
  id: string;
  meeting_title: string;
  meeting_date: string;
  venue: string | null;
  agenda: string | null;
  minutes: string | null;
  meeting_status: string;
  created_at: string;
  updated_at: string;
  meeting_attendees:
    | {
        id: string;
        person_id: string;
        attendance_status: string;
        persons:
          | {
              first_name: string;
              middle_name: string | null;
              last_name: string;
            }
          | {
              first_name: string;
              middle_name: string | null;
              last_name: string;
            }[]
          | null;
      }[]
    | null;
};

type RawCorrespondence = {
  id: string;
  reference_number: string;
  subject: string;
  correspondence_type: string;
  sender: string | null;
  recipient: string | null;
  received_date: string;
  response_deadline: string | null;
  status: string;
  notes: string | null;
  created_at: string;
  updated_at: string;
};

type RawPersonOption = {
  id: string;
  first_name: string;
  middle_name: string | null;
  last_name: string;
  phone: string | null;
};

function single<T>(value: T | T[] | null | undefined): T | null {
  if (value == null) return null;
  return Array.isArray(value) ? (value[0] ?? null) : value;
}

export default async function AdministrationPage() {
  const currentUser = await requirePermission("administration.view");
  const canManage = hasPermission(currentUser, "administration.manage");
  const canViewPeople = hasPermission(currentUser, "people.view");
  const supabase = await createClient();

  const [recordsResult, meetingsResult, correspondenceResult, peopleResult] =
    await Promise.all([
      supabase
        .from("administrative_records")
        .select(
          "id, record_title, record_category, reference_number, record_date, description, created_at, updated_at",
        )
        .order("record_date", { ascending: false })
        .order("created_at", { ascending: false })
        .limit(500),
      supabase
        .from("meetings")
        .select(
          `id, meeting_title, meeting_date, venue, agenda, minutes, meeting_status,
           created_at, updated_at,
           meeting_attendees (
             id, person_id, attendance_status,
             persons!meeting_attendees_person_id_fkey ( first_name, middle_name, last_name )
           )`,
        )
        .order("meeting_date", { ascending: false })
        .limit(200),
      supabase
        .from("correspondence")
        .select(
          "id, reference_number, subject, correspondence_type, sender, recipient, received_date, response_deadline, status, notes, created_at, updated_at",
        )
        .order("received_date", { ascending: false })
        .order("created_at", { ascending: false })
        .limit(500),
      canViewPeople
        ? supabase
            .from("persons")
            .select("id, first_name, middle_name, last_name, phone")
            .eq("record_status", "active")
            .order("last_name", { ascending: true })
            .order("first_name", { ascending: true })
            .limit(1000)
        : Promise.resolve({ data: [], error: null }),
    ]);

  if (recordsResult.error) {
    console.error("Failed to load administrative records:", recordsResult.error.message);
  }
  if (meetingsResult.error) {
    console.error("Failed to load meetings:", meetingsResult.error.message);
  }
  if (correspondenceResult.error) {
    console.error("Failed to load correspondence:", correspondenceResult.error.message);
  }
  if (peopleResult.error) {
    console.error("Failed to load people options:", peopleResult.error.message);
  }

  const records: AdministrativeRecordRow[] = (
    (recordsResult.data ?? []) as RawRecord[]
  ).map((row) => ({
    id: row.id,
    recordTitle: row.record_title,
    recordCategory: row.record_category,
    referenceNumber: row.reference_number,
    recordDate: row.record_date,
    description: row.description,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  }));

  const meetings: MeetingRow[] = ((meetingsResult.data ?? []) as unknown as RawMeeting[]).map(
    (row) => ({
      id: row.id,
      meetingTitle: row.meeting_title,
      meetingDate: row.meeting_date,
      venue: row.venue,
      agenda: row.agenda,
      minutes: row.minutes,
      meetingStatus: row.meeting_status,
      createdAt: row.created_at,
      updatedAt: row.updated_at,
      attendees: (row.meeting_attendees ?? [])
        .map((attendee) => {
          const person = single(attendee.persons);
          return {
            id: attendee.id,
            personId: attendee.person_id,
            personName: person
              ? personFullName({
                  firstName: person.first_name,
                  middleName: person.middle_name,
                  lastName: person.last_name,
                })
              : "Restricted person record",
            attendanceStatus: attendee.attendance_status,
          };
        })
        .sort((a, b) => a.personName.localeCompare(b.personName)),
    }),
  );

  const correspondence: CorrespondenceRow[] = (
    (correspondenceResult.data ?? []) as RawCorrespondence[]
  ).map((row) => ({
    id: row.id,
    referenceNumber: row.reference_number,
    subject: row.subject,
    correspondenceType: row.correspondence_type,
    sender: row.sender,
    recipient: row.recipient,
    receivedDate: row.received_date,
    responseDeadline: row.response_deadline,
    status: row.status,
    notes: row.notes,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  }));

  const personOptions: PersonOption[] = (
    (peopleResult.data ?? []) as RawPersonOption[]
  ).map((row) => ({
    id: row.id,
    fullName: personFullName({
      firstName: row.first_name,
      middleName: row.middle_name,
      lastName: row.last_name,
    }),
    phone: row.phone,
  }));

  return (
    <AdministrationView
      records={records}
      meetings={meetings}
      correspondence={correspondence}
      personOptions={personOptions}
      canManage={canManage}
      canViewPeople={canViewPeople}
      today={todayDateOnly()}
    />
  );
}
