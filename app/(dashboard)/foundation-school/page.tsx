import type { Metadata } from "next";

import { ModulePlaceholder } from "@/components/layout/module-placeholder";
import { requirePermission } from "@/lib/auth/session";

export const metadata: Metadata = { title: "Foundation School" };

export default async function FoundationSchoolPage() {
  await requirePermission("foundation_school.view");

  return (
    <ModulePlaceholder
      title="Loveworld Foundation School"
      description="Classes, students, lessons, attendance, progress, completion and graduate records — preserving history across cohorts."
      stage="Ministry Administration"
      permission="foundation_school.view"
      plannedFeatures={[
        "Class cohorts and lesson scheduling",
        "Student enrolment linked to central person records",
        "Lesson attendance and assessments",
        "Progress monitoring",
        "Completion and graduate records gated by permission",
      ]}
    />
  );
}
