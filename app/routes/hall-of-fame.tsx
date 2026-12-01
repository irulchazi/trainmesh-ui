import { ArrowRight, CalendarDays, Info, Medal, Timer, Trophy } from "lucide-react";
import { Link, useRevalidator } from "react-router";
import type { Route } from "./+types/hall-of-fame";
import { PageIntro } from "../components/ui";
import { dataSource, isDemoMode } from "../lib/data-source";
import { formatDate, formatDistance, formatPace } from "../lib/format";
import { formatRecordTime } from "../lib/personal-bests";
import { useDistanceUnit } from "../lib/unit-context";

export function meta() {
  return [{ title: "Hall of Fame · TrainMesh" }];
}

export async function clientLoader({ request }: Route.ClientLoaderArgs) {
  return dataSource.getHallOfFame(request.signal);
}

export default function HallOfFame({ loaderData }: Pick<Route.ComponentProps, "loaderData">) {
  const { records, runningActivityCount, eligibleActivityCount } = loaderData;
  const { unit } = useDistanceUnit();
  const recordCount = records.filter((record) => record.effort !== null).length;

  return (
    <div className="page-stack">
      <PageIntro eyebrow="YOUR RUNNING RECORDS" title="Hall of Fame" description="Your fastest efforts. Your milestones to beat." action={<Link className="button button--outline" to="/activities">View activities<ArrowRight size={15} aria-hidden="true" /></Link>} />
      <section className="records-banner" aria-label="Personal best overview">
        <div className="records-banner-icon"><Trophy size={30} strokeWidth={1.6} aria-hidden="true" /></div>
        <div className="records-banner-copy"><p className="records-kicker">ALL-TIME PERSONAL BESTS</p><h2>Every second has a story.</h2><p>{runningActivityCount ? `From ${runningActivityCount} running ${runningActivityCount === 1 ? "activity" : "activities"} in your history.` : "Your first running record starts here."}</p></div>
        <div className="records-total"><strong>{recordCount}<span> / {records.length}</span></strong><span>distances achieved</span></div>
      </section>

      {!runningActivityCount && <div className="records-empty"><p>Import your runs to discover your personal bests.</p><Link className="text-link" to="/sources">Connect Garmin or import a FIT file<ArrowRight size={15} aria-hidden="true" /></Link></div>}

      <section className="records-grid" aria-label="Running personal bests">
        {records.map(({ label, distanceMeters, effort }) => (
          <article key={distanceMeters} className={`surface-card record-card${effort ? "" : " record-card--empty"}`} aria-label={`${label} personal best`}>
            <div className="record-heading"><span className="record-medal"><Medal size={23} strokeWidth={1.6} aria-hidden="true" /></span><span className="record-badge">{effort ? "PERSONAL BEST" : "NEXT MILESTONE"}</span></div>
            <h2>{label}</h2><p className="record-distance">{formatDistance(distanceMeters, unit, unit === "km" && distanceMeters % 1000 !== 0 ? 3 : 2)}</p>
            {effort ? <>
              <p className="record-time" aria-label={`Best time ${formatRecordTime(effort.elapsedSeconds)}`}>{formatRecordTime(effort.elapsedSeconds)}</p>
              <p className="record-pace"><Timer size={14} aria-hidden="true" />{formatPace(distanceMeters, effort.elapsedSeconds, unit)}<span>avg pace</span></p>
              <div className="record-source"><p><CalendarDays size={14} aria-hidden="true" />{formatDate(effort.startedAt, undefined, effort.timeZone)}</p><Link to={`/activities/${effort.activityId}`} aria-label={`View ${label} record activity: ${effort.activityTitle}`}><span>{effort.activityTitle}</span><ArrowRight size={16} aria-hidden="true" /></Link></div>
            </> : <>
              <p className="record-unset">No record yet</p><p className="record-hint">A recorded run covering this distance will unlock your PB.</p><div className="record-source"><span>Your next finish line awaits.</span></div>
            </>}
          </article>
        ))}
      </section>

      <aside className="records-method" aria-label="How personal bests are calculated"><Info size={18} aria-hidden="true" /><div><h2>How your records are measured</h2><p>{isDemoMode ? "Demo records are illustrative and use the average pace of sample runs. Importing in demo mode does not calculate real records." : "Your fastest recorded segment for each distance, including efforts within longer runs. Times use elapsed time, including pauses, with distance crossings interpolated between FIT samples. Recording gaps and distance resets are kept separate; summary-only activities cannot set a record."}</p>{!isDemoMode && <p>{eligibleActivityCount} of {runningActivityCount} running {runningActivityCount === 1 ? "activity has" : "activities have"} a qualifying recorded effort. Records update as activities are imported or deleted.</p>}</div></aside>
    </div>
  );
}

export function ErrorBoundary() {
  const revalidator = useRevalidator();
  function retry() { void revalidator.revalidate(); }
  return <div className="page-stack"><PageIntro eyebrow="YOUR RUNNING RECORDS" title="Hall of Fame" description="Your fastest efforts. Your milestones to beat." /><div className="surface-card records-empty"><p role="alert">Unable to load your personal bests. Please try again.</p><button className="button button--primary" type="button" disabled={revalidator.state === "loading"} onClick={retry}>{revalidator.state === "loading" ? "Loading…" : "Try again"}</button></div></div>;
}
