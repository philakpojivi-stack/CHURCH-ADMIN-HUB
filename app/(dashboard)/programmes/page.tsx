import type { Metadata } from "next";

import { ModulePlaceholder } from "@/components/layout/module-placeholder";
import { requirePermission } from "@/lib/auth/session";

export const metadata: Metadata = { title: "Programmes" };

export default async function ProgrammesPage() {
  await requirePermission("programmes.view");

  return (
    <ModulePlaceholder
      title="Programmes & Calendar"
      description="Church programmes, calendar views, coordinators and administrative assignments."
      stage="Operations"
      permission="programmes.view"
      plannedFeatures={[
        "Programme register with dates, venues and coordinators",
        "Monthly, weekly and agenda calendar views",
        "Programme assignments and preparation tracking",
        "Programme documents",
        "Completion tracking",
      ]}
    />
  );
}
