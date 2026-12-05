// Change a View: columns (show, hide, order, new), filter conditions (AND), sorts, grouping.
import { useEffect, useState } from 'react';
import { ArrowDown, ArrowUp, Plus, X } from '@phosphor-icons/react';
import type { FilterCondition, FilterOp, PropertyKind, Sort, View } from '../../core/model.ts';
import { fieldKind, moveColumn, OP_LABEL, opsFor, propertyIdFor, showColumn } from '../../core/viewEdit.ts';
import { api } from '../api.ts';
import { useWs } from '../state.tsx';

export const AUTO_LABEL: Record<string, string> = {
  id: 'Id', title: 'Title', type: 'Type', created: 'Created', last_edited: 'Last edited', branches: 'Branches', linked_from: 'Linked from',
};

const KINDS: { value: string; label: string; kind: PropertyKind; multiple?: boolean }[] = [
  { value: 'text', label: 'Text', kind: 'text' },
  { value: 'number', label: 'Number', kind: 'number' },
  { value: 'date', label: 'Date', kind: 'date' },
  { value: 'select', label: 'Select (one)', kind: 'select' },
  { value: 'multi', label: 'Select (several)', kind: 'select', multiple: true },
  { value: 'status', label: 'Status', kind: 'status' },
  { value: 'person', label: 'Person', kind: 'person' },
  { value: 'relation', label: 'Relation', kind: 'relation' },
  { value: 'checkbox', label: 'Checkbox', kind: 'checkbox' },
  { value: 'url', label: 'URL', kind: 'url' },
];

const NO_VALUE: FilterOp[] = ['is_empty', 'is_not_empty'];

