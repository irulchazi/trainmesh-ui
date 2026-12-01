import { addEffortDays, effortDate } from "../lib/performance";
import type { EffortWeek } from "../lib/types";

export function RelativeEffortChart({ weeks, selected, onSelect }: { weeks: EffortWeek[]; selected: string; onSelect: (week: string) => void }) {
  const maximum = Math.max(10, ...weeks.map((week) => Math.max(week.score, week.range?.upper ?? 0))) * 1.15;
  const x = (index: number) => (index + 0.5) * 93;
  const y = (value: number) => 192 - value / maximum * 165;
  const selectedIndex = weeks.findIndex((week) => week.weekStart === selected);
  return <div className="effort-chart">
    <svg viewBox="0 0 600 220" role="img" aria-label="Six-week relative effort trend. White band shows the suggested range; dots show weekly scores. Choose a week below to inspect it.">
      <rect x="0" y="5" width="600" height="205" rx="7" fill="var(--primary-soft)" />
      {weeks.map((week, index) => {
        const next = weeks[index + 1];
        if (!week.range) return null;
        const endX = next?.range ? x(index + 1) : x(index) + 18;
        const nextRange = next?.range ?? week.range;
        return <polygon key={week.weekStart} points={`${x(index) - (index === 0 || !weeks[index - 1]?.range ? 18 : 0)},${y(week.range.upper)} ${endX},${y(nextRange.upper)} ${endX},${y(nextRange.lower)} ${x(index) - (index === 0 || !weeks[index - 1]?.range ? 18 : 0)},${y(week.range.lower)}`} fill="var(--surface)" />;
      })}
      {[0, Math.round(maximum / 2), Math.round(maximum)].map((value) => <g key={value}><line x1="16" x2="550" y1={y(value)} y2={y(value)} stroke="var(--line)" strokeDasharray="3 5" /><text x="562" y={y(value) + 4} fill="var(--muted)" fontSize="11">{value}</text></g>)}
      {weeks.map((week, index) => <line key={week.weekStart} x1={x(index)} x2={x(index)} y1="18" y2="198" stroke="var(--surface)" strokeWidth="1.5" />)}
      <line x1={x(selectedIndex)} x2={x(selectedIndex)} y1="5" y2="205" stroke="var(--primary)" strokeWidth="1.5" />
      {weeks.map((week, index) => {
        const active = week.weekStart === selected;
        return <g key={week.weekStart}>
          {active && <circle cx={x(index)} cy={y(week.score)} r="13" fill="var(--primary)" opacity=".18" />}
          <circle cx={x(index)} cy={y(week.score)} r={active ? 5.5 : 4.5} fill={active ? "var(--primary)" : "var(--surface)"} stroke={active ? "var(--primary)" : "var(--ink-soft)"} strokeWidth="2" strokeDasharray={week.missingCount ? "2 2" : undefined} />
        </g>;
      })}
    </svg>
    <div className="effort-week-selector" aria-label="Select a week">{weeks.map((week) => <button key={week.weekStart} type="button" aria-pressed={week.weekStart === selected} aria-label={`Week of ${effortDate(week.weekStart)}, score ${week.score}${week.missingCount ? ", incomplete" : ""}`} onClick={() => onSelect(week.weekStart)}>{effortDate(week.weekStart)}</button>)}</div>
    <div className="effort-legend"><span><i className="effort-legend-dot" />Weekly effort</span><span><i className="effort-legend-band" />Suggested range</span><span>Mon–Sun</span></div>
  </div>;
}

export function EffortDailyBars({ week, today }: { week: EffortWeek; today: string }) {
  const maximum = Math.max(1, ...week.days.map((day) => day.score ?? 0));
  return <div className="effort-daily" aria-label="Daily effort, Monday to Sunday">{week.days.map((day) => <div key={day.date} className={`effort-day${day.date > today ? " effort-day--future" : ""}`} title={`${effortDate(day.date)}: ${day.score === null ? "Upcoming" : `${day.score} points`}${day.missingCount ? "; missing scores" : ""}`}><span className="sr-only">{effortDate(day.date)}: {day.score === null ? "Upcoming" : `${day.score} points`}{day.missingCount > 0 && ", missing scores"}</span><div className="effort-day-track"><i style={{ height: `${day.score ? Math.max(7, day.score / maximum * 100) : 3}%` }} /></div><span aria-hidden="true">{effortDate(day.date, { weekday: "short" }).slice(0, 1)}</span></div>)}</div>;
}

export function effortWeekLabel(week: EffortWeek) {
  return `${effortDate(week.weekStart)} – ${effortDate(addEffortDays(week.weekStart, 6))}`;
}
