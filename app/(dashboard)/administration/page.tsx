import type { Metadata } from "next";

import { ModulePlaceholder } from "@/components/layout/module-placeholder";
import { requirePermission } from "@/lib/auth/session";

export const metadata: Metadata = { title: "Administration" };

export default async function AdministrationPage() {
  await requirePermission("administration.view");

  return (
    <ModulePlaceholder
      title="General Administration"
      description="Administrative records, meetings, minutes, correspondence, documents and action points for the General Administration Office."
      stage="Core Administration"
      permission="administration.view"
      plannedFeatures={[
        "Administrative records with reference numbers",
        "Meetings, minutes and action points",
        "Correspondence tracking and response deadlines",
        "Linked official documents",
        "Search, filters and administrative summaries",
      ]}
    />
  );
}
