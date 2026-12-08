import { expect, test, type Page } from '@playwright/test';

const sidebar = (page: Page) => page.getByRole('navigation', { name: 'Sections' });
const nav = (page: Page, name: string) => sidebar(page).getByRole('button', { name, exact: true });
const order = async (page: Page) => (await sidebar(page).locator('[data-section]').allTextContents());

test('the built-in Sections cannot be moved to Trash', async ({ page }) => {
  await page.goto('/');
  for (const name of ['Documentation', 'Meetings', 'Manuals', 'Action items', 'Backlog']) {
    await nav(page, name).click();
    await expect(page.getByRole('textbox', { name: 'Section title' })).toHaveValue(name);
    await expect(page.getByRole('button', { name: 'Move Section to Trash' })).toHaveCount(0);
  }
});

test('Sections move up and down the sidebar, by drag or ⌥↑ ⌥↓, and stay there', async ({ page }) => {
  await page.goto('/');
  const before = await order(page);
  expect(before.slice(0, 3)).toEqual(['Documentation', 'Meetings', 'Manuals']);

  // Keyboard: Manuals up one.
  await nav(page, 'Manuals').focus();
  await page.keyboard.press('Alt+ArrowUp');
  await expect.poll(() => order(page)).toEqual(['Documentation', 'Manuals', 'Meetings', ...before.slice(3)]);
  await expect(nav(page, 'Manuals')).toBeFocused();

  // Mouse: drag Documentation below Meetings.
  const from = (await nav(page, 'Documentation').boundingBox())!;
  const to = (await nav(page, 'Meetings').boundingBox())!;
  await page.mouse.move(from.x + 40, from.y + from.height / 2);
  await page.mouse.down();
  await page.mouse.move(from.x + 40, to.y + to.height - 2, { steps: 12 });
  await page.mouse.up();
  await expect.poll(() => order(page)).toEqual(['Manuals', 'Meetings', 'Documentation', ...before.slice(3)]);

  // "New section" stays below every Section.
  await expect(sidebar(page).getByRole('button').nth(before.length + 2)).toHaveText('New section'); // after Home, Daily Work and every Section

  await page.reload();
  await expect.poll(() => order(page)).toEqual(['Manuals', 'Meetings', 'Documentation', ...before.slice(3)]);
  // Put it back for the other checks.
  await nav(page, 'Documentation').focus();
  await page.keyboard.press('Alt+ArrowUp');
  await page.keyboard.press('Alt+ArrowUp');
  await nav(page, 'Meetings').focus();
  await page.keyboard.press('Alt+ArrowUp');
  await expect.poll(() => order(page)).toEqual(before);
});

test('Back and Forward move through where you have been, in the same tab', async ({ page }) => {
  await page.goto('/');
  const back = page.getByRole('button', { name: 'Back', exact: true });
  const fwd = page.getByRole('button', { name: 'Forward', exact: true });
  await nav(page, 'Backlog').click();
  await nav(page, 'Meetings').click();
  await nav(page, 'Sprints').click();
  const tabs = await page.getByRole('tab').count();

  await back.click();
  await expect(page.getByRole('tab', { selected: true })).toHaveText('Meetings');
  await back.click();
  await expect(page.getByRole('tab', { selected: true })).toHaveText('Backlog');
  await expect(fwd).toBeEnabled();
  await fwd.click();
  await expect(page.getByRole('tab', { selected: true })).toHaveText('Meetings');
  expect(await page.getByRole('tab').count()).toBe(tabs);
  await expect(page).toHaveURL(/\/p\/sec-meetings$/);
});

