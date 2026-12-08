import { expect, test, type Page } from '@playwright/test';

const nav = (page: Page, name: string) => page.getByRole('navigation', { name: 'Sections' }).getByRole('button', { name, exact: true });
const view = (page: Page, name: string) => page.getByRole('region', { name, exact: true });

async function addRow(page: Page, viewName: string, title: string) {
  await view(page, viewName).getByRole('button', { name: 'New', exact: true }).last().click();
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
    await page.getByRole('button', { name: 'New column kind' }).click();
    await page.getByRole('option', { name: kind, exact: true }).click();
    await page.getByRole('button', { name: 'Add column' }).click();
    await expect(view(page, 'Manuals').getByRole('columnheader', { name, exact: true })).toBeVisible();
  }
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog', { name: 'Settings for Manuals' })).toHaveCount(0);

  const row = rowOf(page, 'Manuals', 'Litestream setup');
  // A new Select option, created from the cell's list.
  await row.getByRole('button', { name: 'Edit Area' }).click();
  await page.getByRole('combobox', { name: 'Area' }).fill('Backup');
  await page.getByRole('option', { name: /Create/ }).click();
  await expect(row.getByText('Backup')).toBeVisible();
  await page.keyboard.press('Escape');
  // Two people in one cell, both added on the spot; the list stays open for the second.
  await row.getByRole('button', { name: 'Edit Owner' }).click();
  for (const who of ['Dana', 'Noa']) {
    await page.getByRole('combobox', { name: 'Owner' }).fill(who);
    await page.getByRole('combobox', { name: 'Owner' }).press('Enter');
    await expect(row.getByText(who)).toBeVisible();
  }
  await page.keyboard.press('Escape');
  await expect(row.getByRole('button', { name: 'Edit Owner' })).toContainText('DanaNoa');
  // Number and checkbox.
  await row.getByRole('button', { name: 'Edit Effort' }).click();
  await row.getByRole('spinbutton', { name: 'Effort' }).fill('3');
  await row.getByRole('spinbutton', { name: 'Effort' }).press('Enter');
  await expect(row.getByRole('button', { name: 'Edit Effort' })).toHaveText('3');
  await row.getByRole('checkbox', { name: 'Reviewed' }).check();
  await expect(row.getByRole('checkbox', { name: 'Reviewed' })).toBeChecked();

  await page.reload();
  await expect(rowOf(page, 'Manuals', 'Litestream setup').getByRole('button', { name: 'Edit Owner' })).toContainText('DanaNoa');
  await expect(rowOf(page, 'Manuals', 'Litestream setup').getByText('Backup')).toBeVisible();
  await expect(rowOf(page, 'Manuals', 'Litestream setup').getByRole('checkbox', { name: 'Reviewed' })).toBeChecked();
  await expect(rowOf(page, 'Manuals', 'Litestream setup').getByRole('button', { name: 'Edit Effort' })).toHaveText('3');
});

