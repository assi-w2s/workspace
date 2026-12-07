import { test } from 'node:test';
import assert from 'node:assert/strict';
import { blocksToMarkdown, pageToMarkdown } from './markdown.ts';
import type { Page, Property } from './model.ts';

const t = (text: string, styles: Record<string, boolean> = {}) => ({ type: 'text', text, styles });
const ctx = {
  pageLabel: (id: string) => (id === 'p2' ? 'WS-2 Recipes' : 'Untitled'),
  pagePath: (id: string) => `${id}.md`,
  imagePath: (url: string) => url.replace('/api/images/', '../images/') + '.png',
  viewName: (id: string) => (id === 'v1' ? 'Stories' : null),
};

test('blocks become Markdown: headings, styles, links, lists, tasks, quotes, code, tables, images, mentions', () => {
  const md = blocksToMarkdown([
    { type: 'heading', props: { level: 2 }, content: [t('Plan')], children: [] },
    { type: 'paragraph', content: [t('Bold', { bold: true }), t(' and '), t('code', { code: true }), t(' '), { type: 'link', href: 'https://x.io', content: [t('site')] }, t(' see '), { type: 'pageMention', props: { pageId: 'p2' } }], children: [] },
    { type: 'bulletListItem', content: [t('one')], children: [{ type: 'bulletListItem', content: [t('nested')], children: [] }] },
    { type: 'numberedListItem', content: [t('first')], children: [] },
    { type: 'checkListItem', props: { checked: true }, content: [t('done thing')], children: [] },
    { type: 'checkListItem', props: { checked: false }, content: [t('open thing')], children: [] },
    { type: 'quote', content: [t('wise')], children: [] },
    { type: 'codeBlock', props: { language: 'ts' }, content: [t('const x = 1')], children: [] },
    { type: 'table', content: { type: 'tableContent', rows: [{ cells: [[t('a')], [t('b')]] }, { cells: [[t('1')], [t('2|3')]] }] }, children: [] },
    { type: 'image', props: { url: '/api/images/abc', caption: 'dot' }, children: [] },
    { type: 'subpage', props: { pageId: 'p2' }, children: [] },
    { type: 'view', props: { viewId: 'v1' }, children: [] },
  ], ctx);
  assert.equal(md, [
    '## Plan',
    '',
    '**Bold** and `code` [site](https://x.io) see [WS-2 Recipes](p2.md)',
    '',
    '- one',
    '  - nested',
    '1. first',
    '- [x] done thing',
    '- [ ] open thing',
    '',
    '> wise',
    '',
    '```ts',
    'const x = 1',
    '```',
    '',
    '| a | b |',
    '| --- | --- |',
    '| 1 | 2\\|3 |',
    '',
    '![dot](../images/abc.png)',
    '',
    'Sub-page: [WS-2 Recipes](p2.md)',
    '',
    '_Table: Stories_',
  ].join('\n'));
});

test('a Page: properties at the top as front matter, then the title and body', () => {
  const props: Property[] = [
    { id: 'status', name: 'Status', kind: 'status', options: [{ id: 'ip', name: 'In progress', group: 'in_progress' }] },
    { id: 'assigned', name: 'Assigned to', kind: 'person' },
    { id: 'epic', name: 'Epic', kind: 'relation' },
    { id: 'points', name: 'Points', kind: 'number' },
    { id: 'tags', name: 'Tags', kind: 'select', multiple: true, options: [] },
  ];
  const page: Page = {
    id: 'p1', number: 7, title: 'Write "the" export', types: ['story'], parentId: null, rank: 'a', sidebar: null, deletedAt: null,
    props: { status: 'ip', assigned: ['u1'], epic: ['p2'], points: 3, tags: [] },
    body: [{ type: 'paragraph', content: [t('Hello')], children: [] }],
    createdAt: '2026-12-05T10:00:00.000Z', updatedAt: '2026-12-05T11:00:00.000Z',
  };
  const md = pageToMarkdown(page, {
    ...ctx, properties: props, typeName: () => 'Story', personName: () => 'Dana', sprintName: () => 'S1',
  });
  assert.equal(md, [
    '---',
    'id: "WS-7"',
    'title: "Write \\"the\\" export"',
    'type: ["Story"]',
    'Status: "In progress"',
    'Assigned to: ["Dana"]',
    'Epic: ["WS-2 Recipes"]',
    'Points: 3',
    'created: "2026-12-05T10:00:00.000Z"',
    'last_edited: "2026-12-05T11:00:00.000Z"',
    '---',
    '',
    '# Write "the" export',
    '',
    'Hello',
    '',
  ].join('\n'));
});

test('Markdown becomes editor blocks, and back to the same Markdown', async () => {
  const { markdownToBlocks } = await import('./markdown.ts');
  const md = [
    '## Plan',
    '',
    'We **ship** _Friday_, see `notes` and [site](https://x.io) and [[WS-2]].',
    '',
    '- one',
    '  - nested',
    '1. first',
    '- [x] done thing',
    '- [ ] open thing',
    '',
    '> wise',
    '',
    '```ts',
    'const x = 1',
    '```',
  ].join('\n');
  const blocks = markdownToBlocks(md, (ref) => (ref === 'WS-2' ? 'p2' : null));
  assert.equal(blocks[0].type, 'heading');
  assert.deepEqual(blocks[2].children?.[0].type, 'bulletListItem');
  const back = blocksToMarkdown(blocks, ctx);
  assert.equal(back, md.replace('[[WS-2]]', '[WS-2 Recipes](p2.md)'));
});

test('an unknown [[link]] stays as text', async () => {
  const { markdownToBlocks } = await import('./markdown.ts');
  const b = markdownToBlocks('See [[Nowhere]]', () => null);
  assert.equal(blocksToMarkdown(b, ctx), 'See [[Nowhere]]');
});
