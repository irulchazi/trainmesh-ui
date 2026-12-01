import { ArrowLeft, ArrowRight, CalendarDays, ChevronLeft, ChevronRight } from "lucide-react";
import { Link, useNavigation, useRevalidator, useSearchParams } from "react-router";
import type { Route } from "./+types/calendar";
import { PageIntro } from "../components/ui";
import { calendarHours, calendarSelection, calendarSportClass, calendarTotal, calendarUrl, calendarWeeks, MONTH_NAMES, monthCells, monthDays, type CalendarTotal } from "../lib/calendar";
import { dataSource } from "../lib/data-source";
import { formatDistance, formatDurationCompact, sportLabel } from "../lib/format";
import { useDistanceUnit } from "../lib/unit-context";

export function meta() {
  return [{ title: "Training Calendar · TrainMesh" }];
}

export async function clientLoader({ request }: Route.ClientLoaderArgs) {
  const { year } = calendarSelection(new URL(request.url).search);
  return dataSource.getCalendar(year, request.signal);
}

function VolumeBars({ points, label, miniature = false }: { points: (CalendarTotal & { date: string })[]; label: string; miniature?: boolean }) {
  const maximum = Math.max(1, ...points.map((point) => point.durationSeconds ?? 0));
  return (
    <svg className={`calendar-bars${miniature ? " calendar-bars--mini" : ""}`} viewBox={`0 0 ${points.length * 10} 80`} preserveAspectRatio="none" role="img" aria-label={label}>
      {points.map((point, index) => (
        <rect key={point.date} className={point.durationSeconds === null ? "calendar-bar--unknown" : undefined} x={index * 10 + 1} y={80 - (point.activities ? Math.max(3, (point.durationSeconds ?? 0) / maximum * 74) : 0)} width="7" height={point.activities ? Math.max(3, (point.durationSeconds ?? 0) / maximum * 74) : 0} rx=".7">
          <title>{point.date}: {point.activities} {point.activities === 1 ? "activity" : "activities"}, {point.durationSeconds === null ? "active time unavailable" : formatDurationCompact(point.durationSeconds)}</title>
        </rect>
      ))}
    </svg>
  );
}

function CalendarStats({ total }: { total: CalendarTotal }) {
  const { unit } = useDistanceUnit();
  return <dl className="calendar-stats" aria-label="Training totals">
    <div><dt>Hours</dt><dd>{calendarHours(total.durationSeconds)}</dd></div>
    <div><dt>{unit === "km" ? "Kilometers" : "Miles"}</dt><dd>{total.distanceMeters === null ? "—" : formatDistance(total.distanceMeters, unit).split(" ")[0]}</dd></div>
    <div><dt>Active days</dt><dd>{total.activeDays.toLocaleString("en-US")}</dd></div>
    <div><dt>Activities</dt><dd>{total.activities.toLocaleString("en-US")}</dd></div>
  </dl>;
}