export function ViewSettings({ view: saved, onClose }: { view: View; onClose: () => void }) {
  const { boot, props, reload } = useWs();
  const [error, setError] = useState<string | null>(null);
  const [newCol, setNewCol] = useState<{ name: string; kind: string } | null>(null);

  // Changes show at once; the server copy follows.
  const [view, setView] = useState(saved);
  useEffect(() => setView(saved), [saved]);
  const save = async (patch: Partial<View>) => {
    setView((v) => ({ ...v, ...patch }));
    try {
      await api.saveView({ ...view, ...patch });
      await reload();
      setError(null);
    } catch (e) {
      setError((e as Error).message);
    }
  };

  const label = (f: string) => AUTO_LABEL[f] ?? props.get(f)?.name ?? f;
  const allFields = [...Object.keys(AUTO_LABEL), ...boot.properties.map((p) => p.id)];
  const extra = allFields.filter((f) => !view.columns.some((c) => c.field === f));
  const listed = [...view.columns, ...extra.map((field) => ({ field, hidden: true }))];
  const filterable = ['title', 'type', 'id', 'created', 'last_edited', ...boot.properties.map((p) => p.id)];
  const sortable = ['rank', 'title', 'id', 'created', 'last_edited', ...boot.properties.filter((p) => p.kind !== 'relation' && p.kind !== 'person').map((p) => p.id)];
  const groupable = boot.properties.filter((p) => p.kind === 'select' || p.kind === 'status');

  const addColumn = async () => {
    if (!newCol?.name.trim()) return setNewCol(null);
    const k = KINDS.find((x) => x.value === newCol.kind)!;
    const id = propertyIdFor(newCol.name, boot.properties.map((p) => p.id));
    const options = k.kind === 'status'
      ? [{ id: 'not_started', name: 'Not started', group: 'not_started' as const }, { id: 'in_progress', name: 'In progress', group: 'in_progress' as const }, { id: 'done', name: 'Done', group: 'done' as const }]
      : k.kind === 'select' ? [] : undefined;
    try {
      await api.saveProperty({ id, name: newCol.name.trim(), kind: k.kind, ...(k.multiple ? { multiple: true } : {}), ...(options ? { options } : {}) });
      setNewCol(null);
      await save({ columns: showColumn(view.columns, id, true) });
    } catch (e) {
      setError((e as Error).message);
    }
  };

  const setCond = (i: number, c: FilterCondition | null) => {
    const next = [...view.filter];
    if (c) next[i] = c; else next.splice(i, 1);
    save({ filter: next });
  };
  const setSort = (i: number, s: Sort | null) => {
    const next = [...view.sort];
    if (s) next[i] = s; else next.splice(i, 1);
    save({ sort: next });
  };

  return (
    <div className="viewsettings" role="group" aria-label={`Settings for ${view.name}`}>
      <div className="vs-head">
        <label className="row">
          <span className="dim">Name</span>
          <input className="field" defaultValue={view.name} aria-label="View name"
            onBlur={(e) => e.target.value.trim() && e.target.value !== view.name && save({ name: e.target.value.trim() })} />
        </label>
        <button className="btn" onClick={onClose}>Done</button>
      </div>
      {error && <p className="error">{error}</p>}

      <div className="vs-grid">
        <section aria-label="Columns">
          <h3>Columns</h3>
          <ul className="vs-list">
            {listed.map((c, i) => {
              const inView = i < view.columns.length;
              return (
                <li key={c.field}>
                  <label className="row" style={{ flex: 1 }}>
                    <input type="checkbox" checked={!c.hidden} onChange={(e) => save({ columns: showColumn(view.columns, c.field, e.target.checked) })} />
                    {label(c.field)}
                  </label>
                  {inView && (
                    <>
                      <button className="icon" aria-label={`Move ${label(c.field)} left`} disabled={i === 0} onClick={() => save({ columns: moveColumn(view.columns, i, i - 1) })}><ArrowUp size={12} /></button>
                      <button className="icon" aria-label={`Move ${label(c.field)} right`} disabled={i === view.columns.length - 1} onClick={() => save({ columns: moveColumn(view.columns, i, i + 1) })}><ArrowDown size={12} /></button>
                    </>
                  )}
                </li>
              );
            })}
          </ul>
          {newCol === null ? (
            <button className="linkbtn" onClick={() => setNewCol({ name: '', kind: 'text' })}><Plus size={11} /> New column</button>
          ) : (
            <div className="row">
              <input className="field" autoFocus placeholder="Column name" aria-label="New column name" value={newCol.name}
                onChange={(e) => setNewCol({ ...newCol, name: e.target.value })} onKeyDown={(e) => e.key === 'Enter' && addColumn()} />
              <select className="field" aria-label="New column kind" value={newCol.kind} onChange={(e) => setNewCol({ ...newCol, kind: e.target.value })}>
                {KINDS.map((k) => <option key={k.value} value={k.value}>{k.label}</option>)}
              </select>
              <button className="btn primary" onClick={addColumn}>Add</button>
              <button className="btn" onClick={() => setNewCol(null)}>Cancel</button>
            </div>
          )}
        </section>

        <section aria-label="Filter">
          <h3>Filter <span className="faint">(all must match)</span></h3>
          {view.filter.map((c, i) => <Condition key={i} cond={c} fields={filterable} onChange={(n) => setCond(i, n)} />)}
          <button className="linkbtn" onClick={() => save({ filter: [...view.filter, { field: 'title', op: 'contains', value: '' }] })}><Plus size={11} /> Add condition</button>

          <h3 style={{ marginTop: 16 }}>Sort</h3>
          {view.sort.map((s, i) => (
            <div key={i} className="row">
              <select className="field" aria-label="Sort by" value={s.field} onChange={(e) => setSort(i, { ...s, field: e.target.value })}>
                {sortable.map((f) => <option key={f} value={f}>{f === 'rank' ? 'Rank' : label(f)}</option>)}
              </select>
              <select className="field" aria-label="Sort direction" value={s.dir} onChange={(e) => setSort(i, { ...s, dir: e.target.value as Sort['dir'] })}>
                <option value="asc">Ascending</option><option value="desc">Descending</option>
              </select>
              <button className="icon" aria-label="Remove sort" onClick={() => setSort(i, null)}><X size={12} /></button>
            </div>
          ))}
          <button className="linkbtn" onClick={() => save({ sort: [...view.sort, { field: 'title', dir: 'asc' }] })}><Plus size={11} /> Add sort</button>

          <h3 style={{ marginTop: 16 }}>Group by</h3>
          <select className="field" aria-label="Group by" value={view.groupBy ?? ''} onChange={(e) => save({ groupBy: e.target.value || undefined })}>
            <option value="">No grouping</option>
            {groupable.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
          </select>

          <label className="row" style={{ marginTop: 16 }}>
            <input type="checkbox" checked={!!view.hideDone} onChange={(e) => save({ hideDone: e.target.checked })} />
            Hide done items
          </label>
        </section>
      </div>
    </div>
  );
}

function Condition({ cond, fields, onChange }: { cond: FilterCondition; fields: string[]; onChange: (c: FilterCondition | null) => void }) {
  const { boot, props } = useWs();
  const kind = fieldKind(cond.field, props);
  const ops = opsFor(kind);
  const label = (f: string) => AUTO_LABEL[f] ?? props.get(f)?.name ?? f;
  const prop = props.get(cond.field);

  const valueInput = () => {
    if (NO_VALUE.includes(cond.op)) return null;
    const set = (value: string | number | boolean | null) => onChange({ ...cond, value });
    const pick = (opts: { id: string; name: string }[]) => (
      <select className="field" aria-label="Value" value={String(cond.value ?? '')} onChange={(e) => set(e.target.value)}>
        <option value="">Choose…</option>
        {opts.map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}
      </select>
    );
    if (cond.op === 'in_group') return pick([{ id: 'not_started', name: 'Not started' }, { id: 'in_progress', name: 'In progress' }, { id: 'done', name: 'Done' }]);
    if (kind === 'type') return pick(boot.types);
    if (kind === 'select' || kind === 'status') return pick(prop?.options ?? []);
    if (kind === 'person') return pick(boot.people);
    if (kind === 'sprint') return pick(boot.sprints);
    if (kind === 'checkbox') {
      return (
        <select className="field" aria-label="Value" value={cond.value === true ? 'true' : ''} onChange={(e) => set(e.target.value === 'true' ? true : null)}>
          <option value="">Unchecked</option><option value="true">Checked</option>
        </select>
      );
    }
    return (
      <input className="field" aria-label="Value" type={kind === 'date' ? 'date' : kind === 'number' ? 'number' : 'text'}
        defaultValue={String(cond.value ?? '')} onBlur={(e) => set(kind === 'number' ? Number(e.target.value) : e.target.value)} />
    );
  };

  return (
    <div className="row" style={{ marginBottom: 6 }}>
      <select className="field" aria-label="Field" value={cond.field}
        onChange={(e) => onChange({ field: e.target.value, op: opsFor(fieldKind(e.target.value, props))[0], value: '' })}>
        {fields.map((f) => <option key={f} value={f}>{label(f)}</option>)}
      </select>
      <select className="field" aria-label="Condition" value={cond.op} onChange={(e) => onChange({ ...cond, op: e.target.value as FilterOp })}>
        {ops.map((o) => <option key={o} value={o}>{OP_LABEL[o]}</option>)}
      </select>
      {valueInput()}
      <button className="icon" aria-label="Remove condition" onClick={() => onChange(null)}><X size={12} /></button>
    </div>
  );
}
