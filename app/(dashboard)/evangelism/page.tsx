import type { Metadata } from "next";

import { ModulePlaceholder } from "@/components/layout/module-placeholder";
import { requirePermission } from "@/lib/auth/session";

export const metadata: Metadata = { title: "Evangelism" };

export default async function EvangelismPage() {
  await requirePermission("evangelism.view");

  return (
    <ModulePlaceholder
      title="Evangelism & Follow-up"
      description="Evangelism activities, contacts, follow-up assignments and recorded outcomes linked to the central people register."
      stage="Ministry Administration"
      permission="evangelism.view"
      plannedFeatures={[
        "Evangelism activities with location, date and objectives",
        "Contact registration linked to person records",
        "Follow-up assignments, due dates and outcomes",
        "Overdue follow-up queue",
        "Activity and follow-up reports",
      ]}
    />
  );
}
