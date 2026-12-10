import { useState } from 'react';
import { api } from '../api';
import { KeyReveal } from '../components/KeyReveal';
import { Badge, Empty, Icon, Panel } from '../components/ui';
import { navigate } from '../navigation';
import { useWorkspace } from '../workspace';

const milestoneTemplates: Record<string, string[]> = {
  custom: ['gameplay_started', 'first_goal_completed', 'next_activity_started'],
  trivia: ['first_round_started', 'first_answer_submitted', 'first_round_finished'],
  simulator: ['first_block', 'first_sell', 'first_upgrade', 'first_rebirth'],
  obby: ['first_checkpoint', 'first_stage_complete', 'first_finish'],
  tycoon: ['first_claim', 'first_purchase', 'first_floor'],
};

const steps = [
  {
    label: 'Install the script',
    title: 'A small script. A direct connection.',
    subtitle: 'Session tracking installs as one server script with your game’s key.',
  },
  {
    label: 'Verify a session',
    title: 'Make sure your signal arrives.',
    subtitle: 'Test the integration before trusting the numbers.',
  },
  {
    label: 'Map your milestones',
    title: 'Track the moments that matter.',
    subtitle: 'Planned: define your own milestones, or start from a genre template.',
  },
];

export function ConnectPage({ connected }: { connected: boolean }) {
  const { game, preview } = useWorkspace();
  const [step, setStep] = useState(0);

  if (!game && !preview) {
    return (
      <Panel>
        <Empty title="Register a game first." icon="releases">
          Each game gets its own ingestion key. <a href="#games">Register your game →</a>
        </Empty>
      </Panel>
    );
  }

  return (
    <>
      <div className="setup-progress">
        {steps.map((item, i) => (
          <button
            key={item.label}
            className={step === i ? 'selected' : ''}
            onClick={() => setStep(i)}
          >
            <span>{i === 1 && connected ? <Icon name="check" size={14} /> : i + 1}</span>
            <div>
              <small>STEP 0{i + 1}</small>
              <strong>{item.label}</strong>
            </div>
            {i < steps.length - 1 && <Icon name="arrow" size={15} />}
          </button>
        ))}
      </div>
      <div className="setup-layout">
        <Panel title={steps[step].title} subtitle={steps[step].subtitle}>
          <div className="setup-body">
            {step === 0 && <InstallStep />}
            {step === 1 && <VerifyStep connected={connected} />}
            {step === 2 && <MilestonesStep />}
            {step < steps.length - 1 && (
              <div className="setup-next">
                <button className="text-button" onClick={() => setStep(step + 1)}>
                  Next: {steps[step + 1].label.toLowerCase()} <Icon name="arrow" size={14} />
                </button>
              </div>
            )}
          </div>
        </Panel>
        <div className="setup-side">
          <span className="eyebrow">A GOOD FIRST CONNECTION</span>
          <h2>
            Small steps.
            <br />
            Useful signals.
          </h2>
          <div>
            <Icon name="players" />
            <strong>Sessions, automatically</strong>
            <p>Joins, leaves, and periodic heartbeats with retries.</p>
          </div>
          <div>
            <Icon name="shield" />
            <strong>Server-side by design</strong>
            <p>Keep the key and authoritative game events on the server.</p>
          </div>
          <div>
            <Icon name="journey" />
            <strong>Your game, your milestones</strong>
            <p>Start with a few meaningful actions, then build your journey.</p>
          </div>
        </div>
      </div>
    </>
  );
}

