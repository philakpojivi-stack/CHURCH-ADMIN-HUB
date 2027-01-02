import { Badge } from "@/components/ui/badge";
import {
  CELL_BAPTISM_STATUS_BADGE,
  CELL_BAPTISM_STATUS_LABELS,
  CELL_WORKFLOW_STATUS_BADGE,
  CELL_WORKFLOW_STATUS_LABELS,
} from "@/lib/cells-progress";
import type {
  CellBaptismStatus,
  CellWorkflowStatus,
} from "@/lib/cells-types";

export function WorkflowStatusBadge({
  status,
}: {
  status: CellWorkflowStatus;
}) {
  return (
    <Badge
      variant="outline"
      className={`font-normal ${CELL_WORKFLOW_STATUS_BADGE[status]}`}
    >
      {CELL_WORKFLOW_STATUS_LABELS[status]}
    </Badge>
  );
}

export function BaptismStatusBadge({ status }: { status: CellBaptismStatus }) {
  return (
    <Badge
      variant="outline"
      className={`font-normal ${CELL_BAPTISM_STATUS_BADGE[status]}`}
    >
      {CELL_BAPTISM_STATUS_LABELS[status]}
    </Badge>
  );
}
