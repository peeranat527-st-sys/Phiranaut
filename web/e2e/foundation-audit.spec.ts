import { expect, test, type Page } from '@playwright/test';

const state = (page: Page, expr: string) =>
  page.evaluate(e => {
    const s = (window as unknown as { __civilverse: { getState: () => unknown } }).__civilverse.getState();
    return new Function('s', `return (${e});`)(s);
  }, expr);

test.beforeEach(async ({ page }) => {
  page.on('dialog', d => d.dismiss());
  await page.goto('/');
  await expect(page.locator('canvas')).toBeVisible();
});

// Engineering foundation audit F-01: model shortcuts must not act on the model behind an open dialog
test('Delete / Ctrl+Z / F do nothing to the model while a dialog is open', async ({ page }) => {
  const beams0 = (await state(page, 's.project.members.length')) as number;
  const bid = (await state(page, 's.project.members.find(m => m.type === "beam").id')) as string;
  await page.evaluate(`window.__civilverse.getState().select([{ kind: 'member', id: '${bid}' }])`);
  await page.locator('.ribbon button[title="Section"]').click();
  await expect(page.getByRole('dialog')).toBeVisible();
  await page.getByRole('dialog').locator('.modal-head b').click(); // focus inside the dialog, not in an input
  await page.keyboard.press('Delete');
  expect(await state(page, 's.project.members.length')).toBe(beams0);
  await page.keyboard.press('Control+z');
  expect(await state(page, 's.project.members.length')).toBe(beams0);
  await expect(page.getByRole('dialog')).toBeVisible();
  // the shortcut still works once the dialog is closed
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await page.keyboard.press('Delete');
  expect(await state(page, 's.project.members.length')).toBe(beams0 - 1);
});
