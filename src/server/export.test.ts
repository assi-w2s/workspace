import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, readdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Store } from './store.ts';
import { exportAndPush } from './export.ts';

const PNG = Uint8Array.from(Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64'));

test('export: one file per Page at a fixed path, images, an index; committed and pushed only when something changed', () => {
  const tmp = mkdtempSync(join(tmpdir(), 'ws-export-'));
  const remote = join(tmp, 'remote.git');
  execFileSync('git', ['init', '-q', '--bare', '-b', 'main', remote]);
  const s = new Store(':memory:');
  const img = s.addImage('image/png', PNG);
  const story = s.createPage({ title: 'Write the export', viewId: 'v-stories' });
  s.updatePage(story.id, { body: [{ type: 'paragraph', content: [{ type: 'text', text: 'See it', styles: {} }] }, { type: 'image', props: { url: `/api/images/${img}`, caption: 'dot' } }] });
  const dir = join(tmp, 'export');

  const first = exportAndPush(s, dir, remote);
  assert.ok(first.commit);
  const md = readFileSync(join(dir, 'pages', `${story.id}.md`), 'utf8');
  assert.match(md, /^---\nid: "WS-1"\ntitle: "Write the export"\ntype: \["Story"\]/);
  assert.match(md, new RegExp(`!\\[dot\\]\\(\\.\\./images/${img}\\.png\\)`));
  assert.ok(existsSync(join(dir, 'images', `${img}.png`)));
  assert.match(readFileSync(join(dir, 'README.md'), 'utf8'), /\[WS-1 Write the export\]\(pages\//);
  const log = () => execFileSync('git', ['-C', remote, 'log', '--format=%an|%s', 'main']).toString().trim().split('\n');
  assert.equal(log().length, 1);
  assert.match(log()[0], /^Workspace export\|Export \d{4}-\d\d-\d\d: \d+ pages$/);

  // Nothing changed: no new commit.
  assert.equal(exportAndPush(s, dir, remote).commit, null);
  assert.equal(log().length, 1);

  // A rename keeps the same file; a Page in Trash leaves the export.
  s.updatePage(story.id, { title: 'Write the nightly export' });
  const other = s.createPage({ title: 'Scratch' });
  exportAndPush(s, dir, remote);
  assert.ok(existsSync(join(dir, 'pages', `${other.id}.md`)));
  s.trashPage(other.id);
  exportAndPush(s, dir, remote);
  assert.equal(existsSync(join(dir, 'pages', `${other.id}.md`)), false);
  assert.match(readFileSync(join(dir, 'pages', `${story.id}.md`), 'utf8'), /# Write the nightly export/);
  assert.equal(log().length, 3);
  const history = execFileSync('git', ['-C', remote, 'log', '--format=%s', 'main', '--', `pages/${story.id}.md`]).toString().trim().split('\n');
  assert.equal(history.length, 2, 'the Page file has its own history');

  // A fresh machine (empty folder) picks up from the remote instead of starting over.
  const again = join(tmp, 'export2');
  exportAndPush(s, again, remote);
  assert.equal(log().length, 3);
  assert.ok(readdirSync(join(again, 'pages')).length > 0);
});

test('a read-only Store changes nothing in the database', () => {
  const tmp = mkdtempSync(join(tmpdir(), 'ws-ro-'));
  const file = join(tmp, 'w.db');
  new Store(file).close();
  const ro = new Store(file, { readOnly: true });
  assert.equal(ro.sections().length, 6);
  assert.throws(() => ro.createPage({ title: 'nope' }));
  ro.close();
});
