import React, { useState } from 'react';
import { PreviewRequired, type PreviewProps as Props } from '../components/PreviewRequired';
import { Badge, Empty, Icon, Metric, Panel, duration, number } from '../components/ui';
import { steps, versions } from '../data/sample';
import { GameplayAnalysis } from './insights';

/* Design preview with fictional data. No analytics backend exists for this page yet. */
export function Releases({ preview, onPreview }: Props) {
  const [current, setCurrent] = useState('v1.4.2');
  const [baseline, setBaseline] = useState('v1.4.1');
  if (!preview)
    return (
      <PreviewRequired title="Give your next release a baseline." onPreview={onPreview}>
        Release attribution is not collecting yet. The example shows how comparisons will work once
        versions are attached to sessions.
      </PreviewRequired>
    );

  const a = versions.find((v) => v.id === current)!;
  const b = versions.find((v) => v.id === baseline)!;
  const metrics = [
    { label: 'Average completed session', a: a.avg, b: b.avg, format: duration, unit: ' seconds' },
    {
      label: 'Early departures · under 1 minute',
      a: a.shortSessionPercent,
      b: b.shortSessionPercent,
      format: (v: number) => `${v}%`,
      unit: ' pp',
    },
    {
      label: 'D1 retention · matured cohort',
      a: a.d1,
      b: b.d1,
      format: (v: number) => `${v}%`,
      unit: ' pp',
    },
  ];
  return (
    <>
      <Panel className="comparison-controls">
        <div>
          <Icon name="releases" />
          <span>
            Compare two releases<small>Separate versions. The same metric definitions.</small>
          </span>
        </div>
        <label>
          RELEASE
          <select
            value={current}
            onChange={(e) => {
              setCurrent(e.target.value);
              if (e.target.value === baseline)
                setBaseline(versions.find((v) => v.id !== e.target.value)!.id);
            }}
          >
            {versions.map((v) => (
              <option key={v.id}>{v.id}</option>
            ))}
          </select>
        </label>
        <span className="compare-vs">vs.</span>
        <label>
          BASELINE
          <select value={baseline} onChange={(e) => setBaseline(e.target.value)}>
            {versions
              .filter((v) => v.id !== current)
              .map((v) => (
                <option key={v.id}>{v.id}</option>
              ))}
          </select>
        </label>
      </Panel>
      <div className="release-heading">
        <div>
          <Badge tone="blue">{a.id}</Badge>
          <h2>{a.name}</h2>
          <p>
            {number(a.players)} eligible first-seen players · Illustrative first 24 hours after
            release
          </p>
        </div>
        <Badge>COMPARED WITH {b.id}</Badge>
      </div>
      <div className="metric-grid three">
        {metrics.map((m) => (
          <Metric
            key={m.label}
            label={m.label}
            value={m.format(m.a)}
            detail={`Baseline: ${m.format(m.b)}`}
            change={`${m.a - m.b >= 0 ? '+' : ''}${Number((m.a - m.b).toFixed(1))}${m.unit}`}
          />
        ))}
      </div>
      <Panel
        title="What changed?"
        subtitle="Comparable example windows. D1 uses only cohorts whose next calendar day has ended."
        action={<Badge tone="purple">EXAMPLE ANALYSIS</Badge>}
      >
        <div className="comparison-table-wrap">
          <table>
            <thead>
              <tr>
                <th>METRIC</th>
                <th>{a.id}</th>
                <th>{b.id}</th>
                <th>OBSERVED DIFFERENCE</th>
              </tr>
            </thead>
            <tbody>
              {metrics.map((m) => (
                <tr key={m.label}>
                  <td>{m.label}</td>
                  <td>{m.format(m.a)}</td>
                  <td>{m.format(m.b)}</td>
                  <td>
                    <Badge>
                      {m.a - m.b >= 0 ? '+' : ''}
                      {Number((m.a - m.b).toFixed(1))}
                      {m.unit}
                    </Badge>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="panel-footnote">
          These are fictional comparisons. No significance test or causal conclusion is implied.
          Acquisition mix and overlapping server versions can affect results.
        </div>
      </Panel>
      <div className="section-heading">
        <div>
          <span className="eyebrow">YOUR RELEASE TIMELINE</span>
          <h2>A history of getting better</h2>
        </div>
      </div>
      <div className="release-list">
        {versions.map((v, i) => (
          <button
            key={v.id}
            className={`release-row ${current === v.id ? 'selected' : ''}`}
            onClick={() => {
              setCurrent(v.id);
              if (v.id === baseline) setBaseline(versions.find((x) => x.id !== v.id)!.id);
            }}
          >
            <span className="timeline-node">
              <Icon name="releases" />
            </span>
            <div>
              <span className="release-version">{v.id}</span>
              <h3>{v.name}</h3>
              <p>
                Example release {i + 1} · {number(v.players)} eligible players
              </p>
            </div>
            <span className="release-date">
              Relative example timeline
              <Icon name="arrow" size={15} />
            </span>
          </button>
        ))}
      </div>
    </>
  );
}
