import { offers } from '../data/commerce-sample';
import { useState } from 'react';
import { Badge, Icon, Metric, Panel, number } from '../components/ui';
import '../styles/insights.css';
type OfferKey = keyof typeof offers;

export function PurchaseAnalysis() {
  const [offer, setOffer] = useState<OfferKey>('starter');
  const data = offers[offer];
  const [step, setStep] = useState(1);
  const rows = [
    {
      name: 'Saw the offer',
      count: data.viewed,
      note: 'Unique players with an offer-view event. Your game must send this event when the offer is actually visible.',
    },
    {
      name: 'Opened the purchase prompt',
      count: data.prompted,
      note: 'Players from the first step who opened the prompt afterward. Opening or closing a prompt is not proof of payment.',
    },
    {
      name: 'Made a confirmed purchase',
      count: data.buyers,
      note: 'Players from the previous steps with a recorded, deduplicated receipt afterward. Multiple purchases by one player count once in this funnel.',
    },
  ];
  const conversion = (data.buyers / data.viewed) * 100;
  return (
    <>
      <div className="analysis-section-heading">
        <div>
          <Badge tone="purple">EXAMPLE · PURCHASE FUNNEL</Badge>
          <h2>Find the gap before the purchase.</h2>
          <p>Fictional last 7 days · ordered steps within the same session · production example</p>
        </div>
        <label className="analysis-select">
          Example offer
          <select value={offer} onChange={(e) => setOffer(e.target.value as OfferKey)}>
            <option value="starter">Starter bundle</option>
            <option value="revive">Second chance</option>
          </select>
        </label>
      </div>

      <div className="metric-grid three">
        <Metric
          label="Offer-to-purchase conversion"
          value={`${conversion.toFixed(1)}%`}
          detail={`${number(data.buyers)} of ${number(data.viewed)} exposed players`}
          icon="journey"
        />
        <Metric
          label="Recorded purchases"
          value={number(data.purchases)}
          detail={`${number(data.buyers)} buyers · includes repeat purchases`}
          icon="players"
        />
        <Metric
          label="Recorded Robux spent"
          value={`${number(data.robux)} R$`}
          detail="Gross recorded spend · not settled earnings"
          icon="activity"
        />
      </div>
      <div className="analysis-analysis-grid">
        <Panel
          title={`${data.name} · purchase funnel`}
          subtitle="Select a step to see how it is measured."
          action={<Badge>EXAMPLE</Badge>}
        >
          <div className="analysis-funnel">
            {rows.map((row, i) => (
              <button key={row.name} aria-pressed={step === i} onClick={() => setStep(i)}>
                <div className="analysis-funnel-title">
                  <span className="step-number">0{i + 1}</span>
                  <strong>{row.name}</strong>
                  <span>{number(row.count)}</span>
                </div>
                <div className="analysis-funnel-bar">
                  <span style={{ width: `${(row.count / data.viewed) * 100}%` }} />
                </div>
                <div className="analysis-funnel-meta">
                  <span>{((row.count / data.viewed) * 100).toFixed(1)}% of exposed players</span>
                  <span>
                    {i
                      ? `${((row.count / rows[i - 1].count) * 100).toFixed(1)}% from previous step`
                      : 'Starting population'}
                  </span>
                </div>
              </button>
            ))}
          </div>
        </Panel>
        <Panel className="analysis-detail">
          <Badge tone="purple">STEP {step + 1} / 3</Badge>
          <h3>{rows[step].name}</h3>
          <strong className="analysis-detail-value">{number(rows[step].count)}</strong>
          <p>{rows[step].note}</p>
          <div className="analysis-observation">
            <strong>Worth investigating</strong>
            <p>
              {step === 0
                ? 'Are players seeing the offer at a useful point in their session?'
                : step === 1
                  ? `${number(data.viewed - data.prompted)} exposed players did not open the prompt. Check the offer’s timing, visibility and relevance.`
                  : `${number(data.prompted - data.buyers)} prompt openers did not reach a recorded purchase. Check price, cancellations and receipt coverage.`}
            </p>
          </div>
          <small>
            Example observation, not an AI diagnosis. Missing instrumentation can also create an
            apparent drop-off.
          </small>
        </Panel>
      </div>
      <div className="context-note">
        <Icon name="setup" />
        <span>
          Requires offer-view and prompt events plus an integration with the game’s existing receipt
          handler. Purchases are deduplicated by receipt ID. This preview does not collect sales.
        </span>
      </div>
    </>
  );
}

