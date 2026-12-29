import type { Metadata } from "next";

import { ModulePlaceholder } from "@/components/layout/module-placeholder";
import { requirePermission } from "@/lib/auth/session";

export const metadata: Metadata = { title: "AI Assistant" };

export default async function AiAssistantPage() {
  await requirePermission("ai.use");

  return (
    <ModulePlaceholder
      title="AI Administrative Assistant"
      description="A permission-aware assistant that answers questions from approved reporting functions, cites its data sources and separates verified facts from recommendations."
      stage="AI Intelligence"
      permission="ai.use"
      plannedFeatures={[
        "Natural language queries over authorised data only",
        "Predefined, tested reporting functions — no unrestricted SQL",
        "Answers with reporting period and supporting record sources",
        "Report drafts requiring authorised human approval",
        "Recommendations clearly separated from verified facts",
        "Confirmation workflow for any proposed data change",
      ]}
    />
  );
}
