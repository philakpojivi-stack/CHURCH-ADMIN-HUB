"use server";

import { revalidatePath } from "next/cache";

import { zodToFieldErrors, type ActionResult } from "@/lib/action-result";
import { hasPermission } from "@/lib/auth/permissions";
import { getActionUser } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import {
  programmeAssignmentSchema,
  programmeSchema,
  taskCommentSchema,
  taskSchema,
  taskStatusSchema,
} from "@/lib/validation/operations";

function clean(value: string | undefined | null): string | null {
  const trimmed = (value ?? "").trim();
  return trimmed === "" ? null : trimmed;
}

function toIsoTimestamp(value: string | undefined | null): string | null {
  const v = clean(value);
  if (!v) return null;
  if (v.length === 10) return `${v}T09:00:00+01:00`;
  if (v.length === 16) return `${v}:00+01:00`;
  return v;
}

// ---------------------------------------------------------------------------
// Programmes
// ---------------------------------------------------------------------------

export async function saveProgrammeAction(
  input: unknown,
): Promise<ActionResult<{ id: string }>> {
  const auth = await getActionUser("programmes.manage");
  if (!auth.user) return { ok: false, message: auth.error };

  const parsed = programmeSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      message: "Please check the highlighted fields.",
      fieldErrors: zodToFieldErrors(parsed.error),
    };
  }

  const data = parsed.data;
  const supabase = await createClient();
  const payload = {
    programme_name: data.programmeName,
    description: clean(data.description),
    programme_type: data.programmeType,
    start_date: toIsoTimestamp(data.startDate)!,
    end_date: toIsoTimestamp(data.endDate),
    venue: clean(data.venue),
    programme_status: data.programmeStatus,
    coordinating_office: clean(data.coordinatingOffice),
    coordinator_id: clean(data.coordinatorId),
    notes: clean(data.notes),
  };

  if (data.id) {
    const { error } = await supabase
      .from("programmes")
      .update(payload)
      .eq("id", data.id);
    if (error) {
      return { ok: false, message: error.message || "Could not update programme." };
    }
    revalidatePath("/programmes");
    revalidatePath("/dashboard");
    return { ok: true, message: "Programme updated.", data: { id: data.id } };
  }

  const { data: created, error } = await supabase
    .from("programmes")
    .insert(payload)
    .select("id")
    .single();

  if (error || !created) {
    return { ok: false, message: error?.message || "Could not create programme." };
  }

  revalidatePath("/programmes");
  revalidatePath("/dashboard");
  return { ok: true, message: "Programme created.", data: { id: created.id } };
}

export async function saveProgrammeAssignmentAction(
  input: unknown,
): Promise<ActionResult<{ id: string }>> {
  const auth = await getActionUser("programmes.manage");
  if (!auth.user) return { ok: false, message: auth.error };

  const parsed = programmeAssignmentSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      message: "Please check the highlighted fields.",
      fieldErrors: zodToFieldErrors(parsed.error),
    };
  }

  const data = parsed.data;
  const supabase = await createClient();

  if (data.id) {
    const { error } = await supabase
      .from("programme_assignments")
      .update({
        responsibility: data.responsibility,
        status: data.status,
      })
      .eq("id", data.id);
    if (error) {
      return { ok: false, message: error.message || "Could not update assignment." };
    }
    revalidatePath("/programmes");
    return { ok: true, message: "Assignment updated.", data: { id: data.id } };
  }

  const { data: created, error } = await supabase
    .from("programme_assignments")
    .insert({
      programme_id: data.programmeId,
      assigned_user_id: data.assignedUserId,
      responsibility: data.responsibility,
      status: data.status,
    })
    .select("id")
    .single();

  if (error || !created) {
    return { ok: false, message: error?.message || "Could not create assignment." };
  }

  revalidatePath("/programmes");
  return { ok: true, message: "Coordinator assigned.", data: { id: created.id } };
}

// ---------------------------------------------------------------------------
// Tasks
// ---------------------------------------------------------------------------

