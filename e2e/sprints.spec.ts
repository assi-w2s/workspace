import { expect, test, type Page } from '@playwright/test';

const nav = (page: Page, name: string) => page.getByRole('navigation', { name: 'Sections' }).getByRole('button', { name, exact: true });
const view = (page: Page, name: string) => page.getByRole('region', { name, exact: true });
const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const daysFromNow = (n: number) => { const d = new Date(); d.setDate(d.getDate() + n); return iso(d); };

async function addRow(page: Page, viewName: string, title: string) {
  await view(page, viewName).getByRole('button', { name: '+ New' }).click();
  await view(page, viewName).getByRole('textbox', { name: /New page/ }).fill(title);
  await view(page, viewName).getByRole('textbox', { name: /New page/ }).press('Enter');
  await expect(view(page, viewName).getByRole('button', { name: title, exact: true })).toBeVisible();
}

test('Sprints: off until the first one; two weeks prefilled; no overlaps; Stories move in and out; ended Sprints offer to move what is unfinished', async ({ page }) => {
  await page.goto('/');
  await nav(page, 'Backlog').click();
  await expect(view(page, 'Stories').getByRole('columnheader', { name: 'Sprint' })).toHaveCount(0);
  await addRow(page, 'Stories', 'Sprint candidate');

  await nav(page, 'Sprints').click();
  await page.getByRole('button', { name: 'Create your first sprint' }).click();
  await expect(page.getByRole('textbox', { name: 'Sprint name' })).toHaveValue('S1');
  await expect(page.getByLabel('Starts on')).toHaveValue(daysFromNow(0));
  await expect(page.getByLabel('Ends on')).toHaveValue(daysFromNow(13));
  await page.getByRole('button', { name: 'Create sprint' }).click();
  const s1 = view(page, 'S1');
  await expect(s1.getByText('Current')).toBeVisible();

  // Overlap is refused.
  await page.getByRole('button', { name: 'New sprint' }).click();
  await expect(page.getByLabel('Starts on')).toHaveValue(daysFromNow(14));
  await page.getByLabel('Starts on').fill(daysFromNow(5));
  await page.getByRole('button', { name: 'Create sprint' }).click();
  await expect(page.getByRole('alert')).toContainText(/overlap/i);
  await page.getByRole('button', { name: 'Cancel' }).click();

  // The Sprint column appears; putting a Story in S1 takes it out of the Backlog.
  await nav(page, 'Backlog').click();
  await expect(view(page, 'Stories').getByRole('columnheader', { name: 'Sprint' })).toBeVisible();
  const row = view(page, 'Stories').getByRole('row').filter({ has: page.getByRole('button', { name: 'Sprint candidate', exact: true }) });
  await expect(row.getByText('Backlog')).toBeVisible();
  await row.getByRole('button', { name: 'Edit Sprint' }).click();
  await row.getByRole('combobox', { name: 'Sprint' }).selectOption({ label: 'S1' });
  await expect(view(page, 'Stories').getByRole('button', { name: 'Sprint candidate', exact: true })).toHaveCount(0);
  await nav(page, 'Sprints').click();
  await expect(s1.getByRole('button', { name: 'Sprint candidate', exact: true })).toBeVisible();

  // An ended Sprint with an unfinished Story: the app offers to move it to the next Sprint.
  await page.getByRole('button', { name: 'New sprint' }).click();
  await page.getByRole('textbox', { name: 'Sprint name' }).fill('S0');
  await page.getByLabel('Starts on').fill(daysFromNow(-30));
  await page.getByLabel('Ends on').fill(daysFromNow(-17));
  await page.getByRole('button', { name: 'Create sprint' }).click();
  await expect(view(page, 'S0').getByText('Ended')).toBeVisible();
  await addRow(page, 'S0', 'Leftover');
  const offer = page.getByRole('status').filter({ hasText: 'S0 has ended with 1 unfinished Story' });
  await expect(offer).toBeVisible();
  await nav(page, 'Backlog').click();
  await expect(offer).toBeVisible(); // shown anywhere in the app
  await nav(page, 'Sprints').click();
  await offer.getByRole('button', { name: 'Move to S1' }).click();
  await expect(s1.getByRole('button', { name: 'Leftover', exact: true })).toBeVisible();
  await expect(offer).toHaveCount(0);

  await page.reload();
  await expect(view(page, 'S1').getByRole('button', { name: 'Leftover', exact: true })).toBeVisible();
});
