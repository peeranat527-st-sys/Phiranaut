// STAGE 04E / v5 (Founder: connect B-048 / B-049 the same way). Opens v4 through File > Open and splits the two 2F host
// beams MANUALLY through the UI (v8 has no split command, BUG-05 / FG-04): Edit > Delete, then redraw as two pieces.
//   - B-028 2F B3-C3 (B2) -> pieces split at x 6.0 (start of B-048)   [Column / Beam by Coordinates]
//   - B-039 2F C3-C4 (B2) -> pieces split at grid WB (end of B-049)    [grid command line]
// B-048 / B-049 themselves are not touched. Input: model/CVP-BM-001_v4_stair.cvp.json (unchanged). Output: v5.
import path from 'node:path';
import { writeFileSync } from 'node:fs';
import { BUNDLE, session, startServer, stopServer } from './lib.mjs';
const out = f => path.join(BUNDLE, f);
const { srv, url } = await startServer(5191);
const S = await session(url, out('logs/stage-04e-wb-v5-automation.log'));
const { page } = S; const log = []; const t0 = Date.now();
const counts = async () => (await S.counts()).match(/Nodes \d+ · Columns \d+ · Beams \d+/)[0];
try {
  await page.goto(url); await page.locator('canvas').waitFor();
  await page.locator('.menubar > .menu > button', { hasText: /^File$/ }).click();
  const ch = page.waitForEvent('filechooser'); await page.getByRole('menuitem', { name: 'Open' }).first().click(); await (await ch).setFiles(out('model/CVP-BM-001_v4_stair.cvp.json'));
  await page.waitForTimeout(1500);
  log.push('OPEN v4: ' + await counts() + ' VALIDATION ' + JSON.stringify(await S.validationCounts()));
  let n;
  for (const id of ['B-028', 'B-039']) {
    await S.cmd('select ' + id); n = await S.snapshot();
    await S.menu('Edit', 'Delete'); await page.waitForTimeout(150);
    log.push(`DELETE ${id}: ` + (await S.messagesSince(n)).join(' | ') + ' -> ' + await counts());
  }
  await S.activateStory('SECOND-FLOOR'); await S.drawSections(null, 'B2 RC 200x450');
  for (const b of ['C 3 C WB', 'C WB C 4']) log.push(`SECOND-FLOOR beam ${b} [B2]: ` + (await S.cmd('beam ' + b)).join(' | '));
  await S.menu('Model', 'Column / Beam by Coordinates');
  const d = S.dialog('Create Column / Beam by Coordinates');
  await d.getByLabel('Beam', { exact: true }).check();
  const sel = d.locator('select'); const opts = await sel.locator('option').allTextContents();
  await sel.selectOption({ label: opts.find(o => o.startsWith('B2 RC 200x450')) });
  const start = d.locator('.row').filter({ hasText: 'Start' }), end = d.locator('.row').filter({ hasText: 'End' });
  for (const [label, a, b] of [['B-028 piece B3 -> B-048 start', [4, 8, 3.2], [6, 8, 3.2]], ['B-028 piece B-048 start -> C3', [6, 8, 3.2], [8, 8, 3.2]]]) {
    for (const [r, v] of [[start, a], [end, b]]) for (const [i, k] of ['X', 'Y', 'Z'].entries()) await r.getByLabel(k).fill(String(v[i]));
    n = await S.snapshot(); await d.getByRole('button', { name: 'สร้าง' }).click(); await page.waitForTimeout(200);
    log.push(`Beam ${label} [B2] (${a}) -> (${b}): ` + (await S.messagesSince(n)).join(' | '));
  }
  await S.close();
  log.push('VALIDATION ' + JSON.stringify(await S.validationCounts()));
  log.push('COUNTS ' + await counts());
  await S.menu('Analyze', 'Validation Results');
  writeFileSync(out('logs/validation-v5.txt'), await page.getByRole('dialog').first().innerText()); await S.close();
  await S.cmd('select B-048'); await S.menu('View', 'Isometric View'); await S.menu('View', 'Fit to View');
  await page.waitForTimeout(800); await page.screenshot({ path: out('screenshots/stage-04e-v5-iso.png') });
  await S.exportTo(out('model/CVP-BM-001_v5.cvp.json'));
} catch (e) { log.push('ERROR ' + e.message); console.error(e.message); }
finally {
  log.push(`automation seconds ${((Date.now() - t0) / 1000).toFixed(1)}, UI actions ~${S.steps}`, 'browser dialogs: ' + S.dialogs.join(' / '));
  writeFileSync(out('logs/stage-04e-wb-v5-result.txt'), log.join('\n') + '\n'); console.log(log.join('\n'));
  await S.browser.close(); stopServer(srv);
}
