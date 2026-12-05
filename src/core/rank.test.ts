import { test } from 'node:test';
import assert from 'node:assert/strict';
import { rankAfterLast, rankBetween, rankForIndex } from './rank.ts';

test('new ranks append in order', () => {
  const ranks: string[] = [];
  for (let i = 0; i < 50; i++) ranks.push(rankAfterLast(ranks));
  assert.deepEqual([...ranks].sort(), ranks);
});

test('a dragged item lands between its neighbours', () => {
  const a = rankBetween(null, null);
  const c = rankBetween(a, null);
  const b = rankBetween(a, c);
  assert.ok(a < b && b < c);
});

test('rankForIndex places at top, middle and bottom', () => {
  const list = ['a0', 'a1', 'a2'];
  assert.ok(rankForIndex(list, 0) < 'a0');
  const mid = rankForIndex(list, 2);
  assert.ok(mid > 'a1' && mid < 'a2');
  assert.ok(rankForIndex(list, 3) > 'a2');
});

test('repeated drags into the same gap stay ordered', () => {
  let lo = 'a0';
  const hi = 'a1';
  for (let i = 0; i < 200; i++) {
    const r = rankBetween(lo, hi);
    assert.ok(r > lo && r < hi);
    lo = r;
  }
});
