import { expect, test, type Page } from '@playwright/test';

const section = (page: Page, name: string) => page.getByRole('navigation', { name: 'Sections' }).getByRole('button', { name });
const view = (page: Page, name: string) => page.getByRole('region', { name, exact: true });

async function addRow(page: Page, viewName: string, title: string) {
  await view(page, viewName).getByRole('button', { name: 'New', exact: true }).click();
  await view(page, viewName).getByRole('textbox').fill(title);
  await view(page, viewName).getByRole('textbox').press('Enter');
  await expect(view(page, viewName).getByRole('button', { name: title, exact: true })).toBeVisible();
}

test('first run shows the default Sections, dark by default', async ({ page }) => {
  await page.goto('/');
  for (const s of ['Documentation', 'Meetings', 'Manuals', 'Action items', 'Backlog', 'Sprints']) await expect(section(page, s)).toBeVisible();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
});

test('Eisenhower: five Views; a row added in a quadrant gets its priority; done is hidden', async ({ page }) => {
  await page.goto('/');
  await section(page, 'Action items').click();
  const names = ['Important & urgent', 'Important & not urgent', 'Urgent & not important', 'Not important & not urgent', 'No priority'];
  for (const n of names) await expect(view(page, n)).toBeVisible();
  await addRow(page, 'Important & urgent', 'Send the R2 keys');
  await view(page, 'Important & urgent').getByRole('button', { name: 'Send the R2 keys' }).click();
  await expect(page.getByRole('button', { name: 'Eisenhower priority' })).toHaveText('Important & urgent');
  await page.getByRole('button', { name: /empty/ }).click();
  await page.getByRole('button', { name: 'Status', exact: true }).click();
  await page.getByRole('option', { name: 'Done' }).click();
  await expect(page.getByRole('button', { name: 'Status', exact: true })).toHaveText('Done');
  await section(page, 'Action items').click();
  await expect(view(page, 'Important & urgent').getByRole('button', { name: 'Send the R2 keys' })).toHaveCount(0);
  await page.getByRole('button', { name: 'Show done' }).click();
  await expect(view(page, 'Important & urgent').getByRole('button', { name: 'Send the R2 keys' })).toBeVisible();
});

test('a Story: WS id, properties at the top, body with an @ link, "Linked from", reload keeps it', async ({ page }) => {
  await page.goto('/');
  await section(page, 'Backlog').click();
  await addRow(page, 'Stories', 'Picture reuse');
  await expect(view(page, 'Stories').getByText(/^WS-\d+$/)).toBeVisible();
  await addRow(page, 'Epics', 'Recipes');

  // Link the Story to its Epic and give it points.
  await view(page, 'Stories').getByRole('button', { name: 'Picture reuse', exact: true }).click();
  await page.getByRole('button', { name: /empty/ }).click();
  await page.getByRole('spinbutton', { name: 'Points' }).fill('5');
  await page.getByRole('spinbutton', { name: 'Points' }).press('Enter');
  const epicRow = page.locator('dt', { hasText: /^Epic$/ }).locator('xpath=following-sibling::dd[1]');
  await epicRow.getByRole('button', { name: 'Link a page to Epic' }).click();
  await page.getByRole('combobox', { name: 'Find a page for Epic' }).fill('Recipes');
  await page.getByRole('option', { name: /Recipes/ }).click();
  await page.keyboard.press('Escape');
  await expect(epicRow.getByRole('button', { name: /WS-\d+ Recipes/ })).toBeVisible();

  // A Meeting whose body links the Story.
  await section(page, 'Meetings').click();
  await addRow(page, 'Meetings', 'Weekly review');
  await view(page, 'Meetings').getByRole('button', { name: 'Weekly review' }).click();
  const body = page.locator('.bn-editor');
  await body.click();
  await page.keyboard.type('Start with @Picture');
  await page.getByRole('option', { name: /Picture reuse/ }).first().click();
  await page.waitForTimeout(900); // the body saves after a short pause

  // The Story shows it under "Linked from", and the Epic sums its points.
  await page.keyboard.press('Meta+o');
  await page.getByRole('textbox', { name: 'Search' }).fill('Picture');
  await page.getByRole('textbox', { name: 'Search' }).press('Enter');
  const linked = page.getByRole('region', { name: 'Linked from' });
  await expect(linked.getByText('Weekly review')).toBeVisible();
  await expect(linked.getByText('Start with')).toBeVisible();

  // The @ link in the Meeting's body opens the Story.
  await linked.getByText('Weekly review').click();
  await page.locator('.bn-editor').getByRole('button', { name: /Picture reuse/ }).click();
  await expect(page.getByRole('textbox', { name: 'Title' })).toHaveValue('Picture reuse');

  // Copy branch name.
  await page.context().grantPermissions(['clipboard-read', 'clipboard-write']);
  await page.getByRole('button', { name: 'Copy branch name' }).click();
  expect(await page.evaluate(() => navigator.clipboard.readText())).toMatch(/^ws-\d+-picture-reuse$/);

  await page.reload();
  await expect(page.getByRole('textbox', { name: 'Title' })).toHaveValue('Picture reuse');
  await expect(page.getByRole('region', { name: 'Linked from' }).getByText('Weekly review')).toBeVisible();
  await section(page, 'Backlog').click();
  await expect(view(page, 'Epics').getByText('0 / 5')).toBeVisible();
});

