import type {
  EvangelismActivityStatus,
  EvangelismActivityType,
  EvangelismContactMethod,
  EvangelismContactStatus,
  EvangelismInterestLevel,
  FollowUpAssignmentStatus,
  FollowUpMethod,
} from "@/lib/evangelism-types";

export const ACTIVITY_TYPE_LABELS: Record<EvangelismActivityType, string> = {
  outreach: "Outreach",
  cell_evangelism: "Cell evangelism",
  crusade: "Crusade",
  street_evangelism: "Street evangelism",
  personal: "Personal evangelism",
  follow_up_visit: "Follow-up visit",
  other: "Other",
};

export const ACTIVITY_STATUS_LABELS: Record<EvangelismActivityStatus, string> = {
  planned: "Planned",
  in_progress: "In progress",
  completed: "Completed",
  cancelled: "Cancelled",
};

export const ACTIVITY_STATUS_BADGE: Record<EvangelismActivityStatus, string> = {
  planned: "border-amber-200 bg-amber-50 text-amber-800",
  in_progress: "border-sky-200 bg-sky-50 text-sky-800",
  completed: "border-emerald-200 bg-emerald-50 text-emerald-700",
  cancelled: "border-slate-200 bg-slate-100 text-slate-600",
};

export const CONTACT_METHOD_LABELS: Record<EvangelismContactMethod, string> = {
  in_person: "In person",
  phone: "Phone call",
  whatsapp: "WhatsApp",
  referral: "Referral",
  service_visit: "Service visit",
  other: "Other",
};

export const INTEREST_LEVEL_LABELS: Record<EvangelismInterestLevel, string> = {
  high: "High interest",
  interested: "Interested",
  undecided: "Undecided",
  not_interested: "Not interested",
  already_connected: "Already connected",
};

export const CONTACT_STATUS_LABELS: Record<EvangelismContactStatus, string> = {
  new_contact: "New Contact",
  follow_up_required: "Follow-up Required",
  follow_up_in_progress: "Follow-up in Progress",
  connected: "Connected",
  referred: "Referred",
  closed: "Closed",
};

export const CONTACT_STATUS_BADGE: Record<EvangelismContactStatus, string> = {
  new_contact: "border-purple-200 bg-purple-50 text-purple-800",
  follow_up_required: "border-amber-200 bg-amber-50 text-amber-800",
  follow_up_in_progress: "border-sky-200 bg-sky-50 text-sky-800",
  connected: "border-emerald-200 bg-emerald-50 text-emerald-700",
  referred: "border-indigo-200 bg-indigo-50 text-indigo-800",
  closed: "border-slate-200 bg-slate-100 text-slate-600",
};

export const ASSIGNMENT_STATUS_LABELS: Record<FollowUpAssignmentStatus, string> = {
  assigned: "Assigned",
  in_progress: "In progress",
  completed: "Completed",
  reassigned: "Reassigned",
  cancelled: "Cancelled",
};

export const ASSIGNMENT_STATUS_BADGE: Record<FollowUpAssignmentStatus, string> = {
  assigned: "border-amber-200 bg-amber-50 text-amber-800",
  in_progress: "border-sky-200 bg-sky-50 text-sky-800",
  completed: "border-emerald-200 bg-emerald-50 text-emerald-700",
  reassigned: "border-indigo-200 bg-indigo-50 text-indigo-800",
  cancelled: "border-slate-200 bg-slate-100 text-slate-600",
};

export const FOLLOW_UP_METHOD_LABELS: Record<FollowUpMethod, string> = {
  phone_call: "Phone call",
  in_person: "In person",
  home_visit: "Home visit",
  whatsapp: "WhatsApp",
  sms: "SMS",
  church_service: "Church service",
  other: "Other",
};

export function isFollowUpOverdue(
  dueDate: string | null,
  status: FollowUpAssignmentStatus,
  todayIso: string,
): boolean {
  if (!dueDate) return false;
  if (status === "completed" || status === "cancelled" || status === "reassigned") {
    return false;
  }
  return dueDate < todayIso;
}
