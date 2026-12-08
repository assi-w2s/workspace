import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Invalid, Store } from './store.ts';
import { BUILT_IN_SECTIONS, DAILY_WORK } from '../core/model.ts';

const fresh = (now?: () => Date) => new Store(':memory:', { now });

test('first run creates the default Sections, Types and Views', () => {
  const s = fresh();
  assert.deepEqual(s.sections().map((p) => p.title), ['Documentation', 'Meetings', 'Manuals', 'Action items', 'Backlog', 'Sprints']);
  assert.deepEqual(s.views('sec-actions').map((v) => v.name), ['Important & urgent', 'Important & not urgent', 'Urgent & not important', 'Not important & not urgent', 'No priority']);
  assert.deepEqual(s.types().map((t) => t.name), ['Document', 'Meeting', 'Manual', 'Action item', 'Epic', 'Story']);
});

test('a Page added in a View takes its filter values and shows there', () => {
  const s = fresh();
  const p = s.createPage({ title: 'Send the R2 keys', viewId: 'v-iu' });
  assert.deepEqual(p.types, ['action']);
  assert.equal(p.props.priority, 'iu');
  assert.deepEqual(s.runView('v-iu').map((x) => x.title), ['Send the R2 keys']);
  assert.deepEqual(s.runView('v-np'), []);
  s.updatePage(p.id, { props: { status: 'done' } });
  assert.deepEqual(s.runView('v-iu'), [], 'done is hidden');
  assert.equal(s.runView('v-iu', true).length, 1, 'shown with show done');
});

test('Epics and Stories get WS numbers from one counter; others do not', () => {
  const s = fresh();
  const e = s.createPage({ title: 'Epic', types: ['epic'] });
  const d = s.createPage({ title: 'Doc', types: ['doc'] });
  const st = s.createPage({ title: 'Story', viewId: 'v-stories' });
  assert.equal(e.number, 1);
  assert.equal(d.number, null);
  assert.equal(st.number, 2);
  assert.deepEqual(st.types, ['story']);
  const later = s.updatePage(d.id, { types: ['doc', 'story'] });
  assert.equal(later.number, 3, 'gains a number when it becomes a Story');
  assert.throws(() => s.updatePage(e.id, { types: ['epic', 'story'] }), Invalid);
  assert.equal(s.pageByNumber(2)?.title, 'Story');
});

test('epic points are the sum of its stories', () => {
  const s = fresh();
  const e = s.createPage({ title: 'Epic', types: ['epic'] });
  s.createPage({ title: 'a', types: ['story'], props: { epic: [e.id], points: 3, status: 'done' } });
  s.createPage({ title: 'b', types: ['story'], props: { epic: [e.id], points: 5 } });
  const got = s.page(e.id);
  assert.equal(got.props.points, 8);
  assert.equal(got.props.points_done, 3);
  assert.equal(s.runView('v-epics')[0].props.points, 8);
});

test('drag to rank: order holds in the Backlog view', () => {
  const s = fresh();
  const a = s.createPage({ title: 'A', viewId: 'v-stories' });
  const b = s.createPage({ title: 'B', viewId: 'v-stories' });
  const c = s.createPage({ title: 'C', viewId: 'v-stories' });
  s.moveRank(c.id, null, a.id); // to the top
  assert.deepEqual(s.runView('v-stories').map((p) => p.title), ['C', 'A', 'B']);
  s.moveRank(a.id, b.id, null); // to the bottom
  assert.deepEqual(s.runView('v-stories').map((p) => p.title), ['C', 'B', 'A']);
});

test('a Story in a Sprint leaves the Backlog; unfinished ones move on', () => {
  const s = fresh();
  s.saveSprint({ id: 's1', name: 'S1', startsOn: '2026-12-01', endsOn: '2026-12-14' });
  s.saveSprint({ id: 's2', name: 'S2', startsOn: '2026-12-15', endsOn: '2026-12-28' });
  assert.throws(() => s.saveSprint({ id: 's3', name: 'S3', startsOn: '2026-12-10', endsOn: '2026-12-20' }), Invalid);
  const a = s.createPage({ title: 'A', types: ['story'], props: { sprint: 's1' } });
  s.createPage({ title: 'B', types: ['story'], props: { sprint: 's1', status: 'done' } });
  assert.deepEqual(s.runView('v-stories'), []);
  assert.equal(s.moveUnfinished('s1', 's2'), 1);
  assert.equal(s.page(a.id).props.sprint, 's2');
  assert.equal(s.moveUnfinished('s2', null), 1);
  assert.deepEqual(s.runView('v-stories').map((p) => p.title), ['A']);
});

