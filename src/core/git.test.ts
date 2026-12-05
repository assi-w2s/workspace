import { test } from 'node:test';
import assert from 'node:assert/strict';
import { branchName, githubBranchUrl, matchBranches, visibleId } from './git.ts';

test('visible ids', () => {
  assert.equal(visibleId(12), 'WS-12');
});

test('branches containing the id, case-insensitive, not WS-120', () => {
  const branches = ['ws-12-picture-reuse', 'feature/WS-12', 'ws-120-other', 'main', 'fix-ws-12', 'aws-12x'];
  assert.deepEqual(matchBranches('WS-12', branches), ['ws-12-picture-reuse', 'feature/WS-12', 'fix-ws-12']);
});

test('copy branch name', () => {
  assert.equal(branchName(12, 'Picture reuse across recipes'), 'ws-12-picture-reuse-across-recipes');
  assert.equal(branchName(3, 'Café: "crème" brûlée!'), 'ws-3-cafe-creme-brulee');
  assert.equal(branchName(4, '!!!'), 'ws-4');
  assert.ok(branchName(5, 'x'.repeat(200)).length <= 'ws-5-'.length + 48);
});

test('github links from remote addresses', () => {
  assert.equal(
    githubBranchUrl('https://github.com/assi-w2s/workspace.git', 'ws-12-x'),
    'https://github.com/assi-w2s/workspace/tree/ws-12-x',
  );
  assert.equal(
    githubBranchUrl('git@github.com:assi-w2s/dinner-table.git', 'feature/WS-12'),
    'https://github.com/assi-w2s/dinner-table/tree/feature/WS-12',
  );
  assert.equal(githubBranchUrl('https://gitlab.com/a/b.git', 'x'), null);
});
