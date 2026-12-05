// Change a View, in a floating panel with tabs: columns (show, hide, order, new), filter conditions (AND),
// sorts, grouping and done items.
import { useEffect, useState, type RefObject } from 'react';
import { ArrowDown, ArrowUp, Columns, Funnel, Plus, SortAscending, Stack, X } from '@phosphor-icons/react';
import type { FilterCondition, FilterOp, PropertyKind, Sort, View } from '../../core/model.ts';
import { fieldKind, moveColumn, OP_LABEL, opsFor, propertyIdFor, showColumn } from '../../core/viewEdit.ts';
import { api } from '../api.ts';
import { useWs } from '../state.tsx';
import { Popover, Select, Switch } from './Menu.tsx';

export const AUTO_LABEL: Record<string, string> = {
  id: 'Id', title: 'Title', type: 'Type', created: 'Created', last_edited: 'Last edited', branches: 'Branches', linked_from: 'Linked from',
};

const KINDS: { id: string; name: string; kind: PropertyKind; multiple?: boolean }[] = [
  { id: 'text', name: 'Text', kind: 'text' },
  { id: 'number', name: 'Number', kind: 'number' },
  { id: 'date', name: 'Date', kind: 'date' },
  { id: 'select', name: 'Select (one)', kind: 'select' },
  { id: 'multi', name: 'Select (several)', kind: 'select', multiple: true },
  { id: 'status', name: 'Status', kind: 'status' },
  { id: 'person', name: 'Person', kind: 'person' },
  { id: 'relation', name: 'Relation', kind: 'relation' },
  { id: 'checkbox', name: 'Checkbox', kind: 'checkbox' },
  { id: 'url', name: 'URL', kind: 'url' },
];

const NO_VALUE: FilterOp[] = ['is_empty', 'is_not_empty'];
const TABS = [
  { id: 'columns', name: 'Columns', icon: Columns },
  { id: 'filter', name: 'Filter', icon: Funnel },
  { id: 'sort', name: 'Sort', icon: SortAscending },
  { id: 'group', name: 'Group', icon: Stack },
] as const;
type Tab = (typeof TABS)[number]['id'];