test('Home: first in the sidebar, a card per Section with what is open, each opening its Section', async ({ page }) => {
  await page.goto('/');
  await expect(sidebar(page).getByRole('button').first()).toHaveText('Home');
  await nav(page, 'Home').click();
  await expect(page.getByRole('tab', { selected: true })).toHaveText('Home');
  const cards = page.getByRole('region', { name: 'Sections' });
  for (const name of ['Documentation', 'Meetings', 'Manuals', 'Action items', 'Backlog', 'Sprints']) {
    await expect(cards.getByRole('button', { name: new RegExp(`^\\d*\\s*${name}`) })).toBeVisible();
  }
  // A new action item shows in its card's count.
  const actions = cards.getByRole('button', { name: /Action items/ });
  const before = Number((await actions.locator('.card-n').textContent()) || 0);
  await actions.click();
  await expect(page.getByRole('textbox', { name: 'Section title' })).toHaveValue('Action items');
  await page.getByRole('region', { name: 'Important & urgent', exact: true }).getByRole('button', { name: 'New', exact: true }).click();
  await page.keyboard.type('Call the bank');
  await page.keyboard.press('Enter');
  await expect(page.getByRole('region', { name: 'Important & urgent', exact: true }).getByRole('button', { name: 'Call the bank', exact: true })).toBeVisible();
  await nav(page, 'Home').click();
  await expect(actions.locator('.card-n')).toHaveText(String(before + 1));
  await expect(actions).toContainText('urgent');
  await expect(page.getByRole('region', { name: 'Recently edited' }).getByRole('button', { name: /Call the bank/ })).toBeVisible();
});

test('Daily Work: a link under Home; Today adds dd/mm/yyyy at the top once a day; opens at the newest day; shown on Home', async ({ page }) => {
  const d = new Date();
  const today = `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}/${d.getFullYear()}`;
  await page.goto('/');
  await expect(sidebar(page).getByRole('button').nth(1)).toHaveText('Daily Work');
  await nav(page, 'Daily Work').click();
  await expect(page.getByRole('textbox', { name: 'Diary title' })).toHaveValue('Daily Work');
  await expect(page.getByRole('button', { name: /Move to Trash/ })).toHaveCount(0);
  const ed = page.locator('.bn-editor');
  // An older day already written below.
  const t = (text: string) => [{ type: 'text', text, styles: {} }];
  await page.request.patch('/api/pages/daily-work', { data: { body: [
    { type: 'heading', props: { level: 2 }, content: t('01/12/2026') }, { type: 'paragraph', content: t('Older note.') },
  ] } });
  await page.reload();
  await expect(ed).toContainText('Older note.');
  await page.getByRole('button', { name: 'Today' }).click();
  await expect(ed.locator('h2').first()).toHaveText(today);
  await page.keyboard.type('Reviewed the export.');
  await page.getByRole('button', { name: 'Today' }).click();
  await expect(ed.locator('h2', { hasText: today })).toHaveCount(1);
  await page.keyboard.press('Enter');
  await page.keyboard.type('Planned the MCP tools.');
  await expect(ed.locator('[data-content-type="paragraph"]').last()).toHaveText('Older note.');
  await page.waitForTimeout(900);

  await nav(page, 'Home').click();
  const cards = page.getByRole('region', { name: 'Sections' }).getByRole('button');
  await expect(cards.locator('.card-title')).toHaveText(['Daily Work', 'Action items', 'Meetings', 'Backlog', 'Sprints', 'Manuals', 'Documentation']);
  const card = cards.first();
  await expect(card).toContainText('Reviewed the export.');
  await card.click();
  await expect(page.getByRole('textbox', { name: 'Diary title' })).toBeVisible();
  await page.reload();
  // The cursor waits at the end of today's entry, above the older note.
  await expect(page.locator('.bn-editor')).toContainText('Planned the MCP tools.');
  await page.keyboard.press('Enter');
  await page.keyboard.type('Next entry.');
  await expect(ed.locator('[data-content-type="paragraph"]').nth(2)).toHaveText('Next entry.');
  await expect(ed.locator('h2').last()).toHaveText('01/12/2026');
});

test('⌘⌃W closes the current tab; closing the last one lands on Home', async ({ page }) => {
  await page.goto('/p/sec-backlog');
  await nav(page, 'Meetings').click({ modifiers: ['Meta'] });
  await expect(page.getByRole('tab', { selected: true })).toHaveText('Meetings');
  const tabs = await page.getByRole('tab').count();

  await page.keyboard.press('Meta+Control+KeyW');
  await expect(page.getByRole('tab')).toHaveCount(tabs - 1);
  await expect(page.getByRole('tab', { name: 'Meetings' })).toHaveCount(0);

  for (let i = 0; i < tabs + 1; i++) await page.keyboard.press('Meta+Control+KeyW');
  await expect(page.getByRole('tab')).toHaveCount(1);
  await expect(page.getByRole('tab', { selected: true })).toHaveText('Home');
  await expect(page).toHaveURL(/\/p\/home$/);
});
