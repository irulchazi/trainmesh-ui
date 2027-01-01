# TrainMesh UI development guide

## Scope and current architecture

This repository is the TrainMesh web frontend for private smartwatch activity
data. It uses React 19, strict TypeScript, React Router 7 in SPA mode
(`ssr: false`), Vite, and plain CSS. The production output is static; nginx serves
it and proxies same-origin `/api` requests to the sibling FastAPI backend in
`../trainmesh-core`.

Read [README.md](README.md) for setup, feature behavior, and verification. Check
actual code and configuration before changing these instructions. Backend
parsing, authentication, database migrations, storage, provider sync, and AI
execution belong in `trainmesh-core`; they are not browser responsibilities.
Changes to a shared API contract may require work in both repositories.

Garmin Personal API is the enabled sync provider. Manual uploads currently accept
only `.fit` activity files. Describe the product generally as “smartwatch data”
or “activity data”; keep precise provider/format names for supported integrations,
file requirements, API names, and provenance. Do not imply that another provider
or file type already works.

## Code map

| Location | Ownership |
| --- | --- |
| `app/routes.ts` | All ten route registrations, including the overview index |
| `app/routes/` | Page components, metadata, client loaders, and page error boundaries |
| `app/root.tsx` | Document, unit provider, login exception to the app shell, hydration fallback, and root errors |
| `app/components/app-shell.tsx` | Navigation, Performance group, responsive menus, athlete session, logout, and chat placement |
| `app/components/ui.tsx` | Shared UI primitives, activity rows, sport icons, and headings |
| `app/lib/types.ts` | Shared DTOs and the `TrainingDataSource` interface |
| `app/lib/data-source.ts` | Shared adapter selection and `isDemoMode` |
| `app/lib/http-data-source.ts` | `/api` requests, session cookies, CSRF, `ApiError`, and 401 redirects |
| `app/lib/demo-data-source.ts`, `app/lib/activities.ts` | Sample activities, simulated connections and imports, demo reset, and file metadata validation |
| `app/lib/dashboard.ts`, `app/lib/calendar.ts` | Date ranges, calendar grouping, and summary completeness |
| `app/lib/format.ts`, `app/lib/unit-context.tsx` | Display units, dates, duration, pace/speed, and saved unit preference |
| `app/lib/performance.ts`, `app/lib/demo-performance.ts`, `app/lib/demo-race-prediction.ts` | Demo effort/race models and separate preview settings |
| `app/lib/race-prediction.ts`, `app/lib/pace-calculator.ts`, `app/lib/personal-bests.ts` | Race form parsing, client pace math, and illustrative demo records |
| `app/components/activity-charts.tsx`, `app/components/relative-effort-chart.tsx` | Sensor and Relative Effort chart rendering |
| `app/components/activity-map.tsx`, `app/lib/route-map.ts` | Leaflet route overlays, speed colors, and playback math |
| `app/components/map-style-control.tsx`, `app/lib/openfreemap-layer.ts` | Saved background selection and lazy MapLibre integration |
| `app/components/ai-chat-sidebar.tsx`, `app/lib/use-ai-chat.ts` | Chat UI, accessibility, in-memory conversation, and request lifecycle |
| `app/components/garmin-connection.tsx`, `app/lib/providers.ts` | Current provider controls and provider-facing configuration |
| `app/styles/app.css` | Shared tokens, component styles, and responsive layouts |
| `tests/`, `e2e/` | Vitest tests and Playwright browser flows |
| `.github/workflows/ci.yml` | Node.js 24 install, checks, build, and Chrome browser tests |
| `Dockerfile`, `nginx.conf`, `vite.config.ts` | Production hosting, upload boundary, API proxy, and development server |

Current routes are `/login`, `/`, `/activities`, `/activities/:activityId`,
`/calendar`, `/performance`, `/performance/race-prediction`,
`/performance/pace-calculator`, `/hall-of-fame`, and `/sources`. Register new routes
in `app/routes.ts` and update navigation and documentation together. Performance
uses separate routes under an expandable navigation group.

## Data and API changes

- Use the shared `dataSource` from `app/lib/data-source.ts` for data operations.
  Keep HTTP details in the adapter. Existing authenticated download links go
  directly to the export and original-download endpoints.
- Add or change DTOs and `TrainingDataSource` methods in `app/lib/types.ts`, then
  implement both HTTP and demo behavior. Preserve camelCase JSON fields and
  nullability. Do not hide a missing backend implementation with demo responses.
- Live mode is the default. Demo mode is selected only by `VITE_DATA_MODE=demo`
  or `?demo=1` at module initialization. Mode changes need a full reload; Docker
  environment changes do not alter an already built Vite bundle.
- Use React Router client loaders for initial remote page data. Import generated
  route types from `./+types/...`; regenerate them with `npm run typecheck`.
  Login and the client-only pace calculator do not need remote page loaders.
- Pass `request.signal` where the data-source method accepts it. For filter
  changes, cancel superseded requests or guard against stale completions. Keep
  useful prior content visible while updating and provide retry after failure.
