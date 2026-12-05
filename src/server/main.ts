// Starts the local server: `npm run server`. Data lives in ~/WorkspaceData/workspace.db
// unless WORKSPACE_DB points elsewhere (tests and trials use a temporary file).
import { serve } from '@hono/node-server';
import { mkdirSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, join } from 'node:path';
import { Store } from './store.ts';
import { createApp } from './app.ts';

const file = process.env.WORKSPACE_DB ?? join(homedir(), 'WorkspaceData', 'workspace.db');
mkdirSync(dirname(file), { recursive: true });
const store = new Store(file);
const app = createApp(store);
const port = Number(process.env.PORT ?? 4317);

serve({ fetch: app.fetch, hostname: '127.0.0.1', port }, () => {
  console.log(`Workspace API on http://127.0.0.1:${port} (data: ${file})`);
});

const stop = () => {
  store.close();
  process.exit(0);
};
process.on('SIGINT', stop);
process.on('SIGTERM', stop);
