// Start Workspace at login as a background service (a macOS LaunchAgent), restarted if it stops.
//   npm run service:install     build the app, then install and start the service
//   npm run service:uninstall   stop and remove it (the data stays)
//   npm run service:status      is it running, and where
// Install also schedules the nightly Markdown export (scripts/export.ts) at 02:30; a Mac asleep at that
// time runs it on waking.
// Options (for trials): --label <id>  --port <n>  --db <file>
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { homedir, userInfo } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const args = process.argv.slice(2);
const cmd = args[0];
const opt = (name: string, d: string) => {
  const i = args.indexOf(`--${name}`);
  return i >= 0 && args[i + 1] ? args[i + 1] : d;
};
const label = opt('label', 'com.workspace.app');
const port = opt('port', '4317');
const db = opt('db', join(homedir(), 'WorkspaceData', 'workspace.db'));
const repo = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const plist = join(homedir(), 'Library', 'LaunchAgents', `${label}.plist`);
const exportLabel = `${label}.export`;
const exportPlist = join(homedir(), 'Library', 'LaunchAgents', `${exportLabel}.plist`);
const logDir = join(homedir(), 'WorkspaceData', 'logs');
const domain = `gui/${userInfo().uid}`;

const xml = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const launchctl = (...a: string[]) => execFileSync('launchctl', a, { stdio: 'pipe' }).toString();
const loaded = (l = label) => {
  try {
    return launchctl('print', `${domain}/${l}`);
  } catch {
    return null;
  }
};

/** A LaunchAgent that runs one of our scripts with node. */
function agent(l: string, script: string[], env: Record<string, string>, extra: string): string {
  return `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>Label</key><string>${xml(l)}</string>
  <key>ProgramArguments</key>
  <array>
    <string>${xml(process.execPath)}</string>
${script.map((a) => `    <string>${xml(a)}</string>`).join('\n')}
  </array>
  <key>WorkingDirectory</key><string>${xml(repo)}</string>
  <key>EnvironmentVariables</key>
  <dict>
${Object.entries(env).map(([k, v]) => `    <key>${k}</key><string>${xml(v)}</string>`).join('\n')}
  </dict>${extra}
  <key>StandardOutPath</key><string>${xml(join(logDir, `${l}.log`))}</string>
  <key>StandardErrorPath</key><string>${xml(join(logDir, `${l}.log`))}</string>
</dict>
</plist>
`;
}

const sleep = (ms: number) => Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);

/** Stops a service and waits until launchd has let it go. */
function stop(l: string): void {
  if (!loaded(l)) return;
  try { launchctl('bootout', `${domain}/${l}`); } catch { /* already going */ }
  for (let i = 0; i < 40 && loaded(l); i++) sleep(250);
}

function install() {
  if (!args.includes('--no-build')) execFileSync('npm', ['run', 'build'], { cwd: repo, stdio: 'inherit' });
  mkdirSync(dirname(plist), { recursive: true });
  mkdirSync(logDir, { recursive: true });
  // node, then Homebrew (git and gh for the export), then the system.
  const env = { WORKSPACE_DB: db, PORT: port, PATH: `${dirname(process.execPath)}:/opt/homebrew/bin:/usr/local/bin:/usr/bin:/bin` };
  writeFileSync(plist, agent(label, [join(repo, 'src', 'server', 'main.ts')], env, `
  <key>RunAtLoad</key><true/>
  <key>KeepAlive</key><true/>
  <key>ThrottleInterval</key><integer>10</integer>`));
  writeFileSync(exportPlist, agent(exportLabel, [join(repo, 'scripts', 'export.ts'), '--db', db], env, `
  <key>StartCalendarInterval</key>
  <dict><key>Hour</key><integer>2</integer><key>Minute</key><integer>30</integer></dict>`));
  for (const [l, file] of [[label, plist], [exportLabel, exportPlist]]) {
    stop(l);
    // launchd can refuse a bootstrap for a moment after a bootout ("Input/output error"): try again briefly.
    for (let i = 0; ; i++) {
      try { launchctl('bootstrap', domain, file); break; } catch (e) { if (i >= 20) throw e; sleep(250); }
    }
  }
  console.log(`Installed ${label}. Workspace starts at login: http://127.0.0.1:${port}`);
  console.log(`Data: ${db}\nLog:  ${join(logDir, `${label}.log`)}`);
  console.log(`Nightly export at 02:30 (${exportLabel}); log: ${join(logDir, `${exportLabel}.log`)}`);
}

function uninstall() {
  for (const [l, file] of [[label, plist], [exportLabel, exportPlist]]) {
    stop(l);
    if (existsSync(file)) rmSync(file);
  }
  console.log(`Removed ${label}. Your data is untouched.`);
}

function status() {
  const out = loaded();
  if (!out) return console.log(`${label} is not installed.`);
  const state = out.match(/state = (\S+)/)?.[1] ?? 'unknown';
  const pid = out.match(/pid = (\d+)/)?.[1];
  console.log(`${label}: ${state}${pid ? ` (pid ${pid})` : ''}, http://127.0.0.1:${port}`);
  const ex = loaded(exportLabel);
  const last = ex?.match(/last exit code = (.+)/)?.[1];
  console.log(`${exportLabel}: ${ex ? `nightly at 02:30${last ? `, last exit: ${last}` : ''}` : 'not installed'}`);
}

if (cmd === 'install') install();
else if (cmd === 'uninstall') uninstall();
else if (cmd === 'status') status();
else {
  console.error('Usage: node scripts/service.ts install|uninstall|status [--label id] [--port n] [--db file] [--no-build]');
  process.exit(1);
}
