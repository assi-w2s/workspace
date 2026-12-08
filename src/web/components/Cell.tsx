// How a value shows in a table cell or on a page's property list (read-only display).
import { useEffect, useState } from 'react';
import type { Page, Property, PropertyValue } from '../../core/model.ts';
import { api } from '../api.ts';
import { visibleId } from '../../core/git.ts';
import { statusGroupOf } from '../../core/views.ts';
import { sprintLabel } from '../../core/sprints.ts';
import { useWs } from '../state.tsx';
import { Tag } from './Menu.tsx';

export const today = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

export function formatDate(iso: string): string {
  const d = new Date(iso.length === 10 ? iso + 'T00:00:00' : iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: d.getFullYear() === new Date().getFullYear() ? undefined : 'numeric' });
}

const list = (v: PropertyValue): string[] => (v === null || v === undefined ? [] : Array.isArray(v) ? v : [String(v)]);

export function Value({ prop, value, page }: { prop: Property; value: PropertyValue; page?: Page }) {
  const { boot } = useWs();
  const empty = value === null || value === undefined || value === '' || (Array.isArray(value) && !value.length);
  if (empty && prop.kind === 'sprint' && boot.sprints.length) return <span className="faint">Backlog</span>;
  if (empty) return null;
  switch (prop.kind) {
    case 'status': {
      const opt = prop.options?.find((o) => o.id === value);
      return <span className={`pill ${statusGroupOf(prop, value) ?? ''}`}>{opt?.name ?? String(value)}</span>;
    }
    case 'select':
      return (
        <span className="pills">
          {list(value).map((id) => <Tag key={id} opt={{ id, name: prop.options?.find((o) => o.id === id)?.name ?? id }} />)}
        </span>
      );
    case 'date': {
      const late = prop.id === 'due' && String(value) < today() && page && !isDone(page, boot.properties);
      return <span className={late ? 'late' : undefined} style={{ whiteSpace: 'nowrap' }}>{formatDate(String(value))}</span>;
    }
    case 'person':
      return <span className="pills">{list(value).map((id) => <Tag key={id} opt={{ id, name: boot.people.find((p) => p.id === id)?.name ?? '?' }} />)}</span>;
    case 'checkbox':
      return <span aria-label={value ? 'Yes' : 'No'}>{value ? '✓' : ''}</span>;
    case 'url':
      return <a href={String(value)} target="_blank" rel="noreferrer">{String(value).replace(/^https?:\/\//, '')}</a>;
    case 'sprint':
      return <span style={{ whiteSpace: 'nowrap' }}>{sprintLabel(String(value), boot.sprints, today())}</span>;
    case 'relation':
      return <RelationValue ids={list(value)} />;
    default:
      return <span>{String(value)}</span>;
  }
}

function isDone(page: Page, props: Property[]): boolean {
  return props.some((p) => p.kind === 'status' && statusGroupOf(p, page.props[p.id] ?? null) === 'done');
}

/** Relation values are Page ids; titles come from a small cache filled on demand. */
const titleCache = new Map<string, { title: string; number: number | null }>();
export function RelationValue({ ids }: { ids: string[] }) {
  return <span className="pills">{ids.map((id) => <PageLink key={id} id={id} />)}</span>;
}

/** A clickable WS id and title for a Page id. ⌘-click opens a new tab. */
export function PageLink({ id }: { id: string }) {
  const { open } = useWs();
  const [, force] = useState(0);
  const ids = [id];
  useEffect(() => {
    const missing = ids.filter((id) => !titleCache.has(id));
    if (!missing.length) return;
    Promise.all(missing.map((id) => api.page(id).then((r) => titleCache.set(id, { title: r.page.title, number: r.page.number })).catch(() => titleCache.set(id, { title: '(deleted)', number: null }))))
      .then(() => force((n) => n + 1));
  }, [id]);
  const t = titleCache.get(id);
  return (
    <button className="rowlink" style={{ fontWeight: 400, fontSize: 'inherit' }} onClick={(e) => open(id, { newTab: e.metaKey })}>
      {t ? `${t.number !== null ? visibleId(t.number) + ' ' : ''}${t.title || 'Untitled'}` : '…'}
    </button>
  );
}

export function rememberTitle(p: Pick<Page, 'id' | 'title' | 'number'>): void {
  titleCache.set(p.id, { title: p.title, number: p.number });
}

/** "WS-4 Title" for a Page already seen, or null. */
export function labelOf(id: string): string | null {
  const t = titleCache.get(id);
  return t ? `${t.number !== null ? visibleId(t.number) + ' ' : ''}${t.title || 'Untitled'}` : null;
}
