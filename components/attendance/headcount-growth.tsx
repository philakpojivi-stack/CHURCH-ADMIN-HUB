"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import {
  Loader2,
  Minus,
  Pencil,
  Save,
  Sparkles,
  Target,
  Trash2,
  TrendingDown,
  TrendingUp,
  Users,
} from "lucide-react";
import { toast } from "sonner";

import { FieldError, NATIVE_SELECT_CLASSES } from "@/components/ui/field";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  ATTENDANCE_METRICS,
  ATTENDANCE_GOAL_METRIC_OPTIONS,
  attendanceMetricLabel,
  evaluateAttendanceGrowth,
  type AttendanceMetricGrowth,
} from "@/lib/attendance-growth";
import type {
  AttendanceGoal,
  AttendanceGoalMetric,
  AttendanceSessionSummary,
} from "@/lib/attendance-types";
import { formatDateShort } from "@/lib/format";
import { cn } from "@/lib/utils";
import {
  deleteAttendanceGoalAction,
  saveAttendanceGoalAction,
  saveAttendanceHeadcountAction,
} from "@/server/actions/attendance";

function countToInput(value: number | null): string {
  return value === null ? "" : String(value);
}

function parseNonNegative(value: string): number | null {
  const trimmed = value.trim();
  if (trimmed === "") return 0;
  if (!/^\d+$/.test(trimmed)) return null;
  const parsed = Number(trimmed);
  return Number.isSafeInteger(parsed) && parsed <= 1_000_000 ? parsed : null;
}

function parseOptionalNonNegative(
  value: string,
): { ok: true; value: number | null } | { ok: false } {
  const trimmed = value.trim();
  if (trimmed === "") return { ok: true, value: null };
  if (!/^\d+$/.test(trimmed)) return { ok: false };
  const parsed = Number(trimmed);
  if (!Number.isSafeInteger(parsed) || parsed > 1_000_000) return { ok: false };
  return { ok: true, value: parsed };
}

const HEADCOUNT_FIELDS: {
  key: "male" | "female" | "teens" | "children";
  label: string;
  field: "maleCount" | "femaleCount" | "teensCount" | "childrenCount";
}[] = [
  { key: "male", label: "Male", field: "maleCount" },
  { key: "female", label: "Female", field: "femaleCount" },
  { key: "teens", label: "Teens", field: "teensCount" },
  { key: "children", label: "Children", field: "childrenCount" },
];