- Revalidate affected loader data after saved settings, title edits, or other
  mutations. Release timers, listeners, animation frames, and pending requests
  when their owner unmounts.
- Keep overview, calendar, records, and performance reads compact. Use
  `getOverview` and `/api/dashboard/overview` for the current overview; the older
  `getDashboard` method remains in the contract. Do not fetch all activity detail
  or sensor streams to rebuild reports in the browser.
- Preserve cursor pagination for activity/import lists and sync items. Keep sport
  choices driven by history; `Sport` is an open string type, not a closed list.
  Unknown sports need a generic label/icon and meaningful empty states.

## Authentication, credentials, and demo behavior

- Live requests use relative `/api`, `credentials: "same-origin"`, an opaque
  HttpOnly session cookie, and `trainmesh_csrf` copied into `X-CSRF-Token` for
  mutations. Preserve structured `ApiError` status/code/message handling and the
  redirect to `/login` on 401 outside the login page.
- The backend validates the browser Origin for login and mutations. For Vite
  development, expose the API on loopback port 8000 and match
  `TRAINMESH_PUBLIC_ORIGIN` to the Vite origin as shown in the README. Preserve
  this validation rather than bypassing it to fix local setup.
- Provider keys may exist only in transient password-field state for submission
  to the backend. Clear them when submitted; never persist, prefill, log, or
  return them. Token exchange, encryption, storage, and renewal stay server-side.
- AI and server encryption keys must never appear in browser code, fixtures,
  screenshots, logs, or `VITE_` variables. Use synthetic credentials in tests.
- Demo imports may validate a file's name and size and save metadata/status, but
  must not read, upload, or persist file bytes. Simulated success must not imply
  that the selected recording was parsed or added to activity history.
- Demo mode must reject real provider keys, avoid real sync, and send no AI chat
  requests. Keep synthetic routes, sensor readings, records, and estimates labeled.
- Keep demo connection/import state and performance overrides in their existing
  separate storage keys. `demoDataSource.reset()` clears them together. Saved
  units, sidebar collapse, and map style are independent display preferences.
- New providers need permissions and backend support before UI activation. The
  existing Garmin key flow is not a generic OAuth implementation.

## Data semantics to preserve

### Dates, units, and missing values

Use the athlete's time zone for “today” and preset range boundaries. Activities
retain `localDate` and their recorded `timeZone`; do not regroup history using
the browser's UTC date. Calendar and effort weeks start Monday. Overview presets
compare period-to-date against the full prior calendar period; custom dates are
inclusive and compare against an equal-length preceding range. Calendar selection
uses `year`/`month` URL parameters; effort selection uses `week`.
The overview's imported-activity count covers all history for the selected sport,
while totals, comparisons, chart points, and recent activities follow the range.
The overview compares the sum of recorded ascent for each range. For this
comparison, use zero when the previous range has no recorded ascent. A zero
baseline displays +100% for positive ascent and 0% for zero ascent.

The overview Share dialog uses the four displayed metrics and the successfully
applied custom range and sport. Keep the comparison and completeness text in
sync with the dashboard. The client renders a branded PNG for both the preview
and export. Keep download available alongside native file sharing when supported.

Keep distances in meters, durations in seconds, speed in m/s, and nullable source
measurements in the contract. Convert only for display using shared helpers and
`useDistanceUnit`. Keep elapsed, active, and moving time separate. Recorded average
speed takes precedence over deriving pace/speed from active time and distance.
Running cadence displays in spm and cycling cadence in rpm. Preserve gaps,
completeness flags, and provenance; unavailable values must not become zero.

### Activities, imports, and synchronization

Multisport recordings contain ordered legs; do not flatten their sessions, laps,
sports, or streams. Summary-only activities have totals without invented detail.
Locally edited titles take precedence over provider titles. Calories are recorded
kcal totals and remain null when unavailable.

Upload limits and parsing are enforced by the backend. Keep the `.fit` chooser,
20 MiB help text, backend limit, and nginx multipart allowance consistent. Exact
deduplication belongs to the backend; approximate matches require explicit
**Link sources** or **Keep separate** review. Deleting a source and deleting an
activity have different effects; preserve the existing confirmation and
recalculation behavior.

Provider synchronization is a durable backend worker job. UI polling reports
progress; it must not become the scheduler. Keep key replacement, partial/failed
runs, summary-only imports, disconnect, and unavailable states distinct. A revoked
provider key does not invalidate the TrainMesh login. Disconnect retains imported
history, while deleted synced data remains excluded from future imports.

### Maps and charts

Use full-stream `routeSegments` for maps, keeping segment gaps and legs separate.
Do not derive the map route from downsampled chart data or join discontinuities.
Replay must preserve relative recorded timing, handle stationary points, start
paused, stop at the finish, and disable playback for a single point.

Preserve Standard Map plus Positron/Liberty/Dark backgrounds, visible attribution,
lazy MapLibre loading, and the saved map-style preference. Changing backgrounds
must preserve zoom, position, overlays, and playback. Background failure must leave
recorded routes available. The MapLibre adapter has guarded resize/transition
cleanup; retain it when changing layers.

