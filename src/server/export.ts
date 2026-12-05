// The nightly export: every Page as Markdown, pasted images as files, and an index, in a git repo that is
// committed and pushed. Each Page keeps one path (pages/<id>.md) for life, so git keeps its full history.
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { visibleId } from '../core/git.ts';
import { pageToMarkdown, type PageCtx } from '../core/markdown.ts';
import type { Page } from '../core/model.ts';
import { NotFound, type Store } from './store.ts';

const EXT: Record<string, string> = { 'image/png': 'png', 'image/jpeg': 'jpg', 'image/gif': 'gif', 'image/webp': 'webp' };
const IMAGE_URL = /\/api\/images\/([\w-]+)/g;

/** Writes the export into `dir`; files of Pages no longer there are removed. Returns what it wrote. */
export function writeExport(store: Store, dir: string): { pages: number; images: number } {
  const pages = store.allPages().map((p) => store.page(p.id));
  const byId = new Map(pages.map((p) => [p.id, p]));
  const types = store.types();
  const people = store.people();
  const sprints = store.sprints();
  const views = store.views();
  const label = (id: string) => {
    const p = byId.get(id);
    if (!p) return '(deleted page)';
    return `${p.number !== null ? visibleId(p.number) + ' ' : ''}${p.title || 'Untitled'}`;
  };
  const ext: Record<string, string> = {};
  const ctx: PageCtx = {
    pageLabel: label,
    pagePath: (id) => `${id}.md`,
    imagePath: (url) => {
      const id = url.match(/\/api\/images\/([\w-]+)/)?.[1];
      return id ? `../images/${id}.${ext[id] ?? 'png'}` : url;
    },
    viewName: (id) => views.find((v) => v.id === id)?.name ?? null,
    properties: store.properties(),
    typeName: (id) => types.find((t) => t.id === id)?.name ?? id,
    personName: (id) => people.find((p) => p.id === id)?.name ?? id,
    sprintName: (id) => sprints.find((s) => s.id === id)?.name ?? id,
  };

  // Images first, so links know their file type.
  mkdirSync(join(dir, 'images'), { recursive: true });
  const imageIds = new Set<string>();
  for (const p of pages) for (const m of JSON.stringify(p.body ?? '').matchAll(IMAGE_URL)) imageIds.add(m[1]);
  for (const id of imageIds) {
    try {
      const img = store.image(id);
      ext[id] = EXT[img.mime] ?? 'bin';
      writeIfChanged(join(dir, 'images', `${id}.${ext[id]}`), img.data);
    } catch (e) {
      if (!(e instanceof NotFound)) throw e;
    }
  }
  removeExcept(join(dir, 'images'), new Set([...imageIds].filter((id) => ext[id]).map((id) => `${id}.${ext[id]}`)));

  mkdirSync(join(dir, 'pages'), { recursive: true });
  for (const p of pages) writeIfChanged(join(dir, 'pages', `${p.id}.md`), pageToMarkdown(p, ctx));
  removeExcept(join(dir, 'pages'), new Set(pages.map((p) => `${p.id}.md`)));

  writeIfChanged(join(dir, 'README.md'), index(store, pages, label));
  return { pages: pages.length, images: Object.keys(ext).length };
}

/** README: the Sections in sidebar order, then every Page by Type, each linked to its file. */
function index(store: Store, pages: Page[], label: (id: string) => string): string {
  const link = (p: Page) => `- [${label(p.id)}](pages/${encodeURIComponent(p.id)}.md)`;
  const lines = ['# Workspace export', '', 'One Markdown file per Page. Pages keep their file for life, so the history of a Page is the git history of its file.', '', '## Sections', ''];
  lines.push(...store.sections().map(link), '');
  const rest = pages.filter((p) => p.sidebar === null).sort((a, b) => (a.title || '').localeCompare(b.title || ''));
  for (const t of store.types()) {
    const of = rest.filter((p) => p.types.includes(t.id));
    if (of.length) lines.push(`## ${t.name}`, '', ...of.map(link), '');
  }
  const none = rest.filter((p) => !p.types.length);
  if (none.length) lines.push('## No type', '', ...none.map(link), '');
  return lines.join('\n');
}

function writeIfChanged(path: string, data: string | Uint8Array): void {
  const next = typeof data === 'string' ? Buffer.from(data) : Buffer.from(data);
  if (existsSync(path) && readFileSync(path).equals(next)) return;
  writeFileSync(path, next);
}

function removeExcept(dir: string, keep: Set<string>): void {
  for (const f of readdirSync(dir)) if (!keep.has(f)) rmSync(join(dir, f));
}

/**
 * Brings `dir` up to date as a clone of `remote` (cloning or creating it the first time), writes the export,
 * commits if anything changed, and pushes. Returns the commit made, or null when nothing changed.
 */
export function exportAndPush(store: Store, dir: string, remote: string | null, now = new Date()): { commit: string | null; pages: number; images: number } {
  // GitHub sign-in comes from the gh tool, the one already signed in on this Mac.
  const cred = ['-c', 'credential.helper=', '-c', 'credential.helper=!gh auth git-credential'];
  const git = (...a: string[]) => execFileSync('git', ['-C', dir, ...cred, ...a], { stdio: 'pipe', env: { ...process.env, GIT_TERMINAL_PROMPT: '0' } }).toString().trim();
  if (!existsSync(join(dir, '.git'))) {
    mkdirSync(dir, { recursive: true });
    git('init', '-q', '-b', 'main');
    if (remote) git('remote', 'add', 'origin', remote);
  }
  // The export has its own author, so it is never mistaken for the owner's own commits.
  const who = ['-c', 'user.name=Workspace export', '-c', 'user.email=workspace-export@localhost'];
  const hasRemoteMain = remote && (() => { try { git('ls-remote', '--exit-code', '--heads', 'origin', 'main'); return true; } catch { return false; } })();
  if (hasRemoteMain) {
    git('fetch', '-q', 'origin', 'main');
    try { git('rev-parse', '--verify', '-q', 'HEAD'); git('merge', '-q', '--ff-only', 'origin/main'); } catch { git('reset', '-q', '--hard', 'origin/main'); }
  }
  const counts = writeExport(store, dir);
  git('add', '-A');
  let commit: string | null = null;
  if (git('status', '--porcelain')) {
    execFileSync('git', ['-C', dir, ...who, 'commit', '-q', '-m', `Export ${now.toISOString().slice(0, 10)}: ${counts.pages} pages`], { stdio: 'pipe' });
    commit = git('rev-parse', '--short', 'HEAD');
  }
  if (remote) {
    let ahead = true;
    try { ahead = hasRemoteMain ? git('rev-list', '--count', 'origin/main..HEAD') !== '0' : !!git('rev-parse', '--verify', '-q', 'HEAD'); } catch { ahead = false; }
    if (ahead) git('push', '-q', '-u', 'origin', 'main');
  }
  return { commit, ...counts };
}
