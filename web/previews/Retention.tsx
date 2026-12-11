import React, { useState } from 'react';
import { PreviewRequired, type PreviewProps as Props } from '../components/PreviewRequired';
import { Badge, Empty, Icon, Metric, Panel, duration, number } from '../components/ui';
import { steps, versions } from '../data/sample';
import { GameplayAnalysis } from './insights';

/* Design preview with fictional data. No analytics backend exists for this page yet. */
export function Retention({ preview, onPreview }: Props) {
  const [day, setDay] = useState('1');
  const [cell, setCell] = useState<{ row: number; day: number } | null>(null);
  if (!preview)
    return (
      <PreviewRequired title="Good things take a second visit." onPreview={onPreview}>
        Retention needs first-seen player tracking and matured cohorts. The session API does not
        calculate retention yet.
      </PreviewRequired>
    );
  const cohortDays = Array.from({ length: 8 }, (_, i) => i);
  const rows = Array.from({ length: 7 }, (_, row) => ({
    label: `${row + 2} days ago`,
    eligible: 320 + row * 43,
    age: row + 1,
  }));
  const percent = (row: number, d: number) =>
    d === 0 ? 100 : Math.max(4, Math.round((28 - row * 0.9 - d * 1.8) * 10) / 10);
  const total = rows.reduce((n, row) => n + row.eligible, 0);
  const returned = rows.reduce(
    (n, row, i) => n + Math.round((row.eligible * percent(i, 1)) / 100),
    0,
  );
  return (
    <>
      <RetentionSegments />
      <div className="metric-grid three">
        <Metric
          label="D1 retention"
          value={`${((returned / total) * 100).toFixed(1)}%`}
          detail="Return on the next UTC calendar day"
          icon="retention"
        />
        <Metric
          label="D7 retention"
          value={`${percent(6, 7).toFixed(1)}%`}
          detail="One fully observed example cohort"
        />
        <Metric
          label="Eligible D1 players"
          value={number(total)}
          detail="Next calendar day fully observed"
          icon="players"
        />
      </div>
      <Panel
        title="Who comes back?"
        subtitle="Each row follows players first seen on the same day."
        action={
          <label className="inline-label">
            Highlight
            <select
              value={day}
              onChange={(e) => setDay(e.target.value)}
              aria-label="Highlighted retention day"
            >
              <option value="1">Day 1</option>
              <option value="7">Day 7</option>
            </select>
          </label>
        }
      >
        <div className="retention-scroll">
          <table className="retention-table">
            <thead>
              <tr>
                <th>First-seen cohort</th>
                <th>Players</th>
                {cohortDays.map((d) => (
                  <th key={d} className={Number(day) === d ? 'highlight-col' : ''}>
                    Day {d}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((row, ri) => (
                <tr key={row.label}>
                  <td>{row.label}</td>
                  <td>{number(row.eligible)}</td>
                  {cohortDays.map((d) => (
                    <td key={d} className={Number(day) === d ? 'highlight-col' : ''}>
                      {d > row.age ? (
                        <span className="immature" title="Not enough time has passed">
                          —
                        </span>
                      ) : (
                        <button
                          className={`heat-cell ${cell?.row === ri && cell.day === d ? 'selected' : ''}`}
                          style={heatStyle(d === 0 ? 0.13 : percent(ri, d) / 38)}
                          onClick={() => setCell({ row: ri, day: d })}
                          aria-label={`${row.label}, day ${d}: ${percent(ri, d)} percent retention`}
                        >
                          {percent(ri, d)}%
                        </button>
                      )}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="heat-legend">
          <span>— Still collecting</span>
          <span>
            Lower <i />
            <i />
            <i />
            <i /> Higher retention
          </span>
        </div>
      </Panel>
      {cell && (
        <div className="context-note" role="status">
          <Icon name="info" />
          <span>
            Example cohort first seen {rows[cell.row].label}:{' '}
            {Math.round((rows[cell.row].eligible * percent(cell.row, cell.day)) / 100)} /{' '}
            {rows[cell.row].eligible} players {cell.day ? 'returned on' : 'were first seen on'} day{' '}
            {cell.day}. Percentages are rounded.
          </span>
        </div>
      )}
      <div className="two-col">
        <Panel title="What does D1 mean?">
          <div className="explanation">
            <span className="explanation-number">01 → 02</span>
            <p>
              A player first joins on Monday and plays again on Tuesday. They count toward Monday’s
              D1 retention.
            </p>
            <small>
              Calendar days use UTC. This is different from returning within a rolling 24-hour
              window.
            </small>
          </div>
        </Panel>
        <Panel title="Wait for the full picture.">
          <div className="explanation">
            <Icon name="clock" size={32} />
            <p>
              An unfinished cohort is still collecting. We leave future cells blank rather than
              treating players as lost.
            </p>
            <small>
              “New” means first seen since the SDK was installed, not necessarily the player’s
              first-ever visit.
            </small>
          </div>
        </Panel>
      </div>
    </>
  );
}
function RetentionSegments() {
  const [segment, setSegment] = useState('new');
  const examples: Record<string, { eligible: number; returned: number; label: string }> = {
    new: { eligible: 2000, returned: 496, label: 'All first-seen players' },
    mobile: { eligible: 1200, returned: 264, label: 'First-seen players, mobile' },
    desktop: { eligible: 800, returned: 232, label: 'First-seen players, desktop' },
  };
  const d = examples[segment];
  return (
    <Panel
      title="Segmented retention, example"
      subtitle="Fictional, separate release cohort: v1.4.2. Every D1 observation window is complete."
      action={<Badge tone="purple">Design preview</Badge>}
    >
      <div className="retention-segment">
        <label className="field">
          Player group
          <select
            aria-label="Retention player segment"
            value={segment}
            onChange={(e) => setSegment(e.target.value)}
          >
            <option value="new">All first-seen players</option>
            <option value="mobile">Mobile players</option>
            <option value="desktop">Desktop players</option>
          </select>
        </label>
        <div>
          <strong>{((d.returned / d.eligible) * 100).toFixed(1)}% D1</strong>
          <p>
            {d.returned} / {d.eligible} returned, {d.label}
          </p>
          <small>The all-player history below uses different example cohorts.</small>
        </div>
      </div>
    </Panel>
  );
}

/** Brick-blue cells, darker for higher retention, with text that stays readable. */
function heatStyle(strength: number) {
  const alpha = Math.min(1, strength);
  return {
    backgroundColor: `rgba(13, 105, 172, ${alpha})`,
    color: alpha > 0.85 ? '#fff' : '#1b2a35',
  };
}
