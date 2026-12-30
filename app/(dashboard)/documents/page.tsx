import type { Metadata } from "next";

import { PageHeader } from "@/components/layout/page-header";
import { DocumentsWorkspace } from "@/components/operations/documents-workspace";
import { hasPermission } from "@/lib/auth/permissions";
import { requirePermission } from "@/lib/auth/session";
import type {
  DocumentCategory,
  DocumentClassification,
  DocumentRow,
  DocumentVersionRow,
} from "@/lib/operations-types";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Documents" };

type NameJoin = { full_name: string } | { full_name: string }[] | null;

function single<T>(val: T | T[] | null | undefined): T | null {
  if (!val) return null;
  return Array.isArray(val) ? (val[0] ?? null) : val;
}

export default async function DocumentsPage() {
  const user = await requirePermission("documents.view");
  const supabase = await createClient();

  const [docsRes, versionsRes] = await Promise.all([
    supabase
      .from("documents")
      .select(
        "id, document_title, document_category, storage_path, file_type, file_size, access_classification, is_archived, current_version, created_at, uploader:users!documents_uploaded_by_fkey(full_name)",
      )
      .order("created_at", { ascending: false })
      .limit(300),
    supabase
      .from("document_versions")
      .select(
        "id, document_id, version_number, storage_path, file_type, file_size, notes, created_at, uploader:users!document_versions_uploaded_by_fkey(full_name)",
      )
      .order("version_number", { ascending: false })
      .limit(500),
  ]);

  const documents: DocumentRow[] = (docsRes.data ?? []).map((r) => ({
    id: r.id,
    documentTitle: r.document_title,
    documentCategory: r.document_category as DocumentCategory,
    storagePath: r.storage_path,
    fileType: r.file_type,
    fileSize: r.file_size,
    uploadedByName: single(r.uploader as NameJoin)?.full_name ?? null,
    accessClassification: r.access_classification as DocumentClassification,
    isArchived: r.is_archived,
    currentVersion: r.current_version,
    createdAt: r.created_at,
  }));

  const versions: DocumentVersionRow[] = (versionsRes.data ?? []).map((r) => ({
    id: r.id,
    documentId: r.document_id,
    versionNumber: r.version_number,
    storagePath: r.storage_path,
    fileType: r.file_type,
    fileSize: r.file_size,
    uploadedByName: single(r.uploader as NameJoin)?.full_name ?? null,
    notes: r.notes,
    createdAt: r.created_at,
  }));

  return (
    <div className="space-y-6">
      <PageHeader
        title="Documents"
        description="Private document repository with categories, version history and permission-controlled downloads."
      />
      <DocumentsWorkspace
        documents={documents}
        versions={versions}
        canUpload={hasPermission(user, "documents.upload")}
        canDownload={hasPermission(user, "documents.download")}
        canManage={hasPermission(user, "documents.manage")}
      />
    </div>
  );
}
