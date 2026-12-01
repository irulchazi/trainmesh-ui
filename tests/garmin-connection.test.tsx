import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useState } from "react";
import { GarminConnectionCard } from "../app/components/garmin-connection";
import { dataSource } from "../app/lib/data-source";
import type { GarminSync, ProviderConnection } from "../app/lib/types";

vi.mock("../app/lib/data-source", () => ({ dataSource: {
  saveGarminKey: vi.fn(), syncGarmin: vi.fn(), getConnection: vi.fn(),
  disconnect: vi.fn(), getGarminSyncItems: vi.fn(),
} }));

const run: GarminSync = { id: "sync-1", status: "complete", imported: 3, summaryOnly: 1, unchanged: 0, failed: 0, skipped: 0, discovered: 3, discoveryComplete: true, errorCode: null, errorMessage: null, nextAttemptAt: null, createdAt: "2026-11-03T00:00:00Z", updatedAt: "2026-11-03T00:00:00Z" };
const disconnected: ProviderConnection = { providerId: "garmin", status: "disconnected", available: true, hasKey: false };
const connected: ProviderConnection = { ...disconnected, status: "connected", hasKey: true, latestSync: run };
const refresh = vi.fn().mockResolvedValue(undefined);

function Harness({ initial = disconnected }: { initial?: ProviderConnection }) {
  const [connection, setConnection] = useState(initial);
  return <GarminConnectionCard connection={connection} onChange={setConnection} onImportsChanged={refresh} />;
}

beforeEach(() => { vi.clearAllMocks(); });
afterEach(() => { cleanup(); vi.useRealTimers(); vi.restoreAllMocks(); });

describe("Garmin connection", () => {
  it("clears submitted keys on failure and success and never stores them in the browser", async () => {
    const storage = vi.spyOn(Storage.prototype, "setItem");
    vi.mocked(dataSource.saveGarminKey).mockRejectedValueOnce(new Error("Garmin rejected this key.")).mockResolvedValueOnce(connected);
    render(<Harness />);
    const key = screen.getByLabelText("Garmin Personal API key");
    expect(key).toHaveAttribute("type", "password");
    fireEvent.change(key, { target: { value: "invalid-key" } });
    fireEvent.click(screen.getByRole("button", { name: "Save and connect" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Garmin rejected this key.");
    expect(key).toHaveValue("");
    fireEvent.change(key, { target: { value: "synthetic-personal-key" } });
    fireEvent.click(screen.getByRole("button", { name: "Save and connect" }));
    await screen.findByRole("button", { name: "Replace key" });
    expect(dataSource.saveGarminKey).toHaveBeenLastCalledWith("synthetic-personal-key");
    expect(key).toHaveValue("");
    expect(storage).not.toHaveBeenCalled();
  });

  it("shows partial imports and issues and disconnects while retaining history", async () => {
    vi.mocked(dataSource.getGarminSyncItems).mockResolvedValue({ items: [{ id: "item-1", externalId: "123", title: "My run", status: "failed", errorCode: "invalid_fit", errorMessage: "FIT data is invalid." }], nextCursor: null });
    vi.mocked(dataSource.disconnect).mockResolvedValue(disconnected);
    render(<Harness initial={{ ...connected, latestSync: { ...run, status: "partial", failed: 1 } }} />);
    expect(screen.getByText(/3 imported · 1 summary only/)).toBeVisible();
    fireEvent.click(screen.getByRole("button", { name: "Review sync issues" }));
    expect(await screen.findByText("FIT data is invalid.")).toBeVisible();
    fireEvent.click(screen.getByRole("button", { name: "Disconnect" }));
    expect(await screen.findByText(/Imported history is kept/)).toBeVisible();
    expect(dataSource.disconnect).toHaveBeenCalledWith("garmin");
    expect(screen.getByText("Not connected")).toBeVisible();
  });

  it("polls active synchronization and presents expired key recovery", async () => {
    vi.useFakeTimers();
    vi.mocked(dataSource.getConnection).mockResolvedValue({ ...connected, status: "needs_key", message: "Generate a new key.", latestSync: { ...run, status: "failed" } });
    render(<Harness initial={{ ...connected, latestSync: { ...run, status: "queued" } }} />);
    await act(async () => { await vi.advanceTimersByTimeAsync(1500); });
    expect(screen.getByText("Key needs replacement")).toBeVisible();
    expect(screen.getByRole("button", { name: "Sync now" })).toBeDisabled();
    expect(refresh).toHaveBeenCalled();
  });

  it("starts sync on demand and explains when Garmin is unconfigured", async () => {
    vi.mocked(dataSource.syncGarmin).mockResolvedValue({ ...run, status: "queued" });
    const view = render(<Harness initial={connected} />);
    fireEvent.click(screen.getByRole("button", { name: "Sync now" }));
    await waitFor(() => expect(screen.getByText("Sync queued")).toBeVisible());
    expect(screen.getByRole("button", { name: "Sync now" })).toBeDisabled();
    view.unmount();
    render(<Harness initial={{ providerId: "garmin", status: "unavailable", available: false, message: "Manual FIT imports are available." }} />);
    expect(screen.queryByLabelText("Garmin Personal API key")).not.toBeInTheDocument();
    expect(screen.getByText("Manual FIT imports are available.")).toBeVisible();
  });
});
