import { expect, test, type Page } from '@playwright/test';

const nav = (page: Page, name: string) => page.getByRole('navigation', { name: 'Sections' }).getByRole('button', { name, exact: true });
const view = (page: Page, name: string) => page.getByRole('region', { name, exact: true });

async function addRow(page: Page, viewName: string, title: string) {
  await view(page, viewName).getByRole('button', { name: '+ New' }).last().click();
  await view(page, viewName).getByRole('textbox', { name: /New page/ }).fill(title);
  await view(page, viewName).getByRole('textbox', { name: /New page/ }).press('Enter');
  await expect(view(page, viewName).getByRole('button', { name: title, exact: true })).toBeVisible();
}
const rowOf = (page: Page, viewName: string, title: string) =>
  view(page, viewName).getByRole('row').filter({ has: page.getByRole('button', { name: title, exact: true }) });

test('add a column of any kind, then edit cells in place, adding options and people on the spot', async ({ page }) => {
  await page.goto('/');
  await nav(page, 'Manuals').click();
  await addRow(page, 'Manuals', 'Litestream setup');
  await page.getByRole('button', { name: 'View settings for Manuals' }).click();
  for (const [name, kind] of [['Area', 'Select (several)'], ['Owner', 'Person'], ['Reviewed', 'Checkbox'], ['Effort', 'Number']]) {
    await page.getByRole('button', { name: 'New column' }).click();
    await page.getByRole('textbox', { name: 'New column name' }).fill(name);
    await page.getByRole('combobox', { name: 'New column kind' }).selectOption({ label: kind });
    await page.getByRole('button', { name: 'Add', exact: true }).click();
    await expect(view(page, 'Manuals').getByRole('columnheader', { name, exact: true })).toBeVisible();
  }
  await page.getByRole('button', { name: 'Done' }).click();

  const row = rowOf(page, 'Manuals', 'Litestream setup');
  // A new Select option from the cell.
  page.once('dialog', (d) => d.accept('Backup'));
  await row.getByRole('button', { name: 'Edit Area' }).click();
  await row.getByRole('combobox', { name: 'Add Area' }).selectOption({ label: 'New…' });
  await expect(row.getByText('Backup')).toBeVisible();
  await page.keyboard.press('Escape');
  // Two people in one cell, both added on the spot.
  for (const who of ['Dana', 'Noa']) {
    page.once('dialog', (d) => d.accept(who));
    await row.getByRole('button', { name: 'Edit Owner' }).click();
    await row.getByRole('combobox', { name: 'Add Owner' }).selectOption({ label: 'New…' });
    await expect(row.getByText(who)).toBeVisible();
  }
  await expect(row.getByText('Dana, Noa')).toBeVisible();
  // Number and checkbox.
  await row.getByRole('button', { name: 'Edit Effort' }).click();
  await row.getByRole('spinbutton', { name: 'Effort' }).fill('3');
  await row.getByRole('spinbutton', { name: 'Effort' }).press('Enter');
  await expect(row.getByRole('cell', { name: '3', exact: true })).toBeVisible();
  await row.getByRole('button', { name: 'Edit Reviewed' }).click();
  await row.getByRole('checkbox', { name: 'Reviewed' }).check();
  await expect(row.getByLabel('Yes')).toBeVisible();

  await page.reload();
  await expect(rowOf(page, 'Manuals', 'Litestream setup').getByText('Dana, Noa')).toBeVisible();
  await expect(rowOf(page, 'Manuals', 'Litestream setup').getByText('Backup')).toBeVisible();
});

test('filter, sort, group, hide, reorder and resize columns; all kept after reload', async ({ page }) => {
  await page.goto('/');
  await nav(page, 'Documentation').click();
  for (const t of ['Beta notes', 'Alpha notes', 'Gamma plan']) await addRow(page, 'Documents', t);
  await rowOf(page, 'Documents', 'Alpha notes').getByRole('button', { name: 'Edit Doc status' }).click();
  await rowOf(page, 'Documents', 'Alpha notes').getByRole('combobox', { name: 'Doc status' }).selectOption({ label: 'Published' });

  await page.getByRole('button', { name: 'View settings for Documents' }).click();
  const s = page.getByRole('group', { name: 'Settings for Documents' });
  // Filter: title contains "notes" (AND with the Type condition already there).
  await s.getByRole('button', { name: 'Add condition' }).click();
  const cond = s.getByRole('region', { name: 'Filter' }).locator('.row').nth(1);
  await cond.getByRole('textbox', { name: 'Value' }).fill('notes');
  await cond.getByRole('textbox', { name: 'Value' }).blur();
  await expect(view(page, 'Documents').getByRole('button', { name: 'Gamma plan' })).toHaveCount(0);
  // Sort by title, ascending, first.
  await s.getByRole('combobox', { name: 'Sort by' }).selectOption({ label: 'Title' });
  await s.getByRole('combobox', { name: 'Sort direction' }).selectOption('asc');
  await expect(view(page, 'Documents').getByRole('row').nth(1)).toContainText('Alpha notes');
  // Hide Tags, move Created before Title.
  await s.getByRole('checkbox', { name: 'Tags' }).uncheck();
  await expect(view(page, 'Documents').getByRole('columnheader', { name: 'Tags' })).toHaveCount(0);
  for (let i = 0; i < 4; i++) await s.getByRole('button', { name: 'Move Created left' }).click();
  await expect(view(page, 'Documents').getByRole('columnheader').first()).toHaveText('Created');
  // Group by Doc status.
  await s.getByRole('combobox', { name: 'Group by' }).selectOption({ label: 'Doc status' });
  await expect(view(page, 'Documents').getByRole('row', { name: /Published 1/ })).toBeVisible();
  await expect(view(page, 'Documents').getByRole('row', { name: /No Doc status \d/ })).toBeVisible();
  await s.getByRole('button', { name: 'Done' }).click();

  // Resize Title by dragging its edge.
  const th = view(page, 'Documents').getByRole('columnheader', { name: 'Title' });
  const before = (await th.boundingBox())!.width;
  const handle = (await page.getByRole('separator', { name: 'Resize Title' }).boundingBox())!;
  await page.mouse.move(handle.x + 3, handle.y + 5);
  await page.mouse.down();
  await page.mouse.move(handle.x - 120, handle.y + 5, { steps: 5 });
  await page.mouse.up();
  await expect.poll(async () => Math.round((await th.boundingBox())!.width)).toBeLessThan(before - 60);

  await page.reload();
  await expect(view(page, 'Documents').getByRole('columnheader').first()).toHaveText('Created');
  await expect(view(page, 'Documents').getByRole('row', { name: /Published 1/ })).toBeVisible();
  await expect(view(page, 'Documents').getByRole('button', { name: 'Gamma plan' })).toHaveCount(0);
  await expect.poll(async () => Math.round((await view(page, 'Documents').getByRole('columnheader', { name: 'Title' }).boundingBox())!.width)).toBeLessThan(before - 60);
});

