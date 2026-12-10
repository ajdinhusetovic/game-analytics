import { Badge, Icon, Panel } from '../components/ui';
import '../styles/project.css';

const capabilities = [
  {
    name: 'Session collection',
    status: 'WORKING',
    detail:
      'Server-side joins, heartbeats and leaves. Stable event IDs, bounded retries and acknowledgements after database commit.',
  },
  {
    name: 'Overview & session browser',
    status: 'WORKING',
    detail:
      'SQL aggregates, 24-hour / 7-day / 30-day filters, previous periods, data freshness and paginated session records.',
  },
  {
    name: 'Studio / Production separation',
    status: 'WORKING',
    detail: 'Testing and published gameplay use separate environments within each registered game.',
  },
  {
    name: 'Journeys, releases & retention',
    status: 'PREVIEW',
    detail:
      'Interactive fictional examples. Their calculations and collection paths are not connected to real gameplay yet.',
  },
  {
    name: 'Purchases & notifications',
    status: 'PREVIEW',
    detail:
      'Example item statistics, funnels and alert controls. No purchase data is collected and no notifications are sent.',
  },
  {
    name: 'Accounts & multiple games',
    status: 'WORKING',
    detail:
      'Invite-only accounts, a game registry with hashed per-game ingestion keys, key rotation and reports scoped to each game’s owner.',
  },
];
const milestones = [
  [
    '01',
    'Measure the collection pipeline',
    'Benchmark representative sessions, database growth and network traffic. Batch SQL writes and improve heartbeat storage only against measured bottlenecks.',
  ],
  [
    '02',
    'Run it with a friend',
    'Use Signal on two real games from separate accounts for several weeks. Fix what gets in the way before adding features.',
  ],
  [
    '03',
    'Track builds and releases',
    'Record place ID, place version and SDK version. Group routine publishes into named releases without relabeling sessions on older servers.',
  ],
  [
    '04',
    'Make player journeys real',
    'Add first-seen player records and explicit server-confirmed milestones. Build one ordered funnel and matured UTC D1 retention before adding more reports.',
  ],
];

export function ProjectPage() {
  return (
    <div className="project-status">
      <div className="context-note">
        <Icon name="shield" />
        <span>
          <strong>Personal use, clear boundaries.</strong> Signal is a small, invite-only analytics
          tool for my own Roblox games and a friend’s. The example workspace needs no account; real
          data is only visible to the owner of each game.
        </span>
      </div>
      <Panel
        title="What works today"
        subtitle="Implementation status is separate from interface previews."
      >
        <div className="project-capabilities">
          {capabilities.map((item) => (
            <article key={item.name}>
              <Badge
                tone={
                  item.status === 'WORKING'
                    ? 'green'
                    : item.status === 'PREVIEW'
                      ? 'purple'
                      : 'neutral'
                }
              >
                {item.status}
              </Badge>
              <h3>{item.name}</h3>
              <p>{item.detail}</p>
            </article>
          ))}
        </div>
      </Panel>
      <Panel
        title="From gameplay to a useful report"
        subtitle="React + TypeScript + Vite · Node.js + Fastify · PostgreSQL · Luau"
      >
        <ol className="project-pipeline">
          <li>
            <strong>Roblox server</strong>
            <p>The Luau SDK batches session events and retries temporary upload failures.</p>
          </li>
          <li>
            <strong>Fastify ingestion</strong>
            <p>Authenticate, validate, deduplicate and commit a batch transactionally.</p>
          </li>
          <li>
            <strong>PostgreSQL reporting</strong>
            <p>
              Store session state, calculate aggregates and browse history with keyset pagination.
            </p>
          </li>
          <li>
            <strong>Private dashboard</strong>
            <p>
              Refresh every 15 seconds. Show completed, active and interrupted visits separately.
            </p>
          </li>
        </ol>
      </Panel>
      <div className="two-col">
        <Panel title="Engineering worth demonstrating">
          <div className="project-notes">
            <ul>
              <li>Delayed and repeated uploads do not inflate session counts.</li>
              <li>
                Gameplay time and receipt time are separate; an old heartbeat cannot make a player
                look active now.
              </li>
              <li>Database migrations are versioned and checksummed.</li>
              <li>
                API/reporting tests, isolated PostgreSQL integration tests and a mocked Luau
                lifecycle harness.
              </li>
            </ul>
            <p>
              Published-game collection has been exercised. Throughput and infrastructure capacity
              have not been benchmarked.
            </p>
          </div>
        </Panel>
        <Panel title="Known limits">
          <div className="project-notes">
            <ul>
              <li>All games share one server and one database; capacity is not benchmarked yet.</li>
              <li>Sessions are server visits; teleports can create new sessions.</li>
              <li>Session duration includes idle time; it is not an active-play estimate.</li>
              <li>SDK delivery is best effort across outages and shutdowns.</li>
              <li>Invite-only accounts. A universe ID is not verified against Roblox ownership.</li>
            </ul>
            <p>
              Being a personal project does not remove hosting limits. Measure usage before
              connecting a busy game.
            </p>
          </div>
        </Panel>
      </div>
      <Panel
        title="Next milestones"
        subtitle="Finish and verify one useful backend feature at a time."
      >
        <ol className="project-roadmap">
          {milestones.map(([step, title, detail]) => (
            <li key={step}>
              <span className="step-number">{step}</span>
              <div>
                <h3>{title}</h3>
                <p>{detail}</p>
              </div>
            </li>
          ))}
        </ol>
      </Panel>
      <div className="project-actions">
        <a className="button" href="#overview">
          Open dashboard <Icon name="arrow" size={15} />
        </a>
        <a className="button" href="#connect">
          Connect a game <Icon name="setup" size={15} />
        </a>
      </div>
    </div>
  );
}
