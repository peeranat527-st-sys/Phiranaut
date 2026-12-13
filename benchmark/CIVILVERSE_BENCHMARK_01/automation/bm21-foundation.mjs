// BM-21 (added): Stage 06 capability probe — Model › Foundation on a COPY, app SAMPLE defaults unchanged
// (pile cap, driven square 220 mm, 12 m, 4 piles). Not part of the benchmark model (Mode A). Values are NOT a design.
import path from 'node:path';
import { writeFileSync } from 'node:fs';
import { BUNDLE, session, startServer, stopServer } from './lib.mjs';
const out = f => path.join(BUNDLE, f);
const { srv, url } = await startServer(5185);
const S = await session(url, out('logs/bm21-automation.log'));
const { page } = S;
const r = {};
try {
  await page.goto(url); await page.locator('canvas').waitFor();
  await page.locator('.menubar > .menu > button', { hasText: /^File$/ }).click();
  const ch = page.waitForEvent('filechooser'); await page.getByRole('menuitem', { name: 'Open' }).first().click(); await (await ch).setFiles(out('model/CVP-BM-001.cvp.json'));
  await page.waitForTimeout(1500);
  const before = await S.snapshot();
  await S.menu('Model', 'Foundation');
  const d = page.getByRole('dialog', { name: /Foundation/ });
  r.dialogText = (await d.innerText()).replace(/\s+/g, ' ');
  await d.getByTestId('fd-create').click(); await page.waitForTimeout(500);
  r.messages = await S.messagesSince(before);
  r.validation = await S.validationCounts();
  r.status = await S.counts();
  await S.menu('View', 'Isometric View'); await S.menu('View', 'Fit to View'); await page.waitForTimeout(700);
  await page.screenshot({ path: out('screenshots/BM-21-Foundation-probe.png') });
  await S.exportTo(out('model/bm/BM-21.cvp.json'));
} catch (e) { r.error = e.message.split('\n')[0]; S.log('FATAL ' + e.stack); }
finally { writeFileSync(out('logs/bm21-result.json'), JSON.stringify(r, null, 1)); await S.browser.close(); stopServer(srv); console.log(JSON.stringify(r, null, 1)); }
