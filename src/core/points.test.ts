import { test } from 'node:test';
import assert from 'node:assert/strict';
import { epicPoints, needsNumber, typesProblem } from './points.ts';
import type { Page } from './model.ts';

const p = (id: string, over: Partial<Page>): Page => ({
  id, number: null, title: id, types: ['story'], props: {}, body: null, parentId: null,
  rank: 'a0', sidebar: null, createdAt: '', updatedAt: '', deletedAt: null, ...over,
});

test('epic points sum its stories, done counted apart, trash and other epics ignored', () => {
  const pages = [
    p('s1', { props: { epic: ['e1'], points: 3, status: 'done' } }),
    p('s2', { props: { epic: ['e1'], points: 5 } }),
    p('s3', { props: { epic: ['e2'], points: 8 } }),
    p('s4', { props: { epic: ['e1'], points: 2 }, deletedAt: '2026-12-01' }),
    p('s5', { props: { epic: ['e1'] } }),
    p('d1', { types: ['doc'], props: { epic: ['e1'], points: 13 } }),
  ];
  assert.deepEqual(epicPoints('e1', pages, (x) => x.props.status === 'done'), { total: 8, done: 3 });
});

test('epic and story are exclusive; both are numbered', () => {
  assert.ok(typesProblem(['epic', 'story']));
  assert.equal(typesProblem(['story', 'doc']), null);
  assert.ok(needsNumber(['story']));
  assert.ok(!needsNumber(['doc']));
});
