"use server";

import { revalidatePath } from "next/cache";

import type { ActionResult } from "@/lib/action-result";
import { runPermissionAwareAiQuery } from "@/lib/ai/orchestrator";
import { getActionUser } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";

export async function askAiAssistantAction(input: {
  conversationId?: string;
  prompt: string;
}): Promise<ActionResult<{ conversationId: string }>> {
  const auth = await getActionUser("ai.use");
  if (!auth.user) return { ok: false, message: auth.error };

  const prompt = input.prompt.trim();
  if (prompt.length < 2) {
    return { ok: false, message: "Enter a question or request." };
  }

  const supabase = await createClient();
  let conversationId = input.conversationId;

  if (!conversationId) {
    const title = prompt.length > 60 ? `${prompt.slice(0, 57)}...` : prompt;
    const { data: conv, error: convErr } = await supabase
      .from("ai_conversations")
      .insert({ conversation_title: title })
      .select("id")
      .single();

    if (convErr || !conv) {
      return {
        ok: false,
        message: convErr?.message || "Could not start AI conversation.",
      };
    }
    conversationId = conv.id;
  }

  const { error: userMsgErr } = await supabase.from("ai_messages").insert({
    conversation_id: conversationId,
    role: "user",
    content: prompt,
  });
  if (userMsgErr) {
    return { ok: false, message: userMsgErr.message || "Could not save message." };
  }

  const todayIso = new Date().toISOString().slice(0, 10);
  const answer = await runPermissionAwareAiQuery({
    prompt,
    user: auth.user,
    supabase,
    todayIso,
  });

  const { error: aiMsgErr } = await supabase.from("ai_messages").insert({
    conversation_id: conversationId,
    role: "assistant",
    content: answer.content,
    sources: answer.sources,
    recommendations: answer.recommendations,
    limitations: answer.limitations,
  });
  if (aiMsgErr) {
    return { ok: false, message: aiMsgErr.message || "Could not save AI response." };
  }

  revalidatePath("/ai-assistant");
  return { ok: true, data: { conversationId: conversationId! } };
}

export async function createAiDraftReportAction(input: {
  conversationId?: string;
  reportTitle: string;
  reportModule: string;
  content: string;
}): Promise<ActionResult<{ id: string }>> {
  const auth = await getActionUser("ai.use");
  if (!auth.user) return { ok: false, message: auth.error };

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("ai_generated_reports")
    .insert({
      conversation_id: input.conversationId ?? null,
      report_title: input.reportTitle.trim() || "AI Draft Report",
      report_module: input.reportModule || "general",
      content: input.content,
    })
    .select("id")
    .single();

  if (error || !data) {
    return { ok: false, message: error?.message || "Could not save draft report." };
  }

  revalidatePath("/ai-assistant");
  return {
    ok: true,
    message: "Draft report created. Human approval is required before official use.",
    data: { id: data.id },
  };
}

export async function reviewAiDraftReportAction(input: {
  id: string;
  approvalStatus: "approved" | "rejected";
}): Promise<ActionResult> {
  const auth = await getActionUser("reports.generate");
  if (!auth.user) return { ok: false, message: auth.error };

  const supabase = await createClient();
  const { error } = await supabase
    .from("ai_generated_reports")
    .update({ approval_status: input.approvalStatus })
    .eq("id", input.id);

  if (error) {
    return { ok: false, message: error.message || "Could not update draft approval." };
  }

  revalidatePath("/ai-assistant");
  return {
    ok: true,
    message:
      input.approvalStatus === "approved"
        ? "Report draft approved."
        : "Report draft rejected.",
  };
}

export async function submitAiFeedbackAction(input: {
  messageId: string;
  feedback: "helpful" | "not_helpful";
}): Promise<ActionResult> {
  const auth = await getActionUser("ai.use");
  if (!auth.user) return { ok: false, message: auth.error };

  const supabase = await createClient();
  const { error } = await supabase
    .from("ai_messages")
    .update({ feedback: input.feedback })
    .eq("id", input.messageId);

  if (error) {
    return { ok: false, message: error.message || "Could not save feedback." };
  }

  revalidatePath("/ai-assistant");
  return { ok: true, message: "Feedback recorded." };
}
