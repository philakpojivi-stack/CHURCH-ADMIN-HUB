import type { Metadata } from "next";

import { ModulePlaceholder } from "@/components/layout/module-placeholder";
import { requirePermission } from "@/lib/auth/session";

export const metadata: Metadata = { title: "Attendance" };

export default async function AttendancePage() {
  await requirePermission("attendance.view");

  return (
    <ModulePlaceholder
      title="Church Service Attendance"
      description="Sunday, Wednesday and approved special-service attendance — captured against sessions with explicit register completion."
      stage="Church Service Attendance"
      permission="attendance.view"
      plannedFeatures={[
        "Sunday, Wednesday and special service sessions",
        "Attendance register with manual, batch and approved import capture",
        "Unique attendance per person and session",
        "Complete-register verification before absence reporting",
        "Attendance trends and exports by service type and period",
      ]}
    />
  );
}
