export type EvangelismActivityType =
  | "outreach"
  | "cell_evangelism"
  | "crusade"
  | "street_evangelism"
  | "personal"
  | "follow_up_visit"
  | "other";

export type EvangelismActivityStatus =
  | "planned"
  | "in_progress"
  | "completed"
  | "cancelled";

export type EvangelismContactMethod =
  | "in_person"
  | "phone"
  | "whatsapp"
  | "referral"
  | "service_visit"
  | "other";

export type EvangelismInterestLevel =
  | "high"
  | "interested"
  | "undecided"
  | "not_interested"
  | "already_connected";

export type EvangelismContactStatus =
  | "new_contact"
  | "follow_up_required"
  | "follow_up_in_progress"
  | "connected"
  | "referred"
  | "closed";

export type FollowUpAssignmentStatus =
  | "assigned"
  | "in_progress"
  | "completed"
  | "reassigned"
  | "cancelled";

export type FollowUpMethod =
  | "phone_call"
  | "in_person"
  | "home_visit"
  | "whatsapp"
  | "sms"
  | "church_service"
  | "other";

export type EvangelismActivityRow = {
  id: string;
  activityName: string;
  activityDate: string;
  activityType: EvangelismActivityType;
  location: string | null;
  coordinatorId: string | null;
  coordinatorName: string | null;
  objectives: string | null;
  activityStatus: EvangelismActivityStatus;
  notes: string | null;
  createdAt: string;
};

export type EvangelismContactRow = {
  id: string;
  personId: string | null;
  personName: string;
  personPhone: string | null;
  personEmail: string | null;
  activityId: string | null;
  activityName: string | null;
  contactDate: string;
  contactMethod: EvangelismContactMethod;
  response: string | null;
  interestLevel: EvangelismInterestLevel;
  status: EvangelismContactStatus;
  notes: string | null;
  pushedToCellAt: string | null;
  pushedCellId: string | null;
  pushedCellName: string | null;
  createdAt: string;
};

export type FollowUpAssignmentRow = {
  id: string;
  personId: string;
  personName: string;
  personPhone: string | null;
  evangelismContactId: string | null;
  assignedTo: string;
  assignedToName: string | null;
  assignedBy: string | null;
  assignedByName: string | null;
  assignmentDate: string;
  dueDate: string | null;
  status: FollowUpAssignmentStatus;
  completionDate: string | null;
  notes: string | null;
  createdAt: string;
};

export type FollowUpRecordRow = {
  id: string;
  personId: string;
  personName: string;
  personPhone: string | null;
  evangelismContactId: string | null;
  assignmentId: string | null;
  assignedTo: string | null;
  assignedToName: string | null;
  followUpDate: string;
  followUpMethod: FollowUpMethod;
  outcome: string;
  nextAction: string | null;
  nextActionDate: string | null;
  createdAt: string;
};

export type EvangelismOverviewStats = {
  totalActivities: number;
  totalContacts: number;
  inCellMinistryCount: number;
  openFollowUps: number;
  overdueFollowUps: number;
};

/** A church member from Cell Ministry who can receive member follow-up. */
export type FollowUpMemberOption = {
  memberId: string;
  personId: string;
  fullName: string;
  phone: string | null;
  cellId: string;
  cellName: string;
};

/** A cell the signed-in user can add pushed evangelism contacts to. */
export type EvangelismCellOption = {
  id: string;
  name: string;
};

export type UserOption = {
  id: string;
  fullName: string;
  email: string;
};