export function ViewSettings({ view: saved, anchor, onClose }: { view: View; anchor: RefObject<HTMLElement | null>; onClose: () => void }) {
  const { boot, props, reload } = useWs();
  const [error, setError] = useState<string | null>(null);
  const [tab, setTab] = useState<Tab>('columns');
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

  const label = (f: string) => (f === 'rank' ? 'Rank' : AUTO_LABEL[f] ?? props.get(f)?.name ?? f);
  const opts = (ids: string[]) => ids.map((id) => ({ id, name: label(id) }));
  const allFields = [...Object.keys(AUTO_LABEL), ...boot.properties.map((p) => p.id)];
  const extra = allFields.filter((f) => !view.columns.some((c) => c.field === f));
  const listed = [...view.columns, ...extra.map((field) => ({ field, hidden: true }))];
  const filterable = ['title', 'type', 'id', 'created', 'last_edited', ...boot.properties.map((p) => p.id)];
  const sortable = ['rank', 'title', 'id', 'created', 'last_edited', ...boot.properties.filter((p) => p.kind !== 'relation' && p.kind !== 'person').map((p) => p.id)];
  const groupable = boot.properties.filter((p) => p.kind === 'select' || p.kind === 'status');

  const addColumn = async () => {
    if (!newCol?.name.trim()) return setNewCol(null);
    const k = KINDS.find((x) => x.id === newCol.kind)!;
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
  const count: Record<Tab, number> = { columns: view.columns.filter((c) => !c.hidden).length, filter: view.filter.length, sort: view.sort.length, group: view.groupBy ? 1 : 0 };

  return (
    <Popover anchor={anchor} label={`Settings for ${view.name}`} width={420} onClose={onClose}>
      <div className="vs">
        <input className="vs-name" defaultValue={view.name} aria-label="View name" placeholder="View name"
          onBlur={(e) => e.target.value.trim() && e.target.value !== view.name && save({ name: e.target.value.trim() })}
          onKeyDown={(e) => e.key === 'Enter' && (e.target as HTMLInputElement).blur()} />
        <div className="seg" role="tablist" aria-label="View settings">
          {TABS.map((t) => (
            <button key={t.id} role="tab" aria-selected={tab === t.id} onClick={() => setTab(t.id)}>
              <t.icon size={14} aria-hidden="true" />{t.name}
              {t.id !== 'columns' && count[t.id] > 0 && <span className="seg-n">{count[t.id]}</span>}
            </button>
          ))}
        </div>
        {error && <p className="error" role="alert" style={{ margin: '0 14px' }}>{error}</p>}

        <div className="vs-body" role="tabpanel" aria-label={TABS.find((t) => t.id === tab)!.name}>
          {tab === 'columns' && (
            <>
              <ul className="vs-cols">
                {listed.map((c, i) => {
                  const inView = i < view.columns.length;
                  return (
                    <li key={c.field}>
                      <Switch label={`Show ${label(c.field)}`} checked={!c.hidden} onChange={(v) => save({ columns: showColumn(view.columns, c.field, v) })}>
                        <span className={c.hidden ? 'faint' : undefined}>{label(c.field)}</span>
                      </Switch>
                      <span className="vs-move">
                        <button className="icon" aria-label={`Move ${label(c.field)} left`} disabled={!inView || i === 0} onClick={() => save({ columns: moveColumn(view.columns, i, i - 1) })}><ArrowUp size={12} /></button>
                        <button className="icon" aria-label={`Move ${label(c.field)} right`} disabled={!inView || i === view.columns.length - 1} onClick={() => save({ columns: moveColumn(view.columns, i, i + 1) })}><ArrowDown size={12} /></button>
                      </span>
                    </li>
                  );
                })}
              </ul>
              {newCol === null ? (
                <button className="vs-add" onClick={() => setNewCol({ name: '', kind: 'text' })}><Plus size={13} aria-hidden="true" /> New column</button>
              ) : (
                <div className="vs-new">
                  <input className="field" autoFocus placeholder="Column name" aria-label="New column name" value={newCol.name}
                    onChange={(e) => setNewCol({ ...newCol, name: e.target.value })} onKeyDown={(e) => e.key === 'Enter' && addColumn()} />
                  <Select label="New column kind" value={newCol.kind} options={KINDS} onChange={(kind) => setNewCol({ ...newCol, kind })} />
                  <div className="row" style={{ justifyContent: 'flex-end' }}>
                    <button className="btn" onClick={() => setNewCol(null)}>Cancel</button>
                    <button className="btn primary" onClick={addColumn}>Add column</button>
                  </div>
                </div>
              )}
            </>
          )}

          {tab === 'filter' && (
            <>
              {view.filter.length > 1 && <p className="vs-note">Pages match when every condition holds.</p>}
              {!view.filter.length && <p className="vs-note">No filter: every Page in the Database shows.</p>}
              {view.filter.map((c, i) => <Condition key={i} cond={c} fields={filterable} onChange={(n) => setCond(i, n)} />)}
              <button className="vs-add" onClick={() => save({ filter: [...view.filter, { field: 'title', op: 'contains', value: '' }] })}><Plus size={13} aria-hidden="true" /> Add condition</button>
            </>
          )}

          {tab === 'sort' && (
            <>
              {!view.sort.length && <p className="vs-note">Not sorted.</p>}
              {view.sort.map((s, i) => (
                <div key={i} className="vs-line">
                  <Select label="Sort by" value={s.field} options={opts(sortable)} onChange={(field) => setSort(i, { ...s, field })} className="grow" />
                  <Select label="Sort direction" value={s.dir} options={[{ id: 'asc', name: 'Ascending' }, { id: 'desc', name: 'Descending' }]} onChange={(dir) => setSort(i, { ...s, dir: dir as Sort['dir'] })} />
                  <button className="icon" aria-label="Remove sort" onClick={() => setSort(i, null)}><X size={12} /></button>
                </div>
              ))}
              <button className="vs-add" onClick={() => save({ sort: [...view.sort, { field: 'title', dir: 'asc' }] })}><Plus size={13} aria-hidden="true" /> Add sort</button>
            </>
          )}

          {tab === 'group' && (
            <>
              <div className="vs-line">
                <span className="dim" style={{ minWidth: 70 }}>Group by</span>
                <Select label="Group by" value={view.groupBy ?? ''} className="grow"
                  options={[{ id: '', name: 'No grouping' }, ...groupable.map((p) => ({ id: p.id, name: p.name }))]}
                  onChange={(g) => save({ groupBy: g || undefined })} />
              </div>
              <div style={{ marginTop: 8 }}>
                <Switch label="Hide done items" checked={!!view.hideDone} onChange={(v) => save({ hideDone: v })}><span>Hide done items</span></Switch>
              </div>
            </>
          )}
        </div>
      </div>
    </Popover>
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
    const pick = (opts: { id: string; name: string }[]) => <Select label="Value" value={String(cond.value ?? '')} options={opts} onChange={set} className="grow" />;
    if (cond.op === 'in_group') return pick([{ id: 'not_started', name: 'Not started' }, { id: 'in_progress', name: 'In progress' }, { id: 'done', name: 'Done' }]);
    if (kind === 'type') return pick(boot.types);
    if (kind === 'select' || kind === 'status') return pick(prop?.options ?? []);
    if (kind === 'person') return pick(boot.people);
    if (kind === 'sprint') return pick(boot.sprints);
    if (kind === 'checkbox') return <Select label="Value" value={cond.value === true ? 'true' : 'false'} options={[{ id: 'false', name: 'Unchecked' }, { id: 'true', name: 'Checked' }]} onChange={(v) => set(v === 'true' ? true : null)} />;
    return (
      <input className="field grow" aria-label="Value" placeholder="Value" type={kind === 'date' ? 'date' : kind === 'number' ? 'number' : 'text'}
        defaultValue={String(cond.value ?? '')} onBlur={(e) => set(kind === 'number' ? Number(e.target.value) : e.target.value)}
        onKeyDown={(e) => e.key === 'Enter' && (e.target as HTMLInputElement).blur()} />
    );
  };

  return (
    <div className="vs-cond">
      <div className="vs-line">
        <Select label="Field" value={cond.field} options={fields.map((f) => ({ id: f, name: label(f) }))}
          onChange={(f) => onChange({ field: f, op: opsFor(fieldKind(f, props))[0], value: '' })} />
        <Select label="Condition" value={cond.op} options={ops.map((o) => ({ id: o, name: OP_LABEL[o] }))} onChange={(op) => onChange({ ...cond, op: op as FilterOp })} />
        <button className="icon" aria-label="Remove condition" onClick={() => onChange(null)} style={{ marginLeft: 'auto' }}><X size={12} /></button>
      </div>
      {!NO_VALUE.includes(cond.op) && <div className="vs-line">{valueInput()}</div>}
    </div>
  );
}
