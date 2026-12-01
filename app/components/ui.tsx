import { Activity as ActivityIcon, ArrowRight, Bike, CircleHelp, Dumbbell, Footprints, Mountain, SportShoe, Waves, type LucideIcon } from "lucide-react";
import { Link } from "react-router";
import { formatDate, formatDistance, formatDurationCompact, formatPerformance } from "../lib/format";
import type { ActivitySummary, DistanceUnit, Sport } from "../lib/types";
import { activitySourceLabel } from "../lib/providers";

export function PageIntro({ eyebrow, title, description, action }: { eyebrow: string; title: string; description: string; action?: React.ReactNode }) {
  return (
    <div className="page-intro">
      <div><p className="eyebrow">{eyebrow}</p><h1>{title}</h1><p className="page-description">{description}</p></div>
      {action && <div className="page-intro-action">{action}</div>}
    </div>
  );
}

export function SectionTitle({ title, subtitle, action, id }: { title: string; subtitle?: string; action?: React.ReactNode; id?: string }) {
  return <div className="section-title"><div><h2 id={id}>{title}</h2>{subtitle && <p>{subtitle}</p>}</div>{action}</div>;
}

export function SportIcon({ sport, subSport }: { sport: Sport; subSport?: string | null }) {
  const normalize = (value: string) => value.toLowerCase().replace(/[\s-]+/g, "_");
  const sportTypes = [normalize(sport), ...(subSport ? [normalize(subSport)] : [])];
  const racketSports = new Set(["racket", "racquet", "tennis", "badminton", "padel", "squash", "pickleball", "racquetball", "table_tennis"]);
  const sportType = sportTypes.find((value) => racketSports.has(value) || ["strength", "strength_training", "hiking", "mountaineering"].includes(value)) ?? sportTypes[0];
  const isRacketSport = sportTypes.some((value) => racketSports.has(value));
  const Icon: LucideIcon = sportType === "running" ? SportShoe
    : sportType === "walking" ? Footprints
      : sportType === "cycling" ? Bike
        : sportType === "swimming" ? Waves
          : sportType === "hiking" || sportType === "mountaineering" ? Mountain
          : sportType === "strength" || sportType === "strength_training" ? Dumbbell
            : ActivityIcon;

  return (
    <span className={`sport-icon sport-icon--${sport}`}>
      {sportTypes[0] === "multisport" ? <MultisportIcon /> : isRacketSport ? <RacketIcon /> : <Icon size={19} strokeWidth={2} aria-hidden="true" />}
    </span>
  );
}

function MultisportIcon() {
  return (
    <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
      <circle cx="8" cy="8.5" r="5" />
      <circle cx="16" cy="8.5" r="5" />
      <circle cx="12" cy="15.5" r="5" />
    </svg>
  );
}

function RacketIcon() {
  return (
    <svg width="22" height="22" viewBox="0 0 32 32" fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <g transform="rotate(42 16 16)">
        <ellipse cx="16" cy="10" rx="6.7" ry="8.3" strokeWidth="2" />
        <path d="M12.5 3v14M16 1.7v16.6M19.5 3v14M10.7 5h10.6M9.5 8.3h13M9.5 11.7h13M10.7 15h10.6" strokeWidth="1" />
        <path d="M11.1 15.6c.5 3 1.7 5.1 3.4 7.1m6.4-7.1c-.5 3-1.7 5.1-3.4 7.1" strokeWidth="1.8" />
        <rect x="14.5" y="22" width="3" height="7.8" rx=".6" fill="currentColor" strokeWidth=".8" />
        <path d="M14 29.7h4" strokeWidth="1.8" />
      </g>
    </svg>
  );
}

export function ActivityRow({ activity, unit }: { activity: ActivitySummary; unit: DistanceUnit }) {
  return (
    <Link className="activity-row" to={`/activities/${activity.id}`}>
      <SportIcon sport={activity.sport} subSport={activity.subSport} />
      <span className="activity-row-main"><strong>{activity.title}</strong><small>{formatDate(activity.startedAt, { weekday: "short", month: "short", day: "numeric" }, activity.timeZone)} · {activity.device ?? "Unknown device"}{activity.sourceOrigins?.includes("garmin_personal_api") ? ` · ${activitySourceLabel(activity.sourceOrigins, activity.detailLevel)}` : ""}</small></span>
      <span className="activity-row-distance"><strong>{formatDistance(activity.distanceMeters, unit)}</strong><small>{formatDurationCompact(activity.activeSeconds)}</small></span>
      <span className="activity-row-pace">{formatPerformance(activity.sport, activity.distanceMeters, activity.activeSeconds, unit, activity.avgSpeedMps)}</span>
      <ArrowRight className="activity-row-arrow" size={18} aria-hidden="true" />
    </Link>
  );
}

export function EmptyState({ title, description }: { title: string; description: string }) {
  return <div className="empty-state"><CircleHelp size={25} strokeWidth={1.7} aria-hidden="true" /><h3>{title}</h3><p>{description}</p></div>;
}
