import { ArrowRight, Check, CheckCircle2, CircleAlert, CloudUpload, Download, FileUp, Link2, RefreshCw, ShieldCheck, Trash2, X } from "lucide-react";
import { useCallback, useEffect, useRef, useState, type ChangeEvent, type DragEvent, type FormEvent } from "react";
import { Link } from "react-router";
import type { Route as SourcesRoute } from "./+types/sources";
import { PageIntro, SectionTitle } from "../components/ui";
import { GarminConnectionCard } from "../components/garmin-connection";
import { dataSource, isDemoMode } from "../lib/data-source";
import { validateFitFile, demoDataSource } from "../lib/demo-data-source";
import { formatDate, formatDistance, formatDuration } from "../lib/format";
import { garminProvider } from "../lib/providers";
import type { DuplicateCandidate, ImportJob, ProviderConnection } from "../lib/types";

export function meta() {
  return [{ title: "Sources & imports · TrainMesh" }];
}

export async function clientLoader() {
  const [connection, imports, duplicates] = await Promise.all([
    dataSource.getConnection(garminProvider.id),
    dataSource.listImports(),
    dataSource.listDuplicates(),
  ]);
  return { connection, imports, duplicates };
}

function statusLabel(job: ImportJob) {
  if (isDemoMode) {
    if (job.status === "complete") return "Preview complete";
    if (job.status === "failed") return "Preview failed";
    return "Processing preview";
  }
  if (job.status === "complete") return "Imported";
  if (job.status === "failed") return "Failed";
  if (job.status === "queued") return "Queued";
  if (job.status === "deleting") return "Deleting";
  return "Processing";
}