export async function saveTaskAction(
  input: unknown,
): Promise<ActionResult<{ id: string }>> {
  const auth = await getActionUser("tasks.view");
  if (!auth.user) return { ok: false, message: auth.error };

  const canCreateOrManage =
    hasPermission(auth.user, "tasks.manage") ||
    hasPermission(auth.user, "tasks.create");
  if (!canCreateOrManage) {
    return { ok: false, message: "You do not have permission to create or edit tasks." };
  }

  const parsed = taskSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      message: "Please check the highlighted fields.",
      fieldErrors: zodToFieldErrors(parsed.error),
    };
  }

  const data = parsed.data;
  const supabase = await createClient();
  const payload = {
    title: data.title,
    description: clean(data.description),
    module: data.module,
    assigned_to: clean(data.assignedTo),
    priority: data.priority,
    due_date: clean(data.dueDate),
    status: data.status,
    completed_at: data.status === "completed" ? new Date().toISOString() : null,
  };

  if (data.id) {
    const { error } = await supabase
      .from("tasks")
      .update(payload)
      .eq("id", data.id);
    if (error) {
      return { ok: false, message: error.message || "Could not update task." };
    }
    revalidatePath("/tasks");
    revalidatePath("/notifications");
    revalidatePath("/dashboard");
    return { ok: true, message: "Task updated.", data: { id: data.id } };
  }

  const { data: created, error } = await supabase
    .from("tasks")
    .insert(payload)
    .select("id")
    .single();

  if (error || !created) {
    return { ok: false, message: error?.message || "Could not create task." };
  }

  revalidatePath("/tasks");
  revalidatePath("/notifications");
  revalidatePath("/dashboard");
  return { ok: true, message: "Task created.", data: { id: created.id } };
}

export async function updateTaskStatusAction(
  input: unknown,
): Promise<ActionResult> {
  const auth = await getActionUser("tasks.view");
  if (!auth.user) return { ok: false, message: auth.error };

  const canUpdate =
    hasPermission(auth.user, "tasks.manage") ||
    hasPermission(auth.user, "tasks.update_status");
  if (!canUpdate) {
    return { ok: false, message: "You do not have permission to update task status." };
  }

  const parsed = taskStatusSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, message: "Invalid task status." };
  }

  const supabase = await createClient();
  const { error } = await supabase
    .from("tasks")
    .update({
      status: parsed.data.status,
      completed_at:
        parsed.data.status === "completed" ? new Date().toISOString() : null,
    })
    .eq("id", parsed.data.id);

  if (error) {
    return { ok: false, message: error.message || "Could not update task status." };
  }

  revalidatePath("/tasks");
  revalidatePath("/dashboard");
  return { ok: true, message: "Task status updated." };
}

export async function addTaskCommentAction(
  input: unknown,
): Promise<ActionResult> {
  const auth = await getActionUser("tasks.view");
  if (!auth.user) return { ok: false, message: auth.error };

  const canComment =
    hasPermission(auth.user, "tasks.manage") ||
    hasPermission(auth.user, "tasks.create") ||
    hasPermission(auth.user, "tasks.update_status");
  if (!canComment) {
    return { ok: false, message: "You do not have permission to comment on tasks." };
  }

  const parsed = taskCommentSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, message: "Enter a comment." };
  }

  const supabase = await createClient();
  const { error } = await supabase.from("task_comments").insert({
    task_id: parsed.data.taskId,
    comment: parsed.data.comment,
  });

  if (error) {
    return { ok: false, message: error.message || "Could not post comment." };
  }

  revalidatePath("/tasks");
  return { ok: true, message: "Comment added." };
}

// ---------------------------------------------------------------------------
// Notifications
// ---------------------------------------------------------------------------

export async function markNotificationReadAction(
  id: string,
): Promise<ActionResult> {
  const auth = await getActionUser("notifications.view");
  if (!auth.user) return { ok: false, message: auth.error };

  const supabase = await createClient();
  const { error } = await supabase
    .from("notifications")
    .update({ read_at: new Date().toISOString() })
    .eq("id", id);

  if (error) {
    return { ok: false, message: error.message || "Could not mark read." };
  }

  revalidatePath("/notifications");
  return { ok: true };
}

export async function markAllNotificationsReadAction(): Promise<ActionResult> {
  const auth = await getActionUser("notifications.view");
  if (!auth.user) return { ok: false, message: auth.error };

  const supabase = await createClient();
  const { error } = await supabase
    .from("notifications")
    .update({ read_at: new Date().toISOString() })
    .is("read_at", null);

  if (error) {
    return { ok: false, message: error.message || "Could not mark all read." };
  }

  revalidatePath("/notifications");
  return { ok: true, message: "All notifications marked as read." };
}

// ---------------------------------------------------------------------------
// Documents (private Supabase Storage + metadata)
// ---------------------------------------------------------------------------