test('drag a Story to change its Rank; the order holds after reload (keyboard too)', async ({ page }) => {
  await page.goto('/');
  await nav(page, 'Backlog').click();
  for (const t of ['First story', 'Second story', 'Third story']) await addRow(page, 'Stories', t);
  const titles = async () => (await view(page, 'Stories').getByRole('row').locator('.rowlink').allTextContents()).filter((t) => t.endsWith(' story'));
  expect(await titles()).toEqual(['First story', 'Second story', 'Third story']);

  // Mouse: drag Third above First.
  const grip = view(page, 'Stories').getByRole('button', { name: 'Drag Third story to reorder' });
  const target = rowOf(page, 'Stories', 'First story');
  await rowOf(page, 'Stories', 'Third story').hover();
  const g = (await grip.boundingBox())!;
  const t = (await target.boundingBox())!;
  await page.mouse.move(g.x + g.width / 2, g.y + g.height / 2);
  await page.mouse.down();
  await page.mouse.move(g.x + g.width / 2, t.y + 2, { steps: 12 });
  await page.mouse.up();
  await expect.poll(titles).toEqual(['Third story', 'First story', 'Second story']);

  // Keyboard: move First down one.
  await view(page, 'Stories').getByRole('button', { name: 'Drag First story to reorder' }).focus();
  await page.keyboard.press('Space');
  await page.waitForTimeout(150);
  await page.keyboard.press('ArrowDown');
  await page.waitForTimeout(250);
  await page.keyboard.press('Space');
  await expect.poll(titles).toEqual(['Third story', 'Second story', 'First story']);

  await page.reload();
  await expect.poll(titles).toEqual(['Third story', 'Second story', 'First story']);
});

test('Types: create, rename, delete; never both Epic and Story; one Epic per Story', async ({ page }) => {
  await page.goto('/');
  await nav(page, 'Settings').click();
  const types = page.getByRole('region', { name: 'Types' });
  await types.getByRole('textbox', { name: 'New type name' }).fill('Idea');
  await types.getByRole('button', { name: 'Add type' }).click();
  await types.getByRole('textbox', { name: 'Name of type Idea' }).fill('Ideas');
  await types.getByRole('textbox', { name: 'Name of type Idea' }).blur();
  await expect(types.getByRole('textbox', { name: 'Name of type Ideas' })).toBeVisible();
  page.once('dialog', (d) => d.accept());
  await types.getByRole('listitem').filter({ has: page.getByRole('textbox', { name: 'Name of type Ideas' }) }).getByRole('button', { name: 'Delete' }).click();
  await expect(types.getByRole('textbox', { name: 'Name of type Ideas' })).toHaveCount(0);
  await expect(types.getByRole('listitem').filter({ hasText: 'built in' })).toHaveCount(2);

  await nav(page, 'Backlog').click();
  await addRow(page, 'Epics', 'Epic one');
  await addRow(page, 'Epics', 'Epic two');
  await addRow(page, 'Stories', 'Lonely story');
  await view(page, 'Stories').getByRole('button', { name: 'Lonely story', exact: true }).click();
  await page.getByRole('combobox', { name: 'Add a type' }).selectOption({ label: 'Epic' });
  await expect(page.getByRole('alert')).toContainText('both an Epic and a Story');
  await page.getByRole('combobox', { name: 'Add a type' }).selectOption({ label: 'Meeting' });
  await expect(page.getByText('Meeting ×')).toBeVisible();

  await page.getByRole('button', { name: /empty/ }).click();
  const epic = page.locator('dt', { hasText: /^Epic$/ }).locator('xpath=following-sibling::dd[1]');
  for (const name of ['Epic one', 'Epic two']) {
    await epic.getByRole('button', { name: /^(Empty|\+)$/ }).click();
    await epic.getByRole('textbox').fill(name);
    await epic.getByRole('button', { name: new RegExp(name) }).click();
  }
  await expect(epic.getByRole('button', { name: /Epic two/ })).toBeVisible();
  await expect(epic.getByRole('button', { name: /Epic one/ })).toHaveCount(0);
});
