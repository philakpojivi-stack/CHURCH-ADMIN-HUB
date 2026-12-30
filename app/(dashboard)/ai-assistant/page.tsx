import type { Metadata } from "next";

import { AiWorkspace } from "@/components/ai/ai-workspace";
import { PageHeader } from "@/components/layout/page-header";
import type {
  AiConversationRow,
  AiGeneratedReportRow,
  AiMessageRow,
  AiSourceReference,
} from "@/lib/ai/types";
import { hasPermission } from "@/lib/auth/permissions";
import { requirePermission } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "AI Assistant" };

type NameJoin = { full_name: string } | { full_name: string }[] | null;

function single<T>(val: T | T[] | null | undefined): T | null {
  if (!val) return null;
  return Array.isArray(val) ? (val[0] ?? null) : val;
}

export default async function AiAssistantPage({
  searchParams,
}: {
  searchParams: Promise<{ c?: string }>;
}) {
  const user = await requirePermission("ai.use");
  const params = await searchParams;
  const supabase = await createClient();

  const [convsRes, reportsRes] = await Promise.all([
    supabase
      .from("ai_conversations")
      .select("id, conversation_title, created_at, updated_at")
      .order("updated_at", { ascending: false })
      .limit(30),
    supabase
      .from("ai_generated_reports")
      .select(
        "id, conversation_id, report_title, report_module, date_from, date_to, content, approval_status, approved_at, created_at, approver:users!ai_generated_reports_approved_by_fkey(full_name)",
      )
      .order("created_at", { ascending: false })
      .limit(30),
  ]);

  const conversations: AiConversationRow[] = (convsRes.data ?? []).map((r) => ({
    id: r.id,
    conversationTitle: r.conversation_title,
    createdAt: r.created_at,
    updatedAt: r.updated_at,
  }));

  const activeConversationId =
    params.c && conversations.some((c) => c.id === params.c)
      ? params.c
      : null;

  let messages: AiMessageRow[] = [];
  if (activeConversationId) {
    const msgsRes = await supabase
      .from("ai_messages")
      .select(
        "id, conversation_id, role, content, sources, recommendations, limitations, feedback, created_at",
      )
      .eq("conversation_id", activeConversationId)
      .order("created_at", { ascending: true })
      .limit(100);

    messages = (msgsRes.data ?? []).map((m) => ({
      id: m.id,
      conversationId: m.conversation_id,
      role: m.role as "user" | "assistant",
      content: m.content,
      sources: (m.sources as AiSourceReference[]) ?? [],
      recommendations: (m.recommendations as string[]) ?? [],
      limitations: m.limitations,
      feedback: m.feedback as "helpful" | "not_helpful" | null,
      createdAt: m.created_at,
    }));
  }

  const draftReports: AiGeneratedReportRow[] = (reportsRes.data ?? []).map(
    (r) => ({
      id: r.id,
      conversationId: r.conversation_id,
      reportTitle: r.report_title,
      reportModule: r.report_module,
      dateFrom: r.date_from,
      dateTo: r.date_to,
      content: r.content,
      approvalStatus: r.approval_status as "draft" | "approved" | "rejected",
      approvedByName: single(r.approver as NameJoin)?.full_name ?? null,
      approvedAt: r.approved_at,
      createdAt: r.created_at,
    }),
  );

  return (
    <div className="space-y-6">
      <PageHeader
        title="AI Administrative Assistant"
        description="Permission-aware natural language queries over approved reporting functions, with source traceability and human-approved report drafts."
      />
      <AiWorkspace
        conversations={conversations}
        activeConversationId={activeConversationId}
        messages={messages}
        draftReports={draftReports}
        canApproveReports={hasPermission(user, "reports.generate")}
      />
    </div>
  );
}
