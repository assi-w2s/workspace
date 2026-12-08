// Several rows at once, as in Gmail and Notion: tick rows (shift-click for a range), then act on all of them
// from the bar at the bottom: set a property, open them, or move them to Trash (with Undo).
import { useEffect, useRef, useState } from 'react';
import { ArrowSquareOut, PencilSimple, Trash, X } from '@phosphor-icons/react';
import type { Page, Property, PropertyValue } from '../../core/model.ts';
import { api } from '../api.ts';
import { relationTarget } from '../../core/points.ts';
import { useWs } from '../state.tsx';
import { confirm } from './Confirm.tsx';
import { OptionList, Popover } from './Menu.tsx';
import { visibleId } from '../../core/git.ts';
import { rememberTitle } from './Cell.tsx';

const SELECT_EVENT = 'ws:select';

/** The ticked rows of one table. Ticking in another table clears this one, so one bar shows at a time. */
export function useSelection(tableId: string, order: string[]) {
  const [ids, setIds] = useState<string[]>([]);
  const anchor = useRef<string | null>(null);
  useEffect(() => {
    const other = (e: Event) => { if ((e as CustomEvent<string>).detail !== tableId) setIds([]); };
    window.addEventListener(SELECT_EVENT, other);
    return () => window.removeEventListener(SELECT_EVENT, other);
  }, [tableId]);
  // Rows that left the table (moved to Trash, changed so the filter drops them) leave the selection.
  useEffect(() => setIds((s) => s.filter((id) => order.includes(id))), [order.join()]);

  const announce = () => window.dispatchEvent(new CustomEvent(SELECT_EVENT, { detail: tableId }));
  return {
    ids,
    has: (id: string) => ids.includes(id),
    /** A click on a row's box; with Shift, every row from the last ticked one. */
    toggle: (id: string, range: boolean) => {
      announce();
      const from = anchor.current;
      setIds((s) => {
        if (range && from && order.includes(from)) {
          const [a, b] = [order.indexOf(from), order.indexOf(id)].sort((x, y) => x - y);
          return [...new Set([...s, ...order.slice(a, b + 1)])];
        }
        return s.includes(id) ? s.filter((x) => x !== id) : [...s, id];
      });
      anchor.current = id;
    },
    all: (on: boolean) => { announce(); setIds(on ? order : []); },
    clear: () => setIds([]),
  };
}

export function SelectionBar({ ids, props, clear, onError }: { ids: string[]; props: Property[]; clear: () => void; onError: (m: string) => void }) {
  const { open } = useWs();
  const [pick, setPick] = useState(false);
  const [prop, setProp] = useState<Property | null>(null);
  const [undo, setUndo] = useState<{ ids: string[] } | null>(null);
  const setBtn = useRef<HTMLButtonElement>(null);
  const n = ids.length;

  // Esc lets go of the selection (when no picker is open, since a picker closes first).
  useEffect(() => {
    if (!n) return;
    const key = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || pick || prop || document.querySelector('.popover, .confirm-bg')) return;
      // Typing somewhere keeps Esc for that field. (Tables sit inside a Section's editor, so only the focused element counts.)
      const t = e.target as HTMLElement;
      if (t.matches('input:not([type=checkbox]), textarea') || t.isContentEditable) return;
      clear();
    };
    // Early (window, capture): the Section's editor stops Escape on its way up.
    window.addEventListener('keydown', key, true);
    return () => window.removeEventListener('keydown', key, true);
  }, [n, pick, prop, clear]);

  useEffect(() => {
    if (!undo) return;
    const t = setTimeout(() => setUndo(null), 8000);
    return () => clearTimeout(t);
  }, [undo]);

  const changed = () => window.dispatchEvent(new Event('ws:changed'));
  const run = async (op: Parameters<typeof api.bulk>[1], list = ids) => {
    try { await api.bulk(list, op); } catch (e) { onError((e as Error).message); }
    changed();
  };

  const toTrash = async () => {
    const ok = await confirm({
      title: `Move ${n} ${n === 1 ? 'page' : 'pages'} to Trash?`,
      body: 'You can restore them from Trash for 30 days.',
      action: 'Move to Trash',
    });
    if (!ok) return;
    const list = ids;
    await run({ action: 'trash' }, list);
    clear();
    setUndo({ ids: list });
  };

  const setValue = async (v: PropertyValue) => {
    if (!prop) return;
    await run({ action: 'set', props: { [prop.id]: v } });
  };

  if (undo && !n) {
    return (
      <div className="selbar" role="status">
        <span>{undo.ids.length} moved to Trash</span>
        <button className="btn" onClick={async () => { await run({ action: 'restore' }, undo.ids); setUndo(null); }}>Undo</button>
        <button className="icon quiet" aria-label="Dismiss" onClick={() => setUndo(null)}><X size={14} /></button>
      </div>
    );
  }
  if (!n) return null;

  return (
    <div className="selbar" role="toolbar" aria-label={`${n} selected`}>
      <span className="selcount"><strong>{n}</strong> selected</span>
      <span className="selsep" aria-hidden="true" />
      {!!props.length && (
        <button ref={setBtn} className="btn" aria-expanded={pick || !!prop} onClick={() => { setPick((x) => !x); setProp(null); }}>
          <PencilSimple size={14} aria-hidden="true" /> Set…
        </button>
      )}
      {pick && (
        <Popover anchor={setBtn} onClose={() => setPick(false)} label="Set a property">
          <OptionList label="Property" placeholder="Set which property?" options={props.map((p) => ({ id: p.id, name: p.name, tone: 'plain' }))}
            onPick={(id) => { setPick(false); setProp(props.find((p) => p.id === id)!); }} />
        </Popover>
      )}
      {prop && (
        <Popover anchor={setBtn} onClose={() => setProp(null)} label={`Set ${prop.name}`} width={300}>
          <BulkValue prop={prop} n={n} set={async (v) => { setProp(null); await setValue(v); }} />
        </Popover>
      )}
      <button className="btn" onClick={() => ids.forEach((id) => open(id, { newTab: true }))} disabled={n > 10} title={n > 10 ? 'Up to 10 at once' : undefined}>
        <ArrowSquareOut size={14} aria-hidden="true" /> Open
      </button>
      <button className="btn danger" onClick={toTrash}><Trash size={14} aria-hidden="true" /> Move to Trash</button>
      <button className="icon quiet" aria-label="Clear selection" title="Clear (Esc)" onClick={clear}><X size={14} /></button>
    </div>
  );
}

