import { expect, test, type Page } from '@playwright/test';
import { execFileSync } from 'node:child_process';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const nav = (page: Page, name: string) => page.getByRole('navigation', { name: 'Sections' }).getByRole('button', { name, exact: true });
const view = (page: Page, name: string) => page.getByRole('region', { name, exact: true });

async function addRow(page: Page, viewName: string, title: string) {
  await view(page, viewName).getByRole('button', { name: 'New', exact: true }).click();
  await view(page, viewName).getByRole('textbox', { name: /New page/ }).fill(title);
  await view(page, viewName).getByRole('textbox', { name: /New page/ }).press('Enter');
  await expect(view(page, viewName).getByRole('button', { name: title, exact: true })).toBeVisible();
}
const slash = async (page: Page, item: string) => {
  await page.keyboard.type('/' + item.toLowerCase().slice(0, 4));
  await page.getByRole('option', { name: new RegExp(`^${item}`, 'i') }).first().click();
};

test('a Section is a Page: text around its Views, a new Table view block, renamed, all kept', async ({ page }) => {
  await page.goto('/');
  await nav(page, 'Meetings').click();
  await expect(page.getByRole('textbox', { name: 'Section title' })).toHaveValue('Meetings');
  // Write a line under the table.
  const editor = page.locator('.bn-editor');
  await editor.locator('.bn-block-outer').last().click({ position: { x: 5, y: 5 } });
  await page.keyboard.press('End');
  await page.keyboard.press('Enter');
  await page.keyboard.type('Weekly notes live here.');
  // Add a second View block, filtered on its own.
  await page.keyboard.press('Enter');
  await slash(page, 'Table view');
  const nv = view(page, 'New view');
  await expect(nv).toBeVisible();
  await nv.getByRole('button', { name: 'View settings for New view' }).click();
  await page.getByRole('textbox', { name: 'View name' }).fill('Everything recent');
  await page.getByRole('textbox', { name: 'View name' }).blur();
  await expect(view(page, 'Everything recent')).toBeVisible();
  await page.waitForTimeout(900);

  await page.getByRole('textbox', { name: 'Section title' }).fill('Meetings & calls');
  await page.getByRole('textbox', { name: 'Section title' }).press('Enter');
  await expect(nav(page, 'Meetings & calls')).toBeVisible();

  await page.reload();
  await nav(page, 'Meetings & calls').click();
  await expect(page.getByText('Weekly notes live here.')).toBeVisible();
  await expect(view(page, 'Everything recent')).toBeVisible();
  await expect(view(page, 'Meetings')).toBeVisible();
});

test('Sections can be added from the sidebar and moved to Trash', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'New section' }).click();
  await expect(page.getByRole('textbox', { name: 'Section title' })).toHaveValue('New section');
  await page.getByRole('textbox', { name: 'Section title' }).fill('Reading list');
  await page.getByRole('textbox', { name: 'Section title' }).press('Enter');
  await expect(nav(page, 'Reading list')).toBeVisible();
  await page.getByRole('button', { name: 'Move Section to Trash' }).click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'Move to Trash' }).click();
  await expect(nav(page, 'Reading list')).toHaveCount(0);
});

test('Sub-page: inserted with /Page, a Page with no Type, shown as a link that opens it', async ({ page }) => {
  await page.goto('/');
  await nav(page, 'Documentation').click();
  await addRow(page, 'Documents', 'Parent doc');
  await view(page, 'Documents').getByRole('button', { name: 'Parent doc', exact: true }).click();
  await page.locator('.bn-editor').click();
  await slash(page, 'Page');
  const link = page.locator('.subpage').getByRole('button', { name: 'Untitled' });
  await expect(link).toBeVisible();
  await page.waitForTimeout(900);
  await link.click();
  await expect(page.getByRole('textbox', { name: 'Title' })).toHaveValue('Untitled');
  await expect(page.getByRole('button', { name: 'Type', exact: true })).toHaveText('No type');
  await page.getByRole('textbox', { name: 'Title' }).fill('Child notes');
  await page.getByRole('textbox', { name: 'Title' }).press('Enter');
  await expect(page.getByRole('region', { name: 'Linked from' }).getByText('Parent doc')).toBeVisible();
  await page.keyboard.press('Meta+o');
  await page.getByRole('textbox', { name: 'Search' }).fill('Parent doc');
  await page.getByRole('textbox', { name: 'Search' }).press('Enter');
  await expect(page.locator('.subpage').getByRole('button', { name: 'Child notes' })).toBeVisible();
});

