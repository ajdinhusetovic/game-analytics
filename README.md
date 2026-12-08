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

- Window: visits **started in the last 24 hours**, up to 10,000, in the selected environment.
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

Only the last-24-hours session overview is backed by live reporting. Other connected-game pages explain the missing instrumentation. Example data is never submitted to the API. Dashboard token and ingestion credentials are never stored in localStorage.

Validation: TypeScript and production build; manual mobile navigation and desktop checks for journey selection, release baseline changes, retention cell inspection, session search/details, guided setup, pricing disclosure and switching back to PostgreSQL data.

## Product scope

The workspace serves Roblox games across genres. Default overview and release metrics use sessions, early departures and retention. Example journeys use generic developer-defined milestones; they are not automatically detected universal gameplay events. Setup starts with a custom journey, with optional trivia, obby, tycoon and simulator templates. AI-generated analyses and AI features are out of scope for the current build.