export default function TrainingCalendar({ loaderData }: Pick<Route.ComponentProps, "loaderData">) {
  const { year, today, activities } = loaderData;
  const [params] = useSearchParams();
  const navigation = useNavigation();
  const { month } = calendarSelection(params.toString());
  const months = MONTH_NAMES.map((name, index) => {
    const days = monthDays(year, index + 1, activities);
    return { name, month: index + 1, days, total: calendarTotal(days.flatMap((day) => day.entries)) };
  });
  const selected = month === undefined ? undefined : months[month - 1];
  const total = selected?.total ?? calendarTotal(activities);
  const points = selected?.days ?? calendarWeeks(year, months.flatMap((item) => item.days));
  const cells = selected ? monthCells(year, selected.month, selected.days) : [];
  const previousYear = selected?.month === 1 ? year - 1 : year;
  const nextYear = selected?.month === 12 ? year + 1 : year;
  const previousMonth = selected ? (selected.month === 1 ? 12 : selected.month - 1) : undefined;
  const nextMonth = selected ? (selected.month === 12 ? 1 : selected.month + 1) : undefined;
  const isCurrentMonth = today.startsWith(`${year}-${String(month).padStart(2, "0")}`);

  return (
    <div className="page-stack training-calendar">
      <PageIntro eyebrow="YOUR TRAINING, DAY BY DAY" title="Training Calendar" description="Every session. Every month. Your progress at a glance." action={<Link className="button button--outline" to={calendarUrl(Number(today.slice(0, 4)), Number(today.slice(5, 7)))}><CalendarDays size={16} aria-hidden="true" />This month</Link>} />

      <div className="calendar-toolbar">
        <nav className="calendar-period" aria-label="Calendar period">
          {selected && <Link className="calendar-year-back" to={calendarUrl(year)} aria-label={`Back to ${year} year overview`}><ArrowLeft size={15} aria-hidden="true" />{year}</Link>}
          {(selected ? previousYear >= 1900 : year > 1900) && <Link className="icon-button" to={calendarUrl(selected ? previousYear : year - 1, previousMonth)} aria-label={selected ? "Previous month" : "Previous year"}><ChevronLeft size={19} aria-hidden="true" /></Link>}
          <h2>{selected ? `${selected.name} ${year}` : year}</h2>
          {(selected ? nextYear <= 9998 : year < 9998) && <Link className="icon-button" to={calendarUrl(selected ? nextYear : year + 1, nextMonth)} aria-label={selected ? "Next month" : "Next year"}><ChevronRight size={19} aria-hidden="true" /></Link>}
        </nav>
        <span className="calendar-view-hint">{navigation.state !== "idle" ? <span role="status">Updating calendar…</span> : selected ? "Select an activity to see its details" : "Select a month to explore your activities"}</span>
      </div>

      <section className="surface-card calendar-summary" aria-label={`${selected ? `${selected.name} ` : ""}${year} training summary`}>
        <div className="calendar-volume"><div className="calendar-volume-heading"><span>{selected ? "DAILY" : "WEEKLY"} TRAINING VOLUME</span><span>{points.length} {selected ? "days" : "weeks"}</span></div><VolumeBars points={points} label={`${selected ? "Daily" : "Weekly"} active hours for ${selected ? `${selected.name} ` : ""}${year}`} /><div className="calendar-volume-axis"><span>{selected ? "1" : "Jan"}</span><span>Active time</span><span>{selected ? selected.days.length : "Dec"}</span></div></div>
        <CalendarStats total={total} />
      </section>

      {total.activities === 0 && <div className="calendar-empty" role="status"><CalendarDays size={22} aria-hidden="true" /><div><h3>No activities {selected ? `in ${selected.name}` : `in ${year}`}</h3><p>Choose another {selected ? "month" : "year"} or <Link to="/sources">import an activity</Link> to fill your calendar.</p></div></div>}

      {selected ? <section className="calendar-month" aria-label={`${selected.name} ${year} activities`}>
        <div className="calendar-month-heading"><div className="calendar-legend"><span className="calendar-legend-dot calendar-sport--running" />Running<span className="calendar-legend-dot calendar-sport--cycling" />Cycling<span className="calendar-legend-dot calendar-sport--swimming" />Swimming<span className="calendar-legend-dot calendar-sport--other" />Other</div><span className="calendar-scroll-hint">Scroll to see all days →</span></div>
        {/* A focusable scroll region allows keyboard users to reach every weekday. */}
        {/* eslint-disable-next-line jsx-a11y/no-noninteractive-tabindex */}
        <div className="calendar-table-scroll" role="region" aria-label="Monthly activity calendar, scroll horizontally on small screens" tabIndex={0}>
          <table className="calendar-table"><caption className="sr-only">{selected.name} {year}. Activities are shown on their recorded local dates.</caption>
            <thead><tr>{["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"].map((day) => <th scope="col" key={day}><abbr title={day}>{day.slice(0, 3)}</abbr></th>)}</tr></thead>
            <tbody>{Array.from({ length: cells.length / 7 }, (_, week) => <tr key={cells[week * 7].date}>{cells.slice(week * 7, week * 7 + 7).map((cell) => <td key={cell.date} className={`${cell.inMonth ? "" : "calendar-day--outside"}${cell.date === today ? " calendar-day--today" : ""}`}>
              <time className="calendar-day-number" dateTime={cell.date} aria-current={cell.date === today ? "date" : undefined} aria-label={new Intl.DateTimeFormat("en-US", { timeZone: "UTC", dateStyle: "full" }).format(new Date(`${cell.date}T00:00:00Z`))}>{Number(cell.date.slice(8, 10))}</time>
              {cell.entries.map((activity) => <Link key={activity.id} className={`calendar-activity calendar-sport--${calendarSportClass(activity.sport)}`} to={`/activities/${encodeURIComponent(activity.id)}`} aria-label={`${activity.title}, ${sportLabel(activity.sport)}`}><span className="calendar-activity-title">{activity.title}</span><span className="calendar-activity-meta">{sportLabel(activity.sport)} · {formatDurationCompact(activity.activeSeconds)}</span></Link>)}
            </td>)}</tr>)}</tbody>
          </table>
        </div>
        {!isCurrentMonth && <Link className="text-link calendar-back-link" to={calendarUrl(year)}><ArrowLeft size={14} aria-hidden="true" />Back to year overview</Link>}
      </section> : <section className="calendar-months" aria-label={`${year} months`}>
        {months.map((item) => <Link key={item.month} to={calendarUrl(year, item.month)} className={`calendar-month-card${today.startsWith(`${year}-${String(item.month).padStart(2, "0")}`) ? " calendar-month-card--current" : ""}`} aria-label={`View ${item.name} ${year}, ${item.total.activities} ${item.total.activities === 1 ? "activity" : "activities"}`}>
          <div className="calendar-month-card-heading"><h3>{item.name.slice(0, 3).toUpperCase()}</h3><ArrowRight size={16} aria-hidden="true" /></div>
          <div className="calendar-month-hours"><strong>{calendarHours(item.total.durationSeconds)}</strong><span>HOURS</span></div>
          <VolumeBars miniature points={item.days} label={`Daily active hours for ${item.name} ${year}`} />
          <div className="calendar-month-card-footer"><span>{item.total.activities} {item.total.activities === 1 ? "activity" : "activities"}</span><span>Explore month<ArrowRight size={12} aria-hidden="true" /></span></div>
        </Link>)}
      </section>}

      <p className="calendar-footnote">Activities use their recorded local dates. Hours use active time; unavailable totals appear as —.</p>
    </div>
  );
}

export function ErrorBoundary() {
  const revalidator = useRevalidator();
  function retry() { void revalidator.revalidate(); }
  return <div className="page-stack"><PageIntro eyebrow="YOUR TRAINING, DAY BY DAY" title="Training Calendar" description="Every session. Every month. Your progress at a glance." /><div className="surface-card records-empty"><p role="alert">Unable to load your calendar. Please try again.</p><button className="button button--primary" type="button" disabled={revalidator.state === "loading"} onClick={retry}>{revalidator.state === "loading" ? "Loading…" : "Try again"}</button></div></div>;
}
