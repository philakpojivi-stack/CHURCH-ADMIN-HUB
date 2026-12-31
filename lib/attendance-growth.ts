import type {
  AttendanceGoal,
  AttendanceGoalMetric,
  AttendanceSessionSummary,
} from "@/lib/attendance-types";

export const ATTENDANCE_METRICS: {
  metric: AttendanceGoalMetric;
  label: string;
  shortLabel: string;
}[] = [
  { metric: "total", label: "Total attendance", shortLabel: "Total" },
  { metric: "male", label: "Male", shortLabel: "Male" },
  { metric: "female", label: "Female", shortLabel: "Female" },
  { metric: "teens", label: "Teens", shortLabel: "Teens" },
  { metric: "children", label: "Children", shortLabel: "Children" },
  { metric: "first_timers", label: "First timers", shortLabel: "First timers" },
];

export const ATTENDANCE_GOAL_METRIC_OPTIONS = ATTENDANCE_METRICS.map(
  ({ metric, label }) => ({
    value: metric,
    label,
  }),
);

export function attendanceMetricLabel(metric: AttendanceGoalMetric): string {
  return (
    ATTENDANCE_METRICS.find((entry) => entry.metric === metric)?.label ?? metric
  );
}

export function metricValue(
  session: AttendanceSessionSummary,
  metric: AttendanceGoalMetric,
): number | null {
  switch (metric) {
    case "total":
      return session.headcountRecorded ? session.headcountTotal : null;
    case "male":
      return session.maleCount;
    case "female":
      return session.femaleCount;
    case "teens":
      return session.teensCount;
    case "children":
      return session.childrenCount;
    case "first_timers":
      return session.firstTimersCount;
    default:
      return null;
  }
}

export type GrowthTrend = "up" | "down" | "flat" | "new" | "unrecorded";
export type GoalProgressStatus = "achieved" | "on_track" | "behind";
export type BaselineScope = "service_type" | "all_services" | "none";

export type AttendanceGoalProgress = {
  goalId: string;
  targetValue: number;
  scope: "service_type" | "all_services";
  scopeLabel: string;
  notes: string | null;
  progressPercent: number;
  remaining: number;
  status: GoalProgressStatus;
};

export type AttendanceMetricGrowth = {
  metric: AttendanceGoalMetric;
  label: string;
  currentValue: number | null;
  previousValue: number | null;
  previousDate: string | null;
  delta: number | null;
  growthPercent: number | null;
  trend: GrowthTrend;
  averagePrevious: number | null;
  bestValue: number | null;
  sessionsCompared: number;
  momentumPerSession: number | null;
  projectedNext: number | null;
  goal: AttendanceGoalProgress | null;
};

export type AttendanceGrowthEvaluation = {
  recorded: boolean;
  baselineScope: BaselineScope;
  baselineSessionDate: string | null;
  historyCount: number;
  metrics: AttendanceMetricGrowth[];
  headline: string;
  insights: string[];
};

function round1(value: number): number {
  return Math.round(value * 10) / 10;
}

function formatPercent(value: number): string {
  return `${round1(Math.abs(value))}%`;
}

function resolveGoal(
  goals: AttendanceGoal[],
  session: AttendanceSessionSummary,
  metric: AttendanceGoalMetric,
): { goal: AttendanceGoal; scope: "service_type" | "all_services" } | null {
  const specific = goals.find(
    (goal) =>
      goal.metric === metric && goal.serviceTypeId === session.serviceTypeId,
  );
  if (specific) return { goal: specific, scope: "service_type" };
  const global = goals.find(
    (goal) => goal.metric === metric && goal.serviceTypeId === null,
  );
  if (global) return { goal: global, scope: "all_services" };
  return null;
}

function selectBaseline(
  sessions: AttendanceSessionSummary[],
  session: AttendanceSessionSummary,
): {
  scope: BaselineScope;
  sessions: AttendanceSessionSummary[];
} {
  const prior = sessions
    .filter(
      (candidate) =>
        candidate.id !== session.id &&
        candidate.serviceDate < session.serviceDate &&
        candidate.status !== "cancelled" &&
        candidate.headcountRecorded,
    )
    .sort((a, b) => {
      const dateOrder = b.serviceDate.localeCompare(a.serviceDate);
      if (dateOrder !== 0) return dateOrder;
      return b.createdAt.localeCompare(a.createdAt);
    });

  const sameType = prior.filter(
    (candidate) => candidate.serviceTypeId === session.serviceTypeId,
  );
  if (sameType.length > 0) {
    return { scope: "service_type", sessions: sameType.slice(0, 5) };
  }
  if (prior.length > 0) {
    return { scope: "all_services", sessions: prior.slice(0, 5) };
  }
  return { scope: "none", sessions: [] };
}

