import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Store } from '../server/store.ts';
import { createApp } from '../server/app.ts';
import { Workspace, WorkspaceError } from './workspace.ts';

/** The tools against a real app and a throwaway database, through the same HTTP API. */
function setup() {
  const store = new Store(':memory:');
  const app = createApp(store, { branches: async () => [] });
  const ws = new Workspace((path, init) => Promise.resolve(app.request(path, init)));
  return { store, ws };
}

test('an action item from plain words: Type, priority, status, due date, an owner who is new', async () => {
  const { store, ws } = setup();
  const p = await ws.createPage({
    title: 'Send the R2 keys', type: 'Action item',
    properties: { 'Eisenhower priority': 'Important & urgent', Status: 'in progress', 'Due date': '2026-12-10', 'Assigned to': ['Dana'] },
  });
  assert.deepEqual(p.types, ['Action item']);
  assert.deepEqual(p.properties, { Status: 'In progress', 'Eisenhower priority': 'Important & urgent', 'Due date': '2026-12-10', 'Assigned to': ['Dana'] });
  assert.equal(store.runView('v-iu').length, 1, 'it shows in the Important & urgent table');
  assert.deepEqual(store.people().map((x) => x.name), ['Dana']);
});

test('Backlog and Sprints: Stories under an Epic, then one moved into the current Sprint by name', async () => {
  const { store, ws } = setup();
  const epic = await ws.createPage({ title: 'Export', type: 'Epic' });
  const a = await ws.createPage({ title: 'Write files', type: 'Story', properties: { Epic: epic.ws!, Points: 3 } });
  await ws.createPage({ title: 'Push nightly', type: 'Story', properties: { Epic: 'Export' } });
  assert.match(a.ws!, /^WS-\d+$/);
  assert.deepEqual(a.properties.Epic, [`${epic.ws} Export`]);
  assert.equal((await ws.listSection('Backlog')).tables.find((t) => t.table === 'Stories')!.rows.length, 2);

  const d = new Date().toISOString().slice(0, 10);
  await ws.createSprint({ name: 'S1', starts_on: d });
  await ws.updatePage({ page: a.ws!, properties: { Sprint: 'current' } });
  const sprints = await ws.listSection('Sprints');
  assert.deepEqual(sprints.tables[0].rows.map((r) => r.title), ['Write files']);
  assert.equal((await ws.listSection('backlog')).tables.find((t) => t.table === 'Stories')!.rows.length, 1);
  await ws.updatePage({ page: a.ws!, properties: { Sprint: 'Backlog' } });
  assert.equal(store.runView('v-stories').length, 2);
});

test('a doc: Markdown content with a link to another Page, read back as Markdown; append adds below', async () => {
  const { ws } = setup();
  const story = await ws.createPage({ title: 'Write files', type: 'Story' });
  const doc = await ws.createPage({ title: 'Export design', type: 'Document', content: `## Why\n\nHistory per Page. Built in [[${story.ws}]].\n\n- [ ] decide the path` });
  await ws.updatePage({ page: 'Export design', content: '- [x] pages/<id>.md', content_mode: 'append' });
  const read = await ws.getPage(doc.id);
  assert.equal(read.content, `## Why\n\nHistory per Page. Built in [[${story.ws} Write files]].\n\n- [ ] decide the path\n- [x] pages/<id>.md`);
  assert.deepEqual((await ws.getPage(story.ws!)).linked_from, ['Export design'], 'the link shows on the Story');
});

test('a new option is added on the spot; mistakes come back as clear messages', async () => {
  const { ws } = setup();
  const d = await ws.createPage({ title: 'Notes', type: 'Documents', properties: { Tags: ['infra', 'backup'] } });
  assert.deepEqual(d.properties.Tags, ['infra', 'backup']);
  await assert.rejects(ws.createPage({ title: 'x', type: 'Task' }), /No Type "Task"\. Types: Document, Meeting/);
  await assert.rejects(ws.updatePage({ page: d.id, properties: { Colour: 'red' } }), /No property "Colour"/);
  await assert.rejects(ws.updatePage({ page: d.id, properties: { Status: 'blocked' } }), /Status can be: Not started, In progress, Done/);
  await assert.rejects(ws.updatePage({ page: d.id, properties: { Sprint: 'S9' } }), /No Sprint "S9"/);
  await assert.rejects(ws.updatePage({ page: d.id, add_types: ['Epic', 'Story'] }), WorkspaceError, 'never both Epic and Story');
  await assert.rejects(ws.getPage('WS-999'), /No Page WS-999/);
});

test('trash, search, overview', async () => {
  const { ws } = setup();
  await ws.createPage({ title: 'Old idea', type: 'Document' });
  assert.equal((await ws.search('old')).length, 1);
  assert.match((await ws.trash('Old idea')).note, /restored from Trash/);
  assert.equal((await ws.search('old')).length, 0);
  const o = await ws.overview();
  assert.ok(o.sections.some((s) => s.title === 'Action items' && s.tables.includes('Important & urgent')));
  assert.ok(o.properties.some((p) => p.name === 'Eisenhower priority' && p.options?.includes('Important & urgent')));
});

test('the app is down: a message that says how to start it', async () => {
  const ws = new Workspace(() => Promise.reject(new Error('ECONNREFUSED')));
  await assert.rejects(ws.overview(), /isn.t answering .*npm run service:install/);
});

test('add_to_daily_work: under today\'s dd/mm/yyyy heading at the top, newest day first', async () => {
  const { store, ws } = setup();
  const yesterday = { type: 'heading', props: { level: 2 }, content: [{ type: 'text', text: '01/01/2020', styles: {} }] };
  store.updatePage('daily-work', { body: [yesterday, { type: 'paragraph', content: [{ type: 'text', text: 'old', styles: {} }] }] });
  const r = await ws.addToDailyWork('Built the diary tool.');
  await ws.addToDailyWork('- and tested it');
  assert.match(r.added_under, /^\d\d\/\d\d\/\d{4}$/);
  const c = (await ws.getPage('Daily Work')).content;
  assert.equal(c, `## ${r.added_under}\n\nBuilt the diary tool.\n\n- and tested it\n\n## 01/01/2020\n\nold`);
});

test('Epics: get_page lists its Stories; a non-Epic as Epic is refused with a clear message', async () => {
  const { ws } = setup();
  const epic = await ws.createPage({ title: 'Export', type: 'Epic' });
  await ws.createPage({ title: 'Write files', type: 'Story', properties: { Epic: epic.ws! } });
  const doc = await ws.createPage({ title: 'A doc', type: 'Document' });
  assert.deepEqual((await ws.getPage(epic.ws!)).stories, [`${(await ws.getPage('Write files')).ws} Write files`]);
  assert.equal((await ws.getPage('Write files')).properties.Status, 'Not started');
  await assert.rejects(ws.updatePage({ page: 'Write files', properties: { Epic: doc.id } }), /must be an Epic/);
});