test('tabs: ⌘-click opens a new tab; closing one keeps the others', async ({ page }) => {
  await page.goto('/');
  await section(page, 'Documentation').click();
  await section(page, 'Manuals').click({ modifiers: ['Meta'] });
  const tabs = page.getByRole('tablist', { name: 'Open pages' }).getByRole('tab');
  await expect(tabs.filter({ hasText: 'Documentation' })).toHaveCount(1);
  await expect(tabs.filter({ hasText: 'Manuals' })).toHaveCount(1);
  await page.getByRole('button', { name: 'Close Manuals' }).click();
  await expect(tabs.filter({ hasText: 'Manuals' })).toHaveCount(0);
});

test('trash asks first, then restores', async ({ page }) => {
  await page.goto('/');
  await section(page, 'Documentation').click();
  await addRow(page, 'Documents', 'Old notes');
  await view(page, 'Documents').getByRole('button', { name: 'Old notes' }).click();
  const ask = page.getByRole('alertdialog', { name: 'Move “Old notes” to Trash?' });
  // Cancel and Escape keep the Page.
  await page.getByRole('button', { name: 'Move to Trash' }).click();
  await expect(ask.getByRole('button', { name: 'Cancel' })).toBeFocused();
  await ask.getByRole('button', { name: 'Cancel' }).click();
  await page.getByRole('button', { name: 'Move to Trash' }).click();
  await page.keyboard.press('Escape');
  await expect(ask).toHaveCount(0);
  await expect(page.getByRole('textbox', { name: 'Title' })).toHaveValue('Old notes');
  // Confirming moves it.
  await page.getByRole('button', { name: 'Move to Trash' }).click();
  await ask.getByRole('button', { name: 'Move to Trash' }).click();
  await expect(page.getByRole('textbox', { name: 'Title', exact: true })).toHaveCount(0);
  await page.getByRole('navigation', { name: 'Sections' }).getByRole('button', { name: 'Trash' }).click();
  await page.getByRole('row', { name: /Old notes/ }).getByRole('button', { name: 'Restore' }).click();
  await expect(page.getByRole('textbox', { name: 'Title' })).toHaveValue('Old notes');
});

test('light theme from Settings, kept after reload', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('navigation', { name: 'Sections' }).getByRole('button', { name: 'Settings' }).click();
  await expect(page.getByText('~/Projects/dinner-table')).toBeVisible();
  await page.getByRole('button', { name: 'Light' }).click();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
  await page.reload();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
  await page.getByRole('button', { name: 'Dark olive' }).click();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
});
