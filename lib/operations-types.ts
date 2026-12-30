export type ProgrammeType =
  | "church_service"
  | "conference"
  | "outreach"
  | "training"
  | "meeting"
  | "special_programme"
  | "other";

export type ProgrammeStatus =
  | "planned"
  | "in_progress"
  | "completed"
  | "cancelled";

export type ProgrammeAssignmentStatus =
  | "assigned"
  | "in_progress"
  | "completed"
  | "cancelled";

export type TaskModule =
  | "general"
  | "administration"
  | "people"
  | "attendance"
  | "evangelism"
  | "baptism"
  | "foundation_school"
  | "programmes"
  | "documents"
  | "reports";

export type TaskPriority = "low" | "medium" | "high" | "urgent";

export type TaskStatus =
  | "not_started"
  | "in_progress"
  | "awaiting_review"
  | "completed"
  | "cancelled";

export type DocumentCategory =
  | "minutes"
  | "correspondence"
  | "policy"
  | "report"
  | "programme"
  | "form"
  | "other";

export type DocumentClassification =
  | "general_admin"
  | "restricted"
  | "leadership"
  | "confidential";

export type ProgrammeRow = {
  id: string;
  programmeName: string;
  description: string | null;
  programmeType: ProgrammeType;
  startDate: string;
  endDate: string | null;
  venue: string | null;
  programmeStatus: ProgrammeStatus;
  coordinatingOffice: string | null;
  coordinatorId: string | null;
  coordinatorName: string | null;
  notes: string | null;
  createdAt: string;
};

export type ProgrammeAssignmentRow = {
  id: string;
  programmeId: string;
  programmeName: string;
  assignedUserId: string;
  assignedUserName: string | null;
  responsibility: string;
  status: ProgrammeAssignmentStatus;
  createdAt: string;
};

export type TaskRow = {
  id: string;
  title: string;
  description: string | null;
  module: TaskModule;
  assignedTo: string | null;
  assignedToName: string | null;
  createdBy: string | null;
  createdByName: string | null;
  priority: TaskPriority;
  dueDate: string | null;
  status: TaskStatus;
  completedAt: string | null;
  createdAt: string;
};

export type TaskCommentRow = {
  id: string;
  taskId: string;
  userId: string | null;
  userName: string | null;
  comment: string;
  createdAt: string;
};

export type DocumentRow = {
  id: string;
  documentTitle: string;
  documentCategory: DocumentCategory;
  storagePath: string;
  fileType: string;
  fileSize: number;
  uploadedByName: string | null;
  accessClassification: DocumentClassification;
  isArchived: boolean;
  currentVersion: number;
  createdAt: string;
};

export type DocumentVersionRow = {
  id: string;
  documentId: string;
  versionNumber: number;
  storagePath: string;
  fileType: string;
  fileSize: number;
  uploadedByName: string | null;
  notes: string | null;
  createdAt: string;
};

export type NotificationRow = {
  id: string;
  title: string;
  message: string;
  notificationType: string;
  relatedModule: string | null;
  relatedRecordId: string | null;
  readAt: string | null;
  createdAt: string;
};

export type SavedReportRow = {
  id: string;
  reportTitle: string;
  reportModule: string;
  dateFrom: string | null;
  dateTo: string | null;
  summary: Record<string, unknown>;
  generatedByName: string | null;
  createdAt: string;
};