export function HeadcountCaptureCard({
  session,
  editable,
  canRecord,
}: {
  session: AttendanceSessionSummary;
  editable: boolean;
  canRecord: boolean;
}) {
  const router = useRouter();
  const canEdit = editable && canRecord;
  const [values, setValues] = useState({
    male: countToInput(session.maleCount),
    female: countToInput(session.femaleCount),
    teens: countToInput(session.teensCount),
    children: countToInput(session.childrenCount),
    firstTimers: countToInput(session.firstTimersCount),
  });
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);

  const parsedPrimary = {
    male: parseNonNegative(values.male),
    female: parseNonNegative(values.female),
    teens: parseNonNegative(values.teens),
    children: parseNonNegative(values.children),
  };
  const totalPreview =
    parsedPrimary.male !== null &&
    parsedPrimary.female !== null &&
    parsedPrimary.teens !== null &&
    parsedPrimary.children !== null
      ? parsedPrimary.male +
        parsedPrimary.female +
        parsedPrimary.teens +
        parsedPrimary.children
      : null;
  const parsedFirstTimers = parseOptionalNonNegative(values.firstTimers);

  function updateValue(key: keyof typeof values, next: string) {
    setValues((current) => ({ ...current, [key]: next }));
    if (Object.keys(fieldErrors).length > 0) setFieldErrors({});
  }

  async function saveHeadcount() {
    const nextErrors: Record<string, string> = {};
    if (parsedPrimary.male === null) nextErrors.maleCount = "Enter a whole number.";
    if (parsedPrimary.female === null)
      nextErrors.femaleCount = "Enter a whole number.";
    if (parsedPrimary.teens === null) nextErrors.teensCount = "Enter a whole number.";
    if (parsedPrimary.children === null)
      nextErrors.childrenCount = "Enter a whole number.";
    if (!parsedFirstTimers.ok) {
      nextErrors.firstTimersCount = "Enter a whole number.";
    }

    if (
      Object.keys(nextErrors).length === 0 &&
      parsedFirstTimers.ok &&
      parsedFirstTimers.value !== null &&
      totalPreview !== null &&
      parsedFirstTimers.value > totalPreview
    ) {
      nextErrors.firstTimersCount =
        "First timers cannot exceed the total headcount.";
    }

    if (Object.keys(nextErrors).length > 0) {
      setFieldErrors(nextErrors);
      toast.error("Please check the highlighted headcount fields.");
      return;
    }

    if (
      parsedPrimary.male === null ||
      parsedPrimary.female === null ||
      parsedPrimary.teens === null ||
      parsedPrimary.children === null ||
      !parsedFirstTimers.ok
    ) {
      return;
    }

    setSaving(true);
    try {
      const result = await saveAttendanceHeadcountAction({
        sessionId: session.id,
        maleCount: parsedPrimary.male,
        femaleCount: parsedPrimary.female,
        teensCount: parsedPrimary.teens,
        childrenCount: parsedPrimary.children,
        firstTimersCount: parsedFirstTimers.value,
      });
      if (!result.ok) {
        if (result.fieldErrors) setFieldErrors(result.fieldErrors);
        toast.error(result.message);
        return;
      }
      toast.success(result.message ?? "Headcount saved.");
      router.refresh();
    } finally {
      setSaving(false);
    }
  }

  return (
    <Card className="shadow-sm">
      <CardHeader>
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div>
            <CardTitle className="flex items-center gap-2 text-base">
              <Users className="size-4 text-brand-purple" />
              Attendance headcount
            </CardTitle>
            <CardDescription>
              Capture aggregate counts for this session. The total is calculated
              from Male, Female, Teens and Children.
            </CardDescription>
          </div>
          <Badge
            variant="secondary"
            className={
              session.headcountRecorded
                ? "border border-emerald-200 bg-emerald-50 font-medium text-emerald-700"
                : "border border-amber-200 bg-amber-50 font-medium text-amber-800"
            }
          >
            {session.headcountRecorded ? "Captured" : "Not captured"}
          </Badge>
        </div>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="grid grid-cols-2 gap-3">
          {HEADCOUNT_FIELDS.map(({ key, label, field }) => (
            <div key={key} className="space-y-1.5">
              <Label htmlFor={`headcount-${key}`} className="text-xs">
                {label}
              </Label>
              <Input
                id={`headcount-${key}`}
                type="number"
                inputMode="numeric"
                min={0}
                step={1}
                value={values[key]}
                disabled={!canEdit || saving}
                aria-invalid={Boolean(fieldErrors[field])}
                onChange={(event) => updateValue(key, event.target.value)}
              />
              <FieldError message={fieldErrors[field]} />
            </div>
          ))}
        </div>

        <div className="grid grid-cols-2 items-start gap-3">
          <div className="space-y-1.5">
            <Label htmlFor="headcount-first-timers" className="text-xs">
              First timers
            </Label>
            <Input
              id="headcount-first-timers"
              type="number"
              inputMode="numeric"
              min={0}
              step={1}
              placeholder="Optional"
              value={values.firstTimers}
              disabled={!canEdit || saving}
              aria-invalid={Boolean(fieldErrors.firstTimersCount)}
              onChange={(event) => updateValue("firstTimers", event.target.value)}
            />
            <FieldError message={fieldErrors.firstTimersCount} />
          </div>
          <div className="rounded-lg border border-border/70 bg-brand-lavender/40 p-3">
            <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
              Total
            </p>
            <p className="mt-0.5 text-2xl font-semibold text-brand-charcoal">
              {totalPreview ?? "—"}
            </p>
            <p className="text-[11px] text-muted-foreground">
              Male + Female + Teens + Children
            </p>
          </div>
        </div>

        {session.headcountRecorded ? (
          <p className="text-xs text-muted-foreground">
            Saved total: <strong>{session.headcountTotal}</strong>
            {session.firstTimersCount !== null
              ? ` · First timers: ${session.firstTimersCount}`
              : ""}
          </p>
        ) : null}

        {canEdit ? (
          <Button
            type="button"
            size="sm"
            onClick={saveHeadcount}
            disabled={saving}
          >
            {saving ? (
              <Loader2 className="size-3.5 animate-spin" />
            ) : (
              <Save className="size-3.5" />
            )}
            Save headcount
          </Button>
        ) : !editable ? (
          <p className="text-xs text-muted-foreground">
            Headcount is locked because this register is complete or cancelled.
          </p>
        ) : (
          <p className="text-xs text-muted-foreground">
            Your role can view the headcount but cannot record attendance.
          </p>
        )}
      </CardContent>
    </Card>
  );
}

