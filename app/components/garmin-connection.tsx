import { RefreshCw, ShieldCheck, Trash2 } from "lucide-react";
import { useEffect, useState, type FormEvent } from "react";
import { dataSource } from "../lib/data-source";
import { garminPersonalKeyUrl, garminProvider } from "../lib/providers";
import type { GarminSyncItemPage, ProviderConnection } from "../lib/types";

const labels = { connected: "Connected", disconnected: "Not connected", needs_key: "Key needs replacement", unavailable: "Unavailable" };
const syncLabels = { queued: "Sync queued", processing: "Syncing activities", complete: "Sync complete", partial: "Sync completed with errors", failed: "Sync failed", cancelled: "Sync stopped" };

function dateLabel(value?: string | null) {
  return value ? new Date(value).toLocaleString() : "Not yet";
}

export function GarminConnectionCard({ connection, onChange, onImportsChanged }: {
  connection: ProviderConnection;
  onChange: (connection: ProviderConnection) => void;
  onImportsChanged: () => Promise<void>;
}) {
  const [apiKey, setApiKey] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [issues, setIssues] = useState<(GarminSyncItemPage & { runId: string }) | null>(null);
  const run = connection.latestSync;
  const syncing = run?.status === "queued" || run?.status === "processing";

  useEffect(() => {
    if (connection.status !== "connected") return;
    let active = true;
    let pending = false;
    const timer = window.setInterval(() => {
      if (pending) return;
      pending = true;
      void dataSource.getConnection("garmin").then(async (next) => {
        if (!active) return;
        onChange(next);
        if (next.latestSync && ["complete", "partial", "failed"].includes(next.latestSync.status)) setMessage("");
        if (syncing || next.latestSync?.id !== run?.id) await onImportsChanged();
      }).catch((reason: unknown) => {
        if (active) setError(reason instanceof Error ? reason.message : "Unable to refresh Garmin status.");
      }).finally(() => { pending = false; });
    }, syncing ? 1500 : 15_000);
    return () => { active = false; window.clearInterval(timer); };
  }, [connection.status, syncing, run?.id, onChange, onImportsChanged]);

  async function saveKey(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!apiKey.trim()) { setError("Enter your Garmin Personal API key."); return; }
    setBusy(true); setError(""); setMessage("");
    const submitted = apiKey.trim();
    setApiKey("");
    try {
      onChange(await dataSource.saveGarminKey(submitted));
      setIssues(null);
      setMessage("Key saved securely. Your full activity history is queued for import.");
    } catch (reason) { setError(reason instanceof Error ? reason.message : "Unable to save your key."); }
    finally { setBusy(false); }
  }

  async function syncNow() {
    setBusy(true); setError(""); setMessage("");
    try {
      const next = await dataSource.syncGarmin();
      onChange({ ...connection, latestSync: next });
      setIssues(null);
    } catch (reason) { setError(reason instanceof Error ? reason.message : "Unable to start synchronization."); }
    finally { setBusy(false); }
  }

  async function disconnect() {
    setBusy(true); setApiKey(""); setError(""); setMessage("");
    try {
      onChange(await dataSource.disconnect("garmin"));
      setMessage("Garmin disconnected and the saved key removed. Imported history is kept.");
    } catch (reason) { setError(reason instanceof Error ? reason.message : "Unable to disconnect Garmin."); }
    finally { setBusy(false); }
  }

  async function loadIssues() {
    if (!run) return;
    setBusy(true); setError("");
    try {
      const cursor = issues?.runId === run.id ? issues.nextCursor ?? undefined : undefined;
      const page = await dataSource.getGarminSyncItems(run.id, cursor);
      setIssues({ ...page, runId: run.id, items: cursor && issues ? [...issues.items, ...page.items] : page.items });
    } catch (reason) { setError(reason instanceof Error ? reason.message : "Unable to load sync issues."); }
    finally { setBusy(false); }
  }

  return (
    <section className="surface-card source-card garmin-connection" aria-label="Garmin connection">
      <div className="source-card-top"><span className="source-logo" style={{ backgroundColor: garminProvider.accent }}>G</span><span className={`status-badge status-badge--${connection.status}`}><span />{labels[connection.status]}</span></div>
      <h2>{garminProvider.name}</h2>
      <p>{connection.message ?? "Connect your own Personal API key to import activity history."}</p>
      {connection.available && <form className="garmin-key-form" onSubmit={saveKey}>
        <label htmlFor="garmin-api-key">Garmin Personal API key</label>
        <input id="garmin-api-key" name="garmin-api-key" type="password" autoComplete="off" spellCheck={false} maxLength={4096} value={apiKey} onChange={(event) => setApiKey(event.target.value)} disabled={busy} aria-describedby="garmin-key-help" />
        <p className="input-help" id="garmin-key-help"><a href={garminPersonalKeyUrl} target="_blank" rel="noreferrer">Create a key in Garmin Connect</a>. Garmin shows it once; keep your own copy. Personal use only.</p>
        <button className="button button--primary" type="submit" disabled={busy || !apiKey.trim()}>{busy ? "Please wait…" : connection.hasKey ? "Replace key" : "Save and connect"}</button>
      </form>}
      {(connection.hasKey || connection.status === "connected") && <div className="inline-actions garmin-actions">
        <button className="button button--outline" type="button" disabled={busy || syncing || connection.status !== "connected" || !connection.available} onClick={() => void syncNow()}><RefreshCw size={16} aria-hidden="true" />Sync now</button>
        <button className="button button--outline" type="button" disabled={busy} onClick={() => void disconnect()}><Trash2 size={16} aria-hidden="true" />Disconnect</button>
      </div>}
      {run && <div className="garmin-sync-status" role="status" aria-live="polite">
        <strong>{syncLabels[run.status]}</strong>
        <p>{run.imported} imported · {run.summaryOnly} summary only · {run.unchanged} already present · {run.failed} failed · {run.skipped} skipped</p>
        <p>{run.discovered} activities discovered{!run.discoveryComplete ? " · finding more history…" : ""}</p>
        {run.errorMessage && <p>{run.errorMessage}</p>}
        {syncing && run.nextAttemptAt && <p>Retry scheduled: {dateLabel(run.nextAttemptAt)}</p>}
        {(run.failed > 0 || run.skipped > 0) && (!issues || issues.runId !== run.id || issues.nextCursor) && <button className="button button--small button--outline" disabled={busy} type="button" onClick={() => void loadIssues()}>{issues?.runId === run.id ? "Load more issues" : "Review sync issues"}</button>}
        {issues?.runId === run.id && <ul className="garmin-sync-issues">{issues.items.map((item) => <li key={item.id}><strong>{item.title ?? `Garmin activity ${item.externalId}`}</strong><span>{item.errorMessage ?? "Excluded because this activity was deleted locally."}</span></li>)}</ul>}
      </div>}
      <dl className="garmin-sync-times"><div><dt>Last successful sync</dt><dd>{dateLabel(connection.lastSyncAt)}</dd></div>{connection.status === "connected" && <div><dt>Automatic sync</dt><dd>Hourly · next {dateLabel(connection.nextSyncAt)}</dd></div>}</dl>
      {error && <p className="form-error" role="alert">{error}</p>}
      {message && <p className="action-message" role="status">{message}</p>}
      <p className="source-footnote"><ShieldCheck size={15} aria-hidden="true" />Your key is encrypted on the server and never displayed again. Missing measurements stay empty.</p>
    </section>
  );
}
