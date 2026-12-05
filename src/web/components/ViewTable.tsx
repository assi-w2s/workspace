// One View as a table: its columns, its rows, and a "+ New" row that adds a Page with the View's filter values.
import { useCallback, useEffect, useState, type ReactNode } from 'react';
import type { Page, View } from '../../core/model.ts';
import { visibleId } from '../../core/git.ts';
import { api } from '../api.ts';
import { useWs } from '../state.tsx';
import { formatDate, rememberTitle, Value } from './Cell.tsx';

const AUTO: Record<string, string> = { id: 'Id', title: 'Title', type: 'Type', created: 'Created', last_edited: 'Last edited', branches: 'Branches', linked_from: 'Linked from' };

export function useRows(viewId: string, showDone: boolean) {
  const [rows, setRows] = useState<Page[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const refresh = useCallback(() => {
    api.rows(viewId, showDone).then((r) => { r.forEach(rememberTitle); setRows(r); setError(null); }).catch((e: Error) => setError(e.message));
  }, [viewId, showDone]);
  useEffect(refresh, [refresh]);
  useEffect(() => {
    window.addEventListener('ws:changed', refresh);
    return () => window.removeEventListener('ws:changed', refresh);
  }, [refresh]);
  return { rows, error, refresh };
}

/** Any edit anywhere tells open tables to reload. */
export const announceChange = () => window.dispatchEvent(new Event('ws:changed'));

export function ViewTable({ view, heading, showDone = false }: { view: View; heading?: ReactNode; showDone?: boolean }) {
  const { boot, props, open } = useWs();
  const { rows, error } = useRows(view.id, showDone);
  const [draft, setDraft] = useState<string | null>(null);
  const cols = view.columns.filter((c) => !c.hidden);
  const typeName = (id: string) => boot.types.find((t) => t.id === id)?.name ?? id;

  const add = async () => {
    const title = (draft ?? '').trim();
    setDraft(null);
    if (!title) return;
    await api.create({ title, viewId: view.id });
    announceChange();
  };

  const cell = (p: Page, field: string): ReactNode => {
    switch (field) {
      case 'title':
        return <button className="rowlink" onClick={(e) => open(p.id, { newTab: e.metaKey })}>{p.title || 'Untitled'}</button>;
      case 'id':
        return p.number !== null ? <span className="dim" style={{ whiteSpace: 'nowrap' }}>{visibleId(p.number)}</span> : null;
      case 'type':
        return <span className="pills">{p.types.map((t) => <span key={t} className="pill type">{typeName(t)}</span>)}</span>;
      case 'created':
        return <span className="dim">{formatDate(p.createdAt)}</span>;
      case 'last_edited':
        return <span className="dim">{formatDate(p.updatedAt)}</span>;
      case 'branches':
      case 'linked_from':
        return null; // shown on the page; a count column comes with the git branch
      default: {
        const prop = props.get(field);
        if (!prop) return null;
        if (field === 'points' && p.types.includes('epic')) {
          return <span>{String(p.props.points_done ?? 0)} / {String(p.props.points ?? 0)}</span>;
        }
        return <Value prop={prop} value={p.props[field] ?? null} page={p} />;
      }
    }
  };

  const label = (field: string) => AUTO[field] ?? props.get(field)?.name ?? field;
  const numeric = (field: string) => props.get(field)?.kind === 'number';

  return (
    <section className="view" aria-label={view.name}>
      {heading ?? <h2>{view.name}</h2>}
      {error && <p className="error">Couldn't load this view: {error}</p>}
      <div className="frame">
        <table className="grid">
          <thead>
            <tr>{cols.map((c) => <th key={c.field} className={numeric(c.field) ? 'num' : undefined} style={c.width ? { width: c.width } : c.field === 'title' ? { width: '40%' } : undefined}>{label(c.field)}</th>)}</tr>
          </thead>
          <tbody>
            {rows?.map((p) => (
              <tr key={p.id}>{cols.map((c) => <td key={c.field} className={numeric(c.field) ? 'num' : undefined}>{cell(p, c.field)}</td>)}</tr>
            ))}
            <tr className="newrow">
              <td colSpan={cols.length}>
                {draft === null ? (
                  <button onClick={() => setDraft('')}>+ New</button>
                ) : (
                  <input
                    autoFocus
                    aria-label={`New page in ${view.name}`}
                    placeholder="Title, then Enter"
                    value={draft}
                    onChange={(e) => setDraft(e.target.value)}
                    onBlur={add}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') add();
                      if (e.key === 'Escape') setDraft(null);
                    }}
                    style={{ border: 0, background: 'none', outline: 'none', width: '100%' }}
                  />
                )}
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </section>
  );
}

export function useRowCount(viewId: string, showDone: boolean): number | null {
  return useRows(viewId, showDone).rows?.length ?? null;
}
