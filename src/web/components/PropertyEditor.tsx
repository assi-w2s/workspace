// Editing one Property value on a Page.
import { useEffect, useState } from 'react';
import { X } from '@phosphor-icons/react';
import type { Page, Property, PropertyValue, SelectOption } from '../../core/model.ts';
import { visibleId } from '../../core/git.ts';
import { api } from '../api.ts';
import { useWs } from '../state.tsx';
import { PageLink, rememberTitle } from './Cell.tsx';

type Set = (v: PropertyValue) => void;
const asList = (v: PropertyValue): string[] => (v === null || v === undefined ? [] : Array.isArray(v) ? v : [String(v)]);
const NEW = '__new__';
const plain = { border: 0, background: 'none', padding: '2px 0', outline: 'none', width: '100%' } as const;

function TextInput({ value, set, type = 'text', label }: { value: PropertyValue; set: Set; type?: string; label: string }) {
  const [v, setV] = useState(value === null || value === undefined ? '' : String(value));
  useEffect(() => setV(value === null || value === undefined ? '' : String(value)), [value]);
  const commit = () => {
    const out = type === 'number' ? (v.trim() === '' ? null : Number(v)) : v.trim() || null;
    if (out !== value && !(type === 'number' && Number.isNaN(out))) set(out);
  };
  return (
    <input aria-label={label} type={type} value={v} placeholder="Empty" style={plain}
      onChange={(e) => setV(e.target.value)} onBlur={commit} onKeyDown={(e) => e.key === 'Enter' && (e.target as HTMLInputElement).blur()} />
  );
}

/** Choose from a list; several when `multiple`. "New…" adds an option. */
function Picker({ label, options, value, multiple, set, onNew, pillClass }: {
  label: string; options: { id: string; name: string }[]; value: PropertyValue; multiple?: boolean; set: Set;
  onNew?: (name: string) => Promise<string>; pillClass?: (id: string) => string;
}) {
  const chosen = asList(value);
  const name = (id: string) => options.find((o) => o.id === id)?.name ?? id;
  const pick = async (id: string) => {
    if (id === NEW) {
      const n = window.prompt(`New ${label.toLowerCase()} option`)?.trim();
      if (!n || !onNew) return;
      id = await onNew(n);
    }
    if (!id) return set(null);
    set(multiple ? [...chosen.filter((x) => x !== id), id] : id);
  };
  if (!multiple) {
    return (
      <select aria-label={label} value={chosen[0] ?? ''} onChange={(e) => pick(e.target.value)} style={{ ...plain, width: 'auto', cursor: 'pointer' }}>
        <option value="">Empty</option>
        {options.map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}
        {onNew && <option value={NEW}>New option…</option>}
      </select>
    );
  }
  const rest = options.filter((o) => !chosen.includes(o.id));
  return (
    <span className="pills" style={{ alignItems: 'center' }}>
      {chosen.map((id) => (
        <span key={id} className={`pill ${pillClass?.(id) ?? ''}`}>
          {name(id)}{' '}
          <button className="linkbtn" aria-label={`Remove ${name(id)}`} onClick={() => set(chosen.filter((x) => x !== id))}><X size={10} /></button>
        </span>
      ))}
      <select aria-label={`Add ${label}`} value="" onChange={(e) => pick(e.target.value)} style={{ ...plain, width: 'auto', color: 'var(--faint)', cursor: 'pointer' }}>
        <option value="">{chosen.length ? '+' : 'Empty'}</option>
        {rest.map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}
        {onNew && <option value={NEW}>New…</option>}
      </select>
    </span>
  );
}

/** Link other Pages: search by title or WS id. */
function RelationPicker({ label, value, set, self }: { label: string; value: PropertyValue; set: Set; self: string }) {
  const ids = asList(value);
  const [q, setQ] = useState<string | null>(null);
  const [hits, setHits] = useState<Page[]>([]);
  useEffect(() => {
    if (q === null) return;
    const t = setTimeout(() => api.search(q).then((r) => setHits(r.filter((p) => p.id !== self && !ids.includes(p.id)).slice(0, 8))), 80);
    return () => clearTimeout(t);
  }, [q]);
  return (
    <span className="pills" style={{ alignItems: 'center', position: 'relative' }}>
      {ids.map((id) => (
        <span key={id} className="chip"><PageLink id={id} /><button className="linkbtn" aria-label="Remove link" onClick={() => set(ids.filter((x) => x !== id))}><X size={10} /></button></span>
      ))}
      {q === null ? (
        <button className="linkbtn" onClick={() => setQ('')}>{ids.length ? '+' : 'Empty'}</button>
      ) : (
        <span style={{ position: 'relative' }}>
          <input autoFocus aria-label={`Link a page to ${label}`} placeholder="Find a page" value={q} style={{ ...plain, width: 200 }}
            onChange={(e) => setQ(e.target.value)} onKeyDown={(e) => e.key === 'Escape' && setQ(null)} onBlur={() => setTimeout(() => setQ(null), 150)} />
          {hits.length > 0 && (
            <span className="dialog" style={{ position: 'absolute', top: 28, left: 0, zIndex: 20, display: 'block', width: 320 }}>
              <ul>
                {hits.map((p) => (
                  <li key={p.id}>
                    <button onMouseDown={(e) => { e.preventDefault(); rememberTitle(p); set([...ids, p.id]); setQ(null); }}>
                      {p.number !== null && <span className="dim">{visibleId(p.number)}</span>}{p.title || 'Untitled'}
                    </button>
                  </li>
                ))}
              </ul>
            </span>
          )}
        </span>
      )}
    </span>
  );
}

export function PropertyEditor({ prop, page, set }: { prop: Property; page: Page; set: Set }) {
  const { boot, reload } = useWs();
  const value = page.props[prop.id] ?? null;
  const addOption = async (name: string) => {
    const opt: SelectOption = { id: crypto.randomUUID(), name, ...(prop.kind === 'status' ? { group: 'not_started' as const } : {}) };
    await api.saveProperty({ ...prop, options: [...(prop.options ?? []), opt] });
    await reload();
    return opt.id;
  };
  switch (prop.kind) {
    case 'text': return <TextInput label={prop.name} value={value} set={set} />;
    case 'url': return <TextInput label={prop.name} value={value} set={set} type="url" />;
    case 'number': return <TextInput label={prop.name} value={value} set={set} type="number" />;
    case 'date': return <TextInput label={prop.name} value={value} set={set} type="date" />;
    case 'checkbox': return <input type="checkbox" aria-label={prop.name} checked={value === true} onChange={(e) => set(e.target.checked || null)} />;
    case 'status':
      return <Picker label={prop.name} options={prop.options ?? []} value={value} set={set} onNew={addOption} />;
    case 'select':
      return <Picker label={prop.name} options={prop.options ?? []} value={value} multiple={prop.multiple} set={set} onNew={addOption} />;
    case 'person':
      return (
        <Picker label={prop.name} options={boot.people} value={value} multiple set={set}
          onNew={async (name) => { const p = await api.addPerson(name); await reload(); return p.id; }} />
      );
    case 'sprint':
      return <Picker label={prop.name} options={boot.sprints} value={value} set={set} />;
    case 'relation':
      return <RelationPicker label={prop.name} value={value} set={set} self={page.id} />;
  }
}