export default function Sources({ loaderData }: SourcesRoute.ComponentProps) {
  const [connection, setConnection] = useState<ProviderConnection>(loaderData.connection);
  const [imports, setImports] = useState<ImportJob[]>(loaderData.imports.items);
  const [nextCursor, setNextCursor] = useState(loaderData.imports.nextCursor);
  const [timeZone, setTimeZone] = useState("");
  const [duplicates, setDuplicates] = useState<DuplicateCandidate[]>(loaderData.duplicates);
  const [busy, setBusy] = useState(false);
  const [file, setFile] = useState<File | null>(null);
  const [dragging, setDragging] = useState(false);
  const [simulateFailure, setSimulateFailure] = useState(false);
  const [message, setMessage] = useState("");
  const [fileError, setFileError] = useState("");
  const fileInputRef = useRef<HTMLInputElement>(null);
  const refreshSyncedImports = useCallback(async () => {
    const [page, candidates] = await Promise.all([dataSource.listImports(), dataSource.listDuplicates()]);
    setImports(page.items); setNextCursor(page.nextCursor); setDuplicates(candidates);
  }, []);

  useEffect(() => {
    if (!imports.some((job) => job.status === "queued" || job.status === "processing" || job.status === "deleting")) return;
    let active = true;
    const timer = window.setInterval(() => {
      const pending = imports.filter((job) => job.status === "queued" || job.status === "processing");
      void Promise.all([Promise.all(pending.map((job) => dataSource.getImport(job.id))), dataSource.listDuplicates()]).then(([updates, nextDuplicates]) => {
        if (active) {
          const byId = new Map(updates.filter((job) => job !== null).map((job) => [job.id, job]));
          const removed = new Set(pending.filter((job) => !byId.has(job.id)).map((job) => job.id));
          setImports((current) => current.filter((job) => !removed.has(job.id)).map((job) => byId.get(job.id) ?? job));
          setDuplicates(nextDuplicates);
        }
      }).catch((error: unknown) => { if (active) setMessage(error instanceof Error ? error.message : "Unable to refresh import status."); });
    }, isDemoMode ? 400 : 1500);
    return () => { active = false; window.clearInterval(timer); };
  }, [imports]);

  async function handleConnection() {
    setBusy(true);
    setMessage("");
    try {
      const result = await dataSource.beginConnection(garminProvider.id);
      if (result.kind === "oauth-redirect") { window.location.assign(result.authorizationUrl); return; }
      setConnection(result.connection);
      setMessage(result.kind === "demo-connected" ? "Demo connection active. No Garmin account was accessed." : result.connection.message ?? "Garmin API sync is unavailable.");
    } catch { setMessage("The connection could not be changed. Please try again."); }
    finally { setBusy(false); }
  }

  function selectFile(nextFile: File | null) {
    setFileError(""); setMessage("");
    if (!nextFile) { setFile(null); return; }
    const error = validateFitFile(nextFile);
    if (error) { setFile(null); if (fileInputRef.current) fileInputRef.current.value = ""; setFileError(error); return; }
    setFile(nextFile);
  }

  function clearFile() { setFile(null); if (fileInputRef.current) fileInputRef.current.value = ""; }

  async function handleImport(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!file) { setFileError(`Choose a .fit file to ${isDemoMode ? "preview" : "import"}.`); return; }
    setFileError(""); setMessage(""); setBusy(true);
    try {
      const job = await dataSource.createImport(file, simulateFailure, timeZone.trim() || undefined);
      setImports((current) => [job, ...current.filter((item) => item.id !== job.id)]);
      setMessage(isDemoMode ? "Preview started. The selected file was not uploaded, read, or saved." : job.duplicate ? "This exact file was already imported." : "Upload complete. FIT processing has started.");
      clearFile(); setSimulateFailure(false);
    } catch (error) { setFileError(error instanceof Error ? error.message : "Unable to import this file."); }
    finally { setBusy(false); }
  }

  function handleResetDemo() {
    demoDataSource.reset(); setConnection({ providerId: garminProvider.id, status: "disconnected" }); setImports([]); setNextCursor(null); setDuplicates([]); setSimulateFailure(false); setFileError(""); clearFile(); setMessage("Demo connection and import previews cleared from this browser.");
  }

  async function retryImport(job: ImportJob) {
    try { const next = await dataSource.retryImport(job.id); setImports((current) => current.map((item) => item.id === next.id ? next : item)); }
    catch (error) { setMessage(error instanceof Error ? error.message : "Retry failed."); }
  }

  async function deleteImport(job: ImportJob) {
    if (!window.confirm("Delete this source? Linked activities will be recalculated from their remaining sources.")) return;
    try {
      await dataSource.deleteImport(job.id);
      setImports((current) => current.filter((item) => item.id !== job.id));
      setDuplicates(await dataSource.listDuplicates());
      setMessage("Import deletion queued.");
    } catch (error) { setMessage(error instanceof Error ? error.message : "Unable to delete the import."); }
  }

  async function resolveDuplicate(candidate: DuplicateCandidate, action: "link" | "keep_separate") {
    try {
      await dataSource.resolveDuplicate(candidate.id, action);
      setDuplicates(await dataSource.listDuplicates());
      const page = await dataSource.listImports();
      setImports(page.items); setNextCursor(page.nextCursor);
      setMessage(action === "link" ? "Activity sources linked." : "Activities kept separate.");
    } catch (error) { setMessage(error instanceof Error ? error.message : "Unable to resolve these activities."); }
  }

  async function loadMoreImports() {
    if (!nextCursor) return;
    setBusy(true);
    try {
      const page = await dataSource.listImports(nextCursor);
      setImports((current) => [...current, ...page.items.filter((job) => !current.some((item) => item.id === job.id))]);
      setNextCursor(page.nextCursor);
    } catch (error) { setMessage(error instanceof Error ? error.message : "Unable to load import history."); }
    finally { setBusy(false); }
  }

  const connectionLabel = isDemoMode ? connection.status === "connected" ? "Demo connected" : "Not connected" : "API unavailable";
  return (
    <div className="page-stack">
      <PageIntro eyebrow="DATA SOURCES" title="Your activities, connected." description={isDemoMode ? "Manage your Garmin activity source and preview FIT imports." : "Connect your Garmin Personal API key or import an original FIT activity file."} action={isDemoMode ? <button className="button button--outline" type="button" onClick={handleResetDemo}>Reset preview</button> : undefined} />
      <div className="demo-callout" role="note"><span className="demo-callout-icon"><CircleAlert size={20} aria-hidden="true" /></span><div><strong>{isDemoMode ? "Interactive demo" : "Your history, automatically"}</strong><p>{isDemoMode ? "Garmin OAuth is not active, and selected FIT files stay in your browser without being parsed or uploaded." : "Connect with your own key to import all available Garmin activity history and sync hourly. Manual FIT imports are always available."}</p></div></div>
      <div className="source-grid">
        {!isDemoMode ? <GarminConnectionCard connection={connection} onChange={setConnection} onImportsChanged={refreshSyncedImports} /> : <section className="surface-card source-card" aria-label="Garmin connection">
          <div className="source-card-top"><span className="source-logo" style={{ backgroundColor: garminProvider.accent }}>G</span><span className={`status-badge status-badge--${connection.status}`}><span />{connectionLabel}</span></div>
          <h2>{garminProvider.name}</h2><p>{garminProvider.description}</p>
          <div className="source-capabilities"><span><Check size={15} aria-hidden="true" /> Activity history</span><span><Check size={15} aria-hidden="true" /> All FIT sports</span><span><Check size={15} aria-hidden="true" /> Multisport files</span></div>
          <div className="source-card-actions"><button className="button button--primary" type="button" onClick={handleConnection} disabled={busy || !isDemoMode}><Link2 size={17} aria-hidden="true" />{isDemoMode ? "Preview connection" : "Garmin API unavailable"}</button></div>
          <p className="source-footnote"><ShieldCheck size={15} aria-hidden="true" /> Provider credentials and OAuth exchange remain on the backend.</p>
        </section>}
        <section className="surface-card import-card" aria-label="FIT file import">
          <div className="import-card-head"><span className="import-icon"><FileUp size={24} aria-hidden="true" /></span><span className="eyebrow">MANUAL IMPORT</span></div>
          <h2>Have a Garmin FIT file?</h2><p>{isDemoMode ? "Preview the import flow for an original activity file." : "Upload an original activity file for secure background processing."}</p>
          <form onSubmit={handleImport}>
            {!isDemoMode && <label className="input-help">Activity time zone (optional)<input aria-label="Activity time zone" placeholder="Use profile time zone" value={timeZone} onChange={(event) => setTimeZone(event.target.value)} /><span>Use an IANA name such as Asia/Jakarta. Leave empty to use your profile.</span></label>}
            <div className={`drop-zone${dragging ? " drop-zone--active" : ""}`} onDragOver={(event: DragEvent<HTMLDivElement>) => { event.preventDefault(); setDragging(true); }} onDragLeave={(event: DragEvent<HTMLDivElement>) => { event.preventDefault(); setDragging(false); }} onDrop={(event: DragEvent<HTMLDivElement>) => { event.preventDefault(); setDragging(false); selectFile(event.dataTransfer.files[0] ?? null); }}>
              <CloudUpload size={29} strokeWidth={1.8} aria-hidden="true" /><strong>{file ? file.name : "Drop a .fit file here"}</strong><span>{file ? isDemoMode ? "Selected for demo preview · file contents stay local" : "Ready for secure upload" : "or choose one from your device"}</span><label className="button button--small button--outline" htmlFor="fit-file">Choose FIT file</label><input id="fit-file" ref={fileInputRef} type="file" accept=".fit" onChange={(event: ChangeEvent<HTMLInputElement>) => selectFile(event.target.files?.[0] ?? null)} aria-describedby="fit-help" />
            </div>
            <p className="input-help" id="fit-help">Maximum file size: 20 MiB.</p>{file && <button className="clear-file" type="button" onClick={clearFile}><X size={14} aria-hidden="true" /> Clear selection</button>}{fileError && <p className="form-error" role="alert">{fileError}</p>}{isDemoMode && <label className="demo-checkbox"><input type="checkbox" checked={simulateFailure} onChange={(event) => setSimulateFailure(event.target.checked)} /> Simulate an import error</label>}<button className="button button--primary import-submit" type="submit" disabled={busy}>{isDemoMode ? "Preview import" : "Import FIT file"} <ArrowRight size={17} aria-hidden="true" /></button>
          </form>
        </section>
      </div>
      {message && <p className="action-message" role="status">{message}</p>}
      {duplicates.length > 0 && <section className="surface-card history-card" aria-label="Possible duplicate activities"><SectionTitle title="Possible duplicates" subtitle="Review similar workouts; TrainMesh never merges these automatically." /><div className="import-history">{duplicates.map((candidate) => <div className="duplicate-row" key={candidate.id}><div><strong>{candidate.activity.title}</strong><small>{candidate.candidate.title} · {formatDate(candidate.activity.startedAt, { dateStyle: "medium", timeStyle: "short" }, candidate.activity.timeZone)} / {formatDate(candidate.candidate.startedAt, { dateStyle: "medium", timeStyle: "short" }, candidate.candidate.timeZone)}</small><small>Elapsed: {formatDuration(candidate.activity.elapsedSeconds)} / {formatDuration(candidate.candidate.elapsedSeconds)} · Distance: {formatDistance(candidate.activity.distanceMeters, "km")} / {formatDistance(candidate.candidate.distanceMeters, "km")}</small><small>Devices: {candidate.activity.device ?? "Unknown"} / {candidate.candidate.device ?? "Unknown"}</small></div><div className="inline-actions"><button className="button button--small button--primary" type="button" onClick={() => void resolveDuplicate(candidate, "link")}>Link sources</button><button className="button button--small button--outline" type="button" onClick={() => void resolveDuplicate(candidate, "keep_separate")}>Keep separate</button></div></div>)}</div></section>}
      <section className="surface-card history-card" aria-label={isDemoMode ? "Import preview history" : "Import history"}><SectionTitle title={isDemoMode ? "Import previews" : "Activity imports"} subtitle={isDemoMode ? "Only file names and demo statuses are saved in this browser" : "Original files are private and status is durable across restarts"} />{imports.length ? <div className="import-history">{imports.map((job) => <div className="import-history-row" key={job.id}><span className="import-history-icon"><FileUp size={19} aria-hidden="true" /></span><span className="import-history-main"><strong>{job.fileName}</strong><small>{job.origin === "garmin_personal_api" ? job.mediaType === "application/json" ? "Garmin summary" : "Garmin FIT" : "Uploaded FIT"}</small><small>{formatDate(job.createdAt)} · {(job.sizeBytes / 1024).toFixed(0)} KB{isDemoMode ? " · no file data stored" : job.timeZone ? ` · ${job.timeZone}${job.timeZoneInferred ? " (profile)" : " (override)"}` : ""}</small>{job.errorMessage && <small className="import-error">{job.errorMessage}</small>}</span><span className={`import-state import-state--${job.status}`}>{job.status === "complete" ? <CheckCircle2 size={16} aria-hidden="true" /> : job.status === "failed" ? <CircleAlert size={16} aria-hidden="true" /> : <RefreshCw className="spin" size={16} aria-hidden="true" />}{statusLabel(job)}</span>{!isDemoMode && <span className="import-actions">{job.activityId && <Link to={`/activities/${job.activityId}`} className="icon-button" aria-label={`Open ${job.fileName}`}><ArrowRight size={16} /></Link>}<a className="icon-button" href={`/api/imports/${job.id}/download`} aria-label={`Download ${job.fileName}`}><Download size={16} /></a>{job.status === "failed" && job.errorCode && ["parse_timeout", "internal_error"].includes(job.errorCode) && <button className="icon-button" type="button" onClick={() => void retryImport(job)} aria-label={`Retry ${job.fileName}`}><RefreshCw size={16} /></button>}<button className="icon-button" type="button" onClick={() => void deleteImport(job)} aria-label={`Delete ${job.fileName}`}><Trash2 size={16} /></button></span>}</div>)}</div> : <div className="import-history-empty"><FileUp size={22} aria-hidden="true" /><p>{isDemoMode ? "No import previews yet. Select a FIT file above to try the flow." : "No FIT imports yet. Upload an activity file above."}</p></div>}</section>
      {nextCursor && <button className="button button--outline load-more" type="button" disabled={busy} onClick={() => void loadMoreImports()}>Load more imports</button>}
    </div>
  );
}
