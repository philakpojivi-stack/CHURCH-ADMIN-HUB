"use client";

import { useRouter } from "next/navigation";
import { useMemo, useState, useTransition } from "react";
import {
  Archive,
  Download,
  FileText,
  History,
  Lock,
  Plus,
  Search,
  Upload,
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
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { formatDateShort } from "@/lib/format";
import {
  DOCUMENT_CATEGORY_LABELS,
  DOCUMENT_CLASSIFICATION_LABELS,
  formatFileSize,
} from "@/lib/operations";
import type {
  DocumentCategory,
  DocumentClassification,
  DocumentRow,
  DocumentVersionRow,
} from "@/lib/operations-types";
import {
  getDocumentSignedUrlAction,
  toggleDocumentArchiveAction,
  uploadDocumentAction,
} from "@/server/actions/operations";

type Props = {
  documents: DocumentRow[];
  versions: DocumentVersionRow[];
  canUpload: boolean;
  canDownload: boolean;
  canManage: boolean;
};

export function DocumentsWorkspace({
  documents,
  versions,
  canUpload,
  canDownload,
  canManage,
}: Props) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [search, setSearch] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("all");
  const [showArchived, setShowArchived] = useState(false);

  const [uploadOpen, setUploadOpen] = useState(false);
  const [versionTarget, setVersionTarget] = useState<DocumentRow | null>(null);
  const [historyDoc, setHistoryDoc] = useState<DocumentRow | null>(null);

  const needle = search.trim().toLowerCase();

  const filtered = useMemo(
    () =>
      documents.filter((d) => {
        if (!showArchived && d.isArchived) return false;
        if (categoryFilter !== "all" && d.documentCategory !== categoryFilter) {
          return false;
        }
        if (!needle) return true;
        return d.documentTitle.toLowerCase().includes(needle);
      }),
    [documents, showArchived, categoryFilter, needle],
  );

  function handleDownload(storagePath: string) {
    startTransition(async () => {
      const res = await getDocumentSignedUrlAction(storagePath);
      if (!res.ok || !res.data?.url) {
        toast.error(res.ok ? "No download link." : res.message);
        return;
      }
      window.open(res.data.url, "_blank", "noopener,noreferrer");
    });
  }

  function handleArchiveToggle(doc: DocumentRow) {
    startTransition(async () => {
      const res = await toggleDocumentArchiveAction(doc.id, !doc.isArchived);
      if (!res.ok) {
        toast.error(res.message);
        return;
      }
      toast.success(res.message ?? "Updated.");
      router.refresh();
    });
  }

  return (
    <div className="space-y-6">
      <Alert>
        <Lock className="size-4" />
        <AlertTitle>Private document storage</AlertTitle>
        <AlertDescription>
          Files are stored in a private Supabase Storage bucket (never public
          URLs). Downloads use short-lived signed links gated by{" "}
          <code>documents.download</code>.
        </AlertDescription>
      </Alert>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3">
          <div className="relative min-w-[240px]">
            <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search documents by title..."
              className="pl-9"
            />
          </div>
          <Select value={categoryFilter} onValueChange={setCategoryFilter}>
            <SelectTrigger className="w-48">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All categories</SelectItem>
              {Object.entries(DOCUMENT_CATEGORY_LABELS).map(([k, l]) => (
                <SelectItem key={k} value={k}>
                  {l}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <label className="flex items-center gap-2 text-sm text-muted-foreground">
            <input
              type="checkbox"
              checked={showArchived}
              onChange={(e) => setShowArchived(e.target.checked)}
              className="size-4 rounded border-input"
            />
            Show archived
          </label>
        </div>

        {canUpload && (
          <Button
            size="sm"
            onClick={() => {
              setVersionTarget(null);
              setUploadOpen(true);
            }}
          >
            <Plus className="mr-1.5 size-4" />
            Upload document
          </Button>
        )}
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Document Repository</CardTitle>
          <CardDescription>
            Categorised church records with version history.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {filtered.length === 0 ? (
            <p className="py-6 text-center text-sm text-muted-foreground">
              No matching documents found.
            </p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Title</TableHead>
                  <TableHead>Category</TableHead>
                  <TableHead>Classification</TableHead>
                  <TableHead>Version / Size</TableHead>
                  <TableHead>Uploaded</TableHead>
                  <TableHead className="text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filtered.map((d) => (
                  <TableRow key={d.id}>
                    <TableCell className="font-medium">
                      <div className="flex items-center gap-2">
                        <FileText className="size-4 text-brand-purple" />
                        <span>{d.documentTitle}</span>
                        {d.isArchived && (
                          <Badge variant="secondary">Archived</Badge>
                        )}
                      </div>
                    </TableCell>
                    <TableCell>
                      {DOCUMENT_CATEGORY_LABELS[d.documentCategory]}
                    </TableCell>
                    <TableCell>
                      <Badge variant="outline">
                        {DOCUMENT_CLASSIFICATION_LABELS[d.accessClassification]}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-xs text-muted-foreground">
                      v{d.currentVersion} · {formatFileSize(d.fileSize)}
                    </TableCell>
                    <TableCell className="text-xs text-muted-foreground">
                      {formatDateShort(d.createdAt)}
                      {d.uploadedByName ? ` · ${d.uploadedByName}` : ""}
                    </TableCell>
                    <TableCell className="text-right">
                      <div className="flex justify-end gap-1">
                        {canDownload && (
                          <Button
                            variant="outline"
                            size="sm"
                            disabled={pending}
                            onClick={() => handleDownload(d.storagePath)}
                          >
                            <Download className="mr-1 size-3.5" />
                            Download
                          </Button>
                        )}
                        {canUpload && (
                          <Button
                            variant="ghost"
                            size="icon"
                            title="Upload new version"
                            onClick={() => {
                              setVersionTarget(d);
                              setUploadOpen(true);
                            }}
                          >
                            <Upload className="size-4" />
                          </Button>
                        )}
                        <Button
                          variant="ghost"
                          size="icon"
                          title="Version history"
                          onClick={() => setHistoryDoc(d)}
                        >
                          <History className="size-4" />
                        </Button>
                        {canManage && (
                          <Button
                            variant="ghost"
                            size="icon"
                            title={d.isArchived ? "Restore" : "Archive"}
                            disabled={pending}
                            onClick={() => handleArchiveToggle(d)}
                          >
                            <Archive className="size-4" />
                          </Button>
                        )}
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>

      <UploadDialog
        key={versionTarget?.id ?? (uploadOpen ? "new-doc" : "closed-doc")}
        open={uploadOpen}
        onOpenChange={setUploadOpen}
        versionTarget={versionTarget}
        onSaved={() => router.refresh()}
      />

      <Dialog
        open={Boolean(historyDoc)}
        onOpenChange={(v) => {
          if (!v) setHistoryDoc(null);
        }}
      >
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>
              Version history: {historyDoc?.documentTitle}
            </DialogTitle>
          </DialogHeader>
          <div className="space-y-2">
            {versions
              .filter((v) => v.documentId === historyDoc?.id)
              .map((v) => (
                <div
                  key={v.id}
                  className="flex items-center justify-between rounded-lg border border-border/70 p-2.5 text-sm"
                >
                  <div>
                    <div className="font-medium">
                      Version {v.versionNumber} · {formatFileSize(v.fileSize)}
                    </div>
                    <div className="text-xs text-muted-foreground">
                      {formatDateShort(v.createdAt)}
                      {v.notes ? ` · ${v.notes}` : ""}
                    </div>
                  </div>
                  {canDownload && (
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => handleDownload(v.storagePath)}
                    >
                      Download
                    </Button>
                  )}
                </div>
              ))}
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function UploadDialog({
  open,
  onOpenChange,
  versionTarget,
  onSaved,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  versionTarget: DocumentRow | null;
  onSaved: () => void;
}) {
  const [pending, startTransition] = useTransition();
  const [title, setTitle] = useState(versionTarget?.documentTitle ?? "");
  const [category, setCategory] = useState<DocumentCategory>(
    versionTarget?.documentCategory ?? "other",
  );
  const [classification, setClassification] = useState<DocumentClassification>(
    versionTarget?.accessClassification ?? "general_admin",
  );
  const [notes, setNotes] = useState("");
  const [file, setFile] = useState<File | null>(null);

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!file) {
      toast.error("Select a file.");
      return;
    }
    const fd = new FormData();
    fd.set("file", file);
    fd.set("documentTitle", title);
    fd.set("documentCategory", category);
    fd.set("accessClassification", classification);
    fd.set("notes", notes);
    if (versionTarget) fd.set("documentId", versionTarget.id);

    startTransition(async () => {
      const res = await uploadDocumentAction(fd);
      if (!res.ok) {
        toast.error(res.message);
        return;
      }
      toast.success(res.message ?? "Document uploaded.");
      onOpenChange(false);
      onSaved();
    });
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>
            {versionTarget
              ? `Upload new version (${versionTarget.documentTitle})`
              : "Upload document"}
          </DialogTitle>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="space-y-4">
          {!versionTarget && (
            <>
              <div className="space-y-1.5">
                <Label htmlFor="doc-title">Document title</Label>
                <Input
                  id="doc-title"
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <Label>Category</Label>
                  <Select
                    value={category}
                    onValueChange={(v) => setCategory(v as DocumentCategory)}
                  >
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {Object.entries(DOCUMENT_CATEGORY_LABELS).map(
                        ([k, l]) => (
                          <SelectItem key={k} value={k}>
                            {l}
                          </SelectItem>
                        ),
                      )}
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-1.5">
                  <Label>Classification</Label>
                  <Select
                    value={classification}
                    onValueChange={(v) =>
                      setClassification(v as DocumentClassification)
                    }
                  >
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {Object.entries(DOCUMENT_CLASSIFICATION_LABELS).map(
                        ([k, l]) => (
                          <SelectItem key={k} value={k}>
                            {l}
                          </SelectItem>
                        ),
                      )}
                    </SelectContent>
                  </Select>
                </div>
              </div>
            </>
          )}
          <div className="space-y-1.5">
            <Label htmlFor="doc-file">File (max 15 MB)</Label>
            <Input
              id="doc-file"
              type="file"
              required
              onChange={(e) => setFile(e.target.files?.[0] ?? null)}
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="doc-notes">Version notes (optional)</Label>
            <Input
              id="doc-notes"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="e.g. Updated after committee review"
            />
          </div>
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
            >
              Cancel
            </Button>
            <Button type="submit" disabled={pending}>
              {pending ? "Uploading..." : "Upload"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
