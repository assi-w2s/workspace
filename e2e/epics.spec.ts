import { expect, test, type Page } from '@playwright/test';

const nav = (page: Page, name: string) => page.getByRole('navigation', { name: 'Sections' }).getByRole('button', { name, exact: true });
const view = (page: Page, name: string) => page.getByRole('region', { name, exact: true });
const rowOf = (page: Page, viewName: string, title: string) =>
  view(page, viewName).getByRole('row').filter({ has: page.getByRole('button', { name: title, exact: true }) });

/** Pages made through the API, with names no other test uses (tests share one database). */
async function make(page: Page, title: string, types: string[], props: Record<string, unknown> = {}) {
  return (await page.request.post('/api/pages', { data: { title, types, props } })).json();
}

test('a Story\'s Epic picker lists only Epics; a new Story starts Not started; a new pick replaces the Epic', async ({ page }) => {
  const e1 = await make(page, 'Epic Alpha', ['epic']);
  await make(page, 'Epic Beta', ['epic']);
  await make(page, 'Alpha action', ['action']);
  await make(page, 'Story of Alpha', ['story']);
  await page.goto('/');
  await nav(page, 'Backlog').click();

  const row = rowOf(page, 'Stories', 'Story of Alpha');
  await expect(row).toContainText('Not started');
  await row.getByRole('button', { name: 'Edit Epic' }).click();
  await page.getByRole('combobox', { name: 'Find a page for Epic' }).fill('Alpha');
  await expect(page.getByRole('option', { name: /Epic Alpha/ })).toBeVisible();
  await expect(page.getByRole('option', { name: /Alpha action|Story of Alpha/ })).toHaveCount(0);
  await page.getByRole('option', { name: /Epic Alpha/ }).click();
  await expect(row).toContainText('Epic Alpha');

  await row.getByRole('button', { name: 'Edit Epic' }).click();
  await page.getByRole('combobox', { name: 'Find a page for Epic' }).fill('Beta');
  await page.getByRole('option', { name: /Epic Beta/ }).click();
  await expect(row).toContainText('Epic Beta');
  await expect(row).not.toContainText('Epic Alpha');
  expect((await (await page.request.get(`/api/pages/${e1.id}`)).json()).stories).toEqual([]);
});

test('an Epic lists its Stories: open, take out, add; its own Epic is greyed out; points follow', async ({ page }) => {
  const epic = await make(page, 'Epic Gamma', ['epic']);
  await make(page, 'Gamma one', ['story'], { epic: [epic.id], points: 3 });
  await make(page, 'Gamma two', ['story'], { points: 5 });
  await page.goto(`/p/${epic.id}`);

  const stories = page.getByRole('group', { name: 'Stories of this Epic' });
  await expect(stories).toContainText('Gamma one');
  await expect(stories).toContainText('Not started');
  await expect(page.locator('dt', { hasText: /^Epic$/ }).locator('xpath=following-sibling::dd[1]')).toHaveText('Not for an Epic');
  await expect(page.getByRole('button', { name: 'Link a page to Epic' })).toHaveCount(0);
  await expect(page.getByText('0 of 3 done')).toBeVisible();

  await stories.getByRole('button', { name: 'Add a Story to this Epic' }).click();
  await page.getByRole('combobox', { name: 'Find a Story' }).fill('Gamma');
  await expect(page.getByRole('option', { name: /Gamma one/ })).toHaveCount(0); // already here
  await page.getByRole('option', { name: /Gamma two/ }).click();
  await expect(stories).toContainText('Gamma two');
  await expect(page.getByText('0 of 8 done')).toBeVisible();

  await stories.getByRole('button', { name: 'Take Gamma one out of this Epic' }).click();
  await expect(stories).not.toContainText('Gamma one');
  await expect(page.getByText('0 of 5 done')).toBeVisible();

  await stories.getByRole('button', { name: 'Gamma two', exact: true }).click();
  await expect(page.getByRole('textbox', { name: 'Title' })).toHaveValue('Gamma two');
});

test('selecting Epics: Set… offers neither Points nor Epic', async ({ page }) => {
  await make(page, 'Epic Delta', ['epic']);
  await make(page, 'Story of Delta', ['story']);
  await page.goto('/');
  await nav(page, 'Backlog').click();
  await view(page, 'Epics').getByRole('checkbox', { name: 'Select Epic Delta' }).click();
  await page.getByRole('toolbar', { name: '1 selected' }).getByRole('button', { name: 'Set…' }).click();
  await expect(page.getByRole('option', { name: 'Status', exact: true })).toBeVisible();
  await expect(page.getByRole('option', { name: 'Points', exact: true })).toHaveCount(0);
  await expect(page.getByRole('option', { name: 'Epic', exact: true })).toHaveCount(0);
  await page.keyboard.press('Escape');
  await page.keyboard.press('Escape');

  // A Story's Set… → Epic lists Epics only.
  await view(page, 'Stories').getByRole('checkbox', { name: 'Select Story of Delta' }).click();
  await page.getByRole('toolbar', { name: '1 selected' }).getByRole('button', { name: 'Set…' }).click();
  await page.getByRole('option', { name: 'Epic', exact: true }).click();
  await page.getByRole('combobox', { name: 'Epic' }).fill('Delta');
  await expect(page.getByRole('option', { name: /Epic Delta/ })).toBeVisible();
  await expect(page.getByRole('option', { name: /Story of Delta/ })).toHaveCount(0);
  await page.getByRole('option', { name: /Epic Delta/ }).click();
  await expect(rowOf(page, 'Stories', 'Story of Delta')).toContainText('Epic Delta');
});
