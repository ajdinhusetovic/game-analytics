import { configuredScript, downloadScript } from '../sdk-script';
import { Copy, Icon } from './ui';

/**
 * Shows a newly issued ingestion key with the configured script. The key cannot be shown
 * again after this browser tab is closed; a new one can always be issued.
 */
export function KeyReveal({ ingestKey }: { ingestKey: string }) {
  const script = () => configuredScript(location.origin, ingestKey);
  return (
    <div className="key-reveal">
      <div className="context-note compact">
        <Icon name="shield" size={16} />
        <span>
          <strong>Copy this key now.</strong> Only a hash is stored, so it can’t be shown again
          after you leave. Keep it in a server Script, never in a LocalScript.
        </span>
      </div>
      <code className="key-value">{ingestKey}</code>
      <div className="button-row">
        <button className="button primary" onClick={() => downloadScript(script())}>
          Download configured script <Icon name="arrow" size={14} />
        </button>
        <Copy text={ingestKey} label="Copy key" />
        <Copy text={script()} label="Copy script" />
      </div>
    </div>
  );
}
