import type { ActivityEffort, ActivitySummary, EffortActivity, EffortWeek, PerformanceData } from "./types";

export function effortDate(date: string, options: Intl.DateTimeFormatOptions = { month: "short", day: "numeric" }): string {
  return new Intl.DateTimeFormat("en-US", { ...options, timeZone: "UTC" }).format(new Date(`${date}T12:00:00Z`));
}

export function addEffortDays(date: string, days: number): string {
  const value = new Date(`${date}T12:00:00Z`);
  value.setUTCDate(value.getUTCDate() + days);
  return value.toISOString().slice(0, 10);
}

export const effortSources = {
  heart_rate: "Heart-rate zones",
  average_heart_rate: "Average HR estimate",
  perceived_exertion: "Perceived exertion",
};

export function effortMessage(week: EffortWeek, current: boolean) {
  switch (week.status) {
    case "within": return { title: "Consistent training", description: `${current ? "You're in" : "You finished in"} your suggested range. Your effort is in line with your recent training.` };
    case "above": return { title: "Above your usual effort", description: "Your effort is higher than your recent average. Allow time to recover after a demanding week." };
    case "below": return { title: current ? "Room to build" : "A lighter week", description: current ? "You're below your suggested weekly range so far. Build at your own pace, or take the time to recover." : "Your effort was below your recent average. Lighter weeks can be part of a balanced training routine." };
    case "incomplete": return { title: "Some effort is missing", description: "This total includes scored activities only. Set your max heart rate or add perceived exertion to fill in missing scores." };
    case "building": return { title: "Building your baseline", description: "A suggested range appears after three complete weeks of scored history. Keep recording to see your training take shape." };
  }
}

export function averageEffort(activity: Pick<ActivitySummary, "activeSeconds" | "avgHeartRate">, maximum: number | null, perceivedExertion: number | null): ActivityEffort {
  const duration = activity.activeSeconds;
  if (duration === null || !Number.isFinite(duration) || duration <= 0) return { score: null, source: null, perceivedExertion };
  if (perceivedExertion !== null) return { score: Math.round(duration / 60 * perceivedExertion / 2), source: "perceived_exertion", perceivedExertion };
  const hr = activity.avgHeartRate;
  if (maximum === null || hr === null || !Number.isFinite(hr) || hr < 30 || hr > 250) return { score: null, source: null, perceivedExertion };
  const weight = [0.5, 0.6, 0.7, 0.8, 0.9].filter((threshold) => hr >= maximum * threshold).length;
  return { score: Math.round(duration / 60 * weight), source: "average_heart_rate", perceivedExertion };
}

/** Demo-only aggregation. Live scores and weekly ranges always come from the API. */
export function demoPerformance(activities: ActivitySummary[], today: string, maximum: number | null, exertions: Record<string, number> = {}): PerformanceData {
  const offset = (new Date(`${today}T12:00:00Z`).getUTCDay() + 6) % 7;
  const monday = addEffortDays(today, -offset);
  const firstDate = activities.map((activity) => activity.localDate).filter((date) => date <= today).sort()[0];
  const entries: EffortActivity[] = activities.filter((activity) => activity.localDate <= today).map((activity) => ({ ...activity, ...averageEffort(activity, maximum, exertions[activity.id] ?? null) }));
  const weeks: EffortWeek[] = [];
  for (let index = -8; index <= 0; index++) {
    const weekStart = addEffortDays(monday, index * 7);
    const end = addEffortDays(weekStart, 6);
    const items = entries.filter((item) => item.localDate >= weekStart && item.localDate <= end).sort((a, b) => b.localDate.localeCompare(a.localDate));
    const missingCount = items.filter((item) => item.score === null).length;
    const score = items.reduce((sum, item) => sum + (item.score ?? 0), 0);
    const baseline = weeks.slice(-3);
    const average = baseline.reduce((sum, week) => sum + week.score, 0) / 3;
    const range = baseline.length === 3 && firstDate && firstDate <= addEffortDays(weekStart, -21) && baseline.every((week) => week.missingCount === 0) && average > 0
      ? { lower: Math.round(average * 0.75), upper: Math.round(average * 1.5) } : null;
    weeks.push({ weekStart, score, range, missingCount,
      status: missingCount ? "incomplete" : !range ? "building" : score < range.lower ? "below" : score > range.upper ? "above" : "within",
      activities: items,
      days: Array.from({ length: 7 }, (_, day) => {
        const date = addEffortDays(weekStart, day);
        const daily = items.filter((item) => item.localDate === date);
        return { date, score: date > today ? null : daily.reduce((sum, item) => sum + (item.score ?? 0), 0), missingCount: daily.filter((item) => item.score === null).length };
      }),
    });
  }
  return { today, maxHeartRate: maximum, weeks: weeks.slice(-6) };
}
