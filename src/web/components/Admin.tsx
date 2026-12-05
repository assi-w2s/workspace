// Settings and Trash.
import { useEffect, useState } from 'react';
import type { Page } from '../../core/model.ts';
import { visibleId } from '../../core/git.ts';
import { api } from '../api.ts';
import { useWs } from '../state.tsx';
import { formatDate } from './Cell.tsx';
import { announceChange } from './ViewTable.tsx';
import { confirm } from './Confirm.tsx';

export function TrashPage() {
  const { open } = useWs();
  const [pages, setPages] = useState<Page[] | null>(null);
  const load = () => api.trashList().then(setPages);
  useEffect(() => { load(); }, []);
  return (
    <div className="content">
      <div>
        <h1 className="title">Trash</h1>
        <p className="lede">Pages here are deleted for good after 30 days.</p>
      </div>
      {pages && !pages.length && <p className="empty">Trash is empty.</p>}
      {pages && pages.length > 0 && (
        <div className="frame">
          <table className="grid">
            <thead><tr><th>Title</th><th>Deleted</th><th /></tr></thead>
            <tbody>
              {pages.map((p) => (
                <tr key={p.id}>
                  <td>{p.number !== null && <span className="dim">{visibleId(p.number)} </span>}{p.title || 'Untitled'}</td>
                  <td className="dim">{formatDate(p.deletedAt!)}</td>
                  <td style={{ textAlign: 'right' }}>
                    <button className="btn" onClick={async () => { await api.restore(p.id); announceChange(); await load(); open(p.id); }}>Restore</button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

export function SettingsPage() {
  const { boot, reload } = useWs();
  const [repos, setRepos] = useState(boot.settings.repos.join('\n'));
  const [saved, setSaved] = useState(false);
  const put = async (key: string, value: unknown) => {
    await fetch(`/api/settings/${key}`, { method: 'PUT', headers: { 'content-type': 'application/json' }, body: JSON.stringify(value) });
    await reload();
  };
  return (
    <div className="content page">
      <h1 className="title">Settings</h1>
      <dl className="props">
        <dt>Theme</dt>
        <dd>
          <div className="row" role="group" aria-label="Theme">
            {(['dark', 'light'] as const).map((t) => (
              <button key={t} className="btn" aria-pressed={boot.settings.theme === t} onClick={() => put('theme', t)}>{t === 'dark' ? 'Dark olive' : 'Light'}</button>
            ))}
          </div>
        </dd>
      </dl>
      <label style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
        <span><strong>Repos to scan for branches</strong> <span className="dim">One folder per line. Branches whose name contains a WS id show on that Story.</span></span>
        <textarea rows={4} value={repos} onChange={(e) => { setRepos(e.target.value); setSaved(false); }}
          style={{ background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 6, padding: 10, fontFamily: 'ui-monospace, monospace', fontSize: 13 }} />
      </label>
      <div className="row">
        <button className="btn primary" onClick={async () => { await put('repos', repos.split('\n').map((r) => r.trim()).filter(Boolean)); setSaved(true); }}>Save repos</button>
        {saved && <span className="dim">Saved.</span>}
      </div>
      <TypesEditor />
      <div>
        <strong>People</strong>
        <p className="dim" style={{ margin: '4px 0' }}>{boot.people.map((p) => p.name).join(', ') || 'No one yet. Add people from a Person property on any Page.'}</p>
      </div>
    </div>
  );
}

function TypesEditor() {
  const { boot, reload } = useWs();
  const [error, setError] = useState<string | null>(null);
  const [name, setName] = useState('');
  const run = async (f: () => Promise<unknown>) => {
    try { await f(); setError(null); await reload(); announceChange(); } catch (e) { setError((e as Error).message); }
  };
  return (
    <section aria-label="Types" style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
      <strong>Types</strong>
      <span className="dim">A Page can have several Types. Epic and Story are built in, and a Page can't be both.</span>
      {error && <p className="error" role="alert">{error}</p>}
      <ul className="vs-list">
        {boot.types.map((t) => (
          <li key={t.id} className="row">
            <input className="field" aria-label={`Name of type ${t.name}`} defaultValue={t.name}
              onBlur={(e) => { const n = e.target.value.trim(); if (n && n !== t.name) run(() => api.saveType({ ...t, name: n })); }} />
            {t.builtin ? <span className="faint">built in</span> : (
              <button className="btn" onClick={async () => (await confirm({ title: `Delete the Type “${t.name}”?`, body: "Pages keep their content and lose this Type. This can't be undone.", action: 'Delete type', permanent: true })) && run(() => api.deleteType(t.id))}>Delete</button>
            )}
          </li>
        ))}
      </ul>
      <div className="row">
        <input className="field" placeholder="New type" aria-label="New type name" value={name} onChange={(e) => setName(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && name.trim() && run(async () => { await api.newType({ name: name.trim() }); setName(''); })} />
        <button className="btn" disabled={!name.trim()} onClick={() => run(async () => { await api.newType({ name: name.trim() }); setName(''); })}>Add type</button>
      </div>
    </section>
  );
}
