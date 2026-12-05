import { test } from 'node:test';
import assert from 'node:assert/strict';
import { defaultsFromFilter, groupRows, indexProperties, runView } from './views.ts';
import type { Page, Property, View } from './model.ts';

const status: Property = {
  id: 'status', name: 'Status', kind: 'status',
  options: [
    { id: 'todo', name: 'Not started', group: 'not_started' },
    { id: 'doing', name: 'In progress', group: 'in_progress' },
    { id: 'done', name: 'Done', group: 'done' },
  ],
};
const prio: Property = {
  id: 'prio', name: 'Eisenhower priority', kind: 'select',
  options: [{ id: 'iu', name: 'Important & urgent' }, { id: 'in', name: 'Important & not urgent' }],
};
const tags: Property = { id: 'tags', name: 'Tags', kind: 'select', multiple: true, options: [{ id: 'a', name: 'A' }, { id: 'b', name: 'B' }] };
const due: Property = { id: 'due', name: 'Due', kind: 'date' };
const props = indexProperties([status, prio, tags, due]);

let n = 0;
function page(over: Partial<Page>): Page {
  n++;
  return {
    id: 'p' + n, number: null, title: 'Page ' + n, types: ['action'], props: {}, body: null,
    parentId: null, rank: 'a' + n, sidebar: null, createdAt: '2026-12-01T10:00:00Z', updatedAt: '2026-12-01T10:00:00Z', deletedAt: null,
    ...over,
  };
}

const pages = [
  page({ title: 'urgent todo', props: { prio: 'iu', status: 'todo', due: '2026-12-07' } }),
  page({ title: 'urgent done', props: { prio: 'iu', status: 'done' } }),
  page({ title: 'later', props: { prio: 'in', status: 'doing', due: '2026-12-06' } }),
  page({ title: 'no prio', props: { status: 'todo' } }),
  page({ title: 'a doc', types: ['doc'], props: { tags: ['a', 'b'] } }),
  page({ title: 'trashed', props: { prio: 'iu' }, deletedAt: '2026-12-02T00:00:00Z' }),
];

const quadrant: View = {
  id: 'v1', sectionId: 's', name: 'Important & urgent', columns: [], sort: [],
  filter: [{ field: 'type', op: 'contains', value: 'action' }, { field: 'prio', op: 'is', value: 'iu' }],
  hideDone: true,
};

test('an Eisenhower quadrant: its type and priority, done hidden, trash excluded', () => {
  assert.deepEqual(runView(quadrant, pages, props).map((p) => p.title), ['urgent todo']);
  assert.deepEqual(runView(quadrant, pages, props, true).map((p) => p.title), ['urgent todo', 'urgent done']);
});

test('the No priority view', () => {
  const v: View = { ...quadrant, filter: [{ field: 'type', op: 'contains', value: 'action' }, { field: 'prio', op: 'is_empty' }] };
  assert.deepEqual(runView(v, pages, props).map((p) => p.title), ['no prio']);
});

test('multi-select contains, dates, status groups', () => {
  const v = (filter: View['filter']): string[] => runView({ ...quadrant, filter, hideDone: false }, pages, props).map((p) => p.title);
  assert.deepEqual(v([{ field: 'tags', op: 'contains', value: 'b' }]), ['a doc']);
  assert.deepEqual(v([{ field: 'due', op: 'before', value: '2026-12-07' }]), ['later']);
  assert.deepEqual(v([{ field: 'status', op: 'in_group', value: 'in_progress' }]), ['later']);
  assert.deepEqual(v([{ field: 'title', op: 'contains', value: 'URGENT' }]), ['urgent todo', 'urgent done']);
});

test('sort by date puts empty values last, ties by rank', () => {
  const v: View = { ...quadrant, filter: [{ field: 'type', op: 'contains', value: 'action' }], hideDone: false, sort: [{ field: 'due', dir: 'asc' }] };
  assert.deepEqual(runView(v, pages, props).map((p) => p.title), ['later', 'urgent todo', 'urgent done', 'no prio']);
});

test('sort by status follows option order', () => {
  const v: View = { ...quadrant, filter: [{ field: 'type', op: 'contains', value: 'action' }], hideDone: false, sort: [{ field: 'status', dir: 'desc' }] };
  assert.deepEqual(runView(v, pages, props).map((p) => p.title), ['urgent done', 'later', 'urgent todo', 'no prio']);
});

test('group by priority, then No value', () => {
  const rows = runView({ ...quadrant, filter: [{ field: 'type', op: 'contains', value: 'action' }], hideDone: false }, pages, props);
  assert.deepEqual(groupRows(rows, prio).map((g) => [g.label, g.rows.length]), [
    ['Important & urgent', 2], ['Important & not urgent', 1], ['No Eisenhower priority', 1],
  ]);
});

test('a Page added in a View takes its filter values', () => {
  assert.deepEqual(defaultsFromFilter(quadrant, props), { types: ['action'], props: { prio: 'iu' } });
  const v: View = { ...quadrant, filter: [{ field: 'status', op: 'in_group', value: 'in_progress' }, { field: 'tags', op: 'contains', value: 'a' }] };
  assert.deepEqual(defaultsFromFilter(v, props), { types: [], props: { status: 'doing', tags: ['a'] } });
});

test('Sections never show as rows', () => {
  const view = { id: 'v', sectionId: 's', name: 'All', filter: [], sort: [], columns: [] };
  const rows = runView(view, [page({ id: 'a', title: 'A' }), { ...page({ id: 's', title: 'Docs' }), sidebar: 0 }], new Map());
  assert.deepEqual(rows.map((r) => r.id), ['a']);
});
