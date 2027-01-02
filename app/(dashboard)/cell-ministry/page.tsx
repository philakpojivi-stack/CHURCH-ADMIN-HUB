import type { Metadata } from "next";

import { CellsView } from "@/components/cells/cells-view";
import { hasPermission } from "@/lib/auth/permissions";
import { requirePermission } from "@/lib/auth/session";
import { getAccessibleCellDetails } from "@/lib/cells-data";

export const metadata: Metadata = {
  title: "Cell Ministry",
};

export default async function CellsPage() {
  const user = await requirePermission("cells.view");
  const details = await getAccessibleCellDetails();

  return (
    <CellsView
      details={details}
      canManage={
        hasPermission(user, "cells.manage") ||
        hasPermission(user, "cells.manage_all")
      }
      isOversight={hasPermission(user, "cells.view_all")}
      canViewPeopleRegister={hasPermission(user, "people.view")}
      canManageUsers={hasPermission(user, "users.manage")}
    />
  );
}