test('filter, sort, group, hide, reorder and resize columns; all kept after reload', async ({ page }) => {
  await page.goto('/');
  await nav(page, 'Documentation').click();
  for (const t of ['Beta notes', 'Alpha notes', 'Gamma plan']) await addRow(page, 'Documents', t);
  await rowOf(page, 'Documents', 'Alpha notes').getByRole('button', { name: 'Edit Doc status' }).click();
  await page.getByRole('option', { name: 'Published' }).click();

  await page.getByRole('button', { name: 'View settings for Documents' }).click();
  const s = page.getByRole('dialog', { name: 'Settings for Documents' });
  const choose = async (button: string, option: string) => {
    await s.getByRole('button', { name: button }).first().click();
    await page.getByRole('option', { name: option, exact: true }).click();
  };
  // Filter: title contains "notes" (AND with the Type condition already there).
  await s.getByRole('tab', { name: /Filter/ }).click();
  await s.getByRole('button', { name: 'Add condition' }).click();
  const cond = s.locator('.vs-cond').nth(1);
  await cond.getByRole('textbox', { name: 'Value' }).fill('notes');
  await cond.getByRole('textbox', { name: 'Value' }).press('Enter');
  await expect(view(page, 'Documents').getByRole('button', { name: 'Gamma plan' })).toHaveCount(0);
  // Sort by title, ascending, first.
  await s.getByRole('tab', { name: /Sort/ }).click();
  await choose('Sort by', 'Title');
  await choose('Sort direction', 'Ascending');
  await expect(view(page, 'Documents').getByRole('row').nth(1)).toContainText('Alpha notes');
  // Hide Tags, move Created before Title.
  await s.getByRole('tab', { name: /Columns/ }).click();
  await s.getByRole('switch', { name: 'Show Tags' }).click();
  await expect(view(page, 'Documents').getByRole('columnheader', { name: 'Tags' })).toHaveCount(0);
  for (let i = 0; i < 4; i++) await s.getByRole('button', { name: 'Move Created left' }).click();
  await expect(view(page, 'Documents').getByRole('columnheader').nth(1)).toHaveText('Created'); // after the select-all box
  // Group by Doc status.
  await s.getByRole('tab', { name: /Group/ }).click();
  await choose('Group by', 'Doc status');
  await expect(view(page, 'Documents').getByRole('row', { name: /Published 1/ })).toBeVisible();
  await expect(view(page, 'Documents').getByRole('row', { name: /No Doc status \d/ })).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(s).toHaveCount(0);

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
  await expect(view(page, 'Documents').getByRole('columnheader').nth(1)).toHaveText('Created'); // after the select-all box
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
  await types.getByRole('listitem').filter({ has: page.getByRole('textbox', { name: 'Name of type Ideas' }) }).getByRole('button', { name: 'Delete' }).click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'Delete type' }).click();
  await expect(types.getByRole('textbox', { name: 'Name of type Ideas' })).toHaveCount(0);
  await expect(types.getByRole('listitem').filter({ hasText: 'built in' })).toHaveCount(2);

  await nav(page, 'Backlog').click();
  await addRow(page, 'Epics', 'Epic one');
  await addRow(page, 'Epics', 'Epic two');
  await addRow(page, 'Stories', 'Lonely story');
  await view(page, 'Stories').getByRole('button', { name: 'Lonely story', exact: true }).click();
  await page.getByRole('button', { name: 'Type', exact: true }).click();
  await page.getByRole('option', { name: 'Epic', exact: true }).click();
  await expect(page.getByRole('alert')).toContainText('both an Epic and a Story');
  await page.getByRole('option', { name: 'Meeting', exact: true }).click();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('button', { name: 'Type', exact: true })).toHaveText('StoryMeeting');

  await page.getByRole('button', { name: /empty/ }).click();
  // The Epic picker holds one Epic: each pick replaces the last and closes.
  for (const name of ['Epic one', 'Epic two']) {
    await page.getByRole('button', { name: 'Link a page to Epic' }).click();
    await page.getByRole('combobox', { name: 'Find a page for Epic' }).fill(name);
    await page.getByRole('option', { name: new RegExp(name) }).click();
  }
  const epic = page.locator('dt', { hasText: /^Epic$/ }).locator('xpath=following-sibling::dd[1]');
  await expect(epic.getByRole('button', { name: /Epic two/ })).toBeVisible();
  await expect(epic.getByRole('button', { name: /Epic one/ })).toHaveCount(0);
});

test('select several rows (shift for a range), set a property on all, move them to Trash, undo', async ({ page }) => {
  await page.goto('/');
  await nav(page, 'Backlog').click();
  for (const t of ['One', 'Two', 'Three']) await addRow(page, 'Stories', t);
  const stories = view(page, 'Stories');
  await stories.getByRole('checkbox', { name: 'Select One' }).click();
  await stories.getByRole('checkbox', { name: 'Select Three' }).click({ modifiers: ['Shift'] });
  const bar = page.getByRole('toolbar', { name: '3 selected' });
  await expect(bar).toBeVisible();
  for (const t of ['One', 'Two', 'Three']) await expect(stories.getByRole('checkbox', { name: `Select ${t}` })).toBeChecked();

  await bar.getByRole('button', { name: 'Set…' }).click();
  await page.getByRole('option', { name: 'Status', exact: true }).click();
  await page.getByRole('option', { name: 'In progress' }).click();
  for (const t of ['One', 'Two', 'Three']) await expect(rowOf(page, 'Stories', t)).toContainText('In progress');

  await bar.getByRole('button', { name: 'Move to Trash' }).click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'Move to Trash' }).click();
  await expect(stories.getByRole('button', { name: 'Two', exact: true })).toHaveCount(0);
  await page.getByRole('status').getByRole('button', { name: 'Undo' }).click();
  for (const t of ['One', 'Two', 'Three']) await expect(stories.getByRole('button', { name: t, exact: true })).toBeVisible();

  // What a table filters on can be set too: Action items move between Eisenhower quadrants.
  await nav(page, 'Action items').click();
  await addRow(page, 'Important & urgent', 'Renew passport');
  await view(page, 'Important & urgent').getByRole('checkbox', { name: 'Select Renew passport' }).click();
  await page.getByRole('toolbar', { name: '1 selected' }).getByRole('button', { name: 'Set…' }).click();
  await page.getByRole('option', { name: 'Eisenhower priority' }).click();
  await page.getByRole('option', { name: 'Important & not urgent', exact: true }).click();
  await expect(view(page, 'Important & not urgent').getByRole('button', { name: 'Renew passport', exact: true })).toBeVisible();
  await expect(page.getByRole('toolbar')).toHaveCount(0);
  await nav(page, 'Backlog').click();

  // Esc lets go of a selection.
  await stories.getByRole('checkbox', { name: 'Select all in Stories' }).check();
  await expect(page.getByRole('toolbar', { name: /\d+ selected/ })).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('toolbar')).toHaveCount(0);
});
