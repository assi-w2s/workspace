import { test } from 'node:test';
import assert from 'node:assert/strict';
import { linkedPageIds, plainText } from './links.ts';

const body = [
  {
    type: 'paragraph',
    content: [
      { type: 'text', text: 'Decided in ' },
      { type: 'pageMention', props: { pageId: 'meeting-1' } },
      { type: 'text', text: ' with Dana.' },
    ],
    children: [{ type: 'paragraph', content: [{ type: 'pageMention', props: { pageId: 'story-12' } }] }],
  },
  { type: 'subpage', props: { pageId: 'notes-1' } },
  { type: 'table', content: { type: 'tableContent', rows: [{ cells: [[{ type: 'pageMention', props: { pageId: 'meeting-1' } }]] }] } },
];

test('finds mentions and sub-pages, nested and in tables, once each', () => {
  assert.deepEqual(linkedPageIds(body).sort(), ['meeting-1', 'notes-1', 'story-12']);
  assert.deepEqual(linkedPageIds(null), []);
});

test('plain text for snippets', () => {
  assert.equal(plainText(body), 'Decided in with Dana.');
});
