import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { CellDetailView } from "@/components/cells/cell-detail-view";
import { hasPermission } from "@/lib/auth/permissions";
import { requirePermission } from "@/lib/auth/session";
import { getCellDetail } from "@/lib/cells-data";

export const metadata: Metadata = {
  title: "Cell Ministry",
};

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export default async function CellDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const user = await requirePermission("cells.view");
  const { id } = await params;

  if (!UUID_PATTERN.test(id)) notFound();

  const detail = await getCellDetail(id);
  if (!detail) notFound();

  return (
    <CellDetailView
      cell={detail.cell}
      members={detail.members}
      attendance={detail.attendance}
      memberAttendance={detail.memberAttendance}
      canManage={hasPermission(user, "cells.register_members")}
      canManageCell={
        hasPermission(user, "cells.manage") ||
        hasPermission(user, "cells.manage_all")
      }
      canVerifyMembers={hasPermission(user, "cells.manage_all")}
      canEditProgress={hasPermission(user, "cells.manage_progress")}
      canRecordAttendance={hasPermission(user, "cells.record_attendance")}
      isOversight={hasPermission(user, "cells.view_all")}
    />
  );
}
