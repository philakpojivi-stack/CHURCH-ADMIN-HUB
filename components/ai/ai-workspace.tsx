"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import {
  Bot,
  CheckCircle2,
  FileText,
  Lightbulb,
  Plus,
  Send,
  ShieldCheck,
  ThumbsDown,
  ThumbsUp,
  XCircle,
} from "lucide-react";
import { toast } from "sonner";

import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Textarea } from "@/components/ui/textarea";
import type {
  AiConversationRow,
  AiGeneratedReportRow,
  AiMessageRow,
} from "@/lib/ai/types";
import { formatDateTime } from "@/lib/format";
import {
  askAiAssistantAction,
  createAiDraftReportAction,
  reviewAiDraftReportAction,
  submitAiFeedbackAction,
} from "@/server/actions/ai";

const SUGGESTED_QUESTIONS = [
  "Show verified attendance summary for the last 30 days",
  "How many overdue evangelism follow-ups do we have?",
  "Give a Foundation School enrolment and graduate summary",
  "Which administrative tasks are currently overdue?",
  "Generate a monthly church administration summary",
];

type Props = {
  conversations: AiConversationRow[];
  activeConversationId: string | null;
  messages: AiMessageRow[];
  draftReports: AiGeneratedReportRow[];
  canApproveReports: boolean;
};

