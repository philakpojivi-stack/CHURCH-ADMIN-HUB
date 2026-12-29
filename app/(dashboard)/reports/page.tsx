import type { Metadata } from "next";

import { ModulePlaceholder } from "@/components/layout/module-placeholder";
import { requirePermission } from "@/lib/auth/session";

export const metadata: Metadata = { title: "Reports" };

export default async function ReportsPage() {
  await requirePermission("reports.view");

  return (
    <ModulePlaceholder
      title="Reports & Analytics"
      description="Standard reports generated from verified records, with reporting periods, filters, sources and PDF/Excel exports."
      stage="Reporting"
      permission="reports.view"
      plannedFeatures={[
        "Report catalogue across all administration modules",
        "Date-range, module and service-type filters",
        "Reconciliation with underlying records",
        "PDF and Excel exports",
        "Saved reports with reporting period metadata",
      ]}
    />
  );
}
