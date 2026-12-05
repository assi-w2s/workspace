import { test } from 'node:test';
import assert from 'node:assert/strict';
import { dropNeighbours, fieldKind, moveColumn, opsFor, propertyIdFor, showColumn } from './viewEdit.ts';
import type { Property } from './model.ts';

const props = new Map<string, Property>([
  ['status', { id: 'status', name: 'Status', kind: 'status', options: [] }],
  ['due', { id: 'due', name: 'Due', kind: 'date' }],
  ['tags', { id: 'tags', name: 'Tags', kind: 'select', multiple: true, options: [] }],
]);

test('filter conditions fit the kind of column', () => {
  assert.deepEqual(opsFor(fieldKind('due', props)), ['before', 'after', 'on_or_before', 'on_or_after', 'is', 'is_empty', 'is_not_empty']);
  assert.ok(opsFor(fieldKind('status', props)).includes('in_group'));
  assert.ok(opsFor(fieldKind('tags', props)).includes('contains'));
  assert.ok(!opsFor(fieldKind('tags', props)).includes('in_group'));
  assert.equal(fieldKind('type', props), 'type');
  assert.ok(opsFor('type').includes('contains'));
  assert.equal(fieldKind('created', props), 'date');
});

test('columns move, show and hide without losing widths', () => {
  const cols = [{ field: 'title', width: 300 }, { field: 'status' }, { field: 'due', hidden: true }];
  assert.deepEqual(moveColumn(cols, 0, 2).map((c) => c.field), ['status', 'due', 'title']);
  assert.deepEqual(moveColumn(cols, 2, 0).map((c) => c.field), ['due', 'title', 'status']);
  assert.deepEqual(moveColumn(cols, 1, 1), cols);
  assert.deepEqual(showColumn(cols, 'due', true)[2], { field: 'due', hidden: false });
  assert.deepEqual(showColumn(cols, 'tags', true).at(-1), { field: 'tags' }, 'adds a missing column at the end');
  assert.equal(showColumn(cols, 'title', false)[0].width, 300);
});

test('dropping a row gives the neighbours to rank between', () => {
  const ids = ['a', 'b', 'c', 'd'];
  assert.deepEqual(dropNeighbours(ids, 'd', 'a'), { before: null, after: 'a' }, 'to the top');
  assert.deepEqual(dropNeighbours(ids, 'a', 'd'), { before: 'd', after: null }, 'to the bottom');
  assert.deepEqual(dropNeighbours(ids, 'a', 'c'), { before: 'c', after: 'd' }, 'moving down lands after the target');
  assert.deepEqual(dropNeighbours(ids, 'd', 'b'), { before: 'a', after: 'b' }, 'moving up lands before the target');
  assert.equal(dropNeighbours(ids, 'b', 'b'), null);
});

test('a new column gets a readable, unique property id', () => {
  assert.equal(propertyIdFor('Review date', ['status']), 'review_date');
  assert.equal(propertyIdFor('Status', ['status', 'status_2']), 'status_3');
  assert.match(propertyIdFor('תאריך', []), /^p_[a-z0-9]+$/);
});