export function AlertPreview() {
  const [enabled, setEnabled] = useState(true);
  const [threshold, setThreshold] = useState('3');
  const [report, setReport] = useState(false);
  const [result, setResult] = useState('');
  return (
    <>
      <div className="analysis-section-heading">
        <div>
          <Badge tone="purple">EXAMPLE · AUTOMATION</Badge>
          <h2>Set a rule. Get your time back.</h2>
          <p>Try the controls locally. No rule is saved and no messages are sent.</p>
        </div>
      </div>
      <div className="analysis-analysis-grid">
        <Panel
          title="Purchase conversion alert"
          subtitle="A transparent rule you control. No AI required."
        >
          <div className="analysis-alert-form">
            <label className="analysis-toggle">
              <span>
                <strong>Monitor purchase conversion</strong>
                <small>For players who saw the Starter bundle</small>
              </span>
              <input
                type="checkbox"
                checked={enabled}
                onChange={(e) => {
                  setEnabled(e.target.checked);
                  setResult('');
                }}
              />
            </label>
            <label className="field">
              Notify when conversion falls below
              <select
                value={threshold}
                onChange={(e) => {
                  setThreshold(e.target.value);
                  setResult('');
                }}
              >
                <option value="3">3%</option>
                <option value="5">5%</option>
                <option value="8">8%</option>
              </select>
            </label>
            <div className="analysis-rule-details">
              <span>
                Window<strong>Last completed hour</strong>
              </span>
              <span>
                Minimum sample<strong>100 exposed players</strong>
              </span>
              <span>
                Delivery concept<strong>In-app notification</strong>
              </span>
            </div>
            <p className="muted">
              Production alerts would check collection health first, avoid repeated notifications
              and explain when data is insufficient.
            </p>
            <button
              className="button analysis-button"
              onClick={() =>
                setResult(
                  !enabled
                    ? 'No notification: this example rule is paused.'
                    : 4 < Number(threshold)
                      ? `Example notification: 4% conversion is below your ${threshold}% threshold. The sample contains 200 exposed players and 8 buyers.`
                      : `No notification: 4% conversion is not below your ${threshold}% threshold. The sample contains 200 exposed players and 8 buyers.`,
                )
              }
            >
              Run example check <Icon name="arrow" size={16} />
            </button>
            {result && (
              <div className="analysis-rule-result" role="status">
                {result}
              </div>
            )}
          </div>
        </Panel>
        <Panel className="analysis-report">
          <Badge tone="purple">SCHEDULED REPORT · CONCEPT</Badge>
          <h3>Your weekly game briefing.</h3>
          <p>
            A recurring summary of sessions, retention, tracked purchases and the releases you’re
            watching.
          </p>
          <label className="analysis-toggle">
            <span>
              <strong>Weekly report</strong>
              <small>Mondays · 09:00 UTC · example schedule</small>
            </span>
            <input type="checkbox" checked={report} onChange={(e) => setReport(e.target.checked)} />
          </label>
          <div className="analysis-report-paper">
            <span className="eyebrow">EXAMPLE BRIEFING</span>
            <strong>Your game, this week.</strong>
            <p>
              2,000 players saw the Starter bundle.
              <br />
              120 reached a confirmed purchase.
              <br />
              Offer-to-purchase conversion: 6.0%.
            </p>
            <span className="analysis-report-status" role="status">
              {report
                ? 'Example schedule enabled locally. Nothing will be sent.'
                : 'Example schedule paused.'}
            </span>
          </div>
          <small>
            Settings reset when you leave this section. Delivery, scheduling and notification
            history need backend implementation.
          </small>
        </Panel>
      </div>
    </>
  );
}

