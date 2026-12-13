/**
 * Founder D-20 (Master 02 final closeout): NOT FOR CONSTRUCTION · NOT STRUCTURALLY VERIFIED on every project,
 * DEMONSTRATION MODEL only on the demonstration model; the notices never cover the project name,
 * the menu bar or the ribbon, also on a narrow window.
 */
import { expect, test, type Locator, type Page } from '@playwright/test';

test.beforeEach(async ({ page }) => {
  page.on('dialog', d => d.dismiss());
  await page.goto('/');
  await expect(page.locator('canvas')).toBeVisible();
});

const box = async (l: Locator) => (await l.boundingBox())!;
const overlap = (a: { x: number; y: number; width: number; height: number }, b: typeof a) =>
  a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;

async function newUserProject(page: Page, description?: string) {
  await page.locator('.ribbon button[title^="New Project"]').click();
  if (description !== undefined) await page.getByLabel('Description').fill(description);
  await page.getByRole('button', { name: 'Create', exact: true }).click();
  await page.keyboard.press('Escape'); // grid dialog that follows
  await expect(page.locator('.titlebar .pname')).toContainText('New Project');
}

test('demonstration model: demo flag + status; user project: status only', async ({ page }) => {
  await expect(page.getByTestId('notice-demo')).toHaveText('DEMONSTRATION MODEL');
  await expect(page.getByTestId('notice-status')).toHaveText('NOT FOR CONSTRUCTION · NOT STRUCTURALLY VERIFIED');
  // assistive technology reads the notice itself, not only the tooltip
  await expect(page.getByTestId('notice-status')).toHaveAccessibleName('NOT FOR CONSTRUCTION · NOT STRUCTURALLY VERIFIED');
  await newUserProject(page);
  await expect(page.getByTestId('notice-demo')).toHaveCount(0);
  await expect(page.getByTestId('notice-status')).toHaveText('NOT FOR CONSTRUCTION · NOT STRUCTURALLY VERIFIED');
});

// review M02-FINAL-m02: the demo flag follows how the project was loaded, never the description text
test('a user project whose description contains the demo text shows no demo flag', async ({ page }) => {
  await newUserProject(page, 'DEMONSTRATION MODEL — NOT FOR CONSTRUCTION. คัดลอกมาจากตัวอย่าง');
  await expect(page.getByTestId('notice-demo')).toHaveCount(0);
  await expect(page.getByTestId('notice-status')).toHaveText('NOT FOR CONSTRUCTION · NOT STRUCTURALLY VERIFIED');
});

for (const size of [{ width: 1440, height: 900 }, { width: 1024, height: 700 }, { width: 375, height: 812 }]) {
  test(`notices do not cover the project name, menu or ribbon at ${size.width}px`, async ({ page }) => {
    await page.setViewportSize(size);
    const name = page.locator('.titlebar .pname'), status = page.getByTestId('notice-status'), demo = page.getByTestId('notice-demo');
    await expect(name).toBeVisible();
    await expect(status).toBeVisible();
    await expect(demo).toBeVisible();
    const [n, s, d] = [await box(name), await box(status), await box(demo)];
    expect(overlap(n, s), 'name vs status').toBe(false);
    expect(overlap(n, d), 'name vs demo').toBe(false);
    // everything in the title bar ends above the menu bar (nothing spills over the menu, ribbon or views)
    const title = await box(page.locator('.titlebar')), menu = await box(page.locator('.menubar'));
    expect(title.y + title.height).toBeLessThanOrEqual(menu.y + 0.5);
    for (const b of [n, s, d]) expect(b.y + b.height).toBeLessThanOrEqual(title.y + title.height + 0.5);
    // nothing runs off the window (review D-20: small screens)
    for (const [label, b] of [['name', n], ['status', s], ['demo', d]] as const) {
      expect(b.x, `${label} left`).toBeGreaterThanOrEqual(0);
      expect(b.x + b.width, `${label} right`).toBeLessThanOrEqual(size.width + 0.5);
    }
    // the status text is fully readable (not clipped)
    expect(await status.evaluate(e => e.scrollWidth <= e.clientWidth + 1)).toBe(true);
  });
}

// CI (Linux) renders the notice wider than Windows: at 375 px the status ran to 394 px (run 49073449432).
// A wider font reproduces that on any machine: the notice must wrap inside the window, not run off it.
test('status notice wraps inside a 375px window even with a wider font', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await page.addStyleTag({ content: '.titlebar .status-flag { font-size: 14px; letter-spacing: .08em; }' });
  const status = page.getByTestId('notice-status');
  await expect(status).toBeVisible();
  const s = await box(status);
  expect(s.x, 'status left').toBeGreaterThanOrEqual(0);
  expect(s.x + s.width, 'status right').toBeLessThanOrEqual(375.5);
  expect(await status.evaluate(e => e.scrollWidth <= e.clientWidth + 1), 'status not clipped').toBe(true);
  const title = await box(page.locator('.titlebar')), menu = await box(page.locator('.menubar'));
  expect(s.y + s.height).toBeLessThanOrEqual(title.y + title.height + 0.5);
  expect(title.y + title.height).toBeLessThanOrEqual(menu.y + 0.5);
});

// Patch 02 screenshot check: a phone opens the app at 375 px from the start (the tests above resize
// after loading). #root had overflow: hidden, which still allows programmatic scrolling: the 605 px wide
// workspace was scrolled ~95 px and the title bar and notices started off-screen (x = -83).
test.describe('opened directly on a 375px window', () => {
  test.use({ viewport: { width: 375, height: 812 } });
  test('notices and project name start inside the window; nothing scrolled the page sideways', async ({ page }) => {
    await page.waitForTimeout(1500); // let the viewport and panels settle as a user would see them
    for (const [label, l] of [['name', page.locator('.titlebar .pname')], ['status', page.getByTestId('notice-status')], ['demo', page.getByTestId('notice-demo')]] as const) {
      const b = await box(l);
      expect(b.x, `${label} left`).toBeGreaterThanOrEqual(0);
      expect(b.x + b.width, `${label} right`).toBeLessThanOrEqual(375.5);
    }
    const scrolled = await page.evaluate(() => [...document.querySelectorAll('*')].filter(e => e.scrollLeft > 0 && !e.closest('.ribbon, .tree, .panel, .props, .table, .tbl, .log')).map(e => `${e.tagName}#${e.id}.${e.className}`));
    expect(scrolled, 'containers scrolled sideways').toEqual([]);
  });
});