test('backlinks follow @ links in bodies and update on edit', () => {
  const s = fresh();
  const story = s.createPage({ title: 'WS story', types: ['story'] });
  const meeting = s.createPage({
    title: 'Review', types: ['meeting'],
    body: [{ type: 'paragraph', content: [{ type: 'text', text: 'Start with ' }, { type: 'pageMention', props: { pageId: story.id } }] }],
  });
  assert.deepEqual(s.backlinks(story.id).map((b) => [b.title, b.snippet]), [['Review', 'Start with WS-1 WS story']]);
  s.updatePage(meeting.id, { body: [] });
  assert.deepEqual(s.backlinks(story.id), []);
});

test('trash hides, restores, and empties after 30 days', () => {
  let now = new Date('2026-12-01T00:00:00Z');
  const s = fresh(() => now);
  const p = s.createPage({ title: 'Old', types: ['doc'] });
  s.trashPage(p.id);
  assert.deepEqual(s.runView('v-docs'), []);
  assert.equal(s.trash().length, 1);
  s.restorePage(p.id);
  assert.equal(s.runView('v-docs').length, 1);
  s.trashPage(p.id);
  now = new Date('2026-12-30T00:00:00Z');
  assert.equal(s.purgeTrash(), 0);
  now = new Date('2027-01-01T00:00:00Z');
  assert.equal(s.purgeTrash(), 1);
});

test('search by title or WS id', () => {
  const s = fresh();
  s.createPage({ title: 'Picture reuse', types: ['story'] });
  s.createPage({ title: 'Reuse notes', types: ['doc'] });
  assert.deepEqual(s.search('ws-1').map((p) => p.title), ['Picture reuse']);
  assert.deepEqual(s.search('reuse').map((p) => p.title).sort(), ['Picture reuse', 'Reuse notes']);
  assert.equal(s.search('reu')[0].title, 'Reuse notes', 'title prefix first');
});

test('built-in Properties and Types cannot be deleted; others clear their values', () => {
  const s = fresh();
  assert.throws(() => s.deleteProperty('status'), Invalid);
  assert.throws(() => s.deleteType('story'), Invalid);
  const p = s.createPage({ title: 'x', types: ['doc'], props: { tags: ['a'] } });
  s.deleteProperty('tags');
  assert.equal(s.page(p.id).props.tags, undefined);
  s.deleteType('doc');
  assert.deepEqual(s.page(p.id).types, [], 'Pages lose a deleted Type');
});

