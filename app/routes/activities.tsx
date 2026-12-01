import { Search, SlidersHorizontal } from "lucide-react";
import { useEffect, useState, type ChangeEvent } from "react";
import type { Route as ActivitiesRoute } from "./+types/activities";
import { ActivityRow, EmptyState, PageIntro } from "../components/ui";
import { dataSource, isDemoMode } from "../lib/data-source";
import { sportLabel } from "../lib/format";
import type { ActivityFilter, ActivityPage } from "../lib/types";
import { useDistanceUnit } from "../lib/unit-context";

export function meta() {
  return [{ title: "Activities · TrainMesh" }];
}

export async function clientLoader() {
  return dataSource.listActivities();
}

const defaultFilter: ActivityFilter = { sport: "all", period: "all", query: "" };

export default function Activities({ loaderData }: ActivitiesRoute.ComponentProps) {
  const [filter, setFilter] = useState<ActivityFilter>(defaultFilter);
  const [page, setPage] = useState<ActivityPage>(loaderData);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const { unit } = useDistanceUnit();
  const activities = page.items;

  useEffect(() => {
    if (filter === defaultFilter) return;
    let active = true;
    const timer = window.setTimeout(() => {
      setLoading(true);
      setError("");
      void dataSource.listActivities(filter).then((next) => { if (active) setPage(next); }).catch((failure: unknown) => { if (active) setError(failure instanceof Error ? failure.message : "Unable to load activities."); }).finally(() => { if (active) setLoading(false); });
    }, 180);
    return () => { active = false; window.clearTimeout(timer); };
  }, [filter]);

  function handleSportChange(event: ChangeEvent<HTMLSelectElement>) {
    setFilter((current) => ({ ...current, sport: event.target.value as ActivityFilter["sport"] }));
  }

  function handlePeriodChange(event: ChangeEvent<HTMLSelectElement>) {
    setFilter((current) => ({ ...current, period: event.target.value as ActivityFilter["period"] }));
  }

  function handleQueryChange(event: ChangeEvent<HTMLInputElement>) {
    setFilter((current) => ({ ...current, query: event.target.value }));
  }

  async function loadMore() {
    if (!page.nextCursor) return;
    setLoading(true);
    try {
      const next = await dataSource.listActivities({ ...filter, cursor: page.nextCursor });
      setPage((current) => ({ ...next, items: [...current.items, ...next.items] }));
    } catch (failure) { setError(failure instanceof Error ? failure.message : "Unable to load activities."); }
    finally { setLoading(false); }
  }

  return (
    <div className="page-stack">
      {error && <p className="form-error" role="alert">{error}</p>}
      <PageIntro eyebrow="ACTIVITY LIBRARY" title="Every effort, accounted for." description={isDemoMode ? "Explore sample running and cycling history in one place." : "Explore every sport imported from your FIT activity files."} />
      <section className="surface-card library-card" aria-label="Activity library">
        <div className="library-header"><div><h2>Activity history</h2><p>{loading ? "Updating…" : `${activities.length} ${activities.length === 1 ? "activity" : "activities"} shown`}</p></div><div className="library-count">{page.total} total</div></div>
        <div className="filter-bar">
          <label className="search-field"><Search size={18} aria-hidden="true" /><span className="sr-only">Search activities</span><input type="search" placeholder="Search activities" value={filter.query} onChange={handleQueryChange} /></label>
          <div className="filter-selects"><SlidersHorizontal size={18} className="filter-icon" aria-hidden="true" /><label><span className="sr-only">Sport</span><select value={filter.sport} onChange={handleSportChange}><option value="all">All sports</option>{page.sports.map((sport) => <option key={sport} value={sport}>{sportLabel(sport)}</option>)}</select></label><label><span className="sr-only">Date range</span><select value={filter.period} onChange={handlePeriodChange}><option value="all">All time</option><option value="7d">Last 7 days</option><option value="30d">Last 30 days</option><option value="90d">Last 90 days</option></select></label></div>
        </div>
        <div className="activity-list activity-list--full">{activities.length ? activities.map((activity) => <ActivityRow key={activity.id} activity={activity} unit={unit} />) : <EmptyState title="No activities match" description="Try another sport, date range, or search term." />}</div>{page.nextCursor && <button className="button button--outline load-more" type="button" onClick={() => void loadMore()} disabled={loading}>Load more activities</button>}
      </section>
    </div>
  );
}
