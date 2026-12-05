// Start Workspace at login as a background service (a macOS LaunchAgent), restarted if it stops.
//   npm run service:install     build the app, then install and start the service
//   npm run service:uninstall   stop and remove it (the data stays)
//   npm run service:status      is it running, and where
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
const logDir = join(homedir(), 'WorkspaceData', 'logs');
const domain = `gui/${userInfo().uid}`;

const xml = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const launchctl = (...a: string[]) => execFileSync('launchctl', a, { stdio: 'pipe' }).toString();
const loaded = () => {
  try {
    return launchctl('print', `${domain}/${label}`);
  } catch {
    return null;
  }
};

function install() {
  if (!args.includes('--no-build')) execFileSync('npm', ['run', 'build'], { cwd: repo, stdio: 'inherit' });
  mkdirSync(dirname(plist), { recursive: true });
  mkdirSync(logDir, { recursive: true });
  const env = { WORKSPACE_DB: db, PORT: port, PATH: `${dirname(process.execPath)}:/usr/local/bin:/usr/bin:/bin` };
  writeFileSync(plist, `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>Label</key><string>${xml(label)}</string>
  <key>ProgramArguments</key>
  <array>
    <string>${xml(process.execPath)}</string>
    <string>${xml(join(repo, 'src', 'server', 'main.ts'))}</string>
  </array>
  <key>WorkingDirectory</key><string>${xml(repo)}</string>
  <key>EnvironmentVariables</key>
  <dict>
${Object.entries(env).map(([k, v]) => `    <key>${k}</key><string>${xml(v)}</string>`).join('\n')}
  </dict>
  <key>RunAtLoad</key><true/>
  <key>KeepAlive</key><true/>
  <key>ThrottleInterval</key><integer>10</integer>
  <key>StandardOutPath</key><string>${xml(join(logDir, `${label}.log`))}</string>
  <key>StandardErrorPath</key><string>${xml(join(logDir, `${label}.log`))}</string>
</dict>
</plist>
`);
  if (loaded()) launchctl('bootout', `${domain}/${label}`);
  launchctl('bootstrap', domain, plist);
  console.log(`Installed ${label}. Workspace starts at login: http://127.0.0.1:${port}`);
  console.log(`Data: ${db}\nLog:  ${join(logDir, `${label}.log`)}`);
}

function uninstall() {
  if (loaded()) launchctl('bootout', `${domain}/${label}`);
  if (existsSync(plist)) rmSync(plist);
  console.log(`Removed ${label}. Your data is untouched.`);
}

function status() {
  const out = loaded();
  if (!out) return console.log(`${label} is not installed.`);
  const state = out.match(/state = (\S+)/)?.[1] ?? 'unknown';
  const pid = out.match(/pid = (\d+)/)?.[1];
  console.log(`${label}: ${state}${pid ? ` (pid ${pid})` : ''}, http://127.0.0.1:${port}`);
}

if (cmd === 'install') install();
else if (cmd === 'uninstall') uninstall();
else if (cmd === 'status') status();
else {
  console.error('Usage: node scripts/service.ts install|uninstall|status [--label id] [--port n] [--db file] [--no-build]');
  process.exit(1);
}
