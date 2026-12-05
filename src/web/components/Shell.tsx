import { MagnifyingGlass, Plus, X } from '@phosphor-icons/react';
import { api } from '../api.ts';
import { useWs } from '../state.tsx';
import { NamedIcon } from './icons.tsx';

export function Sidebar() {
  const { boot, current, open, reload } = useWs();
  return (
    <nav className="sidebar" aria-label="Sections">
      <div className="brand"><i aria-hidden="true" />Workspace</div>
      {boot.sections.map((s) => (
        <button
          key={s.id}
          className="nav"
          aria-current={current === s.id ? 'page' : undefined}
          onClick={(e) => open(s.id, { newTab: e.metaKey })}
        >
          <NamedIcon name={typeof s.props.icon === 'string' ? s.props.icon : undefined} />
          {s.title}
        </button>
      ))}
      <button className="nav quiet" onClick={async () => {
        const p = await api.create({ title: 'New section', section: true });
        await reload();
        open(p.id);
      }}>
        <Plus size={16} aria-hidden="true" />New section
      </button>
      <div className="sep" />
      <button className="nav quiet" aria-current={current === 'settings' ? 'page' : undefined} onClick={() => open('settings')}>
        <NamedIcon name="gear" />Settings
      </button>
      <button className="nav quiet" aria-current={current === 'trash' ? 'page' : undefined} onClick={() => open('trash')}>
        <NamedIcon name="trash" />Trash
      </button>
    </nav>
  );
}

export function Tabs() {
  const { tabs, titles, current, open, close, setSearchOpen } = useWs();
  const label = (id: string) => (id === 'settings' ? 'Settings' : id === 'trash' ? 'Trash' : titles[id] || 'Untitled');
  return (
    <div className="tabs" role="tablist" aria-label="Open pages">
      {tabs.map((id) => (
        <div key={id} className="tab" role="tab" aria-selected={id === current}>
          <button className="open" onClick={() => open(id)} title={label(id)}>{label(id)}</button>
          {tabs.length > 1 && (
            <button className="x" aria-label={`Close ${label(id)}`} onClick={() => close(id)}><X size={12} /></button>
          )}
        </div>
      ))}
      <span className="spacer" />
      <button className="searchbtn" onClick={() => setSearchOpen(true)} aria-keyshortcuts="Meta+O">
        <MagnifyingGlass size={13} aria-hidden="true" /> Search <span className="faint">⌘O</span>
      </button>
    </div>
  );
}
