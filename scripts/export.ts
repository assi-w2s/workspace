// Export every Page as Markdown into a git repo, commit, and push. Runs nightly (see service.ts); by hand:
//   npm run export -- --remote https://github.com/<you>/<repo>.git   the first time (remembered in the clone)
//   npm run export                                                      after that
// Options: --db <file> (default ~/WorkspaceData/workspace.db)  --dir <folder> (default ~/WorkspaceData/export)
import { execFileSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { Store } from '../src/server/store.ts';
import { exportAndPush } from '../src/server/export.ts';

const args = process.argv.slice(2);
const opt = (name: string, d: string | null) => {
  const i = args.indexOf(`--${name}`);
  return i >= 0 && args[i + 1] ? args[i + 1] : d;
};
const db = opt('db', join(homedir(), 'WorkspaceData', 'workspace.db'))!;
const dir = opt('dir', join(homedir(), 'WorkspaceData', 'export'))!;

let remote = opt('remote', null);
const origin = (() => {
  try { return execFileSync('git', ['-C', dir, 'remote', 'get-url', 'origin'], { stdio: 'pipe' }).toString().trim(); } catch { return null; }
})();
if (remote && origin && remote !== origin) execFileSync('git', ['-C', dir, 'remote', 'set-url', 'origin', remote]);
remote ??= origin;

if (!existsSync(db)) {
  console.error(`No database at ${db}.`);
  process.exit(1);
}
if (!remote) {
  console.error('Where should the export go? The first time, run: npm run export -- --remote https://github.com/<you>/<repo>.git');
  process.exit(1);
}

const store = new Store(db, { readOnly: true });
try {
  const r = exportAndPush(store, dir, remote);
  console.log(`${new Date().toISOString()} exported ${r.pages} pages, ${r.images} images to ${dir}: ${r.commit ? `commit ${r.commit}, pushed` : 'no changes'}`);
} catch (e) {
  console.error(`${new Date().toISOString()} export failed: ${(e as Error).message}`);
  process.exitCode = 1;
} finally {
  store.close();
}