test('the body edits like Notion: Markdown shortcuts (> toggle, " quote), checklists, tables, pasted images', async ({ page }) => {
  await page.goto('/');
  await nav(page, 'Documentation').click();
  await addRow(page, 'Documents', 'Formatting');
  await view(page, 'Documents').getByRole('button', { name: 'Formatting', exact: true }).click();
  const ed = page.locator('.bn-editor');
  await ed.click();
  for (const line of ['# Big heading', '- a bullet', '[] a task', '" a quote']) {
    await page.keyboard.type(line);
    await page.keyboard.press('Enter');
    if (line !== '# Big heading') await page.keyboard.press('Enter'); // leave the list or quote
  }
  await page.keyboard.type('> hidden detail');
  await page.keyboard.press('Enter');
  await page.keyboard.press('Enter');
  await slash(page, 'Table');
  await expect(ed.locator('[data-content-type="table"] table')).toBeVisible();
  // A code block on a new line under the heading.
  await ed.locator('h1').click();
  await page.keyboard.press('End');
  await page.keyboard.press('Enter');
  await page.keyboard.type('``` const x = 1');
  await expect(ed.locator('h1', { hasText: 'Big heading' })).toBeVisible();
  await expect(ed.locator('[data-content-type="bulletListItem"]', { hasText: 'a bullet' })).toBeVisible();
  await expect(ed.locator('[data-content-type="checkListItem"]', { hasText: 'a task' })).toBeVisible();
  await expect(ed.locator('[data-content-type="quote"]', { hasText: 'a quote' })).toBeVisible();
  await expect(ed.locator('[data-content-type="toggleListItem"]', { hasText: 'hidden detail' })).toBeVisible();
  await expect(ed.locator('[data-content-type="codeBlock"]', { hasText: 'const x = 1' })).toBeVisible();

  // Paste a PNG: it is stored in the database and shown.
  const png = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';
  await ed.locator('h1').click();
  await page.evaluate(async (b64) => {
    const bytes = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
    const dt = new DataTransfer();
    dt.items.add(new File([bytes], 'dot.png', { type: 'image/png' }));
    document.querySelector('.bn-editor')!.dispatchEvent(new ClipboardEvent('paste', { clipboardData: dt, bubbles: true, cancelable: true }));
  }, png);
  const img = ed.locator('img[src^="/api/images/"]');
  await expect(img).toBeVisible();
  await page.waitForTimeout(900);
  await page.reload();
  await expect(page.locator('.bn-editor img[src^="/api/images/"]')).toBeVisible();
  expect(await page.locator('.bn-editor img').evaluate((i: HTMLImageElement) => i.naturalWidth)).toBe(1);
  await expect(page.locator('.bn-editor h1', { hasText: 'Big heading' })).toBeVisible();
});

test('a Story shows local branches containing its id, linked to GitHub from the remote address', async ({ page }) => {
  // A throwaway repo with a GitHub-style remote, no network involved.
  const repo = join(mkdtempSync(join(tmpdir(), 'ws-repo-')), 'demo-app');
  const git = (...a: string[]) => execFileSync('git', ['-C', repo, ...a]);
  execFileSync('git', ['init', '-q', '-b', 'main', repo]);
  git('-c', 'user.email=t@t', '-c', 'user.name=t', 'commit', '-q', '--allow-empty', '-m', 'init');
  git('remote', 'add', 'origin', 'git@github.com:someone/demo-app.git');

  await page.goto('/');
  await nav(page, 'Settings').click();
  const repos = page.getByRole('textbox', { name: /Repos to scan/ });
  await repos.fill(repo);
  await page.getByRole('button', { name: 'Save repos' }).click();
  await expect(page.getByText('Saved.')).toBeVisible();

  await nav(page, 'Backlog').click();
  await addRow(page, 'Stories', 'Branch check');
  const id = (await view(page, 'Stories').getByRole('row').filter({ hasText: 'Branch check' }).getByText(/^WS-\d+$/).textContent())!;
  git('branch', `${id.toUpperCase()}-branch-check`);
  git('branch', `feature/${id.toLowerCase()}-more`);
  git('branch', `${id.toLowerCase()}0-not-this-one`);

  await view(page, 'Stories').getByRole('button', { name: 'Branch check', exact: true }).click();
  const chips = page.locator('a.chip');
  await expect(chips).toHaveCount(2);
  await expect(chips.first()).toHaveAttribute('href', new RegExp(`^https://github.com/someone/demo-app/tree/`));
  await expect(page.getByText(/not-this-one/)).toHaveCount(0);
});

test('"/" in the middle of text (a date) stays text; with nothing matching, Enter still starts a new line', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('navigation', { name: 'Sections' }).getByRole('button', { name: 'Daily Work', exact: true }).click();
  const ed = page.locator('.bn-editor');
  await ed.click();
  await page.keyboard.press('Meta+ArrowDown');
  await page.keyboard.press('Enter');
  await page.keyboard.type('### 30/07/2025');
  await expect(page.locator('#bn-suggestion-menu')).toHaveCount(0);
  await page.keyboard.press('Enter');
  await page.keyboard.type('next line');
  await expect(ed.locator('h3')).toHaveText('30/07/2025');
  await page.keyboard.press('Enter');
  await page.keyboard.type('/zq');
  await expect(page.locator('#bn-suggestion-menu')).toContainText('No items');
  await page.keyboard.press('Enter');
  await page.keyboard.type('after');
  await expect(ed.locator('[data-content-type="paragraph"]').last()).toHaveText('after');
  await expect(ed.locator('[data-content-type="paragraph"]').nth(-2)).toHaveText('/zq');
});