const gameplayExamples = {
  onboarding: {
    name: 'Onboarding',
    steps: ['Joined game', 'Started gameplay', 'Completed first goal', 'Started next activity'],
    current: [2000, 1600, 1040, 680],
    previous: [2000, 1500, 1200, 900],
    times: ['0m 00s', '0m 38s', '4m 20s', '7m 10s'],
  },
  rounds: {
    name: 'Round participation',
    steps: ['Joined game', 'Started first round', 'Finished first round', 'Started another round'],
    current: [2000, 1700, 1360, 1020],
    previous: [2000, 1600, 1120, 800],
    times: ['0m 00s', '0m 50s', '5m 10s', '6m 00s'],
  },
};
export function GameplayAnalysis() {
  const [journey, setJourney] = useState<keyof typeof gameplayExamples>('onboarding');
  const [selected, setSelected] = useState(2);
  const d = gameplayExamples[journey];
  const delta = (d.current[selected] - d.previous[selected]) / 20;
  return (
    <>
      <div className="analysis-section-heading">
        <div>
          <Badge tone="purple">EXAMPLE · GAMEPLAY</Badge>
          <h2>What changed in the player journey?</h2>
          <p>
            v1.4.2 vs. v1.4.1 · 2,000 eligible first-seen players per release · full 20-minute
            observation window
          </p>
        </div>
        <label className="analysis-select">
          Example gameplay journey
          <select
            value={journey}
            onChange={(e) => setJourney(e.target.value as keyof typeof gameplayExamples)}
          >
            <option value="onboarding">Onboarding</option>
            <option value="rounds">Round participation</option>
          </select>
        </label>
      </div>

      <div className="analysis-analysis-grid">
        <Panel
          title={`${d.name} · release comparison`}
          subtitle="Select a milestone. Purple shows v1.4.2; the marker shows v1.4.1."
          action={<Badge tone="purple">EXAMPLE</Badge>}
        >
          <div className="analysis-funnel">
            {d.steps.map((name, i) => (
              <button key={name} aria-pressed={selected === i} onClick={() => setSelected(i)}>
                <div className="analysis-funnel-title">
                  <span className="step-number">0{i + 1}</span>
                  <strong>{name}</strong>
                  <span>{number(d.current[i])}</span>
                </div>
                <div className="analysis-funnel-bar analysis-gameplay-bar">
                  <span style={{ width: `${d.current[i] / 20}%` }} />
                  <i style={{ left: `${Math.min(d.previous[i] / 20, 99.5)}%` }} />
                </div>
                <div className="analysis-funnel-meta">
                  <span>v1.4.2: {(d.current[i] / 20).toFixed(1)}% of eligible players</span>
                  <span>v1.4.1: {(d.previous[i] / 20).toFixed(1)}%</span>
                </div>
              </button>
            ))}
          </div>
        </Panel>
        <Panel className="analysis-detail">
          <Badge tone="purple">EXAMPLE · MILESTONE CHANGE</Badge>
          <h3>{d.steps[selected]}</h3>
          <strong className="analysis-detail-value">
            {(d.current[selected] / 20).toFixed(1)}%
          </strong>
          <p>
            {delta > 0 ? '+' : ''}
            {delta.toFixed(1)} percentage points vs. v1.4.1. {number(d.current[selected])} of 2,000
            eligible players reached this milestone.
          </p>
          <div className="analysis-rule-details">
            <span>
              Previous release<strong>{number(d.previous[selected])} / 2,000</strong>
            </span>
            <span>
              Median time from join<strong>{d.times[selected]}</strong>
            </span>
            <span>
              Did not reach this step
              <strong>
                {selected ? number(d.current[selected - 1] - d.current[selected]) : '—'}
              </strong>
            </span>
          </div>
          <div className="analysis-observation">
            <strong>
              {delta < 0
                ? 'Completion decreased'
                : delta > 0
                  ? 'Completion increased'
                  : 'Starting population'}
            </strong>
            <p>
              {delta < 0
                ? 'Inspect the actions leading to this milestone and check for changes to difficulty, instructions or event coverage.'
                : delta > 0
                  ? 'More eligible players reached this milestone. Check whether the improvement also holds for your important player groups.'
                  : 'Both release examples use the same number of eligible players.'}
            </p>
          </div>
          <small>
            Fictional measured difference. This does not establish a cause or diagnose the game
            automatically.
          </small>
        </Panel>
      </div>
      <Panel
        title="Player segments & retention"
        subtitle="Design concept: apply a consistent player group across gameplay reports."
      >
        <div className="analysis-readiness">
          <div>
            <Badge tone="purple">PLANNED · SEGMENTS</Badge>
            <h3>Who experienced the change?</h3>
            <p>
              Compare new versus returning players, or tracked device and custom attributes, using
              the same funnel definitions. Missing attributes stay unknown.
            </p>
          </div>
          <div>
            <Badge tone="purple">PLANNED · SEGMENTED RETENTION</Badge>
            <h3>Did those players return?</h3>
            <p>
              Follow eligible first-seen cohorts by release or segment. D1 and D7 remain pending
              until their observation windows have ended.
            </p>
          </div>
        </div>
      </Panel>
    </>
  );
}
