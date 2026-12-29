import type { Metadata } from "next";

import { ModulePlaceholder } from "@/components/layout/module-placeholder";
import { requirePermission } from "@/lib/auth/session";

export const metadata: Metadata = { title: "People" };

export default async function PeoplePage() {
  await requirePermission("people.view");

  return (
    <ModulePlaceholder
      title="People & Membership"
      description="The central people register for Christ Embassy Oreyo — one identity record per person, linked to every module."
      stage="Core Administration"
      permission="people.view"
      plannedFeatures={[
        "Central people register with search by name or phone",
        "Duplicate detection before saving a person",
        "Categories, membership records and status history",
        "Person profile with linked attendance, evangelism and ministry history",
        "Confirmation authority and auditable membership changes",
      ]}
    />
  );
}
