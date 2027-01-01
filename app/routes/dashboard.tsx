import { ArrowRight, Clock3, Mountain, Route, Share, Sparkles } from "lucide-react";
import { useEffect, useMemo, useRef, useState, type ChangeEvent, type SubmitEvent } from "react";
import { Link } from "react-router";
import type { Route as DashboardRoute } from "./+types/dashboard";
import { TrainingShareDialog } from "../components/training-share-dialog";
import { ActivityRow, EmptyState, PageIntro, SectionTitle } from "../components/ui";
import { dataSource, isDemoMode } from "../lib/data-source";
import { dashboardRangeError, formatDashboardRange, type DashboardDateRange, type DashboardPeriod } from "../lib/dashboard";
import type { OverviewFilter } from "../lib/types";
import { formatChange, formatDate, formatDistance, formatDurationCompact, sportLabel } from "../lib/format";
import type { TrainingShareSummary } from "../lib/training-share";
import { useDistanceUnit } from "../lib/unit-context";

export function meta() {
  return [{ title: "Overview · TrainMesh" }, { name: "description", content: "Your Garmin training history, in one clear view." }];
}

export async function clientLoader({ request }: DashboardRoute.ClientLoaderArgs) {
  return dataSource.getOverview(undefined, request.signal);
}

export default function Dashboard({ loaderData }: DashboardRoute.ComponentProps) {
  const { unit } = useDistanceUnit();
  const [period, setPeriod] = useState<DashboardPeriod>("month");
  const [sport, setSport] = useState(loaderData.sport);
  const [overview, setOverview] = useState(loaderData);
  const [draftRange, setDraftRange] = useState<DashboardDateRange>(loaderData.range);
  const [rangeError, setRangeError] = useState("");
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState("");
  const [shareSummary, setShareSummary] = useState<TrainingShareSummary | null>(null);
  const controller = useRef<AbortController | null>(null);
  const requestId = useRef(0);
  const filterRef = useRef<OverviewFilter>({ period: "month", sport: loaderData.sport });
  useEffect(() => () => controller.current?.abort(), []);
  const selection = { period: overview.period, range: overview.range };
  const sports = useMemo(() => [...overview.sports].sort((a, b) => sportLabel(a).localeCompare(sportLabel(b))), [overview.sports]);
  const { current, previous, chartRange, trend, recent, activityCount } = overview;
  const maxDistance = Math.max(...trend.map((point) => point.distanceMeters ?? 0), 1);
  const rangeLabel = formatDashboardRange(selection.range);
  const chartRangeLabel = formatDashboardRange(chartRange);
  const title = selection.period === "week" ? "This week" : selection.period === "month" ? "This month" : selection.period === "year" ? "This year" : "Custom date range";
  const comparison = selection.period === "custom" ? "the previous period of the same length" : `last ${selection.period}`;
  const metrics = [
    {
      label: "Distance", Icon: Route, tone: "navy", value: formatDistance(current.distanceMeters, unit), unit: undefined,
      detail: current.distanceComplete && previous.distanceComplete ? formatChange(current.distanceMeters, previous.distanceMeters, selection.period) : "Partial distance data",
    },
    {
      label: "Active time", Icon: Clock3, tone: "blue", value: formatDurationCompact(current.durationSeconds), unit: undefined,
      detail: current.durationComplete && previous.durationComplete ? formatChange(current.durationSeconds, previous.durationSeconds, selection.period) : "Partial active time data",
    },
    {
      label: "Sessions", Icon: Sparkles, tone: "navy", value: String(current.sessions), unit: undefined,
      detail: formatChange(current.sessions, previous.sessions, selection.period),
    },
    {
      label: "Ascent", Icon: Mountain, tone: "navy", value: current.ascentMeters?.toLocaleString() ?? "—", unit: current.ascentMeters === null ? undefined : "m",
      detail: current.ascentMeters === null ? "No ascent data"
        : formatChange(current.ascentMeters, previous.ascentMeters ?? 0, selection.period, { showZeroBaselinePercent: true }),
    },
  ] as const;
  const canShareRange = selection.period === "custom" && !loading && !loadError && overview.sport === sport
    && selection.range.start === draftRange.start && selection.range.end === draftRange.end;
  const dailyChart = selection.period === "week" || selection.period === "month";
  const chartLabel = dailyChart ? "Daily distance" : selection.period === "year" ? "Monthly distance" : "Distance in selected range";
  const chartBarWidth = selection.period === "month" ? 18 : selection.period === "week" ? 36 : selection.period === "year" ? 24 : 48;

  async function updateOverview(filter: OverviewFilter) {
    filterRef.current = filter;
    controller.current?.abort();
    const nextController = new AbortController();
    controller.current = nextController;
    const id = ++requestId.current;
    setLoading(true);
    setLoadError("");
    try {
      const next = await dataSource.getOverview(filter, nextController.signal);
      if (id === requestId.current && !nextController.signal.aborted) setOverview(next);
    } catch (failure) {
      if (id === requestId.current && !nextController.signal.aborted) setLoadError(failure instanceof Error ? failure.message : "Unable to update your overview.");
    } finally {
      if (id === requestId.current && !nextController.signal.aborted) setLoading(false);
    }
  }

  function retryOverview() { void updateOverview(filterRef.current); }

  function handlePeriodChange(event: ChangeEvent<HTMLSelectElement>) {
    const next = event.target.value as DashboardPeriod;
    setPeriod(next);
    setRangeError("");
    if (next === "custom") setDraftRange(selection.range);
    else void updateOverview({ period: next, sport });
  }

  function handleSportChange(event: ChangeEvent<HTMLSelectElement>) {
    const next = event.target.value;
    setSport(next);
    void updateOverview({ ...filterRef.current, sport: next });
  }

  function handleDateChange(event: ChangeEvent<HTMLInputElement>) {
    const { name, value } = event.target;
    setDraftRange((currentRange) => ({ ...currentRange, [name]: value }));
    setRangeError("");
  }

  function applyDateRange(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    const error = dashboardRangeError(draftRange);
    setRangeError(error ?? "");
    if (!error) void updateOverview({ period: "custom", ...draftRange, sport });
  }

  function openSharePreview() {
    setShareSummary({
      range: selection.range,
      rangeLabel,
      sportLabel: overview.sport === "all" ? "All sports" : sportLabel(overview.sport),
      demo: isDemoMode,
      metrics,
    });
  }

  return (
    <div className="page-stack">
      <PageIntro
        eyebrow="TRAINING OVERVIEW"
        title="Your training, in focus."
        description={`A clear look at the work you've put in. ${formatDate(`${overview.today}T00:00:00Z`, { weekday: "long", month: "long", day: "numeric" }, "UTC")}`}
        action={<Link to="/activities" className="button button--outline">All activities <ArrowRight size={16} aria-hidden="true" /></Link>}
      />

      <section className="hero-panel" aria-label="Training overview introduction">
        <div className="hero-copy"><span className="hero-kicker"><Sparkles size={15} aria-hidden="true" /> YOUR TRAINING SPACE</span><h2>Every session adds<br />to the bigger picture.</h2><p>Follow every sport with one simple view of your activity history.</p><Link to="/sources" className="hero-link">Explore your sources <ArrowRight size={17} aria-hidden="true" /></Link></div>
        <div className="hero-visual" aria-hidden="true"><div className="hero-ring hero-ring--outer" /><div className="hero-ring hero-ring--middle" /><div className="hero-ring hero-ring--inner" /><div className="hero-visual-center"><Route size={30} strokeWidth={1.7} /><span>MOVE<br />FORWARD</span></div><span className="hero-ping hero-ping--one" /><span className="hero-ping hero-ping--two" /></div>
      </section>

      <section className="dashboard-summary" aria-labelledby="training-period-heading">
        <SectionTitle id="training-period-heading" title={title} subtitle={`Your activity, compared with ${comparison}.`} action={
          <div className="dashboard-filters">
            <label className="dashboard-period"><span className="sr-only">Overview date range</span><select value={period} onChange={handlePeriodChange}><option value="week">This week</option><option value="month">This month</option><option value="year">This year</option><option value="custom">Custom date range</option></select></label>
            <label className="dashboard-period"><span className="sr-only">Overview sport</span><select value={sport} onChange={handleSportChange}><option value="all">All sports</option>{sports.map((value) => <option key={value} value={value}>{sportLabel(value)}</option>)}</select></label>
          </div>
        } />
        {period === "custom" && <form className="custom-date-range" onSubmit={applyDateRange} noValidate>
          <label>Start date<input type="date" name="start" value={draftRange.start} onChange={handleDateChange} required aria-describedby={rangeError ? "dashboard-range-error" : undefined} /></label>
          <label>End date<input type="date" name="end" value={draftRange.end} onChange={handleDateChange} required aria-invalid={Boolean(rangeError)} aria-describedby={rangeError ? "dashboard-range-error" : undefined} /></label>
          <div className="custom-date-actions">
            <button type="submit" className="button button--primary">Apply range</button>
            {selection.period === "custom" && <button type="button" className="button button--outline" aria-haspopup="dialog" disabled={!canShareRange} onClick={openSharePreview}><Share size={16} aria-hidden="true" /> Share</button>}
          </div>
          {rangeError && <p className="form-error" id="dashboard-range-error" role="alert">{rangeError}</p>}
        </form>}
        <p className="dashboard-range-caption" role="status">{loading ? "Updating overview…" : rangeLabel}</p>
        {loadError && <p className="form-error" role="alert">{loadError} <button type="button" className="text-link" onClick={retryOverview}>Try again</button></p>}
        <div className="metric-grid" aria-busy={loading}>
          {metrics.map(({ label, Icon, tone, value, unit, detail }) => (
            <div className="metric-card" key={label}>
              <span className={`metric-icon metric-icon--${tone}`}><Icon size={20} aria-hidden="true" /></span>
              <span className="metric-label">{label}</span>
              <strong>{value}{unit && <> <small>{unit}</small></>}</strong>
              <span className="metric-change">{detail}</span>
            </div>
          ))}
        </div>
      </section>

      <div className="dashboard-lower-grid">
        <section className="surface-card chart-card" aria-labelledby="volume-heading">
          <SectionTitle id="volume-heading" title="Training volume" subtitle={`Distance · ${chartRangeLabel}`} />
          <div className="chart-legend"><span className="chart-legend-dot" /> {chartLabel}</div>
          <div className="training-chart-scroll">
            <div className={`weekly-bars${dailyChart ? " weekly-bars--daily" : selection.period === "year" ? " weekly-bars--monthly" : ""}`} style={{ minWidth: `${trend.length * chartBarWidth}px` }} role="img" aria-label={`${chartLabel}, ${chartRangeLabel}: ${trend.map((point) => `${formatDashboardRange(point)}, ${formatDistance(point.distanceMeters, unit)}`).join("; ")}`}>
              {trend.map((point, index) => {
                const isCurrent = dailyChart ? point.start === overview.today : index === trend.length - 1;
                return (
                  <div className="weekly-bar-group" key={point.start} title={`${formatDashboardRange(point)}: ${formatDistance(point.distanceMeters, unit)}`}>
                    {point.distanceMeters !== null && point.distanceMeters > 0 && <span className="weekly-bar-value">{formatDistance(point.distanceMeters, unit, 0)}</span>}
                    <div className={`weekly-bar${isCurrent ? " weekly-bar--current" : ""}`} style={{ height: `${point.distanceMeters === null ? 0 : Math.max(0, (point.distanceMeters / maxDistance) * 160)}px` }} />
                    <span className="weekly-bar-label">{point.label}{!point.distanceComplete && " *"}</span>
                  </div>
                );
              })}
            </div>
          </div>
          <p className="chart-footnote">{isDemoMode ? "Sample Garmin activities" : "Imported activities"} · {unit === "mi" ? "miles" : "kilometers"}{trend.some((point) => !point.distanceComplete) && " · * partial distance data"}</p>
        </section>

        <section className="surface-card focus-card" aria-labelledby="focus-heading">
          <div className="focus-top"><span className="focus-label">THE BIG PICTURE</span><span className="focus-icon"><Route size={20} aria-hidden="true" /></span></div>
          <h2 id="focus-heading">A more connected way to train.</h2>
          <p>Keep your activities organized, see your momentum, and make sense of your training at a glance.</p>
          <div className="focus-divider" />
          <div className="focus-stat"><span>Sessions in range</span><strong>{current.sessions}</strong></div>
          <div className="focus-stat"><span>{isDemoMode ? "Activities in preview" : "Imported activities"}</span><strong>{activityCount}</strong></div>
          <div className="focus-stat"><span>Source</span><strong>Garmin</strong></div>
        </section>
      </div>

      <section className="surface-card recent-card" aria-labelledby="recent-heading">
        <SectionTitle id="recent-heading" title="Recent activities" subtitle="Your latest training sessions in the selected range" action={<Link className="text-link" to="/activities">View all <ArrowRight size={16} aria-hidden="true" /></Link>} />
        <div className="activity-list">{recent.length ? recent.map((activity) => <ActivityRow key={activity.id} activity={activity} unit={unit} />) : <EmptyState title="No activities in this range" description="Choose another date range or sport to see your training sessions." />}</div>
      </section>
      {shareSummary && <TrainingShareDialog summary={shareSummary} onClose={() => setShareSummary(null)} />}
    </div>
  );
}
