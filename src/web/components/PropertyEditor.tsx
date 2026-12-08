// Editing one Property value on a Page. Choices open a floating list (search, tags, "Create …").
import { useEffect, useRef, useState } from 'react';
import type { Page, Property, PropertyValue, SelectOption } from '../../core/model.ts';
import { visibleId } from '../../core/git.ts';
import { sprintLabel } from '../../core/sprints.ts';
import { api } from '../api.ts';
import { relationTarget } from '../../core/points.ts';
import { useWs } from '../state.tsx';
import { formatDate, PageLink, rememberTitle, today } from './Cell.tsx';
import { OptionList, Popover, Tag, type Opt } from './Menu.tsx';

type Set = (v: PropertyValue) => void;
const asList = (v: PropertyValue): string[] => (v === null || v === undefined ? [] : Array.isArray(v) ? v : [String(v)]);
const plain = { border: 0, background: 'none', padding: '2px 0', outline: 'none', width: '100%' } as const;

function TextInput({ value, set, type = 'text', label, autoFocus, onDone }: { value: PropertyValue; set: Set; type?: string; label: string; autoFocus?: boolean; onDone?: () => void }) {
  const [v, setV] = useState(value === null || value === undefined ? '' : String(value));
  useEffect(() => setV(value === null || value === undefined ? '' : String(value)), [value]);
  const commit = () => {
    const out = type === 'number' ? (v.trim() === '' ? null : Number(v)) : v.trim() || null;
    if (out !== value && !(type === 'number' && Number.isNaN(out))) set(out);
    onDone?.();
  };
  return (
    <input className="prop-input" aria-label={label} type={type} value={v} placeholder="Empty" style={type === 'date' ? { ...plain, width: 'auto' } : plain} autoFocus={autoFocus}
      onChange={(e) => setV(e.target.value)} onBlur={commit}
      onKeyDown={(e) => { if (e.key === 'Enter') (e.target as HTMLInputElement).blur(); if (e.key === 'Escape') { setV(value === null || value === undefined ? '' : String(value)); onDone?.(); } }} />
  );
}

/**
 * Shows the chosen tags; a click opens the list. One choice closes it; with `multiple` it stays
 * open so several can be picked. `onCreate` adds a new option from what was typed.
 */
export function TagPicker({ label, options, value, multiple, set, onCreate, autoFocus, onDone, emptyText = 'Empty' }: {
  label: string; options: Opt[]; value: PropertyValue; multiple?: boolean; set: Set;
  onCreate?: (name: string) => Promise<string>; autoFocus?: boolean; onDone?: () => void; emptyText?: string;
}) {
  const [open, setOpen] = useState(!!autoFocus);
  const ref = useRef<HTMLButtonElement>(null);
  const chosen = asList(value);
  const close = () => { setOpen(false); onDone?.(); };
  const pick = (id: string) => {
    if (!multiple) {
      set(chosen[0] === id ? null : id);
      close();
      ref.current?.focus();
    } else {
      set(chosen.includes(id) ? chosen.filter((x) => x !== id) : [...chosen, id]);
    }
  };
  const shownTags = chosen.map((id) => options.find((o) => o.id === id) ?? { id, name: id });
  return (
    <>
      <button ref={ref} type="button" className="prop-trigger" aria-label={label} aria-haspopup="listbox" aria-expanded={open} onClick={() => (open ? close() : setOpen(true))}>
        {shownTags.length ? <span className="pills">{shownTags.map((o) => <Tag key={o.id} opt={o} />)}</span> : <span className="faint">{emptyText}</span>}
      </button>
      {open && (
        <Popover anchor={ref} label={label} width={280} onClose={close}>
          <OptionList label={label} options={options} selected={chosen} multiple={multiple}
            onPick={pick} onRemove={(id) => set(chosen.filter((x) => x !== id))}
            onCreate={onCreate && (async (name) => pick(await onCreate(name)))}
            footer={!multiple && chosen.length ? <button className="linkbtn" onClick={() => { set(null); close(); }}>Clear</button> : undefined} />
        </Popover>
      )}
    </>
  );
}