const GOAL_STATUS_META: Record<
  "achieved" | "on_track" | "behind",
  { label: string; badge: string; bar: string }
> = {
  achieved: {
    label: "Achieved",
    badge: "border border-emerald-200 bg-emerald-50 text-emerald-700",
    bar: "bg-emerald-500",
  },
  on_track: {
    label: "On track",
    badge: "border border-sky-200 bg-sky-50 text-sky-700",
    bar: "bg-sky-500",
  },
  behind: {
    label: "Behind",
    badge: "border border-amber-200 bg-amber-50 text-amber-800",
    bar: "bg-amber-500",
  },
};

function metricOrder(metric: AttendanceGoalMetric): number {
  return ATTENDANCE_METRICS.findIndex((entry) => entry.metric === metric);
}

function suggestedTarget(entry: AttendanceMetricGrowth): number {
  const base = entry.currentValue ?? 0;
  if (entry.projectedNext !== null && entry.projectedNext > base) {
    return entry.projectedNext;
  }
  return base + Math.max(1, Math.round(base * 0.1));
}

function ChangeCell({ entry }: { entry: AttendanceMetricGrowth }) {
  if (entry.trend === "unrecorded") {
    return <span className="text-xs text-muted-foreground">—</span>;
  }
  if (entry.trend === "new" || entry.delta === null) {
    return <span className="text-xs font-medium text-brand-purple">First record</span>;
  }
  const percent =
    entry.growthPercent !== null
      ? ` (${entry.delta > 0 ? "+" : entry.delta < 0 ? "−" : ""}${Math.abs(entry.growthPercent)}%)`
      : "";
  const label = `${entry.delta > 0 ? "+" : entry.delta < 0 ? "−" : ""}${Math.abs(entry.delta)}${percent}`;
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 text-xs font-medium",
        entry.trend === "up"
          ? "text-emerald-700"
          : entry.trend === "down"
            ? "text-rose-700"
            : "text-muted-foreground",
      )}
    >
      {entry.trend === "up" ? (
        <TrendingUp className="size-3.5" />
      ) : entry.trend === "down" ? (
        <TrendingDown className="size-3.5" />
      ) : (
        <Minus className="size-3.5" />
      )}
      {label}
    </span>
  );
}

