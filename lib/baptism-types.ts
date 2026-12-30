export type BaptismReadinessStatus =
  | "pending_review"
  | "requirements_in_progress"
  | "administratively_ready"
  | "deferred";

export type BaptismAdministrativeStatus =
  | "registered"
  | "scheduled"
  | "baptised"
  | "withdrawn";

export type BaptismSessionStatus =
  | "scheduled"
  | "in_progress"
  | "completed"
  | "cancelled";

export type BaptismRegistrationStatus =
  | "registered"
  | "attended"
  | "absent"
  | "cancelled";

export type BaptismConfirmationStatus = "pending" | "confirmed" | "declined";

export type BaptismCompletionStatus = "completed" | "voided";

export type BaptismVerificationStatus = "pending" | "verified";

export type BaptismCandidateRow = {
  id: string;
  personId: string;
  personName: string;
  personPhone: string | null;
  applicationDate: string;
  readinessStatus: BaptismReadinessStatus;
  administrativeStatus: BaptismAdministrativeStatus;
  notes: string | null;
  registeredByName: string | null;
  createdAt: string;
};

export type BaptismSessionRow = {
  id: string;
  sessionTitle: string;
  baptismDate: string;
  venue: string | null;
  coordinatorId: string | null;
  coordinatorName: string | null;
  sessionStatus: BaptismSessionStatus;
  notes: string | null;
  createdAt: string;
};

export type BaptismRegistrationRow = {
  id: string;
  candidateId: string;
  personId: string;
  personName: string;
  baptismSessionId: string;
  sessionTitle: string;
  baptismDate: string;
  registrationStatus: BaptismRegistrationStatus;
  confirmationStatus: BaptismConfirmationStatus;
  confirmedByName: string | null;
  confirmedAt: string | null;
  notes: string | null;
  createdAt: string;
};

export type BaptismRecordRow = {
  id: string;
  candidateId: string;
  personId: string;
  personName: string;
  baptismDate: string;
  sessionId: string | null;
  sessionTitle: string | null;
  completionStatus: BaptismCompletionStatus;
  recordedByName: string | null;
  verificationStatus: BaptismVerificationStatus;
  verifiedByName: string | null;
  verifiedAt: string | null;
  notes: string | null;
  createdAt: string;
};
