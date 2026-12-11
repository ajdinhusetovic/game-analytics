import { useEffect, useState } from 'react';
import type { Invite } from '../../shared/contracts';
import { api } from '../api';
import { Badge, Copy, Empty, Icon, Panel } from '../components/ui';
import { useWorkspace } from '../workspace';

type Tab = 'account' | 'invites' | 'data & storage';

export function SettingsPage() {
  const { user } = useWorkspace();
  const tabs: Tab[] = user?.isOwner
    ? ['account', 'invites', 'data & storage']
    : ['account', 'data & storage'];
  const [tab, setTab] = useState<Tab>('account');

  return (
    <>
      <div className="page-tabs" role="group" aria-label="Settings section">
        {tabs.map((name) => (
          <button key={name} className={tab === name ? 'active' : ''} onClick={() => setTab(name)}>
            {name}
          </button>
        ))}
      </div>
      {tab === 'account' && <AccountSettings />}
      {tab === 'invites' && <InviteSettings />}
      {tab === 'data & storage' && <DataSettings />}
    </>
  );
}

function AccountSettings() {
  const { user, games, signOut } = useWorkspace();
  if (!user) return null;
  return (
    <Panel title="Your account" subtitle="Signed in with a login cookie that lasts 30 days.">
      <div className="settings-form">
        <dl className="account-details">
          <div>
            <dt>Username</dt>
            <dd>{user.username}</dd>
          </div>
          <div>
            <dt>Role</dt>
            <dd>
              <Badge tone={user.isOwner ? 'blue' : 'neutral'}>
                {user.isOwner ? 'Workspace owner' : 'Member'}
              </Badge>
            </dd>
          </div>
          <div>
            <dt>Games</dt>
            <dd>{games.length}</dd>
          </div>
        </dl>
        <p className="muted">
          Each account only sees its own games.{' '}
          {user.isOwner && 'Invite friends from the Invites tab.'}
        </p>
        <button className="button" onClick={() => void signOut()}>
          Sign out
        </button>
      </div>
    </Panel>
  );
}

function InviteSettings() {
  const [invites, setInvites] = useState<Invite[] | null>(null);
  const [created, setCreated] = useState<string | null>(null);
  const [error, setError] = useState('');

  const load = () =>
    api
      .invites()
      .then((result) => setInvites(result.invites))
      .catch((caught: Error) => setError(caught.message));
  useEffect(() => void load(), []);

  async function create() {
    setError('');
    try {
      setCreated((await api.createInvite()).code);
      await load();
    } catch (caught) {
      setError((caught as Error).message);
    }
  }

  async function revoke(id: string) {
    setError('');
    try {
      await api.revokeInvite(id);
      await load();
    } catch (caught) {
      setError((caught as Error).message);
    }
  }

  const status = (invite: Invite) =>
    invite.usedBy
      ? `Used by ${invite.usedBy}`
      : Date.parse(invite.expiresAt) < Date.now()
        ? 'Expired'
        : `Expires ${new Date(invite.expiresAt).toLocaleDateString()}`;

  return (
    <Panel
      title="Invite a friend"
      subtitle="Registration is invite-only. Each code works once and expires after 7 days."
      action={
        <button className="button primary small" onClick={create}>
          Create invite
        </button>
      }
    >
      <div className="settings-form">
        {created && (
          <div className="key-reveal">
            <div className="context-note compact">
              <Icon name="info" size={16} />
              <span>
                Send this code to your friend. It’s shown once. They enter it on the sign-up page.
              </span>
            </div>
            <code className="key-value">{created}</code>
            <div className="button-row">
              <Copy text={created} label="Copy invite code" />
            </div>
          </div>
        )}
        {error && (
          <p className="form-message error" role="alert">
            {error}
          </p>
        )}
        {invites?.length ? (
          <ul className="invite-list">
            {invites.map((invite) => (
              <li key={invite.id}>
                <code>{invite.codePrefix}…</code>
                <span>{status(invite)}</span>
                {!invite.usedBy && (
                  <button className="text-button" onClick={() => revoke(invite.id)}>
                    Revoke
                  </button>
                )}
              </li>
            ))}
          </ul>
        ) : (
          invites && (
            <Empty title="No invites yet." icon="players">
              Create an invite to let a friend register their own games.
            </Empty>
          )
        )}
      </div>
    </Panel>
  );
}

function DataSettings() {
  return (
    <div className="stack">
      <Panel
        title="Data retention"
        subtitle="Current server policy. These are storage rules, not paid allowances."
      >
        <div className="explanation">
          <p>
            <strong>Session details:</strong> 90 days. <strong>Retry receipts:</strong> 2 days. The
            running server performs a bounded cleanup once per hour.
          </p>
          <p>
            Cleanup does not run while the service is asleep; <code>npm run db:cleanup</code> runs
            it on demand. Deleting a game removes all of its collected sessions immediately.
          </p>
        </div>
      </Panel>
      <Panel
        title="Infrastructure capacity"
        subtitle="No capacity estimate is presented as measured usage."
      >
        <div className="explanation">
          <p>
            All games share one server and one database. Check database storage and outbound traffic
            in your hosting dashboards.
          </p>
          <p>No CCU limit has been validated by load testing yet.</p>
          <a className="text-button" href="#project">
            View project status and roadmap <Icon name="arrow" size={14} />
          </a>
        </div>
      </Panel>
    </div>
  );
}
