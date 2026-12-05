import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Store } from './store.ts';
import { createApp } from './app.ts';

const setup = () => {
  const store = new Store(':memory:');
  const app = createApp(store, {
    branches: async (id) => (id === 'WS-1' ? [{ repo: 'dinner-table', branch: 'ws-1-picture-reuse', url: 'https://github.com/x/dinner-table/tree/ws-1-picture-reuse' }] : []),
  });
  const call = async (method: string, path: string, body?: unknown) => {
    const res = await app.request(path, { method, headers: { 'content-type': 'application/json' }, body: body === undefined ? undefined : JSON.stringify(body) });
    const text = await res.text();
    return { status: res.status, json: text ? JSON.parse(text) : null };
  };
  return { store, call };
};

test('bootstrap lists sections, views and properties', async () => {
  const { call } = setup();
  const r = await call('GET', '/api/bootstrap');
  assert.equal(r.status, 200);
  assert.equal(r.json.sections.length, 6);
  assert.ok(r.json.properties.some((p: { id: string }) => p.id === 'priority'));
});

test('create in a view, read it back with backlinks, branches and branch name', async () => {
  const { call } = setup();
  const story = (await call('POST', '/api/pages', { title: 'Picture reuse', viewId: 'v-stories' })).json;
  assert.equal(story.number, 1);
  await call('POST', '/api/pages', { title: 'Review', types: ['meeting'], body: [{ type: 'paragraph', content: [{ type: 'pageMention', props: { pageId: story.id } }] }] });
  const got = (await call('GET', `/api/pages/${story.id}`)).json;
  assert.deepEqual(got.backlinks.map((b: { title: string }) => b.title), ['Review']);
  const br = (await call('GET', `/api/pages/${story.id}/branches`)).json;
  assert.equal(br.name, 'ws-1-picture-reuse');
  assert.equal(br.branches[0].repo, 'dinner-table');
  const rows = (await call('GET', '/api/views/v-stories/rows')).json;
  assert.equal(rows.length, 1);
});

test('errors are plain messages with the right status', async () => {
  const { call } = setup();
  assert.equal((await call('GET', '/api/pages/nope')).status, 404);
  const bad = await call('POST', '/api/pages', { title: 'x', types: ['epic', 'story'] });
  assert.equal(bad.status, 400);
  assert.match(bad.json.error, /both an Epic and a Story/);
  const overlap = await call('POST', '/api/sprints', { name: 'S1', startsOn: '2026-12-01' });
  assert.equal(overlap.json.endsOn, '2026-12-14', 'two weeks prefilled');
  assert.equal((await call('POST', '/api/sprints', { name: 'S2', startsOn: '2026-12-10' })).status, 400);
});

test('move, trash and restore through the API', async () => {
  const { call } = setup();
  const a = (await call('POST', '/api/pages', { title: 'A', viewId: 'v-stories' })).json;
  const b = (await call('POST', '/api/pages', { title: 'B', viewId: 'v-stories' })).json;
  await call('POST', `/api/pages/${b.id}/move`, { before: null, after: a.id });
  assert.deepEqual((await call('GET', '/api/views/v-stories/rows')).json.map((p: { title: string }) => p.title), ['B', 'A']);
  assert.equal((await call('DELETE', `/api/pages/${a.id}`)).status, 204);
  assert.equal((await call('GET', '/api/trash')).json.length, 1);
  await call('POST', `/api/pages/${a.id}/restore`);
  assert.equal((await call('GET', '/api/views/v-stories/rows')).json.length, 2);
});

test('images round-trip and only images are accepted', async () => {
  const { store } = setup();
  const app = createApp(store);
  const png = new Uint8Array([137, 80, 78, 71]);
  const up = await app.request('/api/images', { method: 'POST', headers: { 'content-type': 'image/png' }, body: png });
  assert.equal(up.status, 201);
  const { url } = (await up.json()) as { url: string };
  const down = await app.request(url);
  assert.equal(down.headers.get('content-type'), 'image/png');
  assert.deepEqual(new Uint8Array(await down.arrayBuffer()), png);
  const bad = await app.request('/api/images', { method: 'POST', headers: { 'content-type': 'text/html' }, body: '<x>' });
  assert.equal(bad.status, 400);
});
