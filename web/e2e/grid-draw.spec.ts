import { expect, test, type Page } from '@playwright/test';

/**
 * Package 01.10 — Draw Grid with the mouse (AutoCAD-like) and story ranges of grid lines (schema v9).
 * Demo grids: X A 0 / B 4 / C 8 / D 12 m, Y 1 0 / 2 5 / 3 10 m.
 */
const state = (page: Page, expr: string) =>
  page.evaluate(e => {
    const s = (window as unknown as { __civilverse: { getState: () => unknown } }).__civilverse.getState();
    return new Function('s', `return (${e});`)(s);
  }, expr);
async function settle(page: Page, n = 5) {
  await page.waitForFunction(() => typeof (window as unknown as { __cvFrames?: number }).__cvFrames === 'number');
  const f0 = await page.evaluate(() => (window as unknown as { __cvFrames: number }).__cvFrames);
  await page.waitForFunction(target => (window as unknown as { __cvFrames: number }).__cvFrames >= target, f0 + n);
}
const toScreen = (page: Page, p: [number, number, number]) =>
  page.evaluate(q => (window as unknown as { __cvToScreen: (p: [number, number, number]) => [number, number] }).__cvToScreen(q), p);
const workZ = (page: Page) => state(page, '(s.project.stories.find(q => q.id === s.project.view.activeStoryId) ?? s.project.stories[0]).elevation') as Promise<number>;

test.beforeEach(async ({ page }) => {
  page.on('dialog', d => d.dismiss());
  await page.goto('/');
  await expect(page.locator('canvas')).toBeVisible();
});

test('Draw Grid: two clicks make an ortho grid line on the 50 mm step; Esc cancels then exits (01.10)', async ({ page }) => {
  await page.locator('.ribbon button[title="Top View"]').click();
  await page.locator('.ribbon button[title="Draw Grid (G)"]').click();
  expect(await state(page, 's.tool')).toBe('grid');
  await expect(page.locator('.statusbar')).toContainText('Draw Grid');
  await settle(page);
  const z = await workZ(page);
  const ys0 = (await state(page, 's.project.grids.y.length')) as number;
  // mostly horizontal drag → a line of constant Y through the first point
  for (const p of [[1234, 7049, z], [9000, 7300, z]] as [number, number, number][]) {
    const [sx, sy] = await toScreen(page, p);
    await page.mouse.move(sx, sy);
    await page.mouse.click(sx, sy);
  }
  expect(await state(page, 's.project.grids.y.length')).toBe(ys0 + 1);
  const line = (await state(page, 's.project.grids.y.at(-1)')) as { label: string; coord: number; storyRange: unknown };
  expect(line.coord % 50).toBe(0); // 50 mm drawing step
  expect(Math.abs(line.coord - 7049)).toBeLessThanOrEqual(100); // one screen pixel is a few mm in Top View
  expect(line.storyRange).toBeNull(); // ribbon default: every story
  expect(line.label).toBe('4');
  expect(await state(page, 's.selection[0]?.kind')).toBe('grid');
  await page.screenshot({ path: '../docs/screenshots/package01_10-draw-grid.png' });
  // first click, then Esc → only the draft is dropped; second Esc → Select
  const [ax, ay] = await toScreen(page, [2000, 2500, z]);
  await page.mouse.click(ax, ay);
  expect(await state(page, 's.gridDraft !== null')).toBe(true);
  await page.keyboard.press('Escape');
  expect(await state(page, 's.gridDraft')).toBeNull();
  expect(await state(page, 's.tool')).toBe('grid');
  await page.keyboard.press('Escape');
  expect(await state(page, 's.tool')).toBe('select');
  // undo removes the drawn line
  await page.keyboard.press('Control+z');
  expect(await state(page, 's.project.grids.y.length')).toBe(ys0);
});

test('grid commands and an active-story-only line: shown and usable on that story only (01.10)', async ({ page }) => {
  const cmd = page.getByLabel('Command input');
  await cmd.fill('offset B 1.5');
  await cmd.press('Enter');
  expect(await state(page, 's.project.grids.x.at(-1).coord')).toBe(5500);
  // the line drawn with "เฉพาะชั้นที่ใช้งาน" applies on the active story only
  await page.getByLabel('Draw grid story range').selectOption('active');
  await page.locator('.ribbon button[title="Top View"]').click();
  await page.keyboard.press('g');
  expect(await state(page, 's.tool')).toBe('grid');
  await settle(page);
  const z = await workZ(page);
  for (const p of [[2000, 1000, z], [2100, 9000, z]] as [number, number, number][]) {
    const [sx, sy] = await toScreen(page, p);
    await page.mouse.click(sx, sy);
  }
  expect(await state(page, 's.project.grids.x.length')).toBe(6); // A–D, offset E, drawn F
  const g = (await state(page, 's.project.grids.x.at(-1)')) as { label: string; storyRange: { from: string; to: string } | null };
  const active = (await state(page, 's.project.view.activeStoryId')) as string;
  expect(g.storyRange).toEqual({ from: active, to: active });
  // Properties shows the range; Explorer shows it next to the label
  await expect(page.getByTestId('grid-story-range')).toBeVisible();
  await expect(page.getByTestId('grid-story-range').getByLabel('ทุกชั้น')).not.toBeChecked();
  // on another story the line cannot be used by the column command
  await page.keyboard.press('Escape');
  const other = (await state(page, `s.project.stories.find(q => q.id !== "${active}").name`)) as string;
  await page.locator('.story-row').filter({ hasText: other }).locator('.mini').click();
  const beams0 = (await state(page, 's.project.members.length')) as number;
  await cmd.fill(`beam ${g.label} 1 ${g.label} 2`);
  await cmd.press('Enter');
  await expect(page.locator('.cmdpanel .log .msg.error').last()).toContainText(`กริด ${g.label} ใช้เฉพาะชั้น`);
  expect(await state(page, 's.project.members.length')).toBe(beams0);
  // making it "ทุกชั้น" again in Properties
  await page.getByRole('button', { name: /^▸ Grids/ }).click();
  await page.getByRole('button', { name: new RegExp(`^${g.label} `) }).first().click();
  await expect(page.locator('.properties h3')).toHaveText(`GRID ${g.label}`);
  await page.getByTestId('grid-story-range').getByLabel('ทุกชั้น').check();
  expect(await state(page, `s.project.grids.x.find(q => q.label === "${g.label}").storyRange`)).toBeNull();
});
