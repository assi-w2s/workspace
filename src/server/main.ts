// Starts Workspace. Data lives in ~/WorkspaceData/workspace.db unless WORKSPACE_DB points elsewhere
// (tests and trials use a temporary file). When the web app is built (dist/), it is served from here too,
// so one address does everything: http://127.0.0.1:4317
import { serve } from '@hono/node-server';
import { serveStatic } from '@hono/node-server/serve-static';
import { existsSync, mkdirSync, readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Store } from './store.ts';
import { createApp } from './app.ts';

const file = process.env.WORKSPACE_DB ?? join(homedir(), 'WorkspaceData', 'workspace.db');
mkdirSync(dirname(file), { recursive: true });
const store = new Store(file);
const app = createApp(store);
const port = Number(process.env.PORT ?? 4317);

const dist = join(dirname(fileURLToPath(import.meta.url)), '..', '..', 'dist');
if (existsSync(join(dist, 'index.html'))) {
  const root = relative(process.cwd(), dist) || '.';
  const index = readFileSync(join(dist, 'index.html'), 'utf8');
  app.use('/*', serveStatic({ root }));
  // Any other address is a screen of the app (for example /p/<page id>).
  app.get('*', (c) => (c.req.path.startsWith('/api/') ? c.notFound() : c.html(index)));
}

serve({ fetch: app.fetch, hostname: '127.0.0.1', port }, () => {
  console.log(`Workspace on http://127.0.0.1:${port} (data: ${file})`);
});

// Hourly: empty Trash of Pages older than 30 days (also done at every start).
setInterval(() => store.purgeTrash(), 60 * 60 * 1000).unref();

const stop = () => {
  store.close();
  process.exit(0);
};
process.on('SIGINT', stop);
process.on('SIGTERM', stop);
