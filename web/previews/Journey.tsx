import React, { useState } from 'react';
import { PreviewRequired, type PreviewProps as Props } from '../components/PreviewRequired';
import { Badge, Empty, Icon, Metric, Panel, duration, number } from '../components/ui';
import { steps, versions } from '../data/sample';
import { GameplayAnalysis } from './insights';

/* Design preview with fictional data. No analytics backend exists for this page yet. */
export function Journey({ preview, onPreview, range }: Props) {
  const [selected, setSelected] = useState(3);
  const [window, setWindow] = useState('20');
  const [journey, setJourney] = useState('onboarding');
  const journeySteps =
    journey === 'onboarding'
      ? steps
      : [
          { id: 'join', name: 'Joined game', count: 2000, seconds: 0, event: 'session_join' },
          {
            id: 'round_start',
            name: 'Started first round',
            count: 1700,
            seconds: 50,
            event: 'round_started',
          },
          {
            id: 'round_finish',
            name: 'Finished first round',
            count: 1360,
            seconds: 310,
            event: 'round_finished',
          },
          {
            id: 'another_round',
            name: 'Started another round',
            count: 1020,
            seconds: 360,
            event: 'next_round_started',
          },
        ];
  if (!preview)
    return (
      <PreviewRequired title="Your player journey starts with milestones." onPreview={onPreview}>
        Session collection is connected. Gameplay milestones need the next SDK version. Explore the
        example to see how a journey will work.
      </PreviewRequired>
    );
  const factor = range === '7d' ? 7 : range === '30d' ? 30 : 1;
  const counts = journeySteps.map((s, i) =>
    Math.round(
      s.count * factor * (window === '10' && i > 1 ? 0.82 : window === '60' && i > 1 ? 1.12 : 1),
    ),
  );
  const step = journeySteps[selected];
  const conversion = selected ? (counts[selected] / counts[selected - 1]) * 100 : 100;
  return (
    <>
      <GameplayAnalysis />
      <label className="analysis-select journey-selector">
        Gameplay journey
        <select value={journey} onChange={(e) => setJourney(e.target.value)}>
          <option value="onboarding">Onboarding</option>
          <option value="rounds">Round participation</option>
        </select>
      </label>
      <div className="context-note">
        <Icon name="info" size={16} />
        <span>
          Genre-neutral example: steps represent developer-defined actions. First-seen players have
          a full {window}-minute observation window. Repeated milestones count once per player.
        </span>
      </div>
      <div className="metric-grid three">
        <Metric
          label="Eligible new players"
          value={number(counts[0])}
          detail="Enough time to observe progress"
          icon="players"
        />
        <Metric
          label={journey === 'rounds' ? 'Started another round' : 'Started next activity'}
          value={`${((counts[3] / counts[0]) * 100).toFixed(1)}%`}
          detail={`${number(counts[3])} of ${number(counts[0])} players`}
        />
        <Metric
          label="Time to next activity"
          value={journey === 'rounds' ? '6m 00s' : '5m 04s'}
          detail="Median among players who reached it"
        />
      </div>
      <div className="journey-layout">
        <Panel
          title="Example player journey"
          subtitle="Select a step to inspect its conversion and definition."
          action={
            <label className="inline-label">
              Within
              <select
                value={window}
                onChange={(e) => setWindow(e.target.value)}
                aria-label="Journey observation window"
              >
                <option value="10">10 minutes</option>
                <option value="20">20 minutes</option>
                <option value="60">60 minutes</option>
              </select>
            </label>
          }
        >
          <div className="funnel">
            {journeySteps.map((s, i) => (
              <button
                className={`funnel-row ${selected === i ? 'selected' : ''}`}
                key={s.id}
                onClick={() => setSelected(i)}
              >
                <div className="funnel-title">
                  <span className="step-number">0{i + 1}</span>
                  <strong>{s.name}</strong>
                  <span>{number(counts[i])} players</span>
                </div>
                <div className="funnel-track">
                  <span style={{ width: `${(counts[i] / counts[0]) * 100}%` }} />
                </div>
                <div className="funnel-caption">
                  <span>{((counts[i] / counts[0]) * 100).toFixed(1)}% of eligible players</span>
                  <span>
                    {i
                      ? `${((counts[i] / counts[i - 1]) * 100).toFixed(1)}% from previous step`
                      : 'Starting cohort'}
                  </span>
                </div>
              </button>
            ))}
          </div>
          <div className="panel-footnote">
            Players are first-seen since installation. This example uses ordered steps within a
            single server visit.
          </div>
        </Panel>
        <Panel className="step-detail">
          <span className="eyebrow">
            Step {selected + 1} of {journeySteps.length}
          </span>
          <h2>{step.name}</h2>
          <div className="detail-number">
            {conversion.toFixed(1)}
            <span>%</span>
          </div>
          <p>
            {selected
              ? 'of players at the previous step reached this milestone.'
              : 'of eligible players entered this journey.'}
          </p>
          <div className="detail-line">
            <span>Players reached</span>
            <strong>{number(counts[selected])}</strong>
          </div>
          <div className="detail-line">
            <span>Median time from join</span>
            <strong>{duration(step.seconds)}</strong>
          </div>
          <div className="detail-line">
            <span>Did not reach this step</span>
            <strong>{selected ? number(counts[selected - 1] - counts[selected]) : '—'}</strong>
          </div>
          <div className="definition">
            <h3>What counts?</h3>
            <p>
              {selected
                ? `The server confirms ${step.name.toLowerCase()} after all previous steps, within ${window} minutes of joining.`
                : 'A first-seen player joins and has enough elapsed time for the selected observation window.'}
            </p>
          </div>
          <code className="event-name">{step.event}</code>
          <a className="text-button" href="#setup">
            View instrumentation guide <Icon name="arrow" size={13} />
          </a>
        </Panel>
      </div>
      <div className="callout">
        <span className="insight-symbol amber">
          <Icon name="search" />
        </span>
        <div>
          <h3>A place to investigate, not a verdict.</h3>
          <p>
            Players may leave, explore something else, or need more time. Use the funnel to choose
            where to test a change.
          </p>
        </div>
      </div>
    </>
  );
}