test('data survives closing and reopening the file', () => {
  const dir = mkdtempSync(join(tmpdir(), 'ws-'));
  try {
    const file = join(dir, 'w.db');
    const a = new Store(file);
    a.createPage({ title: 'Kept', viewId: 'v-iu' });
    a.close();
    const b = new Store(file);
    assert.deepEqual(b.runView('v-iu').map((p) => p.title), ['Kept']);
    assert.equal(b.sections().length, 6, 'not seeded twice');
    b.close();
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('ended sprints with unfinished stories are listed with the next sprint; ad-hoc views run', () => {
  const s = fresh();
  s.saveSprint({ id: 's1', name: 'S1', startsOn: '2026-11-01', endsOn: '2026-11-14' });
  s.saveSprint({ id: 's2', name: 'S2', startsOn: '2026-11-15', endsOn: '2026-11-28' });
  s.createPage({ title: 'open', types: ['story'], props: { sprint: 's1' } });
  s.createPage({ title: 'shipped', types: ['story'], props: { sprint: 's2', status: 'done' } });
  const ended = s.endedSprints('2026-12-05');
  assert.deepEqual(ended.map((e) => [e.sprint.name, e.unfinished, e.next?.name ?? null]), [['S1', 1, 'S2']]);
  const view = { id: 'x', sectionId: 'sec-sprints', name: 'S1', filter: [{ field: 'type', op: 'contains' as const, value: 'story' }, { field: 'sprint', op: 'is' as const, value: 's1' }], sort: [], columns: [] };
  assert.deepEqual(s.runAdhoc(view).map((p) => p.title), ['open']);
  const added = s.createPage({ title: 'new', view });
  assert.deepEqual([added.types, added.props.sprint], [['story'], 's1'], 'added in a Sprint, it lands in that Sprint');
});

test('a new Section goes to the bottom of the sidebar; trashing it takes it out', () => {
  const s = fresh();
  const p = s.createPage({ title: 'Reading list', section: true });
  assert.equal(s.sections().at(-1)?.title, 'Reading list');
  assert.equal(p.sidebar, 6);
  s.trashPage(p.id);
  assert.equal(s.sections().length, 6);
});

test('the built-in Sections cannot go to Trash; new ones can', () => {
  const s = fresh();
  assert.deepEqual(BUILT_IN_SECTIONS, s.sections().map((p) => p.id));
  assert.throws(() => s.trashPage('sec-backlog'), Invalid);
  assert.equal(s.sections().length, 6);
  const mine = s.createPage({ title: 'Reading list', section: true });
  s.trashPage(mine.id);
  assert.equal(s.sections().length, 6);
});

test('Sections can be put in any order, and new ones go to the bottom', () => {
  const s = fresh();
  const ids = s.sections().map((p) => p.id);
  const order = [ids[4], ...ids.filter((id) => id !== ids[4])];
  s.orderSections(order);
  assert.deepEqual(s.sections().map((p) => p.id), order);
  const mine = s.createPage({ title: 'Reading list', section: true });
  assert.equal(s.sections().at(-1)!.id, mine.id);
  assert.throws(() => s.orderSections([ids[0]]), Invalid, 'every Section must be listed');
});

test('home: open items per Section, the current Sprint, and recent Pages', () => {
  let tick = 0;
  const s = fresh(() => new Date(Date.parse('2026-12-06T09:00:00Z') + tick++ * 1000));
  s.createPage({ title: 'Spec', viewId: 'v-docs' });
  const a = s.createPage({ title: 'Send keys', viewId: 'v-iu' });
  s.createPage({ title: 'Someday', viewId: 'v-nn' });
  s.updatePage(s.createPage({ title: 'Finished', viewId: 'v-iu' }).id, { props: { status: 'done' } });
  const sprint = s.saveSprint({ id: 's1', name: 'S1', startsOn: '2026-12-01', endsOn: '2026-12-14' });
  const st1 = s.createPage({ title: 'Story one', viewId: 'v-stories' });
  const st2 = s.createPage({ title: 'Story two', viewId: 'v-stories' });
  s.updatePage(st1.id, { props: { sprint: sprint.id, points: 3 } });
  s.updatePage(st2.id, { props: { sprint: sprint.id, points: 2, status: 'done' } });
  s.createPage({ title: 'Story three', viewId: 'v-stories' });

  const h = s.home('2026-12-06');
  const count = (id: string) => h.sections.find((x) => x.id === id)!.count;
  assert.equal(count('sec-docs'), 1);
  assert.equal(count('sec-actions'), 2, 'done items are not counted');
  assert.equal(h.urgent, 1);
  assert.equal(count('sec-backlog'), 1, 'Stories in no Sprint');
  assert.deepEqual(h.sprint, { id: 's1', name: 'S1', startsOn: '2026-12-01', endsOn: '2026-12-14', daysLeft: 9, stories: 2, done: 1, points: 5, pointsDone: 2 });
  assert.equal(count('sec-sprints'), 1, 'unfinished Stories in the current Sprint');
  assert.equal(h.recent[0].title, 'Story three');
  assert.ok(h.recent.every((p) => p.sidebar === null));
  assert.ok(h.recent.length <= 6);
  assert.ok(a);
});

test('Daily Work: one Page from the start (also added to an existing database), never in Trash or tables, on Home with its last line', () => {
  const tmp = mkdtempSync(join(tmpdir(), 'ws-daily-'));
  const file = join(tmp, 'w.db');
  const s = new Store(file);
  const d = s.page(DAILY_WORK);
  assert.equal(d.title, 'Daily Work');
  assert.throws(() => s.trashPage(DAILY_WORK), Invalid);
  assert.ok(!s.runView('v-docs').some((p) => p.id === DAILY_WORK));
  s.updatePage(DAILY_WORK, { title: 'My day', body: [
    { type: 'heading', props: { level: 2 }, content: [{ type: 'text', text: '07/12/2026', styles: {} }] },
    { type: 'paragraph', content: [{ type: 'text', text: 'Built the MCP server.', styles: {} }] },
    { type: 'paragraph', content: [] },
  ] });
  s.close();
  // Opening again keeps it as it is (one Page, the owner's title and text).
  const again = new Store(file);
  assert.equal(again.page(DAILY_WORK).title, 'My day');
  assert.equal(again.allPages().filter((p) => p.id === DAILY_WORK).length, 1);
  const h = again.home('2026-12-07');
  assert.equal(h.daily?.last, 'Built the MCP server.');
  assert.ok(!h.recent.some((p) => p.id === DAILY_WORK));
  // An older database without it gets it on opening.
  again.db.prepare('DELETE FROM pages WHERE id = ?').run(DAILY_WORK);
  again.close();
  assert.equal(new Store(file).page(DAILY_WORK).title, 'Daily Work');
  rmSync(tmp, { recursive: true });
});

test('bulk: the same values on several Pages, several to Trash and back; one refusal changes none', () => {
  const s = new Store(':memory:');
  const a = s.createPage({ title: 'A', types: ['action'] });
  const b = s.createPage({ title: 'B', types: ['action'] });
  const status = s.properties().find((p) => p.id === 'status')!;
  const done = status.options!.find((o) => o.group === 'done')!.id;
  assert.equal(s.bulk([a.id, b.id], { action: 'set', props: { status: done } }), 2);
  assert.deepEqual([s.page(a.id), s.page(b.id)].map((p) => p.props.status), [done, done]);
  s.bulk([a.id, b.id], { action: 'trash' });
  assert.equal(s.trash().length, 2);
  s.bulk([a.id, b.id], { action: 'restore' });
  assert.equal(s.trash().length, 0);
  assert.throws(() => s.bulk([a.id, DAILY_WORK], { action: 'trash' }), Invalid);
  assert.equal(s.page(a.id).deletedAt, null, 'A stays, since the whole change was refused');
});

test('Epic rules: a Story\'s Epic must be an Epic; an Epic has no Epic; an Epic lists its Stories', () => {
  const s = fresh();
  const epic = s.createPage({ title: 'Export', types: ['epic'] });
  const action = s.createPage({ title: 'Renew passport', types: ['action'] });
  const story = s.createPage({ title: 'Write files', types: ['story'], props: { epic: [epic.id], points: 3 } });
  assert.throws(() => s.updatePage(story.id, { props: { epic: [action.id] } }), /Epic must be an Epic/);
  assert.throws(() => s.createPage({ title: 'x', types: ['story'], props: { epic: [story.id] } }), /Epic must be an Epic/);
  assert.throws(() => s.updatePage(epic.id, { props: { epic: [s.createPage({ title: 'Other', types: ['epic'] }).id] } }), /An Epic has no Epic/);
  // Turning a Page with an Epic into an Epic lets go of that Epic.
  const note = s.createPage({ title: 'Note', types: ['story'], props: { epic: [epic.id] } });
  assert.equal(s.updatePage(note.id, { types: ['epic'] }).props.epic, undefined);
  assert.deepEqual(s.storiesOf(epic.id).map((p) => p.title), ['Write files']);
  s.trashPage(story.id);
  assert.deepEqual(s.storiesOf(epic.id), [], 'Stories in Trash are not listed');
});

test('a new Story, Epic or Action item starts Not started, unless a status is given; other Pages have none', () => {
  const s = fresh();
  const notStarted = s.properties().find((p) => p.id === 'status')!.options!.find((o) => o.group === 'not_started')!.id;
  const inProgress = s.properties().find((p) => p.id === 'status')!.options!.find((o) => o.group === 'in_progress')!.id;
  assert.equal(s.createPage({ title: 'a', types: ['story'] }).props.status, notStarted);
  assert.equal(s.createPage({ title: 'b', types: ['epic'] }).props.status, notStarted);
  assert.equal(s.createPage({ title: 'c', viewId: 'v-iu' }).props.status, notStarted);
  assert.equal(s.createPage({ title: 'd', types: ['story'], props: { status: inProgress } }).props.status, inProgress);
  assert.equal(s.createPage({ title: 'e', types: ['doc'] }).props.status, undefined);
});

test('search can keep to one Type', () => {
  const s = fresh();
  s.createPage({ title: 'Export epic', types: ['epic'] });
  s.createPage({ title: 'Export story', types: ['story'] });
  assert.deepEqual(s.search('export', 20, 'epic').map((p) => p.title), ['Export epic']);
  assert.equal(s.search('', 20, 'story').length, 1);
});
