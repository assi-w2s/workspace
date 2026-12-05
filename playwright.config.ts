// End-to-end checks from docs/GOALS.md. Each run gets a fresh temporary database; the owner's data is never used.
import { defineConfig } from '@playwright/test';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const db = process.env.E2E_DB ?? join(mkdtempSync(join(tmpdir(), 'ws-e2e-')), 'workspace.db');
const env = { WORKSPACE_DB: db, PORT: '4318', WEB_PORT: '5318' };

export default defineConfig({
  testDir: 'e2e',
  workers: 1,
  fullyParallel: false,
  use: { baseURL: 'http://127.0.0.1:5318', viewport: { width: 1360, height: 900 }, colorScheme: 'dark' },
  webServer: [
    { command: 'node src/server/main.ts', url: 'http://127.0.0.1:4318/api/bootstrap', env, reuseExistingServer: false },
    { command: 'npx vite', url: 'http://127.0.0.1:5318', env, reuseExistingServer: false },
  ],
});
