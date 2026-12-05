// Helpers for changing a View: which filter conditions fit a column, column order, drop positions.
import type { FilterOp, Property, PropertyKind, ViewColumn } from './model.ts';

export type FieldKind = PropertyKind | 'type' | 'title' | 'id';

export function fieldKind(field: string, props: Map<string, Property>): FieldKind {
  if (field === 'type' || field === 'title' || field === 'id') return field;
  if (field === 'created' || field === 'last_edited') return 'date';
  return props.get(field)?.kind ?? 'text';
}

const EMPTY: FilterOp[] = ['is_empty', 'is_not_empty'];

export function opsFor(kind: FieldKind): FilterOp[] {
  switch (kind) {
    case 'date': return ['before', 'after', 'on_or_before', 'on_or_after', 'is', ...EMPTY];
    case 'status': return ['is', 'is_not', 'in_group', ...EMPTY];
    case 'select': case 'person': case 'relation': case 'type': return ['contains', 'not_contains', 'is', ...EMPTY];
    case 'sprint': case 'checkbox': return ['is', 'is_not', ...EMPTY];
    case 'number': return ['is', 'is_not', ...EMPTY];
    default: return ['contains', 'not_contains', 'is', ...EMPTY];
  }
}

export const OP_LABEL: Record<FilterOp, string> = {
  is: 'is', is_not: 'is not', contains: 'contains', not_contains: 'does not contain', is_empty: 'is empty',
  is_not_empty: 'is not empty', before: 'is before', after: 'is after', on_or_before: 'is on or before',
  on_or_after: 'is on or after', in_group: 'is in group',
};

export function moveColumn(cols: ViewColumn[], from: number, to: number): ViewColumn[] {
  if (from === to) return cols;
  const next = [...cols];
  const [c] = next.splice(from, 1);
  next.splice(to, 0, c);
  return next;
}

export function showColumn(cols: ViewColumn[], field: string, show: boolean): ViewColumn[] {
  if (!cols.some((c) => c.field === field)) return show ? [...cols, { field }] : cols;
  return cols.map((c) => (c.field === field ? { ...c, hidden: !show } : c));
}

/** Where a dragged row lands, as the two neighbours to rank between (ids; null = edge). */
export function dropNeighbours(ids: string[], dragged: string, over: string): { before: string | null; after: string | null } | null {
  if (dragged === over) return null;
  const from = ids.indexOf(dragged);
  const to = ids.indexOf(over);
  if (from < 0 || to < 0) return null;
  const rest = ids.filter((id) => id !== dragged);
  const at = rest.indexOf(over) + (from < to ? 1 : 0);
  return { before: rest[at - 1] ?? null, after: rest[at] ?? null };
}

export function propertyIdFor(name: string, taken: string[]): string {
  let base = name.toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '');
  if (!base) base = 'p_' + Math.random().toString(36).slice(2, 8);
  let id = base;
  for (let n = 2; taken.includes(id); n++) id = `${base}_${n}`;
  return id;
}