export function evaluateAttendanceGrowth(
  allSessions: AttendanceSessionSummary[],
  session: AttendanceSessionSummary,
  goals: AttendanceGoal[],
): AttendanceGrowthEvaluation {
  const baseline = selectBaseline(allSessions, session);
  const history = baseline.sessions;

  const metrics: AttendanceMetricGrowth[] = ATTENDANCE_METRICS.map(
    ({ metric, label }) => {
      const currentValue = metricValue(session, metric);
      const previousValue = history[0] ? metricValue(history[0], metric) : null;
      const previousDate = history[0]?.serviceDate ?? null;

      const historyValues = history
        .map((entry) => metricValue(entry, metric))
        .filter((value): value is number => value !== null);
      const averagePrevious =
        historyValues.length > 0
          ? round1(
              historyValues.reduce((sum, value) => sum + value, 0) /
                historyValues.length,
            )
          : null;
      const bestCandidates = currentValue !== null
        ? [...historyValues, currentValue]
        : historyValues;
      const bestValue =
        bestCandidates.length > 0 ? Math.max(...bestCandidates) : null;

      const delta =
        currentValue !== null && previousValue !== null
          ? currentValue - previousValue
          : null;
      const growthPercent =
        delta !== null && previousValue !== null && previousValue > 0
          ? round1((delta / previousValue) * 100)
          : null;

      const trend: GrowthTrend =
        currentValue === null
          ? "unrecorded"
          : previousValue === null
            ? "new"
            : currentValue > previousValue
              ? "up"
              : currentValue < previousValue
                ? "down"
                : "flat";

      const chronologicalPoints = [
        ...[...history]
          .reverse()
          .map((entry) => metricValue(entry, metric))
          .filter((value): value is number => value !== null),
        ...(currentValue !== null ? [currentValue] : []),
      ];
      const momentumPerSession =
        chronologicalPoints.length >= 2
          ? round1(
              (chronologicalPoints[chronologicalPoints.length - 1] -
                chronologicalPoints[0]) /
                (chronologicalPoints.length - 1),
            )
          : null;
      const projectedNext =
        currentValue !== null && momentumPerSession !== null
          ? Math.max(0, Math.round(currentValue + momentumPerSession))
          : null;

      const resolved = resolveGoal(goals, session, metric);
      let goal: AttendanceGoalProgress | null = null;
      if (resolved) {
        const basis = currentValue ?? 0;
        const targetValue = resolved.goal.targetValue;
        const progressPercent =
          targetValue > 0 ? round1((basis / targetValue) * 100) : 0;
        const remaining = Math.max(0, targetValue - basis);
        let status: GoalProgressStatus;
        if (basis >= targetValue) {
          status = "achieved";
        } else if (
          progressPercent >= 80 ||
          (projectedNext !== null && projectedNext >= targetValue)
        ) {
          status = "on_track";
        } else {
          status = "behind";
        }
        goal = {
          goalId: resolved.goal.id,
          targetValue,
          scope: resolved.scope,
          scopeLabel:
            resolved.scope === "service_type"
              ? session.serviceTypeName
              : "All services",
          notes: resolved.goal.notes,
          progressPercent,
          remaining,
          status,
        };
      }

      return {
        metric,
        label,
        currentValue,
        previousValue,
        previousDate,
        delta,
        growthPercent,
        trend,
        averagePrevious,
        bestValue,
        sessionsCompared: history.length,
        momentumPerSession,
        projectedNext,
        goal,
      };
    },
  );

  const totalEval = metrics.find((entry) => entry.metric === "total")!;
  const firstTimersEval = metrics.find(
    (entry) => entry.metric === "first_timers",
  )!;
  const relevantGoals = goals.filter(
    (goal) =>
      goal.serviceTypeId === null || goal.serviceTypeId === session.serviceTypeId,
  );

  let headline: string;
  if (totalEval.trend === "unrecorded") {
    headline = "No headcount has been captured for this session yet.";
  } else if (totalEval.trend === "new") {
    headline =
      baseline.scope === "all_services"
        ? `First recorded headcount: ${totalEval.currentValue} in total.`
        : `First recorded headcount for ${session.serviceTypeName}: ${totalEval.currentValue} in total.`;
  } else if (totalEval.trend === "up") {
    headline =
      totalEval.growthPercent !== null
        ? `Total attendance is up ${formatPercent(totalEval.growthPercent)} vs the previous recorded service (${totalEval.previousValue} → ${totalEval.currentValue}).`
        : `Total attendance rose from ${totalEval.previousValue} to ${totalEval.currentValue} vs the previous recorded service.`;
  } else if (totalEval.trend === "down") {
    headline =
      totalEval.growthPercent !== null
        ? `Total attendance is down ${formatPercent(totalEval.growthPercent)} vs the previous recorded service (${totalEval.previousValue} → ${totalEval.currentValue}).`
        : `Total attendance fell from ${totalEval.previousValue} to ${totalEval.currentValue} vs the previous recorded service.`;
  } else {
    headline = `Total attendance held steady at ${totalEval.currentValue} vs the previous recorded service.`;
  }

  const insights: string[] = [];

  if (
    totalEval.currentValue !== null &&
    totalEval.momentumPerSession !== null &&
    totalEval.projectedNext !== null
  ) {
    if (totalEval.momentumPerSession > 0.05) {
      insights.push(
        `Momentum of +${totalEval.momentumPerSession} per session across ${totalEval.sessionsCompared + 1} comparable sessions projects about ${totalEval.projectedNext} next session.`,
      );
    } else if (totalEval.momentumPerSession < -0.05) {
      insights.push(
        `Recent trend is down ${Math.abs(totalEval.momentumPerSession)} per session; the next session projects about ${totalEval.projectedNext}.`,
      );
    } else if (totalEval.sessionsCompared >= 1) {
      insights.push(
        `Attendance is steady across the last ${totalEval.sessionsCompared + 1} comparable sessions.`,
      );
    }
  }

  if (totalEval.goal) {
    if (totalEval.goal.status === "achieved") {
      insights.push(
        `Total attendance goal achieved: ${totalEval.currentValue} of ${totalEval.goal.targetValue} (${totalEval.goal.progressPercent}%). Consider raising the target to keep momentum.`,
      );
    } else {
      const paceNote =
        totalEval.projectedNext !== null &&
        totalEval.projectedNext >= totalEval.goal.targetValue
          ? " Current momentum is on pace to reach it next session."
          : "";
      insights.push(
        `${totalEval.goal.remaining} more ${totalEval.goal.remaining === 1 ? "person" : "people"} needed to reach the ${totalEval.goal.targetValue} total goal (${totalEval.goal.progressPercent}% achieved).${paceNote}`,
      );
    }
  }

  const segmentGoals = metrics.filter(
    (entry) => entry.metric !== "total" && entry.goal !== null,
  );
  if (segmentGoals.length > 0) {
    const achieved = segmentGoals.filter(
      (entry) => entry.goal?.status === "achieved",
    ).length;
    const onTrack = segmentGoals.filter(
      (entry) => entry.goal?.status === "on_track",
    ).length;
    const behind = segmentGoals.filter(
      (entry) => entry.goal?.status === "behind",
    ).length;
    insights.push(
      `Segment goals: ${achieved} achieved, ${onTrack} on track, ${behind} behind.`,
    );
  }

  if (
    totalEval.currentValue !== null &&
    totalEval.currentValue > 0 &&
    firstTimersEval.currentValue !== null
  ) {
    const share = round1(
      (firstTimersEval.currentValue / totalEval.currentValue) * 100,
    );
    insights.push(
      firstTimersEval.currentValue > 0
        ? `First timers made up ${share}% of the headcount.`
        : "No first timers were recorded for this session.",
    );
  }

  const growingSegments = metrics.filter(
    (entry) =>
      entry.metric !== "total" &&
      entry.metric !== "first_timers" &&
      entry.delta !== null &&
      entry.delta > 0 &&
      entry.growthPercent !== null,
  );
  if (growingSegments.length > 0) {
    const fastest = [...growingSegments].sort(
      (a, b) => (b.growthPercent ?? 0) - (a.growthPercent ?? 0),
    )[0];
    insights.push(
      `Fastest-growing segment: ${fastest.label} (${fastest.previousValue} → ${fastest.currentValue}, +${formatPercent(fastest.growthPercent ?? 0)}).`,
    );
  }

  if (relevantGoals.length === 0 && session.headcountRecorded) {
    insights.push(
      "No attendance goals are set for this service yet. Set a target to track progress.",
    );
  }

  return {
    recorded: session.headcountRecorded,
    baselineScope: baseline.scope,
    baselineSessionDate: baseline.sessions[0]?.serviceDate ?? null,
    historyCount: history.length,
    metrics,
    headline,
    insights,
  };
}
