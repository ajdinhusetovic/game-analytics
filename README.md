# Game Analytics

Roblox-first analytics foundation: React/Vite dashboard, Fastify/TypeScript API, PostgreSQL, and a native Luau server script. Single-project pilot, not a public multi-tenant SaaS yet.

## Local start

Requires Node.js 22+ and npm.

```sh
npm install
cp .env.example .env
npm run dev
```

Open the Vite URL (normally http://localhost:5173). Connect with `local-dashboard-token`. Without DATABASE_URL, the API starts in **disposable demo mode**, seeded with sample sessions. Nothing survives a restart. Demo and production modes are visibly labeled.

```sh
npm test
npm run build
npm start
```

The production build serves the dashboard and API together on port 3001 (or PORT). Dashboard refreshes every 15 seconds.

## PostgreSQL / Supabase

1. Create a Supabase project and copy its backend PostgreSQL connection string (use its session pooler if your host requires IPv4). Follow Supabase's TLS guidance; do not disable certificate verification.
2. Set DATABASE_URL in `.env`. Credentials stay exclusively on the server.
3. Set ROBLOX_UNIVERSE_ID to the experience's universe ID, not the place ID.
4. Set distinct random INGEST_KEY and DASHBOARD_TOKEN values (32+ characters for production).
5. Run `npm run db:migrate` before starting the API. Migration is idempotent and creates backend-only tables with RLS enabled and no browser policies.

PostgreSQL batches commit transactionally. Event IDs deduplicate retries. Sessions retain the maximum observed elapsed duration and never reopen after a leave. Event receipts need a scheduled cleanup job (`DELETE FROM event_receipts WHERE received_at < now() - interval '2 days'`) before sustained use. The API only accepts events from the last 24 hours. Set a session retention policy before onboarding real customers.

## Install in Roblox

Enable **Allow HTTP Requests**. Copy `sdk/Analytics.server.luau` into a Script in ServerScriptService. Set API_URL and INGEST_KEY. Publish and join. Studio traffic appears only in the dashboard's Studio environment. Roblox cannot reach a localhost API without a secure tunnel; deployed HTTPS is simplest.

The SDK observes PlayerAdded/PlayerRemoving, batches heartbeats every 30 seconds, retries with backoff, caps its queue at 1,000 events, and attempts a shutdown flush. A hard server crash can lose queued events. Credentials belong on the server. No game UI is created or modified.

## Metrics

- Window: visits **started in the last 24 hours**, in the selected environment. Reporting uses SQL aggregates without a 10,000-session cap.
- Session: one server visit. Teleports may produce separate sessions.
- Live players: distinct player IDs with an unfinished visit seen within two minutes, within the reporting window. Estimated; extremely long visits can fall outside the window.
- Average / median duration: completed visits only. Server-reported elapsed seconds, not processing delay.
- Quick departures: completed visits shorter than 60 seconds / completed visits.
- Interrupted: unfinished visit without a recent heartbeat. Excluded from duration averages.
- Hourly chart: starts by UTC hour, including the current partial hour.

No retention claims yet. D1/D7 require first-seen cohorts, explicit calendar rules, and enough elapsed time. First-seen will mean first seen since installation.

## Render pilot deployment

`render.yaml` deploys one Node service serving both dashboard and API. No deployment has been performed by this scaffold.

1. Push the repository and create a Render Blueprint.
2. Configure DATABASE_URL and ROBLOX_UNIVERSE_ID; retain generated, distinct secrets.
3. Apply the database migration from a trusted local environment before receiving traffic.
4. Open the dashboard and use DASHBOARD_TOKEN from Render's environment settings.

Render Free can sleep, restart, or hit usage limits. SDK retries mitigate temporary outages but do not guarantee delivery. Upgrade before offering reliability commitments. Never store the database on the ephemeral filesystem.

## Scope and next milestones

Implemented: authenticated ingestion, schema/body/time validation, basic per-process IP throttling, transactional PostgreSQL writes, deduplication, session dashboard, isolated Studio traffic, demo mode, SDK, deploy configuration, and core behavioral tests.

Before a public launch:

- Real developer accounts (Supabase Auth), organizations, projects and hashed/rotatable scoped ingestion keys. The current dashboard uses a shared administrator token stored in browser sessionStorage; it is only suitable for a private pilot.
- SQL aggregates and pagination instead of loading up to 10,000 sessions into memory. Surface truncation explicitly before expanding the pilot.
- Consistent distributed rate limits and per-project quotas. Current rate limits are per process and IP; don't enable trustProxy blindly.
- Backup/restore verification, scheduled retention cleanup, operational monitoring, and PostgreSQL integration tests against a real database.
- Test SDK retries/shutdown in live Studio; Luau has not been executed by the web build.
- Retention cohorts, release comparisons and explicit custom events.
- Durable queue/worker when measured load warrants it; ClickHouse when analytical query costs justify it.
- Engine-specific SDKs later, using the versioned event contract. No client SDK can keep an embedded secret private.

## Frontend workspace (v0.2)

The frontend uses SIGNAL as a working display name. Hash-based routes cover Overview, Player journey, Releases, Retention, Live activity, Setup and Settings. Example workspace contains explicitly fictional fixtures; Connected game reads the existing API. Use the source switch to move between them.

- Journeys: selectable steps and observation windows with genre template previews.
- Releases: selectable version and baseline with illustrative differences.
- Retention: inspectable cohorts with immature cells left blank.
- Activity: search/filter session records, inspect details and copy JSON.
- Setup: download the existing session SDK configured locally in the browser. Milestone calls are marked planned and are not supported by the current SDK.
- Settings: browser-local display preferences, session-scoped dashboard token, and proposed pricing. No checkout, account provisioning or billing is enabled.

The 24-hour, 7-day and 30-day session overview and previous-period comparisons are backed by live reporting. Other connected-game pages explain the missing instrumentation. Example data is never submitted to the API. Dashboard token and ingestion credentials are never stored in localStorage.

Validation: TypeScript and production build; manual mobile navigation and desktop checks for journey selection, release baseline changes, retention cell inspection, session search/details, guided setup, pricing disclosure and switching back to PostgreSQL data.

## Product scope

The workspace serves Roblox games across genres. Default overview and release metrics use sessions, early departures and retention. Example journeys use generic developer-defined milestones; they are not automatically detected universal gameplay events. Setup starts with a custom journey, with optional trivia, obby, tycoon and simulator templates. AI-generated analyses and AI features are out of scope for the current build.

## Reliable reporting and collection (phase 1)

- `npm run db:migrate` applies checksummed, versioned migrations in one transaction with an advisory lock. The original bootstrap is safely adopted when already installed. Never edit an applied SQL file; add the next numbered migration.
- Real ranges: rolling 24 hours, 7 days and 30 days, selected by **session start**. Adjacent previous periods use the same length. Buckets use UTC, including partial first/current buckets. Null duration metrics mean no confirmed completed visits; they are not zero.
- Average, exact median and early-departure rate are calculated from completed sessions in PostgreSQL. Active/interrupted sessions are excluded. A visit is still one Roblox server visit, not an experience-wide teleport chain.
- Live players: distinct players in unfinished sessions with gameplay received in the last two minutes of **event time**, independent of historical start date. A late upload does not revive old gameplay. Allow up to 30 seconds of sender clock skew; reject events older than 24 hours.
- Event occurrence and upload receipt have separate timestamps. The UI shows both, plus report generation time. Old bootstrap rows are marked legacy; a new trusted event upgrades their event timestamp, but they never look live solely because of an old receipt timestamp.
- Reports flag insufficient tracking history and legacy timestamps. Previous periods without completed sessions show no comparison. First collection time persists even after old detail expires.
- `GET /api/sessions` supports environment, range, status, player/session substring search, limit (1–100) and opaque keyset cursors. Cursors expire after 24 hours and are bound to filters. Newest page auto-refreshes; later pages pause refresh. This is not a frozen transactional snapshot across requests: durations/statuses may change as gameplay arrives.
- API batches are durably acknowledged after commit. Invalid individual schemas/times are acknowledged as rejected so they cannot poison the queue. Identity conflicts roll back the batch; the SDK splits conflicts/oversized batches to isolate a bad event. Duplicates do not change activity or upload freshness.
- Session detail retention is 90 days; deduplication receipts are retained for two days (longer than the accepted replay window). The running service performs bounded cleanup hourly, not at startup. `npm run db:cleanup` runs one bounded pass manually. Larger backlogs drain over subsequent passes. This is the current private-pilot policy, not paid-plan enforcement.
- SDK retries network errors, 408/429/5xx and malformed acknowledgements with backoff; honors bounded Retry-After seconds; stops on authentication/wrong endpoint errors; removes permanently rejected data with warnings. Queue overflow and shutdown deadline failures are explicitly logged. Delivery is best effort, not guaranteed across crashes.

### Verification commands

```sh
npm test
npm run build
# PostgreSQL: TEST_DATABASE_URL is preferred. Otherwise explicitly opt into DATABASE_URL.
RUN_DATABASE_TESTS=1 npm run test:db
# Official luau CLI must be on PATH, or set LUAU_BIN to its absolute path.
LUAU_BIN=/path/to/luau npm run test:sdk
```

The database test creates a uniquely named isolated schema, applies migrations, verifies SQL reporting/rollback/pagination/cleanup and removes only that test schema. It does not insert into the game's public tables. The Luau harness mocks services and scheduling: it verifies session lifecycle, retries, throttling, partial rejection, oversized batches, acknowledgements, shutdown deadlines and buffer limits. Real Roblox HTTP/shutdown behavior still requires the live test below.

### Your first game test

1. Before public exposure, replace both local development keys with separate random 32+ character secrets; keep `.env` private. Set `ROBLOX_UNIVERSE_ID` to your experience ID, not its place ID. It is still `0` unless you have updated it yourself.
2. Deploy the API to HTTPS (Render config is provided; no deployment is performed automatically). Apply migrations before deploying this build. Set database and key environment variables on Render, with `NODE_ENV=production`.
3. In Setup, use the HTTPS base address and the same ingestion key to download the current script. Paste it as a Script under ServerScriptService, then enable Allow HTTP Requests. Do not install it in ReplicatedStorage or a LocalScript.
4. Use **Connected game**, your dashboard token, and **Studio testing** for a Studio Play test. Check Output for analytics warnings.
5. Join, remain for at least 60–90 seconds, leave/stop, wait for the dashboard refresh. Expect one confirmed visit with approximately that duration if the final upload succeeds. While playing, the visit should be active and the live count should include you.
6. Rejoin. Expect a new session ID rather than extending the previous visit. Switching to Production should not include Studio visits.
7. Publish and join through the Roblox client for the Production test. Check the same lifecycle. A hard crash may leave an interrupted visit; it must not become a confirmed zero-second session.
8. Temporarily make the API unavailable while testing; restore it and confirm repeated uploads do not duplicate visits. A retry can arrive later but must not show old gameplay as live. Use an isolated test experience if intentionally interrupting servers.

A one-day installation cannot provide a meaningful full-week baseline. Range queries work immediately over received sessions, and the UI marks incomplete historical coverage.