export function AiWorkspace({
  conversations,
  activeConversationId,
  messages,
  draftReports,
  canApproveReports,
}: Props) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [prompt, setPrompt] = useState("");

  function handleAsk(text: string) {
    const q = text.trim();
    if (!q) return;
    startTransition(async () => {
      const res = await askAiAssistantAction({
        conversationId: activeConversationId ?? undefined,
        prompt: q,
      });
      if (!res.ok) {
        toast.error(res.message);
        return;
      }
      setPrompt("");
      if (res.data?.conversationId && res.data.conversationId !== activeConversationId) {
        router.push(`/ai-assistant?c=${res.data.conversationId}`);
      } else {
        router.refresh();
      }
    });
  }

  function handleSaveDraft(msg: AiMessageRow) {
    startTransition(async () => {
      const res = await createAiDraftReportAction({
        conversationId: msg.conversationId,
        reportTitle: `AI Summary Draft (${new Date().toISOString().slice(0, 10)})`,
        reportModule: msg.sources[0]?.module ?? "general",
        content: msg.content,
      });
      if (!res.ok) {
        toast.error(res.message);
        return;
      }
      toast.success(res.message ?? "Draft saved.");
      router.refresh();
    });
  }

  function handleReviewDraft(id: string, status: "approved" | "rejected") {
    startTransition(async () => {
      const res = await reviewAiDraftReportAction({ id, approvalStatus: status });
      if (!res.ok) {
        toast.error(res.message);
        return;
      }
      toast.success(res.message ?? "Updated.");
      router.refresh();
    });
  }

  function handleFeedback(messageId: string, feedback: "helpful" | "not_helpful") {
    startTransition(async () => {
      const res = await submitAiFeedbackAction({ messageId, feedback });
      if (!res.ok) {
        toast.error(res.message);
        return;
      }
      toast.success("Thank you for your feedback.");
      router.refresh();
    });
  }

  return (
    <div className="space-y-6">
      <Alert>
        <ShieldCheck className="size-4" />
        <AlertTitle>Permission-aware &amp; source-linked AI</AlertTitle>
        <AlertDescription>
          Queries run only against approved server-side reporting functions
          within your role permissions. Verified facts are separated from
          recommendations, and draft reports require explicit human approval.
        </AlertDescription>
      </Alert>

      <div className="grid gap-6 lg:grid-cols-[260px_1fr]">
        {/* Conversation Sidebar */}
        <Card className="h-fit">
          <CardHeader className="pb-3">
            <div className="flex items-center justify-between">
              <CardTitle className="text-sm">Conversations</CardTitle>
              <Button
                size="sm"
                variant="outline"
                onClick={() => router.push("/ai-assistant")}
              >
                <Plus className="mr-1 size-3.5" />
                New
              </Button>
            </div>
          </CardHeader>
          <CardContent className="space-y-1.5">
            {conversations.length === 0 ? (
              <p className="text-xs text-muted-foreground">
                No conversations yet.
              </p>
            ) : (
              conversations.map((c) => (
                <Link
                  key={c.id}
                  href={`/ai-assistant?c=${c.id}`}
                  className={`block truncate rounded-lg px-3 py-2 text-xs font-medium transition-colors ${
                    c.id === activeConversationId
                      ? "bg-primary text-primary-foreground"
                      : "text-foreground hover:bg-muted"
                  }`}
                >
                  {c.conversationTitle}
                </Link>
              ))
            )}
          </CardContent>
        </Card>

        {/* Chat Area */}
        <div className="space-y-6">
          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="flex items-center gap-2 text-base">
                <Bot className="size-4 text-brand-purple" />
                Ask the Administrative Assistant
              </CardTitle>
              <CardDescription>
                Try a suggested question or ask about attendance, follow-ups,
                baptism, Foundation School or tasks.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              {messages.length === 0 ? (
                <div className="flex flex-wrap gap-2">
                  {SUGGESTED_QUESTIONS.map((q) => (
                    <Button
                      key={q}
                      type="button"
                      variant="outline"
                      size="sm"
                      disabled={pending}
                      onClick={() => handleAsk(q)}
                    >
                      {q}
                    </Button>
                  ))}
                </div>
              ) : (
                <div className="space-y-4">
                  {messages.map((m) => (
                    <div
                      key={m.id}
                      className={`rounded-xl border p-4 text-sm ${
                        m.role === "user"
                          ? "ml-8 border-primary/20 bg-brand-lavender/30"
                          : "mr-4 border-border/80 bg-white"
                      }`}
                    >
                      <div className="mb-1.5 flex items-center justify-between text-xs text-muted-foreground">
                        <span className="font-semibold text-foreground">
                          {m.role === "user" ? "You" : "AI Assistant"}
                        </span>
                        <span>{formatDateTime(m.createdAt)}</span>
                      </div>

                      <div className="whitespace-pre-wrap leading-relaxed">
                        {m.content}
                      </div>

                      {m.role === "assistant" && (
                        <div className="mt-3 space-y-3 border-t border-border/60 pt-3">
                          {m.recommendations.length > 0 && (
                            <div className="rounded-lg border border-amber-200 bg-amber-50/60 p-2.5 text-xs">
                              <div className="mb-1 flex items-center gap-1.5 font-semibold text-amber-900">
                                <Lightbulb className="size-3.5" />
                                Administrative Recommendations (Advisory)
                              </div>
                              <ul className="list-disc space-y-0.5 pl-4 text-amber-900/90">
                                {m.recommendations.map((rec, i) => (
                                  <li key={i}>{rec}</li>
                                ))}
                              </ul>
                            </div>
                          )}

                          {m.sources.length > 0 && (
                            <div className="flex flex-wrap items-center gap-1.5 text-xs">
                              <span className="font-medium text-muted-foreground">
                                Sources:
                              </span>
                              {m.sources.map((s, i) => (
                                <Link
                                  key={i}
                                  href={s.href}
                                  className="inline-flex items-center gap-1 rounded-md border border-border bg-muted/40 px-2 py-0.5 text-xs text-primary hover:underline"
                                >
                                  {s.label} ({s.period} · {s.recordCount})
                                </Link>
                              ))}
                            </div>
                          )}

                          {m.limitations && (
                            <p className="text-[11px] text-muted-foreground">
                              Note: {m.limitations}
                            </p>
                          )}

                          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                            <Button
                              size="sm"
                              variant="outline"
                              disabled={pending}
                              onClick={() => handleSaveDraft(m)}
                            >
                              <FileText className="mr-1.5 size-3.5" />
                              Save as Draft Report
                            </Button>
                            <div className="flex items-center gap-1">
                              <Button
                                size="icon"
                                variant={
                                  m.feedback === "helpful" ? "default" : "ghost"
                                }
                                disabled={pending}
                                onClick={() => handleFeedback(m.id, "helpful")}
                              >
                                <ThumbsUp className="size-3.5" />
                              </Button>
                              <Button
                                size="icon"
                                variant={
                                  m.feedback === "not_helpful"
                                    ? "destructive"
                                    : "ghost"
                                }
                                disabled={pending}
                                onClick={() =>
                                  handleFeedback(m.id, "not_helpful")
                                }
                              >
                                <ThumbsDown className="size-3.5" />
                              </Button>
                            </div>
                          </div>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}

              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  handleAsk(prompt);
                }}
                className="flex gap-2 pt-2"
              >
                <Textarea
                  rows={2}
                  value={prompt}
                  onChange={(e) => setPrompt(e.target.value)}
                  placeholder="Ask a question about permitted church records..."
                />
                <Button type="submit" disabled={pending || !prompt.trim()}>
                  <Send className="size-4" />
                </Button>
              </form>
            </CardContent>
          </Card>

          {/* Draft Reports Approval Queue */}
          <Card>
            <CardHeader>
              <CardTitle className="text-base">
                AI Draft Reports &amp; Human Approval
              </CardTitle>
              <CardDescription>
                Drafts created by the AI assistant require explicit review
                before approval.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              {draftReports.length === 0 ? (
                <p className="text-sm text-muted-foreground">
                  No AI draft reports saved yet.
                </p>
              ) : (
                draftReports.map((r) => (
                  <div
                    key={r.id}
                    className="rounded-lg border border-border/80 p-3 text-sm"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <span className="font-semibold">{r.reportTitle}</span>
                        <span className="ml-2 text-xs text-muted-foreground">
                          {formatDateTime(r.createdAt)}
                        </span>
                      </div>
                      <Badge
                        variant="outline"
                        className={
                          r.approvalStatus === "approved"
                            ? "border-emerald-200 bg-emerald-50 text-emerald-700"
                            : r.approvalStatus === "rejected"
                              ? "border-rose-200 bg-rose-50 text-rose-700"
                              : "border-amber-200 bg-amber-50 text-amber-800"
                        }
                      >
                        {r.approvalStatus}
                      </Badge>
                    </div>
                    <p className="mt-2 whitespace-pre-wrap text-xs text-muted-foreground">
                      {r.content}
                    </p>
                    {canApproveReports && r.approvalStatus === "draft" && (
                      <div className="mt-3 flex gap-2">
                        <Button
                          size="sm"
                          variant="outline"
                          disabled={pending}
                          onClick={() => handleReviewDraft(r.id, "approved")}
                        >
                          <CheckCircle2 className="mr-1.5 size-3.5 text-emerald-600" />
                          Approve draft
                        </Button>
                        <Button
                          size="sm"
                          variant="ghost"
                          disabled={pending}
                          onClick={() => handleReviewDraft(r.id, "rejected")}
                        >
                          <XCircle className="mr-1.5 size-3.5 text-rose-600" />
                          Reject
                        </Button>
                      </div>
                    )}
                  </div>
                ))
              )}
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
