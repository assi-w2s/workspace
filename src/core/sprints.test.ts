import { test } from 'node:test';
import assert from 'node:assert/strict';
import { addDays, currentSprint, defaultEnd, endedWithUnfinished, nextSprint, phase, sprintLabel, validateSprint } from './sprints.ts';
import type { Sprint } from './model.ts';

const s1: Sprint = { id: 's1', name: 'S1', startsOn: '2026-12-01', endsOn: '2026-12-14' };
const s2: Sprint = { id: 's2', name: 'S2', startsOn: '2026-12-15', endsOn: '2026-12-28' };

test('two-week default, end inclusive', () => {
  assert.equal(defaultEnd('2026-12-01'), '2026-12-14');
  assert.equal(addDays('2026-12-31', 1), '2027-01-01');
});

test('phase by today, boundaries are current', () => {
  assert.equal(phase(s1, '2026-11-30'), 'future');
  assert.equal(phase(s1, '2026-12-01'), 'current');
  assert.equal(phase(s1, '2026-12-14'), 'current');
  assert.equal(phase(s1, '2026-12-15'), 'past');
  assert.equal(currentSprint([s1, s2], '2026-12-20')?.id, 's2');
  assert.equal(currentSprint([s1, s2], '2027-01-05'), null);
});

test('sprint column label', () => {
  assert.equal(sprintLabel(null, [s1], '2026-12-05'), 'Backlog');
  assert.equal(sprintLabel('s1', [s1], '2026-12-05'), 'S1 (current)');
  assert.equal(sprintLabel('s2', [s1, s2], '2026-12-05'), 'S2 (future)');
});

test('sprints cannot overlap or end before they start', () => {
  assert.deepEqual(validateSprint(s2, [s1]), []);
  const clash: Sprint = { id: 's3', name: 'S3', startsOn: '2026-12-10', endsOn: '2026-12-20' };
  assert.equal(validateSprint(clash, [s1, s2]).length, 2);
  assert.equal(validateSprint({ ...s1, endsOn: '2026-11-01' }, []).length, 1);
  assert.deepEqual(validateSprint(s1, [s1]), [], 'editing itself is no overlap');
});

test('unfinished stories move to the next sprint', () => {
  assert.equal(nextSprint(s1, [s2, s1])?.id, 's2');
  assert.equal(nextSprint(s2, [s1, s2]), null);
  const ended = endedWithUnfinished([s1, s2], '2026-12-16', (id) => (id === 's1' ? 2 : 0));
  assert.deepEqual(ended.map((s) => s.id), ['s1']);
});

test('a new sprint is suggested after the last one, or from today', async () => {
  const { suggestSprint } = await import('./sprints.ts');
  assert.deepEqual(suggestSprint([], '2026-12-05'), { name: 'S1', startsOn: '2026-12-05', endsOn: '2026-12-18' });
  const s1 = { id: 'a', name: 'S1', startsOn: '2026-12-01', endsOn: '2026-12-14' };
  assert.deepEqual(suggestSprint([s1], '2026-12-05'), { name: 'S2', startsOn: '2026-12-15', endsOn: '2026-12-28' });
  assert.deepEqual(suggestSprint([s1], '2027-01-10'), { name: 'S2', startsOn: '2027-01-10', endsOn: '2027-01-23' }, 'a gap after an old sprint starts today');
});