function InstallStep() {
  const { game, preview, issuedKeys, rememberKey, reloadGames } = useWorkspace();
  const [confirming, setConfirming] = useState(false);
  const [error, setError] = useState('');
  const issuedKey = game ? issuedKeys[game.id] : undefined;

  async function issueKey() {
    if (!game) return;
    setError('');
    try {
      const { ingestKey } = await api.rotateKey(game.id);
      rememberKey(game.id, ingestKey);
      await reloadGames();
      setConfirming(false);
    } catch (caught) {
      setError((caught as Error).message);
    }
  }

  return (
    <>
      {preview ? (
        <div className="context-note compact">
          <Icon name="info" size={16} />
          <span>
            Example workspace. Sign in and register a game to get a real ingestion key and script.
          </span>
        </div>
      ) : issuedKey ? (
        <KeyReveal ingestKey={issuedKey} />
      ) : (
        <div className="key-missing">
          <p>
            The key for <strong>{game?.name}</strong> (<code>{game?.keyPrefix}…</code>) was shown
            when it was issued and can’t be displayed again. If you still have the script, you’re
            done. Otherwise issue a new key.
          </p>
          {confirming ? (
            <div className="button-row">
              <span className="muted">
                The current key stops working immediately. Servers using it stop uploading until
                they run the new script.
              </span>
              <button className="button primary" onClick={issueKey}>
                Issue new key
              </button>
              <button className="button" onClick={() => setConfirming(false)}>
                Cancel
              </button>
            </div>
          ) : (
            <button className="button" onClick={() => setConfirming(true)}>
              Issue a new key and script
            </button>
          )}
          {error && (
            <p className="form-message error" role="alert">
              {error}
            </p>
          )}
        </div>
      )}
      <div className="install-instructions">
        <span>01</span>
        <p>
          In Studio, add a <strong>Script</strong> to <strong>ServerScriptService</strong> and paste
          the downloaded script into it.
        </p>
        <span>02</span>
        <p>
          Turn on <strong>Allow HTTP Requests</strong> in Game Settings → Security.
        </p>
        <span>03</span>
        <p>Publish, then join the game. Studio play tests appear under Studio testing.</p>
      </div>
    </>
  );
}

function VerifyStep({ connected }: { connected: boolean }) {
  const { preview } = useWorkspace();
  const success = connected && !preview;
  return (
    <>
      <div className="verification">
        <span className={`verification-icon ${success ? 'success' : ''}`}>
          <Icon name={success ? 'check' : 'activity'} size={32} />
        </span>
        <h3>
          {preview
            ? 'Preview the connection flow'
            : connected
              ? 'Your first signal arrived.'
              : 'Waiting for your first signal.'}
        </h3>
        <p>
          {preview
            ? 'Sign in and register a game to verify your own installation.'
            : connected
              ? 'At least one session has been received in the selected environment. Open Live activity to inspect it.'
              : 'Use Studio testing for play tests, or Production for a published session. This page checks every 15 seconds.'}
        </p>
        <button className="button" onClick={() => navigate('activity')}>
          Open live activity <Icon name="arrow" size={14} />
        </button>
      </div>
      <div className="definition">
        <h3>No session yet?</h3>
        <p>
          Check Allow HTTP Requests and that the game’s universe ID matches the one you registered.
          The Output window in Studio shows <code>[Analytics]</code> warnings, for example when a
          key was rotated.
        </p>
      </div>
    </>
  );
}

function MilestonesStep() {
  const [template, setTemplate] = useState('custom');
  return (
    <>
      <label className="field">
        Your game’s starting point
        <select value={template} onChange={(e) => setTemplate(e.target.value)}>
          <option value="custom">Custom / any Roblox game</option>
          <option value="trivia">Trivia / quiz</option>
          <option value="simulator">Simulator / incremental</option>
          <option value="obby">Obby / platformer</option>
          <option value="tycoon">Tycoon</option>
        </select>
      </label>
      <div className="context-note compact">
        <Icon name="info" size={16} />
        <span>
          Milestone instrumentation is a planned SDK extension. These examples are a design preview
          and cannot be used with the current session-only SDK.
        </span>
      </div>
      {milestoneTemplates[template].map((event, i) => (
        <div className="milestone-guide" key={event}>
          <div>
            <span className="step-number">0{i + 1}</span>
            <strong>{event.replaceAll('_', ' ')}</strong>
            <Badge>PLANNED</Badge>
          </div>
          <code>Analytics:milestone(player, "{event}")</code>
          <p>
            Add after the server confirms the action succeeded. Count the first successful
            occurrence per player.
          </p>
        </div>
      ))}
    </>
  );
}
