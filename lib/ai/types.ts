export type AiSourceReference = {
  module: string;
  label: string;
  href: string;
  period: string;
  recordCount: number;
};

export type AiIntent =
  | "attendance"
  | "evangelism"
  | "baptism"
  | "foundation_school"
  | "tasks"
  | "people"
  | "monthly_report"
  | "general";

export type AiConversationRow = {
  id: string;
  conversationTitle: string;
  createdAt: string;
  updatedAt: string;
};

export type AiMessageRow = {
  id: string;
  conversationId: string;
  role: "user" | "assistant";
  content: string;
  sources: AiSourceReference[];
  recommendations: string[];
  limitations: string | null;
  feedback: "helpful" | "not_helpful" | null;
  createdAt: string;
};

export type AiGeneratedReportRow = {
  id: string;
  conversationId: string | null;
  reportTitle: string;
  reportModule: string;
  dateFrom: string | null;
  dateTo: string | null;
  content: string;
  approvalStatus: "draft" | "approved" | "rejected";
  approvedByName: string | null;
  approvedAt: string | null;
  createdAt: string;
};
