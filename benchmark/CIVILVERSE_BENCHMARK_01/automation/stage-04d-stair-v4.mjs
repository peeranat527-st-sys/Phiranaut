// STAGE 04D / v4 (Founder: "fix the limitations" of v3). Built through the UI on a COPY of v1 (v1/v2/v3 unchanged).
// Limitations fixed WITHOUT product source changes:
//   1. stair connected to the main frame: v8 has no split command (BUG-05 / FG-04), so each host member is split MANUALLY
//      through the UI = Edit > Delete the member, then redraw it as two/three members (grid command line or
//      Column / Beam by Coordinates). Member by Coordinates reuses coincident nodes, so the pieces share nodes.
//      - GF stair foot beam on grid ST (A-ST -> B-ST, node at x 0.5 for the flight 1 foot); B-011 / B-014 split at ST
//      - 2F: B-046 split at x 1.7 (flight 2 top); B-032 split at ST, B-047 split at ST, B-025 / B-027 split at S
//        (B-046 / B-047 were floating in v1: DISCONNECTED_MEMBER)
//      - landing beam (old B-050, +1.60) split at x 0.5 / 1.7; columns C-023 (A-3) and C-024 (B-3) GF-2F split at +1.60
//   2. landing double counting removed: each flight continues as a 1.0 m strip across the landing to the landing beam
//      (flight + landing = one strip, the usual dog-leg model); the landing slab only fills the 0.2 m between the strips.
// Not fixable without product changes: step blocks are slabs (geometry only, no load path; their gross volume overlaps
// the waist by half), no stair object (FG-01).
// Input: model/CVP-BM-001.cvp.json (v1). Output: model/CVP-BM-001_v4_stair.cvp.json
import path from 'node:path';
import { writeFileSync } from 'node:fs';
import { BUNDLE, session, startServer, stopServer } from './lib.mjs';
const out = f => path.join(BUNDLE, f);
const { srv, url } = await startServer(5190);
const S = await session(url, out('logs/stage-04d-stair-v4-automation.log'));
const { page } = S; const log = []; const t0 = Date.now();
const counts = async () => (await S.counts()).match(/Nodes \d+ · Columns \d+ · Beams \d+/)[0];
try {
  await page.goto(url); await page.locator('canvas').waitFor();
  await page.locator('.menubar > .menu > button', { hasText: /^File$/ }).click();
  const ch = page.waitForEvent('filechooser'); await page.getByRole('menuitem', { name: 'Open' }).first().click(); await (await ch).setFiles(out('model/CVP-BM-001.cvp.json'));
  await page.waitForTimeout(1500);
  log.push('OPEN v1: ' + await counts());
  // section ST1
  await S.menu('Assign', 'Section');
  const xd = S.dialog('Section Library');
  await xd.getByTestId('sec-shape').selectOption('rect');
  await xd.getByTestId('sec-name').fill('ST1 RC stair waist strip 1000x150');
  await xd.getByTestId('sec-dim-b').fill('1000'); await xd.getByTestId('sec-dim-h').fill('150');
  await xd.getByTestId('sec-material').selectOption({ label: 'Concrete fc′ 240 ksc cylinder (SAMPLE)' });
  let n = await S.snapshot(); await xd.getByTestId('sec-add').click(); log.push('SECTION ST1: ' + (await S.messagesSince(n)).join(' | '));
  await S.close();
  // 1. delete the host members that must be split (Edit > Delete, one at a time)
  for (const id of ['B-011', 'B-014', 'B-025', 'B-027', 'B-032', 'B-046', 'B-047', 'B-050', 'C-023', 'C-024']) {
    await S.cmd('select ' + id); n = await S.snapshot(); const dl = S.dialogs.length;
    await S.menu('Edit', 'Delete'); await page.waitForTimeout(150);
    log.push(`DELETE ${id}: ` + (await S.messagesSince(n)).join(' | ') + (S.dialogs.length > dl ? ' | dialog: ' + S.dialogs.slice(dl).join(' / ') : '') + ' -> ' + await counts());
  }
  // 2. redraw the grid-to-grid pieces with the command line (story, section, cardinal point as the original beams)
  const grid = async (story, beamSec, list) => {
    await S.activateStory(story); await S.drawSections(null, beamSec);
    for (const b of list) log.push(`${story} beam ${b} [${beamSec}]: ` + (await S.cmd('beam ' + b)).join(' | '));
  };
  await grid('GROUND-FLOOR', 'B1 RC 200x400', ['A 2 A ST', 'A ST A 3', 'B 2 B ST', 'B ST B 3']);
  await grid('SECOND-FLOOR', 'B2 RC 200x450', ['A 2 A ST', 'A ST A 3', 'A 2 S 2', 'S 2 B 2', 'A 3 S 3', 'S 3 B 3']);
  await grid('SECOND-FLOOR', 'B1 RC 200x400', ['S 2 S ST', 'S ST S 3']);
  // 3. off-grid pieces by coordinates
  const byCoord = [
    ['Column', 'C2 RC 300x300', [
      ['C-023 lower (A-3 GF -> landing)', [0, 8, 0], [0, 8, 1.6]], ['C-023 upper (A-3 landing -> 2F)', [0, 8, 1.6], [0, 8, 3.2]],
      ['C-024 lower (B-3 GF -> landing)', [4, 8, 0], [4, 8, 1.6]], ['C-024 upper (B-3 landing -> 2F)', [4, 8, 1.6], [4, 8, 3.2]]]],
    ['Beam', 'B1 RC 200x400', [
      ['GF STAIR FOOT BEAM A-ST -> foot', [0, 5, 0], [0.5, 5, 0]], ['GF STAIR FOOT BEAM foot -> B-ST', [0.5, 5, 0], [4, 5, 0]],
      ['2F B-046 A-ST -> flight 2 top', [0, 5, 3.2], [1.7, 5, 3.2]], ['2F B-046 flight 2 top -> S-ST', [1.7, 5, 3.2], [2.2, 5, 3.2]],
      ['LANDING BEAM A-3 -> strip 1', [0, 8, 1.6], [0.5, 8, 1.6]], ['LANDING BEAM strip 1 -> strip 2', [0.5, 8, 1.6], [1.7, 8, 1.6]],
      ['LANDING BEAM strip 2 -> B-3', [1.7, 8, 1.6], [4, 8, 1.6]]]],
    ['Beam', 'ST1 RC stair waist strip 1000x150', [
      ['FLIGHT 1 (GF foot -> landing edge)', [0.5, 5, 0], [0.5, 7, 1.6]], ['FLIGHT 1 landing strip (-> landing beam)', [0.5, 7, 1.6], [0.5, 8, 1.6]],
      ['FLIGHT 2 landing strip (landing beam ->)', [1.7, 8, 1.6], [1.7, 7, 1.6]], ['FLIGHT 2 (landing edge -> 2F beam)', [1.7, 7, 1.6], [1.7, 5, 3.2]]]],
  ];
  for (const [kind, sec, list] of byCoord) {
    await S.menu('Model', 'Column / Beam by Coordinates');
    const d = S.dialog('Create Column / Beam by Coordinates');
    await d.getByLabel(kind, { exact: true }).check();
    const sel = d.locator('select'); const opts = await sel.locator('option').allTextContents();
    await sel.selectOption({ label: opts.find(o => o.startsWith(sec)) });
    const start = d.locator('.row').filter({ hasText: 'Start' }), end = d.locator('.row').filter({ hasText: 'End' });
    for (const [label, a, b] of list) {
      for (const [r, v] of [[start, a], [end, b]]) for (const [i, k] of ['X', 'Y', 'Z'].entries()) await r.getByLabel(k).fill(String(v[i]));
      n = await S.snapshot(); await d.getByRole('button', { name: 'สร้าง' }).click(); await page.waitForTimeout(200);
      log.push(`${kind} ${label} [${sec}] (${a}) -> (${b}): ` + (await S.messagesSince(n)).join(' | '));
    }
    await S.close();
  }
  // 4. slabs: landing infill between the two strips + 9 + 9 step blocks (as v3)
  const slab = async (label, t, top, poly) => {
    await S.menu('Model', 'Slab');
    const bd = S.dialog('Slab — พื้น');
    await bd.getByTestId('slab-story').selectOption({ label: 'GROUND-FLOOR' });
    await bd.getByTestId('slab-kind-castInPlace').check();
    await bd.getByTestId('slab-thickness').fill(String(t));
    await bd.getByLabel('ระดับหลังพื้นจากชั้น').fill(top);
    await bd.getByTestId('slab-mode-polygon').check();
    await bd.getByTestId('slab-poly-text').fill(poly.map(p => p.join(', ')).join('\n'));
    n = await S.snapshot(); await bd.getByTestId('slab-create').click(); await page.waitForTimeout(150);
    log.push(`${label}: ` + (await S.messagesSince(n)).join(' | '));
    if (await bd.isVisible()) await S.close();
  };
  await slab('LANDING INFILL between strips X1.0-1.2 Y7-8 +1.600 t150', 150, '1600', [[1.0, 7], [1.2, 7], [1.2, 8], [1.0, 8]]);
  const R = 1600 / 9, G = 2.0 / 9, f4 = v => v.toFixed(4);
  for (const [flight, x0, x1, ys, dir, z0] of [[1, 0, 1.0, 5.0, 1, 0], [2, 1.2, 2.2, 7.0, -1, 1600]]) {
    for (let j = 1; j <= 9; j++) {
      const ya = ys + dir * G * (j - 1), yb = ys + dir * G * j, top = z0 + R * j;
      const [y0, y1] = ya < yb ? [ya, yb] : [yb, ya];
      await slab(`STEP F${flight}-${j} y ${f4(y0)}-${f4(y1)} top ${(top / 1000).toFixed(4)}`, 178, top.toFixed(1), [[x0, f4(y0)], [x1, f4(y0)], [x1, f4(y1)], [x0, f4(y1)]]);
    }
  }
  log.push('VALIDATION ' + JSON.stringify(await S.validationCounts()));
  log.push('COUNTS ' + await counts());
  await S.menu('Analyze', 'Validation Results');
  writeFileSync(out('logs/validation-v4-stair.txt'), await page.getByRole('dialog').first().innerText()); await S.close();
  await S.exportTo(out('model/CVP-BM-001_v4_stair.cvp.json'));
} catch (e) { log.push('ERROR ' + e.message); console.error(e.message); }
finally {
  log.push(`automation seconds ${((Date.now() - t0) / 1000).toFixed(1)}, UI actions ~${S.steps}`, 'browser dialogs: ' + S.dialogs.join(' / '));
  writeFileSync(out('logs/stage-04d-stair-v4-result.txt'), log.join('\n') + '\n'); console.log(log.join('\n'));
  await S.browser.close(); stopServer(srv);
}
