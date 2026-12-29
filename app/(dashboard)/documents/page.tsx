import type { Metadata } from "next";

import { ModulePlaceholder } from "@/components/layout/module-placeholder";
import { requirePermission } from "@/lib/auth/session";

export const metadata: Metadata = { title: "Documents" };

export default async function DocumentsPage() {
  await requirePermission("documents.view");

  return (
    <ModulePlaceholder
      title="Documents"
      description="Private document repository with categories, search, version history and permission-controlled downloads."
      stage="Operations"
      permission="documents.view"
      plannedFeatures={[
        "Private storage — never public file URLs",
        "Categories, title search and filters",
        "New version uploads and document history",
        "Short-lived signed download links",
        "Access classification by permission",
      ]}
    />
  );
}
