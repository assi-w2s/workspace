import { DAILY_WORK, type FilterCondition, type Page, type Property, type PropertyValue, type Sort, type StatusGroup, type View } from './model.ts';

/** Properties by id, needed to read status groups and option order. */
export type PropertyIndex = Map<string, Property>;

export function indexProperties(props: Property[]): PropertyIndex {
  return new Map(props.map((p) => [p.id, p]));
}

/** The value a condition or sort reads from a Page. */
export function fieldValue(page: Page, field: string): PropertyValue {
  switch (field) {
    case 'type':
      return page.types;
    case 'title':
      return page.title;
    case 'created':
      return page.createdAt;
    case 'last_edited':
      return page.updatedAt;
    case 'rank':
      return page.rank;
    case 'id':
      return page.number;
    default:
      return page.props[field] ?? null;
  }
}

function isEmpty(v: PropertyValue): boolean {
  return v === null || v === '' || (Array.isArray(v) && v.length === 0);
}

function asList(v: PropertyValue): string[] {
  if (v === null) return [];
  return Array.isArray(v) ? v : [String(v)];
}

export function statusGroupOf(prop: Property | undefined, optionId: PropertyValue): StatusGroup | null {
  if (!prop || prop.kind !== 'status' || typeof optionId !== 'string') return null;
  return prop.options?.find((o) => o.id === optionId)?.group ?? null;
}

export function matches(page: Page, c: FilterCondition, props: PropertyIndex): boolean {
  const v = fieldValue(page, c.field);
  switch (c.op) {
    case 'is_empty':
      return isEmpty(v);
    case 'is_not_empty':
      return !isEmpty(v);
    case 'is':
      return Array.isArray(v) ? v.length === 1 && v[0] === c.value : v === c.value;
    case 'is_not':
      return Array.isArray(v) ? !(v.length === 1 && v[0] === c.value) : v !== c.value;
    case 'contains':
      if (Array.isArray(v)) return v.includes(String(c.value));
      return typeof v === 'string' && v.toLowerCase().includes(String(c.value ?? '').toLowerCase());
    case 'not_contains':
      if (Array.isArray(v)) return !v.includes(String(c.value));
      return !(typeof v === 'string' && v.toLowerCase().includes(String(c.value ?? '').toLowerCase()));
    case 'before':
      return typeof v === 'string' && v !== '' && v < String(c.value);
    case 'after':
      return typeof v === 'string' && v !== '' && v > String(c.value);
    case 'on_or_before':
      return typeof v === 'string' && v !== '' && v <= String(c.value);
    case 'on_or_after':
      return typeof v === 'string' && v !== '' && v >= String(c.value);
    case 'in_group':
      return statusGroupOf(props.get(c.field), v) === c.value;
  }
}

function compareValues(a: PropertyValue, b: PropertyValue, prop: Property | undefined): number {
  // Empty values sort last whatever the direction is handled by caller.
  if (prop && (prop.kind === 'select' || prop.kind === 'status') && prop.options) {
    const pos = (v: PropertyValue) => {
      const first = asList(v)[0];
      const i = prop.options!.findIndex((o) => o.id === first);
      return i < 0 ? Number.MAX_SAFE_INTEGER : i;
    };
    return pos(a) - pos(b);
  }
  if (typeof a === 'number' && typeof b === 'number') return a - b;
  if (typeof a === 'boolean' && typeof b === 'boolean') return Number(a) - Number(b);
  const sa = asList(a).join(', ');
  const sb = asList(b).join(', ');
  return sa < sb ? -1 : sa > sb ? 1 : 0;
}

export function sortPages(pages: Page[], sort: Sort[], props: PropertyIndex): Page[] {
  const keys: Sort[] = sort.length ? sort : [{ field: 'rank', dir: 'asc' }];
  return [...pages].sort((x, y) => {
    for (const s of keys) {
      const a = fieldValue(x, s.field);
      const b = fieldValue(y, s.field);
      const ea = isEmpty(a);
      const eb = isEmpty(b);
      if (ea !== eb) return ea ? 1 : -1; // empties last
      if (ea && eb) continue;
      const c = compareValues(a, b, props.get(s.field));
      if (c !== 0) return s.dir === 'asc' ? c : -c;
    }
    return x.rank < y.rank ? -1 : x.rank > y.rank ? 1 : 0;
  });
}

/** The Status property a View treats as "done" for its show-done toggle. */
export function isDone(page: Page, props: PropertyIndex): boolean {
  for (const p of props.values()) {
    if (p.kind === 'status' && statusGroupOf(p, page.props[p.id] ?? null) === 'done') return true;
  }
  return false;
}

/** The Pages a View shows: not in Trash, every condition true, sorted. */
export function runView(view: View, pages: Page[], props: PropertyIndex, showDone = false): Page[] {
  const rows = pages.filter(
    (p) =>
      !p.deletedAt &&
      p.sidebar === null && p.id !== DAILY_WORK && // Sections and Daily Work are places, not rows in a View
      view.filter.every((c) => matches(p, c, props)) &&
      (showDone || !view.hideDone || !isDone(p, props)),
  );
  return sortPages(rows, view.sort, props);
}

/** Rows grouped by a select or status Property, groups in option order, then "No value". */
export function groupRows(rows: Page[], prop: Property): { key: string | null; label: string; rows: Page[] }[] {
  const groups = (prop.options ?? []).map((o) => ({ key: o.id as string | null, label: o.name, rows: [] as Page[] }));
  const none = { key: null as string | null, label: `No ${prop.name}`, rows: [] as Page[] };
  for (const r of rows) {
    const first = asList(r.props[prop.id] ?? null)[0];
    (groups.find((g) => g.key === first) ?? none).rows.push(r);
  }
  return [...groups, none].filter((g) => g.rows.length > 0);
}

/**
 * Property values a new Page takes when added inside a View: every condition
 * that pins one value ("is", "contains" on a list, "in_group" picks the first
 * option of that group).
 */
export function defaultsFromFilter(view: View, props: PropertyIndex): { types: string[]; props: Record<string, PropertyValue> } {
  const out = { types: [] as string[], props: {} as Record<string, PropertyValue> };
  for (const c of view.filter) {
    if (c.field === 'type' && (c.op === 'is' || c.op === 'contains') && typeof c.value === 'string') {
      out.types.push(c.value);
      continue;
    }
    const p = props.get(c.field);
    if (!p) continue;
    if (c.op === 'is') out.props[p.id] = p.kind === 'select' && p.multiple ? [String(c.value)] : (c.value ?? null);
    else if (c.op === 'contains' && (p.multiple || p.kind === 'person' || p.kind === 'relation')) out.props[p.id] = [String(c.value)];
    else if (c.op === 'in_group') {
      const opt = p.options?.find((o) => o.group === c.value);
      if (opt) out.props[p.id] = opt.id;
    }
  }
  return out;
}
