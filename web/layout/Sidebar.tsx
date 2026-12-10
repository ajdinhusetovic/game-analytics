import { Fragment } from 'react';
import { Icon } from '../components/ui';
import { pages, type PageId } from '../navigation';
import { useWorkspace } from '../workspace';

export function Sidebar({ page, open }: { page: PageId; open: boolean }) {
  const { user } = useWorkspace();
  const name = user?.username ?? 'Example studio';

  return (
    <aside className={open ? 'sidebar open' : 'sidebar'}>
      <a className="brand" href="#overview">
        <span className="brand-icon">
          <Icon name="activity" size={24} />
        </span>
        <span>
          SIGNAL<span className="brand-beta">ALPHA</span>
          <small>GAME INTELLIGENCE</small>
        </span>
      </a>
      <div className="workspace-card">
        <div className="workspace-avatar">{name[0]?.toUpperCase()}</div>
        <span>
          {name}
          <small>
            {user ? (user.isOwner ? 'Workspace owner' : 'Member') : 'Example workspace'}
          </small>
        </span>
      </div>
      <nav aria-label="Main navigation">
        {pages.map((item) => (
          <Fragment key={item.id}>
            {item.group && <p className="nav-label">{item.group}</p>}
            <a
              href={`#${item.id}`}
              className={`nav-link ${page === item.id ? 'active' : ''}`}
              aria-current={page === item.id ? 'page' : undefined}
            >
              <Icon name={item.icon} size={17} />
              {item.name}
              {item.preview && <span className="preview-nav-tag">PREVIEW</span>}
            </a>
          </Fragment>
        ))}
      </nav>
      <div className="sidebar-note">
        <Icon name="bolt" />
        <strong>Build something they return to.</strong>
        <p>A better next release starts with a little more understanding.</p>
      </div>
      <div className="sidebar-footer">
        <span className="status-dot" />
        Personal project<span>v0.4</span>
      </div>
    </aside>
  );
}
