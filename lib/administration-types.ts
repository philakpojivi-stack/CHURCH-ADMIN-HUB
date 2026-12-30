export type AdministrativeRecordRow = {
  id: string;
  recordTitle: string;
  recordCategory: string;
  referenceNumber: string;
  recordDate: string;
  description: string | null;
  createdAt: string;
  updatedAt: string;
};

export type MeetingAttendee = {
  id: string;
  personId: string;
  personName: string;
  attendanceStatus: string;
};

export type MeetingRow = {
  id: string;
  meetingTitle: string;
  meetingDate: string;
  venue: string | null;
  agenda: string | null;
  minutes: string | null;
  meetingStatus: string;
  attendees: MeetingAttendee[];
  createdAt: string;
  updatedAt: string;
};

export type CorrespondenceRow = {
  id: string;
  referenceNumber: string;
  subject: string;
  correspondenceType: string;
  sender: string | null;
  recipient: string | null;
  receivedDate: string;
  responseDeadline: string | null;
  status: string;
  notes: string | null;
  createdAt: string;
  updatedAt: string;
};

export type PersonOption = {
  id: string;
  fullName: string;
  phone: string | null;
};
