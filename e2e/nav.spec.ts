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
  await expect(sidebar(page).getByRole('button').nth(before.length)).toHaveText('New section');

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