export function GoalsGrowthCard({
  session,
  sessions,
  goals,
  canManageGoals,
}: {
  session: AttendanceSessionSummary;
  sessions: AttendanceSessionSummary[];
  goals: AttendanceGoal[];
  canManageGoals: boolean;
}) {
  const router = useRouter();
  const evaluation = useMemo(
    () => evaluateAttendanceGrowth(sessions, session, goals),
    [sessions, session, goals],
  );
  const relevantGoals = useMemo(
    () =>
      goals
        .filter(
          (goal) =>
            goal.serviceTypeId === null ||
            goal.serviceTypeId === session.serviceTypeId,
        )
        .sort((a, b) => {
          const scopeOrder = Number(a.serviceTypeId === null) - Number(b.serviceTypeId === null);
          if (scopeOrder !== 0) return scopeOrder;
          return metricOrder(a.metric) - metricOrder(b.metric);
        }),
    [goals, session.serviceTypeId],
  );

  const [metric, setMetric] = useState<AttendanceGoalMetric>("total");
  const [scopeServiceTypeId, setScopeServiceTypeId] = useState(
    session.serviceTypeId,
  );
  const [target, setTarget] = useState("");
  const [notes, setNotes] = useState("");
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  function prepareGoal(
    nextMetric: AttendanceGoalMetric,
    nextTarget: number,
  ) {
    setMetric(nextMetric);
    setScopeServiceTypeId(session.serviceTypeId);
    setTarget(String(nextTarget));
    setNotes("");
    setFieldErrors({});
  }

  function editGoal(goal: AttendanceGoal) {
    setMetric(goal.metric);
    setScopeServiceTypeId(goal.serviceTypeId ?? "");
    setTarget(String(goal.targetValue));
    setNotes(goal.notes ?? "");
    setFieldErrors({});
  }

  async function saveGoal() {
    const nextErrors: Record<string, string> = {};
    const trimmedTarget = target.trim();
    if (!/^\d+$/.test(trimmedTarget) || Number(trimmedTarget) < 1) {
      nextErrors.targetValue = "Enter a target of at least 1.";
    }
    if (Object.keys(nextErrors).length > 0) {
      setFieldErrors(nextErrors);
      return;
    }

    setSaving(true);
    try {
      const result = await saveAttendanceGoalAction({
        serviceTypeId: scopeServiceTypeId,
        metric,
        targetValue: Number(trimmedTarget),
        notes,
      });
      if (!result.ok) {
        if (result.fieldErrors) setFieldErrors(result.fieldErrors);
        toast.error(result.message);
        return;
      }
      toast.success(result.message ?? "Attendance goal saved.");
      setFieldErrors({});
      router.refresh();
    } finally {
      setSaving(false);
    }
  }

  async function deleteGoal(goal: AttendanceGoal) {
    setDeletingId(goal.id);
    try {
      const result = await deleteAttendanceGoalAction({ goalId: goal.id });
      if (!result.ok) {
        toast.error(result.message);
        return;
      }
      toast.success(result.message ?? "Attendance goal deleted.");
      router.refresh();
    } finally {
      setDeletingId(null);
    }
  }

  const baselineNote =
    evaluation.baselineScope === "service_type"
      ? `Compared with ${evaluation.historyCount} previous ${session.serviceTypeName} ${evaluation.historyCount === 1 ? "record" : "records"}${evaluation.baselineSessionDate ? ` (latest ${formatDateShort(evaluation.baselineSessionDate)})` : ""}.`
      : evaluation.baselineScope === "all_services"
        ? `No earlier ${session.serviceTypeName} headcount found; compared with ${evaluation.historyCount} previous recorded ${evaluation.historyCount === 1 ? "service" : "services"}.`
        : "No earlier recorded headcount to compare against yet.";

  return (
    <Card className="shadow-sm">
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-base">
          <Target className="size-4 text-brand-purple" />
          Goals &amp; growth
        </CardTitle>
        <CardDescription>
          Evaluate this session against previous recorded headcounts, track
          momentum and measure progress towards attendance goals.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-5">
        <div className="rounded-lg border border-brand-purple/15 bg-brand-lavender/40 p-4">
          <p className="flex items-start gap-2 text-sm font-medium text-brand-charcoal">
            <Sparkles className="mt-0.5 size-4 shrink-0 text-brand-purple" />
            <span>{evaluation.headline}</span>
          </p>
          <p className="mt-1 pl-6 text-xs text-muted-foreground">
            {baselineNote}
          </p>
          {evaluation.insights.length > 0 ? (
            <ul className="mt-3 space-y-1.5 pl-6 text-xs leading-relaxed text-muted-foreground">
              {evaluation.insights.map((insight) => (
                <li key={insight} className="list-disc">
                  {insight}
                </li>
              ))}
            </ul>
          ) : null}
        </div>

        <div className="overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Metric</TableHead>
                <TableHead>Current</TableHead>
                <TableHead>Previous</TableHead>
                <TableHead>Change</TableHead>
                <TableHead>Avg (prev)</TableHead>
                <TableHead>Projected next</TableHead>
                <TableHead className="min-w-[190px]">Goal</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {evaluation.metrics.map((entry) => (
                <TableRow key={entry.metric}>
                  <TableCell className="text-sm font-medium">
                    {entry.label}
                  </TableCell>
                  <TableCell className="text-sm font-semibold">
                    {entry.currentValue ?? "—"}
                  </TableCell>
                  <TableCell className="text-xs text-muted-foreground">
                    {entry.previousValue ?? "—"}
                  </TableCell>
                  <TableCell>
                    <ChangeCell entry={entry} />
                  </TableCell>
                  <TableCell className="text-xs text-muted-foreground">
                    {entry.averagePrevious ?? "—"}
                  </TableCell>
                  <TableCell className="text-xs text-muted-foreground">
                    {entry.projectedNext ?? "—"}
                  </TableCell>
                  <TableCell>
                    {entry.goal ? (
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="text-xs font-medium text-foreground">
                            {entry.currentValue ?? 0}/{entry.goal.targetValue}
                          </span>
                          <Badge
                            variant="secondary"
                            className={cn(
                              "font-medium",
                              GOAL_STATUS_META[entry.goal.status].badge,
                            )}
                          >
                            {GOAL_STATUS_META[entry.goal.status].label}
                          </Badge>
                        </div>
                        <div className="h-1.5 w-full overflow-hidden rounded-full bg-muted">
                          <div
                            className={cn(
                              "h-full rounded-full",
                              GOAL_STATUS_META[entry.goal.status].bar,
                            )}
                            style={{
                              width: `${Math.min(100, Math.max(0, entry.goal.progressPercent))}%`,
                            }}
                          />
                        </div>
                        <p className="text-[11px] text-muted-foreground">
                          {entry.goal.progressPercent}% ·{" "}
                          {entry.goal.scope === "service_type"
                            ? session.serviceTypeName
                            : "All services"}
                          {entry.goal.remaining > 0
                            ? ` · ${entry.goal.remaining} to go`
                            : ""}
                        </p>
                      </div>
                    ) : (
                      <div className="flex items-center gap-2">
                        <span className="text-xs text-muted-foreground">
                          No goal
                        </span>
                        {canManageGoals ? (
                          <Button
                            type="button"
                            size="sm"
                            variant="ghost"
                            className="h-6 px-2 text-xs text-brand-purple"
                            onClick={() =>
                              prepareGoal(entry.metric, suggestedTarget(entry))
                            }
                          >
                            Set goal
                          </Button>
                        ) : null}
                      </div>
                    )}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>

        <div className="space-y-3 border-t border-border/70 pt-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-sm font-semibold text-brand-charcoal">
              Attendance goals
            </h3>
            {!canManageGoals ? (
              <span className="text-xs text-muted-foreground">
                Goal management requires{" "}
                <code className="rounded bg-muted px-1 font-mono">
                  attendance.manage_goals
                </code>
                .
              </span>
            ) : null}
          </div>

          {relevantGoals.length === 0 ? (
            <p className="rounded-lg border border-dashed border-border p-3 text-xs text-muted-foreground">
              No goals are set for {session.serviceTypeName} or all services yet.
            </p>
          ) : (
            <ul className="space-y-2">
              {relevantGoals.map((goal) => (
                <li
                  key={goal.id}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border/80 bg-white p-3"
                >
                  <div className="space-y-0.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-medium">
                        {attendanceMetricLabel(goal.metric)}
                      </span>
                      <Badge
                        variant="secondary"
                        className="bg-brand-lavender/80 font-normal text-brand-purple"
                      >
                        {goal.serviceTypeId
                          ? (goal.serviceTypeName ?? session.serviceTypeName)
                          : "All services"}
                      </Badge>
                      <span className="text-sm font-semibold text-brand-charcoal">
                        target {goal.targetValue}
                      </span>
                    </div>
                    {goal.notes ? (
                      <p className="text-xs text-muted-foreground">{goal.notes}</p>
                    ) : null}
                  </div>
                  {canManageGoals ? (
                    <div className="flex items-center gap-1">
                      <Button
                        type="button"
                        size="icon-sm"
                        variant="ghost"
                        aria-label={`Edit ${attendanceMetricLabel(goal.metric)} goal`}
                        onClick={() => editGoal(goal)}
                      >
                        <Pencil className="size-3.5" />
                      </Button>
                      <Button
                        type="button"
                        size="icon-sm"
                        variant="ghost"
                        aria-label={`Delete ${attendanceMetricLabel(goal.metric)} goal`}
                        disabled={deletingId === goal.id}
                        onClick={() => deleteGoal(goal)}
                        className="text-muted-foreground hover:text-destructive"
                      >
                        {deletingId === goal.id ? (
                          <Loader2 className="size-3.5 animate-spin" />
                        ) : (
                          <Trash2 className="size-3.5" />
                        )}
                      </Button>
                    </div>
                  ) : null}
                </li>
              ))}
            </ul>
          )}

          {canManageGoals ? (
            <div className="rounded-lg border border-border/70 bg-muted/20 p-3">
              <p className="text-xs text-muted-foreground">
                Set a target for one metric. Saving updates the existing goal for
                the same metric and scope. Service-type goals override all-services
                goals.
              </p>
              <div className="mt-3 grid gap-3 sm:grid-cols-3">
                <div className="space-y-1.5">
                  <Label htmlFor="goal-metric" className="text-xs">
                    Metric
                  </Label>
                  <select
                    id="goal-metric"
                    className={NATIVE_SELECT_CLASSES}
                    value={metric}
                    onChange={(event) =>
                      setMetric(event.target.value as AttendanceGoalMetric)
                    }
                  >
                    {ATTENDANCE_GOAL_METRIC_OPTIONS.map((option) => (
                      <option key={option.value} value={option.value}>
                        {option.label}
                      </option>
                    ))}
                  </select>
                  <FieldError message={fieldErrors.metric} />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="goal-scope" className="text-xs">
                    Scope
                  </Label>
                  <select
                    id="goal-scope"
                    className={NATIVE_SELECT_CLASSES}
                    value={scopeServiceTypeId}
                    onChange={(event) =>
                      setScopeServiceTypeId(event.target.value)
                    }
                  >
                    <option value={session.serviceTypeId}>
                      {session.serviceTypeName}
                    </option>
                    <option value="">All services</option>
                  </select>
                  <FieldError message={fieldErrors.serviceTypeId} />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="goal-target" className="text-xs">
                    Target
                  </Label>
                  <Input
                    id="goal-target"
                    type="number"
                    inputMode="numeric"
                    min={1}
                    step={1}
                    value={target}
                    aria-invalid={Boolean(fieldErrors.targetValue)}
                    onChange={(event) => setTarget(event.target.value)}
                  />
                  <FieldError message={fieldErrors.targetValue} />
                </div>
              </div>
              <div className="mt-3 flex flex-col gap-2 sm:flex-row sm:items-start">
                <div className="flex-1 space-y-1.5">
                  <Label htmlFor="goal-notes" className="text-xs">
                    Notes <span className="font-normal text-muted-foreground">(optional)</span>
                  </Label>
                  <Input
                    id="goal-notes"
                    maxLength={500}
                    placeholder="e.g. Growth target for Q1"
                    value={notes}
                    onChange={(event) => setNotes(event.target.value)}
                  />
                  <FieldError message={fieldErrors.notes} />
                </div>
                <Button
                  type="button"
                  size="sm"
                  className="sm:mt-5"
                  onClick={saveGoal}
                  disabled={saving}
                >
                  {saving ? (
                    <Loader2 className="size-3.5 animate-spin" />
                  ) : (
                    <Save className="size-3.5" />
                  )}
                  Save goal
                </Button>
              </div>
            </div>
          ) : null}
        </div>
      </CardContent>
    </Card>
  );
}
