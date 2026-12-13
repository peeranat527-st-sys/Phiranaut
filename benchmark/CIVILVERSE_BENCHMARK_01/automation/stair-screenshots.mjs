// Close-up screenshots of the stair in model/'+(process.argv[2]??'CVP-BM-001_v2_stair.cvp.json')+' (read-only).
import path from 'node:path';
import { BUNDLE, session, startServer, stopServer } from './lib.mjs';
const out = f => path.join(BUNDLE, f);
const { srv, url } = await startServer(5188);
const S = await session(url, out('logs/stair-screenshots.log'));
const { page } = S;
try {
  await page.goto(url); await page.locator('canvas').waitFor();
  await page.locator('.menubar > .menu > button', { hasText: /^File$/ }).click();
  const ch = page.waitForEvent('filechooser'); await page.getByRole('menuitem', { name: 'Open' }).first().click(); await (await ch).setFiles(out('model/'+(process.argv[2]??'CVP-BM-001_v2_stair.cvp.json')+''));
  await page.waitForTimeout(1500);
  await S.activateStory('GROUND-FLOOR');
  await page.locator('.visibility select').selectOption('active');
  await S.cmd('select ' + (process.argv[4] ?? 'B-591')); await S.menu('View', 'Isometric View'); await S.menu('View', 'Fit to View');
  await page.waitForTimeout(800); await page.screenshot({ path: out('screenshots/' + (process.argv[3] ?? 'Stair') + '-3D-GF-filter.png') });
  await S.menu('View', 'Side View'); await S.menu('View', 'Fit to View');
  await page.waitForTimeout(800); await page.screenshot({ path: out('screenshots/' + (process.argv[3] ?? 'Stair') + '-Side-GF-filter.png') });
  await S.menu('View', 'Plan View (2D)');
  { const ps = page.getByLabel('plan story'); const o = await ps.locator('option').allTextContents(); await ps.selectOption({ label: o.find(x => x.includes('GROUND-FLOOR')) }); }
  await page.waitForTimeout(800); await page.screenshot({ path: out('screenshots/' + (process.argv[3] ?? 'Stair') + '-Plan-GF.png') });
} catch (e) { console.error(e.message); } finally { await S.browser.close(); stopServer(srv); }
