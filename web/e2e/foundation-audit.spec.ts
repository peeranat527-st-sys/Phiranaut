import { expect, test, type Page } from '@playwright/test';

const state = (page: Page, expr: string) =>
  page.evaluate(e => {
    const s = (window as unknown as { __civilverse: { getState: () => unknown } }).__civilverse.getState();
    return new Function('s', `return (${e});`)(s);
  }, expr);

/** Everything a model shortcut could change: the model itself, undo/redo stacks and the camera (Fit). */
const snapshot = (page: Page) =>
  state(page, `({
    project: JSON.stringify(s.project),
    past: s.history.past.length,
    future: s.history.future.length,
    camera: s.cameraRequest.n,
    members: s.project.members.length,
  })`) as Promise<{ project: string; past: number; future: number; camera: number; members: number }>;

const selectMember = (page: Page, id: string) =>
  page.evaluate(`window.__civilverse.getState().select([{ kind: 'member', id: '${id}' }])`);

test.beforeEach(async ({ page }) => {
  page.on('dialog', d => d.dismiss());
  await page.goto('/');
  await expect(page.locator('canvas')).toBeVisible();
});

// Engineering foundation audit F-01 (review F2-O02): model shortcuts must not act on the model behind an
// open dialog. The test first builds real undo AND redo history so Ctrl+Z / Ctrl+Y would change the model
// if they ran, and checks the Fit counter so F is observable too.
test('Delete / Ctrl+Z / Ctrl+Y / Ctrl+Shift+Z / F do nothing while a dialog is open, and work again after it closes', async ({ page }) => {
  const n0 = (await state(page, 's.project.members.length')) as number;
  const beams = (await state(page, 's.project.members.filter(m => m.type === "beam").slice(0, 3).map(m => m.id)')) as string[];
  expect(beams).toHaveLength(3);

  // history: delete two beams, undo one → past 1, future 1
  for (const id of beams.slice(0, 2)) {
    await selectMember(page, id);
    await page.keyboard.press('Delete');
  }
  await page.keyboard.press('Control+z');
  const before = await snapshot(page);
  expect(before.members).toBe(n0 - 1);
  expect(before.past).toBeGreaterThan(0);
  expect(before.future).toBeGreaterThan(0);

  await selectMember(page, beams[2]);
  await page.locator('.ribbon button[title="Section"]').click();
  await expect(page.getByRole('dialog')).toBeVisible();
  await page.getByRole('dialog').locator('.modal-head b').click(); // focus inside the dialog, not in an input
  for (const key of ['Delete', 'Control+z', 'Control+y', 'Control+Shift+z', 'f', 'F']) {
    await page.keyboard.press(key);
    const now = await snapshot(page);
    expect(now, `after ${key} with the dialog open`).toEqual(before);
  }
  await expect(page.getByRole('dialog')).toBeVisible();

  // dialog closed → every shortcut works again
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await page.keyboard.press('f');
  expect((await snapshot(page)).camera).toBe(before.camera + 1);
  await page.keyboard.press('Control+y');
  expect((await snapshot(page)).members).toBe(n0 - 2);
  await page.keyboard.press('Control+z');
  expect((await snapshot(page)).members).toBe(n0 - 1);
  await selectMember(page, beams[2]);
  await page.keyboard.press('Delete');
  const after = await snapshot(page);
  expect(after.members).toBe(n0 - 2);
  expect(after.project).not.toContain(`"id":"${beams[2]}"`);
});

// review F2-O02: a keydown whose target is not an Element (window, document) must not throw
test('keyboard handler ignores events whose target is not an element', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.evaluate(() => {
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'x', bubbles: true }));
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'x', bubbles: true }));
  });
  await page.waitForTimeout(100);
  expect(errors).toEqual([]);
});
