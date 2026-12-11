import React, { useEffect, useRef, useState } from 'react';
export function Icon({ name, size = 18 }: { name: string; size?: number }) {
  const paths: Record<string, React.ReactNode> = {
    overview: (
      <>
        <rect x="3" y="3" width="7" height="7" rx="1" />
        <rect x="14" y="3" width="7" height="7" rx="1" />
        <rect x="3" y="14" width="7" height="7" rx="1" />
        <rect x="14" y="14" width="7" height="7" rx="1" />
      </>
    ),
    journey: (
      <>
        <circle cx="5" cy="5" r="2" />
        <circle cx="19" cy="19" r="2" />
        <path d="M5 7v7a5 5 0 0 0 5 5h7M7 5h7a5 5 0 0 1 5 5v2" />
      </>
    ),
    releases: (
      <>
        <path d="m12 3 9 5-9 5-9-5 9-5Zm-9 9 9 5 9-5M3 16l9 5 9-5" />
      </>
    ),
    retention: (
      <>
        <path d="M3 10a9 9 0 1 1 2 8M3 4v6h6M12 7v5l3 2" />
      </>
    ),
    activity: <path d="M2 12h5l3-8 4 16 3-8h5" />,
    setup: (
      <>
        <path d="m8 7-5 5 5 5m8-10 5 5-5 5m-3-14-2 22" />
      </>
    ),
    settings: (
      <>
        <circle cx="12" cy="12" r="4" />
        <path d="m9 3-1 3-3 1-2 5 2 5 3 1 1 3h6l1-3 3-1 2-5-2-5-3-1-1-3H9Z" />
      </>
    ),
    arrow: <path d="M5 12h14m-5-5 5 5-5 5" />,
    up: <path d="m5 15 7-7 7 7" />,
    down: <path d="m5 9 7 7 7-7" />,
    check: <path d="m5 12 4 4L19 6" />,
    close: <path d="m6 6 12 12M6 18 18 6" />,
    players: (
      <>
        <circle cx="9" cy="8" r="3" />
        <path d="M3 21v-3a6 6 0 0 1 12 0v3m2-16a3 3 0 0 1 0 6m2 4a5 5 0 0 1 2 4v2" />
      </>
    ),
    clock: (
      <>
        <circle cx="12" cy="12" r="9" />
        <path d="M12 6v6l4 2" />
      </>
    ),
    copy: (
      <>
        <rect x="8" y="8" width="12" height="13" rx="2" />
        <path d="M15 8V3H3v13h5" />
      </>
    ),
    info: (
      <>
        <circle cx="12" cy="12" r="9" />
        <path d="M12 11v6m0-10v1" />
      </>
    ),
    bolt: <path d="m14 2-10 12h7l-1 8 10-12h-7l1-8Z" />,
    menu: <path d="M3 6h18M3 12h18M3 18h18" />,
    search: (
      <>
        <circle cx="10" cy="10" r="6" />
        <path d="m15 15 6 6" />
      </>
    ),
    shield: (
      <>
        <path d="m12 2 8 3v7c0 5-8 10-8 10S4 17 4 12V5l8-3Z" />
        <path d="m8 12 3 3 5-6" />
      </>
    ),
    flag: (
      <>
        <path d="M5 22V3m0 0h14l-3 5 3 5H5" />
      </>
    ),
  };
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.6"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {paths[name] || paths.overview}
    </svg>
  );
}
export const duration = (n: number | null) => {
  if (n === null) return '—';
  const seconds = Math.round(n);
  return `${Math.floor(seconds / 60)}m ${seconds % 60}s`;
};
export const number = (n: number) => new Intl.NumberFormat('en-US').format(n);
export function Badge({
  children,
  tone = 'neutral',
}: {
  children: React.ReactNode;
  tone?: string;
}) {
  return <span className={`badge ${tone}`}>{children}</span>;
}
export function Panel({
  title,
  subtitle,
  action,
  children,
  className = '',
}: {
  title?: string;
  subtitle?: string;
  action?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <article className={`panel ${className}`}>
      {title && (
        <div className="panel-head">
          <div>
            <h2>{title}</h2>
            {subtitle && <p>{subtitle}</p>}
          </div>
          {action}
        </div>
      )}
      {children}
    </article>
  );
}
export function Empty({
  icon = 'activity',
  title,
  children,
  onPreview,
}: {
  icon?: string;
  title: string;
  children: React.ReactNode;
  onPreview?: () => void;
}) {
  return (
    <div className="empty">
      <span className="empty-icon">
        <Icon name={icon} size={25} />
      </span>
      <h3>{title}</h3>
      <p>{children}</p>
      {onPreview && (
        <button className="button" onClick={onPreview}>
          Explore example data <Icon name="arrow" size={14} />
        </button>
      )}
    </div>
  );
}
export function Copy({ text, label = 'Copy' }: { text: string; label?: string }) {
  const [state, setState] = useState('');
  return (
    <button
      className="button small"
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(text);
          setState('Copied');
        } catch {
          setState('Copy unavailable');
        }
        setTimeout(() => setState(''), 2500);
      }}
    >
      <Icon name={state === 'Copied' ? 'check' : 'copy'} size={13} />
      {state || label}
    </button>
  );
}
export function Metric({
  label,
  value,
  detail,
  change,
  icon = 'clock',
  live = false,
}: {
  label: string;
  value: string | number;
  detail: string;
  change?: string;
  icon?: string;
  /** The live-players brick: yellow, with studs, and it snaps when the value changes. */
  live?: boolean;
}) {
  const [snap, setSnap] = useState(false);
  const previous = useRef(value);
  useEffect(() => {
    if (!live || previous.current === value) return;
    previous.current = value;
    setSnap(true);
    const timer = setTimeout(() => setSnap(false), 400);
    return () => clearTimeout(timer);
  }, [live, value]);

  return (
    <article className={`panel metric${live ? ' live' : ''}${snap ? ' snap' : ''}`}>
      {live && (
        <span className="studs" aria-hidden="true">
          <i />
          <i />
          <i />
          <i />
        </span>
      )}
      <div className="metric-label">
        {label}
        <Icon name={icon} size={16} />
      </div>
      <div className="metric-value">{value}</div>
      <div className="metric-bottom">
        {change && <span className="metric-change">{change}</span>}
        <span>{detail}</span>
      </div>
    </article>
  );
}
export function Chart({
  values,
  labels,
  empty = false,
}: {
  values: number[];
  labels: string[];
  empty?: boolean;
}) {
  const [selected, setSelected] = useState<number | null>(null);
  const max = Math.max(...values, 1);
  const peak = Math.ceil(max / 10) * 10;
  return (
    <div className="chart-container">
      <div className="chart-scale">
        {[peak, Math.round(peak * 0.75), Math.round(peak * 0.5), Math.round(peak * 0.25), 0].map(
          (n, i) => (
            <span key={i}>{number(n)}</span>
          ),
        )}
      </div>
      <div className="chart-main">
        <div className="chart-gridlines">
          {[0, 1, 2, 3, 4].map((n) => (
            <i key={n} />
          ))}
        </div>
        <div className="chart-bars">
          {values.map((v, i) => (
            <button
              key={i}
              className={`chart-column ${selected === i ? 'selected' : ''}`}
              aria-label={`${labels[i] || i}: ${v} session starts`}
              onFocus={() => setSelected(i)}
              onMouseEnter={() => setSelected(i)}
              onMouseLeave={() => setSelected(null)}
              onBlur={() => setSelected(null)}
              onClick={() => setSelected(i)}
            >
              <span style={{ height: `${(v / peak) * 100}%` }} />
            </button>
          ))}
        </div>
        {selected !== null && !empty && (
          <div className="chart-tooltip" role="status">
            {labels[selected]} <strong>{number(values[selected])} starts</strong>
          </div>
        )}
        {empty && (
          <div className="chart-empty">
            <Icon name="activity" size={30} />
            <strong>Your next session starts here.</strong>
            <span>Connect your game to see player activity.</span>
          </div>
        )}
        <div className="chart-axis">
          <span>{labels[0]}</span>
          <span>{labels[Math.floor(labels.length / 2)]}</span>
          <span>{labels[labels.length - 1]}</span>
        </div>
      </div>
    </div>
  );
}