/** One value for every selected row, picked in one step. */
function BulkValue({ prop, n, set }: { prop: Property; n: number; set: (v: PropertyValue) => void }) {
  const { boot } = useWs();
  const [q, setQ] = useState('');
  const [hits, setHits] = useState<Page[]>([]);
  const [text, setText] = useState('');
  useEffect(() => {
    if (prop.kind !== 'relation') return;
    const t = setTimeout(() => api.search(q, relationTarget(prop.id)?.type).then((r) => setHits(r.slice(0, 10))), 80);
    return () => clearTimeout(t);
  }, [q, prop.kind]);
  const head = <p className="selset-head faint">{prop.name} for {n} {n === 1 ? 'page' : 'pages'}</p>;
  const clear = { id: '__clear', name: 'Clear', tone: 'plain' };
  const pickOne = (id: string, multiple?: boolean) => set(id === '__clear' ? null : multiple ? [id] : id);

  switch (prop.kind) {
    case 'select': case 'status':
      return <div className="selset">{head}<OptionList label={prop.name} options={[...(prop.options ?? []), clear]} onPick={(id) => pickOne(id, prop.multiple)} /></div>;
    case 'person':
      return <div className="selset">{head}<OptionList label={prop.name} options={[...boot.people.map((p) => ({ id: p.id, name: p.name })), clear]} onPick={(id) => pickOne(id, true)} /></div>;
    case 'sprint':
      return <div className="selset">{head}<OptionList label={prop.name} options={[...boot.sprints.map((x) => ({ id: x.id, name: x.name, tone: 'plain' })), { id: '__clear', name: 'Backlog (no Sprint)', tone: 'plain' }]} onPick={(id) => pickOne(id)} /></div>;
    case 'checkbox':
      return <div className="selset">{head}<OptionList label={prop.name} searchable={false} options={[{ id: 'on', name: 'Checked', tone: 'plain' }, { id: '__clear', name: 'Unchecked', tone: 'plain' }]} onPick={(id) => set(id === 'on' ? true : null)} /></div>;
    case 'relation':
      return (
        <div className="selset">{head}
          <OptionList label={prop.name} placeholder={relationTarget(prop.id) ? 'Find an Epic by title or id' : 'Find a page by title or id'} onQuery={setQ}
            options={[...hits.map((p) => ({ id: p.id, name: p.title || 'Untitled', hint: p.number !== null ? visibleId(p.number) : undefined, tone: 'plain' })), clear]}
            onPick={(id) => { const p = hits.find((h) => h.id === id); if (p) rememberTitle(p); pickOne(id, true); }} />
        </div>
      );
    default: {
      const type = prop.kind === 'date' ? 'date' : prop.kind === 'number' ? 'number' : 'text';
      const done = () => set(text.trim() === '' ? null : type === 'number' ? Number(text) : text);
      return (
        <form className="selset pad" onSubmit={(e) => { e.preventDefault(); done(); }}>
          {head}
          <input className="input" autoFocus type={type} aria-label={prop.name} value={text} onChange={(e) => setText(e.target.value)} />
          <div className="row"><button className="btn primary" type="submit">Set on {n}</button><span className="faint">Empty clears it</span></div>
        </form>
      );
    }
  }
}
