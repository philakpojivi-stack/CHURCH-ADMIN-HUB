import type { Metadata } from "next";

import { ModulePlaceholder } from "@/components/layout/module-placeholder";
import { requirePermission } from "@/lib/auth/session";

export const metadata: Metadata = { title: "Baptism" };

export default async function BaptismPage() {
  await requirePermission("baptism.view");

  return (
    <ModulePlaceholder
      title="Baptism Administration"
      description="Baptism candidates, sessions, registrations and authorised completion records — administrative tracking only, never pastoral decisions."
      stage="Ministry Administration"
      permission="baptism.view"
      plannedFeatures={[
        "Candidate registration and administrative tracking",
        "Baptism session scheduling",
        "Registrations and authorised confirmations",
        "Completion records gated by permission",
        "Baptism registers and reports matching recorded data",
      ]}
    />
  );
}