Charts use elapsed-time axes, shared inspection, independent expand controls,
and distance-unit-aware pace. Omit absent sensors; retain pauses, sparse samples,
and isolated readings. Do not synthesize performance condition or other metrics
that the source does not provide.

### Performance and personal bests

Live effort, race predictions, and best segments come from backend reports.
Frontend model helpers support demo data and presentation; do not replace live
results with browser estimates or claim unvalidated accuracy.

- Relative Effort requires configured max HR or an activity's perceived exertion.
  Keep missing scores and incomplete weeks explicit. Perceived exertion overrides
  HR and can be cleared. Preserve the six-week view and baseline requirements.
- Race Prediction keeps the selected reference, age notice, method, unavailable
  reasons, mileage provenance, and Riegel baseline visible. **Use automatic**
  clears both manual overrides. Automatic references use the last 90 days;
  recorded mileage uses eight complete weeks, including rest weeks.
- Hall of Fame uses elapsed-time fixed-distance segments from original samples,
  including running multisport legs. It excludes summary-only/deleted history
  and leaves absent records empty. The browser must not scan all streams.
- Pace Calculator is intentionally client-only and transient. Keep exact race
  distances, the 1.609344 km/mile conversion, positive-pace validation, and finish
  times stable when changing units. Cover math changes in its focused tests.

### Chat

Keep the conversation owned above route changes and outside responsive panel
mount/unmount changes. It survives closing and resizing in memory, then clears on
reload or **New chat**. Do not persist messages in local storage.

Use `getChatStatus` and `sendChatMessage` through `TrainingDataSource`. Preserve
setup/error/retry states, one pending request, abort handling, the 60-second client
timeout, and failed-draft recovery. `chatHistory` sends complete conversation
pairs within 19 turns and 32,000 characters; new messages are capped at 4,000
characters. Always send the selected distance unit.

Keep model calls, training context, and read-only MCP tools on the backend using
the current session. The web app does not need an MCP token or model SDK. Preserve
the disclosure that messages and requested training data, including location when
needed, go to the AI provider. Gemini is currently enabled; the UI contract
should not depend on Gemini-specific response fields.

## UI conventions

Reuse shared components and CSS tokens before adding new patterns. Preserve
strict TypeScript, semantic controls, accessible names, visible focus, keyboard
operation, skip navigation, and status/error announcements. Keep the login layout
outside the main app shell.

Check desktop with the sidebar expanded and collapsed, and mobile with navigation
open. Chat docks at 1280px and above and uses a drawer below that; preserve focus
trapping, Escape to close, and focus return to the toggle. Distance units, route
navigation, calendar grids, and charts must remain usable at narrow widths.

Write concise UI copy that describes actual behavior. General product wording
should refer to smartwatch/activity data, while connection setup and upload
requirements retain the supported provider and file format.

## Verification and handoff

Use Node.js 24 and npm with the committed `package-lock.json`. CI runs:

```bash
npm run typecheck
npm run lint
npm test
npm run build
npm run test:e2e
```

Choose focused checks while developing; run the full relevant checks for code
changes before handoff. For documentation-only changes, verify claims, commands,
links, and whitespace without starting a live stack. Do not add tests that only
mirror implementation details.

Vitest uses jsdom and `tests/setup.ts`. Test names generally match their feature:
`dashboard`, `calendar`, `activity-charts`, `route-map`, `performance`,
`race-prediction`, `pace-calculator`, `personal-bests`, `ai-chat`, and adapter tests.
Cover changed behavior at the appropriate level: nulls and gaps, time-zone
boundaries, filters, stale requests, state transitions, and important interactions.

Playwright requires Google Chrome, not just bundled Chromium. The default
`demo` project runs on `4173`; the `garmin` project runs the live HTTP adapter on
`4174` with mocked APIs for provider, chat, calendar, records, and performance
flows. `*-live.spec.ts` tests do not use real provider credentials. Keep the
separate Vite dependency caches so both servers can run together. Existing map
tests use `e2e/map-tiles.ts` to isolate external backgrounds.

Examples:

```bash
npm test -- tests/http-data-source.test.ts
npm run test:e2e -- e2e/calendar.spec.ts --project=demo
npm run test:e2e -- e2e/chat-live.spec.ts --project=garmin
```

`e2e/live-stack.spec.ts` is opt-in. It needs `TRAINMESH_LIVE_BASE_URL`, a dedicated
test account, and the two matching fixture paths listed in the README. It imports,
links, exports, and deletes data. With that base URL set, Playwright does not start
local servers or use the default project split; invoke the live-stack spec
explicitly. Report mocked coverage and real-stack/provider verification separately.

Keep `node_modules/`, `build/`, `.react-router/`, coverage, Playwright reports,
and test results out of Git. Never edit generated route types or build output.
Update README and this guide when routes, contracts, configuration, setup, or
feature behavior changes. In the handoff, state what changed, checks run, and any
remaining limitation; do not report checks that were not run.