/** Link other Pages: search by title or WS id. */
function RelationPicker({ label, value, set, self, autoFocus, onDone, type, single }: {
  label: string; value: PropertyValue; set: Set; self: string; autoFocus?: boolean; onDone?: () => void;
  /** Only Pages of this Type (Epic links to Epics). */ type?: string;
  /** One Page: picking replaces it. */ single?: boolean;
}) {
  const ids = asList(value);
  const [open, setOpen] = useState(!!autoFocus);
  const [q, setQ] = useState('');
  const [hits, setHits] = useState<Page[]>([]);
  const ref = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!open) return;
    const t = setTimeout(() => api.search(q, type).then((r) => setHits(r.filter((p) => p.id !== self).slice(0, 10))), 80);
    return () => clearTimeout(t);
  }, [q, open]);
  const close = () => { setOpen(false); onDone?.(); };
  return (
    <span className="pills" style={{ alignItems: 'center' }}>
      {ids.map((id) => (
        <span key={id} className="chip"><PageLink id={id} /><button className="tag-x" aria-label="Remove link" onClick={() => set(ids.filter((x) => x !== id))}>×</button></span>
      ))}
      <button ref={ref} type="button" className="prop-trigger add" aria-label={`Link a page to ${label}`} aria-haspopup="listbox" aria-expanded={open} onClick={() => (open ? close() : setOpen(true))}>
        <span className="faint">{ids.length ? '+' : 'Empty'}</span>
      </button>
      {open && (
        <Popover anchor={ref} label={`Link a page to ${label}`} width={340} onClose={close}>
          <OptionList label={`Find a page for ${label}`} placeholder={type === 'epic' ? 'Find an Epic by title or id' : 'Find a page by title or id'}
            empty={type === 'epic' ? 'No Epic matches' : undefined} onQuery={setQ} selected={ids} multiple={!single}
            options={hits.map((p) => ({ id: p.id, name: p.title || 'Untitled', hint: p.number !== null ? visibleId(p.number) : undefined, tone: 'plain' }))}
            onPick={(id) => {
              const p = hits.find((h) => h.id === id);
              if (p) rememberTitle(p);
              if (single) { set(ids.includes(id) ? [] : [id]); close(); return; }
              set(ids.includes(id) ? ids.filter((x) => x !== id) : [...ids, id]);
            }} />
        </Popover>
      )}
    </span>
  );
}

export function PropertyEditor({ prop, page, set, autoFocus, onDone }: { prop: Property; page: Page; set: Set; autoFocus?: boolean; onDone?: () => void }) {
  const af = autoFocus;
  const { boot, reload } = useWs();
  const value = page.props[prop.id] ?? null;
  const addOption = async (name: string) => {
    const opt: SelectOption = { id: crypto.randomUUID(), name, ...(prop.kind === 'status' ? { group: 'not_started' as const } : {}) };
    await api.saveProperty({ ...prop, options: [...(prop.options ?? []), opt] });
    await reload();
    return opt.id;
  };
  const common = { label: prop.name, value, set, autoFocus: af, onDone };
  switch (prop.kind) {
    case 'text': return <TextInput {...common} />;
    case 'url': return <TextInput {...common} type="url" />;
    case 'number': return <TextInput {...common} type="number" />;
    case 'date': return <TextInput {...common} type="date" />;
    case 'checkbox':
      return <input type="checkbox" className="check" aria-label={prop.name} checked={value === true} autoFocus={af}
        onChange={(e) => { set(e.target.checked || null); onDone?.(); }} onBlur={onDone} />;
    case 'status':
      return <TagPicker {...common} options={(prop.options ?? []).map((o) => ({ id: o.id, name: o.name, tone: o.group }))} onCreate={addOption} />;
    case 'select':
      return <TagPicker {...common} options={prop.options ?? []} multiple={prop.multiple} onCreate={addOption} />;
    case 'person':
      return <TagPicker {...common} options={boot.people} multiple onCreate={async (name) => { const p = await api.addPerson(name); await reload(); return p.id; }} />;
    case 'sprint':
      return (
        <TagPicker {...common} emptyText={boot.sprints.length ? 'Backlog' : 'Empty'}
          options={boot.sprints.map((s) => ({ id: s.id, name: s.name, tone: 'plain', hint: `${sprintLabel(s.id, boot.sprints, today()).replace(/^.*\((.*)\)$/, '$1')} · ${formatDate(s.startsOn)} – ${formatDate(s.endsOn)}` }))} />
      );
    case 'relation':
      return <RelationPicker label={prop.name} value={value} set={set} self={page.id} autoFocus={af} onDone={onDone} {...relationTarget(prop.id)} />;
  }
}
