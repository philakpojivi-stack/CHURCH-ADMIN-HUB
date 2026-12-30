import type {
  BaptismAdministrativeStatus,
  BaptismCompletionStatus,
  BaptismConfirmationStatus,
  BaptismReadinessStatus,
  BaptismRegistrationStatus,
  BaptismSessionStatus,
  BaptismVerificationStatus,
} from "@/lib/baptism-types";

export const READINESS_STATUS_LABELS: Record<BaptismReadinessStatus, string> = {
  pending_review: "Pending review",
  requirements_in_progress: "Requirements in progress",
  administratively_ready: "Administratively ready",
  deferred: "Deferred",
};

export const READINESS_STATUS_BADGE: Record<BaptismReadinessStatus, string> = {
  pending_review: "border-amber-200 bg-amber-50 text-amber-800",
  requirements_in_progress: "border-sky-200 bg-sky-50 text-sky-800",
  administratively_ready: "border-emerald-200 bg-emerald-50 text-emerald-700",
  deferred: "border-slate-200 bg-slate-100 text-slate-600",
};

export const ADMIN_STATUS_LABELS: Record<BaptismAdministrativeStatus, string> = {
  registered: "Registered",
  scheduled: "Scheduled",
  baptised: "Baptised",
  withdrawn: "Withdrawn",
};

export const ADMIN_STATUS_BADGE: Record<BaptismAdministrativeStatus, string> = {
  registered: "border-purple-200 bg-purple-50 text-purple-800",
  scheduled: "border-sky-200 bg-sky-50 text-sky-800",
  baptised: "border-emerald-200 bg-emerald-50 text-emerald-700",
  withdrawn: "border-slate-200 bg-slate-100 text-slate-600",
};

export const SESSION_STATUS_LABELS: Record<BaptismSessionStatus, string> = {
  scheduled: "Scheduled",
  in_progress: "In progress",
  completed: "Completed",
  cancelled: "Cancelled",
};

export const SESSION_STATUS_BADGE: Record<BaptismSessionStatus, string> = {
  scheduled: "border-purple-200 bg-purple-50 text-purple-800",
  in_progress: "border-sky-200 bg-sky-50 text-sky-800",
  completed: "border-emerald-200 bg-emerald-50 text-emerald-700",
  cancelled: "border-slate-200 bg-slate-100 text-slate-600",
};

export const REGISTRATION_STATUS_LABELS: Record<BaptismRegistrationStatus, string> = {
  registered: "Registered",
  attended: "Attended",
  absent: "Absent",
  cancelled: "Cancelled",
};

export const CONFIRMATION_STATUS_LABELS: Record<BaptismConfirmationStatus, string> = {
  pending: "Pending",
  confirmed: "Confirmed",
  declined: "Declined",
};

export const CONFIRMATION_STATUS_BADGE: Record<BaptismConfirmationStatus, string> = {
  pending: "border-amber-200 bg-amber-50 text-amber-800",
  confirmed: "border-emerald-200 bg-emerald-50 text-emerald-700",
  declined: "border-rose-200 bg-rose-50 text-rose-700",
};

export const COMPLETION_STATUS_LABELS: Record<BaptismCompletionStatus, string> = {
  completed: "Completed",
  voided: "Voided",
};

export const VERIFICATION_STATUS_LABELS: Record<BaptismVerificationStatus, string> = {
  pending: "Pending verification",
  verified: "Verified",
};

export const VERIFICATION_STATUS_BADGE: Record<BaptismVerificationStatus, string> = {
  pending: "border-amber-200 bg-amber-50 text-amber-800",
  verified: "border-emerald-200 bg-emerald-50 text-emerald-700",
};
