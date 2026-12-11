import React, { useState } from 'react';
import type { Overview } from '../../shared/contracts';
import { Badge, Chart, Empty, Icon, Metric, Panel, duration, number } from '../components/ui';
import { steps } from '../data/sample';
import { navigate } from '../navigation';

export function OverviewPage({
  data,
  preview,
  range,
  previousAverageSeconds,
}: {
  data: Overview;
  preview: boolean;
  range: string;
  previousAverageSeconds?: number;
}) {
  const periodLabel =
    range === '7d' ? 'last 7 days' : range === '30d' ? 'last 30 days' : 'last 24 hours';
  const comparisonLabel =
    range === '7d' ? 'previous 7 days' : range === '30d' ? 'previous 30 days' : 'previous 24 hours';
  const averageDelta =
    data.averageSeconds !== null && previousAverageSeconds !== undefined
      ? Math.round(data.averageSeconds - previousAverageSeconds)
      : null;
  const [tab, setTab] = useState('activity');
  const activityValues = data.trend.map((t) => t.joins);
  const hasData = activityValues.some((v) => v > 0);
  return (
    <>
      {!preview && data.quality?.partial && (
        <div className="context-note">
          <Icon name="info" />
          <div>
            <strong>Partial history</strong>
            <p>
              {data.quality.reasons.join(' ')} Reports describe received data; untracked gameplay is
              not assumed to be zero.
            </p>
          </div>
        </div>
      )}
      {!preview && (
        <div className="collection-freshness">
          <span>Report as of {new Date(data.generatedAt).toLocaleTimeString()}</span>
          <span>
            Last gameplay:{' '}
            {data.lastEventAt ? new Date(data.lastEventAt).toLocaleString() : 'Not received'}
          </span>
          <span>
            Last upload:{' '}
            {data.lastReceivedAt ? new Date(data.lastReceivedAt).toLocaleString() : 'Not received'}
          </span>
        </div>
      )}
      <div className="section-label">
        <span className="status-dot" />
        {preview
          ? 'Example performance snapshot'
          : data.lastReceivedAt
            ? 'Player activity received'
            : 'Database ready. Waiting for your game.'}
        <span>
          {preview
            ? 'Illustrative comparisons'
            : `Updates every 15 seconds, ${data.completedSessions} completed visits`}
        </span>
      </div>
      <div className="metric-grid">
        <Metric
          label="Live players"
          value={number(data.livePlayers)}
          icon="players"
          detail="Playing in the last 2 minutes"
          live
        />
        <Metric
          label="Average session"
          value={duration(data.averageSeconds)}
          detail={`Completed visits, ${periodLabel}`}
          change={
            averageDelta !== null
              ? `${averageDelta >= 0 ? '+' : ''}${averageDelta}s vs. ${comparisonLabel}`
              : undefined
          }
        />
        <Metric
          label="Median session"
          value={duration(data.medianSeconds)}
          detail={`Typical completed visit, ${periodLabel}`}
        />
        <Metric
          label="Early departures"
          value={
            data.shortSessionPercent === null ? '—' : `${data.shortSessionPercent.toFixed(1)}%`
          }
          icon="arrow"
          detail={`Under 1 min, ${periodLabel}`}
        />
      </div>
      <div className="overview-grid">
        <Panel
          title="Player activity"
          subtitle="Every new session is another chance to get it right."
          action={
            <Badge tone="blue">
              {range === '24h' ? '24 hours' : range === '7d' ? '7 days' : '30 days'}
            </Badge>
          }
        >
          <div className="chart-tabs" role="group" aria-label="Chart metric">
            <button
              className={tab === 'activity' ? 'active' : ''}
              onClick={() => setTab('activity')}
            >
              Session starts
            </button>
            <button
              className={tab === 'duration' ? 'active' : ''}
              onClick={() => setTab('duration')}
            >
              Session length
            </button>
          </div>
          {tab === 'activity' ? (
            <Chart
              values={activityValues}
              labels={data.trend.map((t) =>
                range === '24h'
                  ? new Date(t.hour).toLocaleTimeString('en-GB', {
                      hour: '2-digit',
                      minute: '2-digit',
                      timeZone: 'UTC',
                    }) + ' UTC'
                  : new Date(t.hour).toLocaleDateString('en-GB', {
                      day: 'numeric',
                      month: 'short',
                      timeZone: 'UTC',
                    }),
              )}
              empty={!hasData}
            />
          ) : (
            <div className="duration-breakdown">
              <div>
                <strong>{duration(data.averageSeconds)}</strong>
                <span>Average</span>
              </div>
              <div>
                <strong>{duration(data.medianSeconds)}</strong>
                <span>Median</span>
              </div>
              <p>
                Calculated from {number(data.completedSessions)} completed visits in the{' '}
                {periodLabel}. Active and interrupted visits are excluded.
              </p>
            </div>
          )}
          <div className="chart-caption">
            <span>{number(data.completedSessions)} completed visits</span>
            <button className="text-button" onClick={() => navigate('activity')}>
              Inspect activity <Icon name="arrow" size={13} />
            </button>
          </div>
        </Panel>
        <Panel className="release-spotlight">
          <div className="spotlight-top">
            <span className="eyebrow">Release tracking: preview</span>
            <Icon name="flag" size={20} />
          </div>
          {preview ? (
            <>
              <Badge tone="blue">v1.4.2 example</Badge>
              <h2>Gameplay update</h2>
              <p>Compare session length, early departures, and returning players.</p>
              <div className="release-mini">
                <span>
                  Average session
                  <strong>
                    12m 14s <small>+53s</small>
                  </strong>
                </span>
                <span>
                  Early departures
                  <strong>
                    12.4% <small>−3.8 pp</small>
                  </strong>
                </span>
              </div>
              <button className="button full" onClick={() => navigate('releases')}>
                Investigate this release <Icon name="arrow" size={14} />
              </button>
              <small className="muted">
                First 24 hours after release, independent of date filter. An observed difference,
                not proof of cause.
              </small>
            </>
          ) : (
            <>
              <h2>
                Your next update,
                <br />
                with more clarity.
              </h2>
              <p>Version comparisons will appear here when release tracking is connected.</p>
              <button className="button" onClick={() => navigate('connect')}>
                View setup <Icon name="arrow" size={14} />
              </button>
            </>
          )}
        </Panel>
      </div>
      {preview && (
        <div className="analysis-overview-tools">
          <div className="section-heading">
            <div>
              <Badge tone="purple">Example investigations</Badge>
              <h2>Keep an eye on every change.</h2>
            </div>
          </div>
          <div className="insight-grid">
            <button className="insight-card" onClick={() => navigate('journey')}>
              <Badge tone="purple">Example: gameplay</Badge>
              <h3>First goal completion fell 8 pp.</h3>
              <p>
                52% reached the first goal in v1.4.2, compared with 60% in v1.4.1. Inspect the
                changed steps.
              </p>
              <span className="insight-link">
                Investigate gameplay <Icon name="arrow" size={14} />
              </span>
            </button>
            <button className="insight-card" onClick={() => navigate('releases')}>
              <Badge tone="purple">Example: release analysis</Badge>
              <h3>Connect purchases to your updates.</h3>
              <p>
                Use saved release comparisons to investigate changes in recorded buying behavior.
              </p>
              <span className="insight-link">
                Compare release results <Icon name="arrow" size={14} />
              </span>
            </button>
            <button className="insight-card" onClick={() => navigate('alerts')}>
              <Badge tone="purple">Example: automation</Badge>
              <h3>Your rules. Your weekly briefing.</h3>
              <p>Try a conversion threshold and a scheduled report in the interactive demo.</p>
              <span className="insight-link">
                Manage alerts & reports <Icon name="arrow" size={14} />
              </span>
            </button>
          </div>
          <p className="muted">
            Fictional release observations use their own windows, independently of the Overview date
            range.
          </p>
        </div>
      )}
      <div className="section-heading">
        <div>
          <span className="eyebrow">Understand your Roblox game</span>
          <h2>Explore your game</h2>
        </div>
        <Badge>{preview ? 'Workspace shortcuts' : 'Getting started'}</Badge>
      </div>
      <div className="insight-grid">
        {preview ? (
          <>
            <button className="insight-card" onClick={() => navigate('journey')}>
              <span className="insight-symbol amber">
                <Icon name="journey" />
              </span>
              <Badge tone="amber">Your journeys</Badge>
              <h3>Track what matters in your game.</h3>
              <p>Define your own milestones, then measure how players move between them.</p>
              <span className="insight-link">
                Explore player journey <Icon name="arrow" size={14} />
              </span>
            </button>
            <button className="insight-card" onClick={() => navigate('releases')}>
              <span className="insight-symbol blue">
                <Icon name="releases" />
              </span>
              <Badge tone="blue">Release signal</Badge>
              <h3>Compare your releases.</h3>
              <p>Completed visits average 53 seconds longer than the previous example release.</p>
              <span className="insight-link">
                Compare releases <Icon name="arrow" size={14} />
              </span>
            </button>
            <button className="insight-card" onClick={() => navigate('retention')}>
              <span className="insight-symbol purple">
                <Icon name="retention" />
              </span>
              <Badge tone="purple">Returning players</Badge>
              <h3>See who comes back.</h3>
              <p>Explore eligible cohorts and see how many first-time players return.</p>
              <span className="insight-link">
                View retention <Icon name="arrow" size={14} />
              </span>
            </button>
          </>
        ) : (
          <Panel className="wide">
            <Empty title="Start with one real session." icon="bolt">
              Connect your Roblox script, then play your game to verify collection.{' '}
              <a href="#connect">Open setup →</a>
            </Empty>
          </Panel>
        )}
      </div>
      {!preview && (
        <div className="context-note">
          <Icon name="info" />
          <span>
            {number(data.activeSessions)} active and {number(data.interruptedSessions)} interrupted
            visits started in this period. Neither is included in average duration. Long-running
            active visits may also count toward live players.
          </span>
        </div>
      )}
      <Panel
        title="Your player journey"
        subtitle="Example milestones. Choose the actions and goals that fit your game."
        action={
          <button className="text-button" onClick={() => navigate('journey')}>
            View journey <Icon name="arrow" size={14} />
          </button>
        }
      >
        {preview ? (
          <div className="mini-journey">
            {steps.map((step, i) => (
              <React.Fragment key={step.id}>
                <button onClick={() => navigate('journey')}>
                  <span className="step-number">0{i + 1}</span>
                  <strong>{number(step.count)}</strong>
                  <span>{step.name}</span>
                  <small>{((step.count / steps[0].count) * 100).toFixed(0)}% of new players</small>
                </button>
                {i < steps.length - 1 && <Icon name="arrow" size={15} />}
              </React.Fragment>
            ))}
          </div>
        ) : (
          <Empty title="Make your milestones visible." icon="journey">
            Guided gameplay instrumentation is next. Preview the journey to explore the planned
            experience.
          </Empty>
        )}
      </Panel>
    </>
  );
}
