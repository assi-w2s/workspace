import { test } from 'node:test';
import assert from 'node:assert/strict';
import { addToToday, diaryDate, latestLine, textOf, topDayEnd } from './diary.ts';

const h = (t: string) => ({ type: 'heading', props: { level: 2 }, content: [{ type: 'text', text: t, styles: {} }] });
const p = (t: string) => ({ type: 'paragraph', content: t ? [{ type: 'text', text: t, styles: {} }] : [] });
const texts = (b: unknown[]) => (b as { type: string }[]).map((x) => `${x.type === 'heading' ? '# ' : ''}${textOf(x)}`);

test('the date is dd/mm/yyyy', () => {
  assert.equal(diaryDate(new Date(2026, 11, 7)), '07/12/2026');
  assert.equal(diaryDate(new Date(2027, 0, 31)), '31/01/2027');
});

test('a new day goes on top; more text that day goes under the day, above yesterday', () => {
  let body: unknown[] = addToToday([p('')], '06/12/2026', [p('one')]);
  assert.deepEqual(texts(body), ['# 06/12/2026', 'one']);
  body = addToToday(body, '07/12/2026', [p('two')]);
  assert.deepEqual(texts(body), ['# 07/12/2026', 'two', '# 06/12/2026', 'one']);
  body = addToToday([...body.slice(0, 2), p(''), ...body.slice(2)], '07/12/2026', [p('three')]);
  assert.deepEqual(texts(body), ['# 07/12/2026', 'two', 'three', '', '# 06/12/2026', 'one']);
});

test('the top day ends before the next day heading; Home shows the newest line', () => {
  const body = [h('07/12/2026'), p('a'), h('Notes'), p('b'), h('06/12/2026'), p('old')];
  assert.equal(topDayEnd(body), 3, 'a heading that is not a date stays inside the day');
  assert.equal(latestLine(body, textOf), 'a');
  assert.equal(topDayEnd([]), -1);
});