export async function uploadDocumentAction(
  formData: FormData,
): Promise<ActionResult<{ id: string }>> {
  const auth = await getActionUser("documents.upload");
  if (!auth.user) return { ok: false, message: auth.error };

  const file = formData.get("file") as File | null;
  const documentTitle = String(formData.get("documentTitle") ?? "").trim();
  const documentCategory = String(formData.get("documentCategory") ?? "other");
  const accessClassification = String(
    formData.get("accessClassification") ?? "general_admin",
  );
  const existingDocumentId = String(formData.get("documentId") ?? "").trim();
  const notes = String(formData.get("notes") ?? "").trim();

  if (!file || file.size === 0) {
    return { ok: false, message: "Select a file to upload." };
  }
  if (file.size > 15 * 1024 * 1024) {
    return { ok: false, message: "File size must be 15 MB or smaller." };
  }
  if (!existingDocumentId && documentTitle.length < 2) {
    return { ok: false, message: "Enter a document title." };
  }

  const supabase = await createClient();
  const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, "_");
  const storagePath = `${auth.user.id}/${Date.now()}-${safeName}`;

  const buffer = Buffer.from(await file.arrayBuffer());
  const { error: uploadError } = await supabase.storage
    .from("admin-documents")
    .upload(storagePath, buffer, {
      contentType: file.type || "application/octet-stream",
      upsert: false,
    });

  if (uploadError) {
    return {
      ok: false,
      message: uploadError.message || "Could not upload file to private storage.",
    };
  }

  if (existingDocumentId) {
    const { data: docRow } = await supabase
      .from("documents")
      .select("current_version")
      .eq("id", existingDocumentId)
      .single();

    const nextVersion = (docRow?.current_version ?? 1) + 1;
    await supabase.from("document_versions").insert({
      document_id: existingDocumentId,
      version_number: nextVersion,
      storage_path: storagePath,
      file_type: file.type || "application/octet-stream",
      file_size: file.size,
      notes: clean(notes),
    });

    const { error: updateErr } = await supabase
      .from("documents")
      .update({
        storage_path: storagePath,
        file_type: file.type || "application/octet-stream",
        file_size: file.size,
        current_version: nextVersion,
      })
      .eq("id", existingDocumentId);

    if (updateErr) {
      return { ok: false, message: updateErr.message || "Could not update version." };
    }

    revalidatePath("/documents");
    return {
      ok: true,
      message: `Uploaded version ${nextVersion}.`,
      data: { id: existingDocumentId },
    };
  }

  const { data: created, error: insertErr } = await supabase
    .from("documents")
    .insert({
      document_title: documentTitle,
      document_category: documentCategory,
      storage_path: storagePath,
      file_type: file.type || "application/octet-stream",
      file_size: file.size,
      access_classification: accessClassification,
      current_version: 1,
    })
    .select("id")
    .single();

  if (insertErr || !created) {
    return { ok: false, message: insertErr?.message || "Could not save document metadata." };
  }

  await supabase.from("document_versions").insert({
    document_id: created.id,
    version_number: 1,
    storage_path: storagePath,
    file_type: file.type || "application/octet-stream",
    file_size: file.size,
    notes: clean(notes) ?? "Initial upload",
  });

  revalidatePath("/documents");
  return { ok: true, message: "Document uploaded.", data: { id: created.id } };
}

export async function getDocumentSignedUrlAction(
  storagePath: string,
): Promise<ActionResult<{ url: string }>> {
  const auth = await getActionUser("documents.download");
  if (!auth.user) return { ok: false, message: auth.error };

  const supabase = await createClient();
  const { data, error } = await supabase.storage
    .from("admin-documents")
    .createSignedUrl(storagePath, 120);

  if (error || !data?.signedUrl) {
    return { ok: false, message: error?.message || "Could not generate download link." };
  }

  return { ok: true, data: { url: data.signedUrl } };
}

export async function toggleDocumentArchiveAction(
  id: string,
  isArchived: boolean,
): Promise<ActionResult> {
  const auth = await getActionUser("documents.manage");
  if (!auth.user) return { ok: false, message: auth.error };

  const supabase = await createClient();
  const { error } = await supabase
    .from("documents")
    .update({ is_archived: isArchived })
    .eq("id", id);

  if (error) {
    return { ok: false, message: error.message || "Could not update document." };
  }

  revalidatePath("/documents");
  return {
    ok: true,
    message: isArchived ? "Document archived." : "Document restored.",
  };
}

// ---------------------------------------------------------------------------
// Saved Reports
// ---------------------------------------------------------------------------

export async function saveReportSnapshotAction(input: {
  reportTitle: string;
  reportModule: string;
  dateFrom: string;
  dateTo: string;
  summary: Record<string, unknown>;
}): Promise<ActionResult<{ id: string }>> {
  const auth = await getActionUser("reports.generate");
  if (!auth.user) return { ok: false, message: auth.error };

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("saved_reports")
    .insert({
      report_title: input.reportTitle,
      report_module: input.reportModule,
      date_from: clean(input.dateFrom),
      date_to: clean(input.dateTo),
      summary: input.summary,
    })
    .select("id")
    .single();

  if (error || !data) {
    return { ok: false, message: error?.message || "Could not save report." };
  }

  revalidatePath("/reports");
  return { ok: true, message: "Report snapshot saved.", data: { id: data.id } };
}
