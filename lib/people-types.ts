import type {
  BaptismAdministrativeStatus,
  BaptismCompletionStatus,
  BaptismConfirmationStatus,
  BaptismReadinessStatus,
  BaptismRegistrationStatus,
  BaptismVerificationStatus,
} from "@/lib/baptism-types";
import type {
  EvangelismContactMethod,
  EvangelismContactStatus,
  EvangelismInterestLevel,
  FollowUpAssignmentStatus,
  FollowUpMethod,
} from "@/lib/evangelism-types";
import type {
  DiscipleshipSchoolType,
  FsCompletionState,
  FsGraduationStatus,
  FsStudentStatus,
  FsVerificationStatus,
} from "@/lib/foundation-school-types";
import type { MembershipStatus } from "@/lib/validation/people";

export type { MembershipStatus };

export const MEMBERSHIP_STATUS_OPTIONS: {
  value: MembershipStatus;
  label: string;
}[] = [
  { value: "visitor", label: "Visitor" },
  { value: "returning_visitor", label: "Returning visitor" },
  { value: "interested_person", label: "Interested person" },
  { value: "confirmed_member", label: "Confirmed member" },
  { value: "inactive_member", label: "Inactive member" },
  { value: "transferred_out", label: "Transferred out" },
];

export const CONSENT_STATUS_LABELS: Record<string, string> = {
  granted: "Granted",
  declined: "Declined",
  withdrawn: "Withdrawn",
};

export const RECORD_STATUS_LABELS: Record<string, string> = {
  active: "Active",
  archived: "Archived",
};

export type PersonCategory = {
  id: string;
  name: string;
  description: string | null;
  systemKey: string | null;
};

export type PersonCategoryAssignment = {
  assignmentId: string;
  categoryId: string;
  categoryName: string;
  systemKey: string | null;
  effectiveDate: string;
  notes: string | null;
  assignedAt: string;
};

export type MembershipRecord = {
  id: string;
  status: MembershipStatus;
  confirmationDate: string | null;
  confirmationAuthority: string | null;
  notes: string | null;
  recordedAt: string;
};

export type ConsentRecord = {
  id: string;
  consentType: string;
  status: string;
  capturedAt: string;
  withdrawalDate: string | null;
  notes: string | null;
};

export type PersonListItem = {
  id: string;
  firstName: string;
  middleName: string | null;
  lastName: string;
  preferredName: string | null;
  phone: string | null;
  email: string | null;
  dateOfBirth: string | null;
  recordStatus: string;
  categories: {
    assignmentId: string;
    categoryId: string;
    categoryName: string;
    systemKey: string | null;
    effectiveDate: string;
    notes: string | null;
    assignedAt: string;
  }[];
  currentMembership: MembershipStatus | null;
  updatedAt: string;
};

export type PersonDetail = {
  id: string;
  firstName: string;
  middleName: string | null;
  lastName: string;
  preferredName: string | null;
  phone: string | null;
  email: string | null;
  dateOfBirth: string | null;
  address: string | null;
  emergencyContact: string | null;
  notes: string | null;
  recordStatus: string;
  createdAt: string;
  updatedAt: string;
  categories: PersonCategoryAssignment[];
  memberships: MembershipRecord[];
  consents: ConsentRecord[];
};

export type DuplicateCandidate = {
  personId: string;
  firstName: string;
  lastName: string;
  preferredName: string | null;
  phone: string | null;
  email: string | null;
  dateOfBirth: string | null;
  recordStatus: string;
  matchReasons: string[];
  matchScore: number;
};

export type PersonEvangelismContact = {
  id: string;
  contactDate: string;
  contactMethod: EvangelismContactMethod;
  interestLevel: EvangelismInterestLevel;
  status: EvangelismContactStatus;
  response: string | null;
  nextFollowUpDate: string | null;
  notes: string | null;
  activityName: string | null;
  assignedFollowUpUserName: string | null;
};

export type PersonFollowUpAssignment = {
  id: string;
  assignmentDate: string;
  dueDate: string | null;
  completionDate: string | null;
  status: FollowUpAssignmentStatus;
  notes: string | null;
  assignedToName: string | null;
};

export type PersonFollowUpRecord = {
  id: string;
  followUpDate: string;
  followUpMethod: FollowUpMethod;
  outcome: string;
  nextAction: string | null;
  nextActionDate: string | null;
  assignedToName: string | null;
};

export type PersonBaptismCandidate = {
  id: string;
  applicationDate: string;
  readinessStatus: BaptismReadinessStatus;
  administrativeStatus: BaptismAdministrativeStatus;
  notes: string | null;
};

export type PersonBaptismRegistration = {
  id: string;
  sessionTitle: string;
  baptismDate: string;
  registrationStatus: BaptismRegistrationStatus;
  confirmationStatus: BaptismConfirmationStatus;
  notes: string | null;
};

export type PersonBaptismRecord = {
  id: string;
  baptismDate: string;
  sessionTitle: string | null;
  completionStatus: BaptismCompletionStatus;
  verificationStatus: BaptismVerificationStatus;
  notes: string | null;
};

export type PersonFoundationEnrolment = {
  id: string;
  enrolmentNumber: string;
  enrolmentDate: string;
  schoolType: DiscipleshipSchoolType;
  className: string;
  classLevel: string;
  studentStatus: FsStudentStatus;
  completionState: FsCompletionState;
  completionRecordState: FsCompletionState | null;
  completionVerificationStatus: FsVerificationStatus | null;
  completionDate: string | null;
  graduationStatus: FsGraduationStatus | null;
  graduationDate: string | null;
  certificateReference: string | null;
};

export type PersonMinistryHistory = {
  evangelismContacts: PersonEvangelismContact[];
  followUpAssignments: PersonFollowUpAssignment[];
  followUpRecords: PersonFollowUpRecord[];
  baptismCandidate: PersonBaptismCandidate | null;
  baptismRegistrations: PersonBaptismRegistration[];
  baptismRecords: PersonBaptismRecord[];
  foundationEnrolments: PersonFoundationEnrolment[];
};
