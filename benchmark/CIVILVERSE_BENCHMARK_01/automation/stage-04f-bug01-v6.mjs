// STAGE 04F / v6 (Founder: "fix BUG-01, the carport posts"). Opens v5 and fixes the MODEL through the UI only. The
// Steel Roof generator defect itself (product source) is NOT changed: that stays BUG-01 for the product.
//   - delete the duplicate steel posts C-045 / C-046 (SHS 75x75, R-PIN) that lie inside the RC columns C-031 / C-032
//   - split C-031 (A-1) and C-032 (B-1), C1 RC 250x250, 2F +3.20 -> ROOF +6.40, at the carport ridge node level
//     z = 4.169798393896557 m (N-289 / N-294) by Delete + Column by Coordinates, so the roof framing that meets there
//     (B-464/B-465/B-479/B-480/B-589 and B-469/B-470) frames into a real column node
// Input: model/CVP-BM-001_v5.cvp.json (unchanged). Output: model/CVP-BM-001_v6.cvp.json
import path from 'node:path';
import { writeFileSync } from 'node:fs';
import { BUNDLE, session, startServer, stopServer } from './lib.mjs';
const out = f => path.join(BUNDLE, f);
const { srv, url } = await startServer(5192);
const S = await session(url, out('logs/stage-04f-bug01-v6-automation.log'));
const { page } = S; const log = []; const t0 = Date.now();
const counts = async () => (await S.counts()).match(/Nodes \d+ · Columns \d+ · Beams \d+/)[0];
const ZR = '4.169798393896557';
try {
  await page.goto(url); await page.locator('canvas').waitFor();
  await page.locator('.menubar > .menu > button', { hasText: /^File$/ }).click();
  const ch = page.waitForEvent('filechooser'); await page.getByRole('menuitem', { name: 'Open' }).first().click(); await (await ch).setFiles(out('model/CVP-BM-001_v5.cvp.json'));
  await page.waitForTimeout(1500);
  log.push('OPEN v5: ' + await counts() + ' VALIDATION ' + JSON.stringify(await S.validationCounts()));
  let n;
  for (const id of ['C-045', 'C-046', 'C-031', 'C-032']) {
    await S.cmd('select ' + id); n = await S.snapshot(); const dl = S.dialogs.length;
    await S.menu('Edit', 'Delete'); await page.waitForTimeout(150);
    log.push(`DELETE ${id}: ` + (await S.messagesSince(n)).join(' | ') + (S.dialogs.length > dl ? ' | dialog: ' + S.dialogs.slice(dl).join(' / ') : '') + ' -> ' + await counts());
  }
  await S.menu('Model', 'Column / Beam by Coordinates');
  const d = S.dialog('Create Column / Beam by Coordinates');
  await d.getByLabel('Column', { exact: true }).check();
  const sel = d.locator('select'); const opts = await sel.locator('option').allTextContents();
  await sel.selectOption({ label: opts.find(o => o.startsWith('C1 RC 250x250')) });
  const start = d.locator('.row').filter({ hasText: 'Start' }), end = d.locator('.row').filter({ hasText: 'End' });
  for (const [label, a, b] of [
    ['C-031 lower (A-1 2F -> carport ridge node)', [0, 0, 3.2], [0, 0, ZR]], ['C-031 upper (A-1 ridge node -> ROOF)', [0, 0, ZR], [0, 0, 6.4]],
    ['C-032 lower (B-1 2F -> carport ridge node)', [4, 0, 3.2], [4, 0, ZR]], ['C-032 upper (B-1 ridge node -> ROOF)', [4, 0, ZR], [4, 0, 6.4]]]) {
    for (const [r, v] of [[start, a], [end, b]]) for (const [i, k] of ['X', 'Y', 'Z'].entries()) await r.getByLabel(k).fill(String(v[i]));
    n = await S.snapshot(); await d.getByRole('button', { name: 'สร้าง' }).click(); await page.waitForTimeout(200);
    log.push(`Column ${label} [C1] (${a}) -> (${b}): ` + (await S.messagesSince(n)).join(' | ') + ' -> ' + await counts());
  }
  await S.close();
  log.push('VALIDATION ' + JSON.stringify(await S.validationCounts()));
  log.push('COUNTS ' + await counts());
  await S.menu('Analyze', 'Validation Results');
  writeFileSync(out('logs/validation-v6.txt'), await page.getByRole('dialog').first().innerText()); await S.close();
  await S.activateStory('SECOND-FLOOR');
  await S.cmd('select C-052'); await S.menu('View', 'Isometric View'); await S.menu('View', 'Fit to View');
  await page.waitForTimeout(800); await page.screenshot({ path: out('screenshots/stage-04f-v6-iso.png') });
  await S.exportTo(out('model/CVP-BM-001_v6.cvp.json'));
} catch (e) { log.push('ERROR ' + e.message); console.error(e.message); }
finally {
  log.push(`automation seconds ${((Date.now() - t0) / 1000).toFixed(1)}, UI actions ~${S.steps}`, 'browser dialogs: ' + S.dialogs.join(' / '));
  writeFileSync(out('logs/stage-04f-bug01-v6-result.txt'), log.join('\n') + '\n'); console.log(log.join('\n'));
  await S.browser.close(); stopServer(srv);
}
