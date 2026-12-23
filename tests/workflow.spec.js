import { test, expect } from '@playwright/test';

test.beforeEach(async ({ page }) => {
  await page.goto('/');
  await expect(page.getByText('Connected', { exact: true })).toBeVisible();
});

test('filter, sort and page through incidents', async ({ page }) => {
  const rows = page.locator('.record');
  await expect(rows).toHaveCount(7);
  await page.evaluate(() => document.fonts.ready);
  if (process.env.CAPTURE) await page.screenshot({ path: 'docs/dashboard.png', fullPage: true });
  await rows.first().click();
  await expect(page.getByRole('dialog')).toBeVisible();
  if (process.env.CAPTURE) await page.screenshot({ path: 'docs/timeline.png' });
  await page.keyboard.press('Escape');
  await page.getByLabel('Next page').click();
  await expect(page.getByText('Showing 8–14 of 15 incidents')).toBeVisible();
  await page.getByLabel('Severity', { exact: true }).selectOption('Critical');
  await expect(rows).toHaveCount(2);
  await page.getByRole('button', { name: 'Resolved 8' }).click();
  await expect(rows).toHaveCount(1);
  await page.getByRole('searchbox').fill('does not exist');
  await expect(page.getByText('No matching incidents')).toBeVisible();
  await page.getByText('Clear filters').click();
  await page.getByLabel('Sort', { exact: true }).selectOption('Severity first');
  await expect(rows.nth(1)).toContainText('Critical');
});

test('report, edit, resolve, reload, view activity and delete', async ({ page }) => {
  const dialog = page.getByRole('dialog');
  const title = 'Webhook delivery stopped';
  const entry = page.locator('.record').filter({ hasText: title });
  await page.getByText('New incident').click();
  await dialog.getByLabel('Incident title').fill('     ');
  await dialog.getByLabel('Service').fill('Integration');
  await dialog.getByText('Create incident').click();
  await expect(dialog.getByRole('alert')).toContainText('4 characters');
  await dialog.getByLabel('Incident title').fill(title);
  await dialog.getByText('Create incident').click();
  await entry.click();
  await dialog.getByText('Edit', { exact: true }).click();
  await dialog.getByLabel('Severity').selectOption('High');
  await dialog.getByText('Save changes').click();
  await expect(entry).toContainText('High');
  await entry.click();
  await dialog.getByLabel('Status').selectOption('Resolved');
  await dialog.getByLabel('Update note').fill('Replayed missed jobs');
  await dialog.getByText('Post update').click();
  await expect(entry).toContainText('Resolved');
  await page.reload();
  await expect(entry).toContainText('Resolved');
  await page.getByText('Activity', { exact: true }).click();
  await page.locator('.event').filter({ hasText: 'Replayed missed jobs' }).click();
  await expect(dialog).toContainText('Severity changed from Medium to High');
  await dialog.getByLabel('Delete', { exact: true }).click();
  await dialog.getByText('Delete incident', { exact: true }).click();
  await expect(dialog).toHaveCount(0);
  await expect(page.locator('.event').filter({ hasText: title })).toHaveCount(0);
});

test('a stale tab gets a conflict and only the accepted note reaches the timeline', async ({ page, context }) => {
  const other = await context.newPage();
  await other.goto('/');
  const incident = 'Elevated API latency';
  const open = tab => tab.getByRole('button', { name: new RegExp(incident) }).click();
  await open(page);
  await open(other);
  await page.getByLabel('Update note').fill('Rollback started');
  await other.getByLabel('Update note').fill('Conflicting note');
  await page.getByText('Post update').click();
  await expect(page.getByRole('dialog')).toHaveCount(0);

  const response = other.waitForResponse(r => r.request().method() === 'PATCH');
  await other.getByText('Post update').click();
  expect((await response).status()).toBe(409);
  await expect(other.getByRole('alert')).toContainText('This incident changed');
  await expect(other.getByLabel('Update note')).toHaveValue('Conflicting note');

  await other.reload();
  await open(other);
  await expect(other.getByRole('dialog')).toContainText('Rollback started');
  await expect(other.getByRole('dialog')).not.toContainText('Conflicting note');
});

test('mobile layout and initial fetch recovery', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.route('**/api/incidents', route => route.abort(), { times: 1 });
  await page.reload();
  await page.getByText('Retry', { exact: true }).click();
  await expect(page.locator('.record').first()).toBeVisible();
  if (process.env.CAPTURE) await page.screenshot({ path: 'docs/mobile.png' });
  await page.getByText('New incident').click();
  await expect(page.getByLabel('Incident title')).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
});
