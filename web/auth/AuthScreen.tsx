import { useEffect, useState, type FormEvent } from 'react';
import type { SetupStatus, User } from '../../shared/contracts';
import { api } from '../api';
import { Icon } from '../components/ui';

type Mode = 'login' | 'register';

/** Sign in, create an account with an invite, or create the first (owner) account. */
export function AuthScreen({
  onSignedIn,
  onDemo,
}: {
  onSignedIn: (user: User) => void;
  onDemo: () => void;
}) {
  const [status, setStatus] = useState<SetupStatus | null>(null);
  const [mode, setMode] = useState<Mode>('login');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [code, setCode] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    api
      .setupStatus()
      .then((result) => {
        setStatus(result);
        if (result.needsSetup) setMode('register');
      })
      .catch((caught: Error) => setError(caught.message));
  }, []);

  const firstAccount = Boolean(status?.needsSetup);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError('');
    try {
      const { user } =
        mode === 'login'
          ? await api.login(username, password)
          : await api.register(username, password, code);
      onSignedIn(user);
    } catch (caught) {
      setError((caught as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="auth-screen">
      <section className="auth-card">
        <div className="brand">
          <span className="brand-icon">
            <Icon name="activity" size={24} />
          </span>
          <span>
            SIGNAL<span className="brand-beta">ALPHA</span>
            <small>GAME INTELLIGENCE</small>
          </span>
        </div>

        <h1>
          {firstAccount
            ? 'Create the owner account.'
            : mode === 'login'
              ? 'Welcome back.'
              : 'Join with an invite.'}
        </h1>
        <p className="muted">
          {firstAccount
            ? 'This deployment has no accounts yet. Use the SETUP_CODE from the server environment.'
            : mode === 'login'
              ? 'Sign in to see your Roblox games.'
              : 'Ask the workspace owner for an invite code.'}
        </p>

        {!firstAccount && (
          <div className="page-tabs" role="group" aria-label="Sign in or register">
            {(['login', 'register'] as const).map((tab) => (
              <button
                key={tab}
                className={mode === tab ? 'active' : ''}
                onClick={() => {
                  setMode(tab);
                  setError('');
                }}
              >
                {tab === 'login' ? 'Sign in' : 'Create account'}
              </button>
            ))}
          </div>
        )}

        <form onSubmit={submit}>
          <label className="field">
            Username
            <input
              required
              autoComplete="username"
              minLength={3}
              maxLength={32}
              value={username}
              onChange={(e) => setUsername(e.target.value)}
            />
          </label>
          <label className="field">
            Password
            <input
              required
              type="password"
              autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
              minLength={mode === 'login' ? 1 : 10}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
            {mode === 'register' && <small>At least 10 characters.</small>}
          </label>
          {mode === 'register' && (
            <label className="field">
              {firstAccount ? 'Setup code' : 'Invite code'}
              <input
                required
                type={firstAccount ? 'password' : 'text'}
                autoComplete="off"
                value={code}
                onChange={(e) => setCode(e.target.value)}
                placeholder={firstAccount ? 'SETUP_CODE' : 'inv_…'}
              />
              {firstAccount && !status?.setupAvailable && (
                <small>SETUP_CODE is not set on the server yet. Add it and redeploy.</small>
              )}
            </label>
          )}
          {error && (
            <p className="form-message error" role="alert">
              {error}
            </p>
          )}
          <button className="button primary full" disabled={busy || !status}>
            {busy ? 'Please wait…' : mode === 'login' ? 'Sign in' : 'Create account'}
            <Icon name="arrow" size={14} />
          </button>
        </form>

        <div className="auth-demo">
          <span>Just looking around?</span>
          <button className="text-button" onClick={onDemo}>
            Explore the example workspace <Icon name="arrow" size={13} />
          </button>
        </div>
      </section>
    </div>
  );
}
