// One View as a table: editable cells, resizable columns, groups, drag-to-rank, and "+ New" rows
// that add a Page with the View's filter values.
import { useCallback, useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { DndContext, KeyboardSensor, PointerSensor, closestCenter, useSensor, useSensors, type DragEndEvent } from '@dnd-kit/core';
import { SortableContext, arrayMove, sortableKeyboardCoordinates, useSortable, verticalListSortingStrategy } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { DotsSixVertical, FileText, Plus, SlidersHorizontal } from '@phosphor-icons/react';
import type { Page, PropertyValue, View, ViewColumn } from '../../core/model.ts';
import { visibleId } from '../../core/git.ts';
import { groupRows } from '../../core/views.ts';
import { dropNeighbours } from '../../core/viewEdit.ts';
import { api } from '../api.ts';
import { useWs } from '../state.tsx';
import { formatDate, rememberTitle, Value } from './Cell.tsx';
import { PropertyEditor } from './PropertyEditor.tsx';
import { AUTO_LABEL, ViewSettings } from './ViewSettings.tsx';
import { SelectionBar, useSelection } from './Selection.tsx';

export function useRows(viewId: string, showDone: boolean, version = '', adhoc?: View) {
  const [rows, setRows] = useState<Page[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const refresh = useCallback(() => {
    (adhoc ? api.adhocRows(adhoc, showDone) : api.rows(viewId, showDone)).then((r) => { r.forEach(rememberTitle); setRows(r); setError(null); }).catch((e: Error) => setError(e.message));
  }, [viewId, showDone, version]);
  useEffect(refresh, [refresh]);
  useEffect(() => {
    window.addEventListener('ws:changed', refresh);
    return () => window.removeEventListener('ws:changed', refresh);
  }, [refresh]);
  return { rows, setRows, error, refresh };
}

/** Any edit anywhere tells open tables to reload. */
export const announceChange = () => window.dispatchEvent(new Event('ws:changed'));

export function useRowCount(viewId: string, showDone: boolean, version = ''): number | null {
  return useRows(viewId, showDone, version).rows?.length ?? null;
}

/** `adhoc`: a View built on the fly (a Sprint's Stories); it isn't stored, so it has no settings. */
export function ViewTable({ view: saved, heading, showDone = false, adhoc = false }: { view: View; heading?: ReactNode; showDone?: boolean; adhoc?: boolean }) {
  const { boot, props, reload } = useWs();
  const { rows, setRows, error } = useRows(saved.id, showDone, JSON.stringify([saved.filter, saved.sort, saved.hideDone]), adhoc ? saved : undefined);
  const [settings, setSettings] = useState(false);
  const settingsBtn = useRef<HTMLButtonElement>(null);
  const [widths, setWidths] = useState<Record<string, number>>({});
  const [failed, setFailed] = useState<string | null>(null);
  const view = saved;
  // The Sprint column appears once a Sprint exists.
  const cols = view.columns.filter((c) => !c.hidden && !(props.get(c.field)?.kind === 'sprint' && !boot.sprints.length));
  const group = view.groupBy ? props.get(view.groupBy) : undefined;
  const rankOrdered = view.sort[0]?.field === 'rank' && !group;

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 4 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );

  const onDragEnd = async ({ active, over }: DragEndEvent) => {
    if (!rows || !over) return;
    const ids = rows.map((r) => r.id);
    const n = dropNeighbours(ids, String(active.id), String(over.id));
    if (!n) return;
    setRows(arrayMove(rows, ids.indexOf(String(active.id)), ids.indexOf(String(over.id))));
    try {
      await api.move(String(active.id), n.before, n.after);
    } catch (e) {
      setFailed((e as Error).message);
    }
    announceChange();
  };

  const saveWidth = async (field: string, width: number) => {
    if (adhoc) return;
    const columns: ViewColumn[] = view.columns.map((c) => (c.field === field ? { ...c, width } : c));
    await api.saveView({ ...view, columns });
    await reload();
  };

  const order = group ? groupRows(rows ?? [], group).flatMap((g) => g.rows.map((r) => r.id)) : (rows ?? []).map((r) => r.id);
  const sel = useSelection(saved.id, order);
  // Properties the bar can set on many rows at once: the ones this table shows, except values worked out from others.
  // Also what the table filters or groups on, so rows can move between tables (an Eisenhower quadrant, the Backlog to a Sprint).
  const settable = [...new Set([...cols.map((c) => c.field), ...view.filter.map((f) => f.field), ...(view.groupBy ? [view.groupBy] : [])])]
    .map((f) => props.get(f)).filter((p): p is NonNullable<typeof p> => !!p && p.id !== 'points_done' && !(p.kind === 'sprint' && !boot.sprints.length));
  const span = cols.length + (rankOrdered ? 1 : 0) + 1;
  const allOn = order.length > 0 && sel.ids.length === order.length;

  const width = (c: ViewColumn) => widths[c.field] ?? c.width;
  const numeric = (field: string) => props.get(field)?.kind === 'number' || field === 'points';
  const label = (field: string) => AUTO_LABEL[field] ?? props.get(field)?.name ?? field;

  const body = (list: Page[], groupValue?: string | null) => (
    <>
      {list.map((p) => <Row key={p.id} page={p} cols={cols} draggable={rankOrdered} onError={setFailed}
        selected={sel.has(p.id)} onSelect={(range) => sel.toggle(p.id, range)} />)}
      <NewRow view={view} adhoc={adhoc} span={span} extra={group && groupValue ? { [group.id]: group.multiple ? [groupValue] : groupValue } : undefined} />
    </>
  );

  const table = (
    <table className={`grid${sel.ids.length ? ' selecting' : ''}`} style={{ tableLayout: Object.keys(widths).length || cols.some((c) => c.width) ? 'fixed' : undefined }}>
      <thead>
        <tr>
          <th className="pick" style={{ width: 30 }}>
            <input type="checkbox" className="check" aria-label={`Select all in ${view.name}`} checked={allOn} disabled={!order.length}
              ref={(el) => { if (el) el.indeterminate = sel.ids.length > 0 && !allOn; }}
              onChange={(e) => sel.all(e.target.checked)} />
          </th>
          {rankOrdered && <th style={{ width: 28 }} aria-label="Drag" />}
          {cols.map((c) => (
            <th key={c.field} aria-label={label(c.field)} className={numeric(c.field) ? 'num' : undefined} style={{ width: width(c) ?? (c.field === 'title' ? '32%' : undefined), position: 'relative' }}>
              {label(c.field)}
              <Resizer
                onResize={(w) => setWidths((x) => ({ ...x, [c.field]: w }))}
                onDone={(w) => saveWidth(c.field, w)}
                label={label(c.field)}
              />
            </th>
          ))}
        </tr>
      </thead>
      {group ? (
        groupRows(rows ?? [], group).map((g) => (
          <tbody key={g.key ?? 'none'}>
            <tr className="grouprow"><td colSpan={span}>{g.label} <span className="faint">{g.rows.length}</span></td></tr>
            {body(g.rows, g.key)}
          </tbody>
        ))
      ) : (
        <tbody>
          {rankOrdered ? (
            <SortableContext items={(rows ?? []).map((r) => r.id)} strategy={verticalListSortingStrategy}>{body(rows ?? [])}</SortableContext>
          ) : body(rows ?? [])}
        </tbody>
      )}
    </table>
  );

  return (
    <section className="view" aria-label={view.name}>
      <div className="viewhead">
        {heading ?? <h2>{view.name}</h2>}
        {!adhoc && <button ref={settingsBtn} className="icon quiet" aria-label={`View settings for ${view.name}`} aria-expanded={settings} onClick={() => setSettings((s) => !s)}>
          <SlidersHorizontal size={14} />
        </button>}
      </div>
      {settings && <ViewSettings view={view} anchor={settingsBtn} onClose={() => setSettings(false)} />}
      {error && <p className="error">Couldn't load this view: {error}</p>}
      {failed && <p className="error" role="alert">{failed} <button className="linkbtn" onClick={() => setFailed(null)}>Dismiss</button></p>}
      <div className="frame">
        {rankOrdered ? <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={onDragEnd}>{table}</DndContext> : table}
      </div>
      <SelectionBar ids={sel.ids} props={settableFor(settable, (rows ?? []).filter((r) => sel.has(r.id)))} clear={sel.clear} onError={setFailed} />
    </section>
  );
}

/** An Epic's points are its Stories' and an Epic has no Epic: with an Epic selected, neither can be set. */
function settableFor<P extends { id: string }>(list: P[], selected: Page[]): P[] {
  return selected.some((p) => p.types.includes('epic')) ? list.filter((p) => p.id !== 'points' && p.id !== 'epic') : list;
}

function Resizer({ onResize, onDone, label }: { onResize: (w: number) => void; onDone: (w: number) => void; label: string }) {
  const start = useRef<{ x: number; w: number } | null>(null);
  const last = useRef(0);
  return (
    <span
      className="resizer"
      role="separator"
      aria-label={`Resize ${label}`}
      aria-orientation="vertical"
      onPointerDown={(e) => {
        const th = (e.target as HTMLElement).parentElement!;
        start.current = { x: e.clientX, w: th.getBoundingClientRect().width };
        (e.target as HTMLElement).setPointerCapture(e.pointerId);
        e.preventDefault();
      }}
      onPointerMove={(e) => {
        if (!start.current) return;
        last.current = Math.max(60, Math.round(start.current.w + e.clientX - start.current.x));
        onResize(last.current);
      }}
      onPointerUp={() => {
        if (start.current && last.current) onDone(last.current);
        start.current = null;
      }}
    />
  );
}

function Row({ page: p, cols, draggable, onError, selected, onSelect }: {
  page: Page; cols: ViewColumn[]; draggable: boolean; onError: (m: string) => void; selected: boolean; onSelect: (range: boolean) => void;
}) {
  const { boot, props, open } = useWs();
  const sortable = useSortable({ id: p.id, disabled: !draggable });
  const style: CSSProperties = draggable
    ? { transform: CSS.Transform.toString(sortable.transform), transition: sortable.transition, position: 'relative', zIndex: sortable.isDragging ? 2 : undefined }
    : {};
  const typeName = (id: string) => boot.types.find((t) => t.id === id)?.name ?? id;
  const numeric = (field: string) => props.get(field)?.kind === 'number' || field === 'points';

  const auto = (field: string): ReactNode => {
    switch (field) {
      case 'title': return <button className="rowlink" onClick={(e) => open(p.id, { newTab: e.metaKey })}>{p.title || 'Untitled'}</button>;
      case 'id': return p.number !== null ? <span className="dim" style={{ whiteSpace: 'nowrap' }}>{visibleId(p.number)}</span> : null;
      case 'type': return <span className="pills">{p.types.map((t) => <span key={t} className="pill type">{typeName(t)}</span>)}</span>;
      case 'created': return <span className="dim">{formatDate(p.createdAt)}</span>;
      case 'last_edited': return <span className="dim">{formatDate(p.updatedAt)}</span>;
      default: return null; // branches and linked_from show on the Page
    }
  };

  return (
    <tr ref={sortable.setNodeRef} style={style} className={[sortable.isDragging && 'dragging', selected && 'selected'].filter(Boolean).join(' ') || undefined}>
      <td className="pick">
        <input type="checkbox" className="check" aria-label={`Select ${p.title || 'Untitled'}`} checked={selected}
          onClick={(e) => onSelect(e.shiftKey)} onChange={() => {}}
          onKeyDown={(e) => { if (e.key === ' ') { e.preventDefault(); onSelect(e.shiftKey); } }} />
      </td>
      {draggable && (
        <td className="grip">
          <button className="icon quiet" aria-label={`Drag ${p.title || 'Untitled'} to reorder`} {...sortable.attributes} {...sortable.listeners}>
            <DotsSixVertical size={14} />
          </button>
        </td>
      )}
      {cols.map((c) => {
        const prop = props.get(c.field);
        const derived = c.field === 'points' && p.types.includes('epic');
        return (
          <td key={c.field} className={numeric(c.field) ? 'num' : undefined}>
            {derived ? <span>{String(p.props.points_done ?? 0)} / {String(p.props.points ?? 0)}</span>
              : prop ? <EditableCell page={p} propId={c.field} onError={onError} />
              : auto(c.field)}
          </td>
        );
      })}
    </tr>
  );
}

/** Shows the value; a click (or Enter) edits it in place. */
function EditableCell({ page: fromServer, propId, onError }: { page: Page; propId: string; onError: (m: string) => void }) {
  const { props } = useWs();
  const prop = props.get(propId)!;
  const [editing, setEditing] = useState(false);
  // The new value shows at once; the server copy follows.
  const [local, setLocal] = useState<{ v: PropertyValue } | null>(null);
  useEffect(() => setLocal(null), [fromServer]);
  const page = local ? { ...fromServer, props: { ...fromServer.props, [propId]: local.v } } : fromServer;
  const set = async (v: PropertyValue) => {
    setLocal({ v });
    try {
      await api.update(page.id, { props: { [propId]: v } });
    } catch (e) {
      onError((e as Error).message);
    }
    announceChange();
  };
  // A checkbox ticks in one click, no edit step.
  if (prop.kind === 'checkbox') {
    return <input type="checkbox" className="check" aria-label={prop.name} checked={page.props[propId] === true} onChange={(e) => set(e.target.checked || null)} />;
  }
  if (editing) {
    return (
      <span className="cell-edit" onKeyDown={(e) => e.key === 'Escape' && setEditing(false)}>
        <PropertyEditor prop={prop} page={page} set={set} autoFocus onDone={() => setEditing(false)} />
      </span>
    );
  }
  // Linked Pages are links themselves, so editing gets its own small button.
  if (prop.kind === 'relation') {
    return (
      <span className="cell rel">
        <Value prop={prop} value={page.props[propId] ?? null} page={page} />
        <button className="icon quiet cell-add" aria-label={`Edit ${prop.name}`} onClick={() => setEditing(true)}><Plus size={12} /></button>
      </span>
    );
  }
  return (
    <button className="cell" aria-label={`Edit ${prop.name}`} onClick={() => setEditing(true)}>
      <Value prop={prop} value={page.props[propId] ?? null} page={page} />
    </button>
  );
}

function NewRow({ view, adhoc, span, extra }: { view: View; adhoc: boolean; span: number; extra?: Record<string, PropertyValue> }) {
  const [draft, setDraft] = useState<string | null>(null);
  const add = async () => {
    const title = (draft ?? '').trim();
    setDraft(null);
    if (!title) return;
    await api.create(adhoc ? { title, view, props: extra } : { title, viewId: view.id, props: extra });
    announceChange();
  };
  return (
    <tr className="newrow">
      <td colSpan={span}>
        {draft === null ? (
          <button onClick={() => setDraft('')}><Plus size={13} aria-hidden="true" /> New</button>
        ) : (
          <span className="newrow-edit">
            <FileText size={15} aria-hidden="true" />
            <input autoFocus aria-label={`New page in ${view.name}`} placeholder="Type a title" value={draft}
              onChange={(e) => setDraft(e.target.value)} onBlur={add}
              onKeyDown={(e) => { if (e.key === 'Enter') add(); if (e.key === 'Escape') setDraft(null); }} />
            <span className="newrow-hint" aria-hidden="true"><kbd>↵</kbd> add <kbd>esc</kbd> cancel</span>
          </span>
        )}
      </td>
    </tr>
  );
}
