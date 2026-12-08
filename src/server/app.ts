// HTTP API for the web app. Binds to localhost only (see main.ts).
import { Hono } from 'hono';
import { randomUUID } from 'node:crypto';
import type { Property, PropertyValue, Sprint, Type, View } from '../core/model.ts';
import { branchName, visibleId } from '../core/git.ts';
import { defaultEnd } from '../core/sprints.ts';
import { Invalid, NotFound, type Store } from './store.ts';
import { readBranches, type BranchReader } from './branches.ts';

export function createApp(store: Store, opts: { branches?: BranchReader } = {}): Hono {
  const branches = opts.branches ?? readBranches;
  const app = new Hono();

  app.onError((err, c) => {
    if (err instanceof NotFound) return c.json({ error: err.message }, 404);
    if (err instanceof Invalid) return c.json({ error: err.message }, 400);
    console.error(err);
    return c.json({ error: 'Something went wrong on the server.' }, 500);
  });

  // Everything the app needs to draw the sidebar, columns and pickers.
  app.get('/api/bootstrap', (c) =>
    c.json({
      sections: store.sections(),
      views: store.views(),
      types: store.types(),
      properties: store.properties(),
      people: store.people(),
      sprints: store.sprints(),
      settings: { repos: store.getSetting('repos'), theme: store.getSetting('theme') },
    }),
  );

  // ---- pages ----
  app.get('/api/views/:id/rows', (c) => c.json(store.runView(c.req.param('id'), c.req.query('done') === '1')));
  app.post('/api/rows', async (c) => {
    const { view, done = false } = await c.req.json<{ view: View; done?: boolean }>();
    return c.json(store.runAdhoc(view, done));
  });
  app.get('/api/sprints/ended', (c) => c.json(store.endedSprints(c.req.query('today') ?? new Date().toISOString().slice(0, 10))));
  app.get('/api/search', (c) => c.json(store.search(c.req.query('q') ?? '', 20, c.req.query('type') || undefined)));
  app.put('/api/sections/order', async (c) => {
    store.orderSections(await c.req.json<string[]>());
    return c.json(store.sections());
  });
  app.get('/api/home', (c) => c.json(store.home(c.req.query('today') ?? new Date().toISOString().slice(0, 10))));
  app.get('/api/trash', (c) => c.json(store.trash()));

  app.get('/api/pages/:id', (c) => {
    const id = c.req.param('id');
    const page = store.page(id);
    return c.json({ page, backlinks: store.backlinks(id), ...(page.types.includes('epic') ? { stories: store.storiesOf(id) } : {}) });
  });
  app.post('/api/pages', async (c) => c.json(store.createPage(await c.req.json()), 201));
  app.patch('/api/pages/:id', async (c) => c.json(store.updatePage(c.req.param('id'), await c.req.json())));
  app.post('/api/pages/:id/move', async (c) => {
    const { before = null, after = null } = await c.req.json<{ before?: string | null; after?: string | null }>();
    return c.json(store.moveRank(c.req.param('id'), before, after));
  });
  app.delete('/api/pages/:id', (c) => {
    store.trashPage(c.req.param('id'));
    return c.body(null, 204);
  });
  app.post('/api/pages/bulk', async (c) => {
    const { ids, ...op } = await c.req.json<{ ids: string[]; action: 'trash' | 'restore' | 'set'; props?: Record<string, PropertyValue> }>();
    return c.json({ count: store.bulk(ids, op as never) });
  });
  app.post('/api/pages/:id/restore', (c) => c.json(store.restorePage(c.req.param('id'))));

  app.get('/api/pages/:id/branches', async (c) => {
    const p = store.page(c.req.param('id'));
    if (p.number === null) return c.json({ name: null, branches: [] });
    const repos = store.getSetting<string[]>('repos') ?? [];
    return c.json({ name: branchName(p.number, p.title), branches: await branches(visibleId(p.number), repos) });
  });

  // ---- schema: types, properties, views ----
  app.put('/api/types/:id', async (c) => c.json(store.saveType({ ...(await c.req.json<Type>()), id: c.req.param('id') })));
  app.post('/api/types', async (c) => c.json(store.saveType({ ...(await c.req.json<Type>()), id: randomUUID() }), 201));
  app.delete('/api/types/:id', (c) => {
    store.deleteType(c.req.param('id'));
    return c.body(null, 204);
  });
  app.put('/api/properties/:id', async (c) => c.json(store.saveProperty({ ...(await c.req.json<Property>()), id: c.req.param('id') })));
  app.post('/api/properties', async (c) => c.json(store.saveProperty({ ...(await c.req.json<Property>()), id: randomUUID() }), 201));
  app.delete('/api/properties/:id', (c) => {
    store.deleteProperty(c.req.param('id'));
    return c.body(null, 204);
  });
  app.put('/api/views/:id', async (c) => c.json(store.saveView({ ...(await c.req.json<View>()), id: c.req.param('id') })));
  app.post('/api/views', async (c) => c.json(store.saveView({ ...(await c.req.json<View>()), id: randomUUID() }), 201));
  app.delete('/api/views/:id', (c) => {
    store.deleteView(c.req.param('id'));
    return c.body(null, 204);
  });

  // ---- people, sprints, settings ----
  app.post('/api/people', async (c) => c.json(store.addPerson((await c.req.json<{ name: string }>()).name), 201));
  app.put('/api/people/:id', async (c) => {
    store.renamePerson(c.req.param('id'), (await c.req.json<{ name: string }>()).name);
    return c.body(null, 204);
  });
  app.delete('/api/people/:id', (c) => {
    store.deletePerson(c.req.param('id'));
    return c.body(null, 204);
  });

  app.post('/api/sprints', async (c) => {
    const b = await c.req.json<Partial<Sprint>>();
    if (!b.startsOn) throw new Invalid('A Sprint needs a start date.');
    return c.json(store.saveSprint({ id: randomUUID(), name: b.name ?? '', startsOn: b.startsOn, endsOn: b.endsOn ?? defaultEnd(b.startsOn) }), 201);
  });
  app.put('/api/sprints/:id', async (c) => c.json(store.saveSprint({ ...(await c.req.json<Sprint>()), id: c.req.param('id') })));
  app.delete('/api/sprints/:id', (c) => {
    store.deleteSprint(c.req.param('id'));
    return c.body(null, 204);
  });
  app.post('/api/sprints/:id/move-unfinished', async (c) => {
    const { to = null } = await c.req.json<{ to?: string | null }>();
    return c.json({ moved: store.moveUnfinished(c.req.param('id'), to) });
  });

  app.put('/api/settings/:key', async (c) => {
    const key = c.req.param('key');
    if (!['repos', 'theme'].includes(key)) throw new Invalid(`Unknown setting ${key}.`);
    store.setSetting(key, await c.req.json());
    return c.body(null, 204);
  });

  // ---- images ----
  app.post('/api/images', async (c) => {
    const mime = c.req.header('content-type') ?? '';
    if (!/^image\/(png|jpeg|gif|webp)$/.test(mime)) throw new Invalid('Only PNG, JPEG, GIF and WebP images.');
    const data = new Uint8Array(await c.req.arrayBuffer());
    if (data.byteLength > 10 * 1024 * 1024) throw new Invalid('Images are limited to 10 MB.');
    return c.json({ url: `/api/images/${store.addImage(mime, data)}` }, 201);
  });
  app.get('/api/images/:id', (c) => {
    const img = store.image(c.req.param('id'));
    return c.body(img.data as Uint8Array<ArrayBuffer>, 200, { 'content-type': img.mime, 'cache-control': 'private, max-age=31536000, immutable' });
  });

  return app;
}
