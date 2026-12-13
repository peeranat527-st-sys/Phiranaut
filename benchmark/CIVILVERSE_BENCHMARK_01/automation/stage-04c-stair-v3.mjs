// STAGE 04C / v3 (Founder request after viewing v2: analytical lines to the landing centreline): add the RC stair to a COPY of CVP-BM-001 through the UI.
// v8 has no stair object and no inclined slab. The stair is represented by:
//   - section ST1 = RC rect 1000 x 150 (flight width x waist thickness, Part 09 ST1) used as INCLINED BEAM STRIPS
//     (analytical-equivalent representation of a waist slab, NOT a stair object, NOT a horizontal slab substitute)
//   - a landing slab 150 mm at +1.60 (GROUND-FLOOR + 1600 mm) X 0-2.2, Y 7-8 (a landing is horizontal)
//   - horizontal landing links from each flight end (landing edge y 7.0) to the landing centreline y 7.5, and a landing
//     strip along the centreline: all lie inside the landing slab footprint, top flush at +1.60 (cardinal point 8)
// Input: model/CVP-BM-001.cvp.json (v1, unchanged). Output: model/CVP-BM-001_v3_stair.cvp.json
import path from 'node:path';
import { writeFileSync } from 'node:fs';
import { BUNDLE, session, startServer, stopServer } from './lib.mjs';
const out = f => path.join(BUNDLE, f);
const { srv, url } = await startServer(5189);
const S = await session(url, out('logs/stage-04c-stair-v3-automation.log'));
const { page } = S; const log = []; const t0 = Date.now();
try {
  await page.goto(url); await page.locator('canvas').waitFor();
  await page.locator('.menubar > .menu > button', { hasText: /^File$/ }).click();
  const ch = page.waitForEvent('filechooser'); await page.getByRole('menuitem', { name: 'Open' }).first().click(); await (await ch).setFiles(out('model/CVP-BM-001.cvp.json'));
  await page.waitForTimeout(1500);
  // section ST1
  await S.menu('Assign', 'Section');
  const xd = S.dialog('Section Library');
  await xd.getByTestId('sec-shape').selectOption('rect');
  await xd.getByTestId('sec-name').fill('ST1 RC stair waist strip 1000x150');
  await xd.getByTestId('sec-dim-b').fill('1000'); await xd.getByTestId('sec-dim-h').fill('150');
  await xd.getByTestId('sec-material').selectOption({ label: 'Concrete fc′ 240 ksc cylinder (SAMPLE)' });
  let n = await S.snapshot(); await xd.getByTestId('sec-add').click(); log.push('SECTION ST1: ' + (await S.messagesSince(n)).join(' | '));
  await S.close();
  // members by coordinates (flight 1, landing strip, flight 2)
  const members = [
    ['FLIGHT 1 (9 risers, GF ±0.00 -> landing edge +1.60)', [0.5, 5.0, 0.0], [0.5, 7.0, 1.6]],
    ['LANDING LINK 1 (flight 1 end -> landing centreline y 7.5)', [0.5, 7.0, 1.6], [0.5, 7.5, 1.6]],
    ['LANDING STRIP on landing centreline y 7.5', [0.5, 7.5, 1.6], [1.7, 7.5, 1.6]],
    ['LANDING LINK 2 (landing centreline -> flight 2 start)', [1.7, 7.5, 1.6], [1.7, 7.0, 1.6]],
    ['FLIGHT 2 (9 risers, landing edge +1.60 -> 2F +3.20)', [1.7, 7.0, 1.6], [1.7, 5.0, 3.2]],
  ];
  await S.menu('Model', 'Column / Beam by Coordinates');
  const d = S.dialog('Create Column / Beam by Coordinates');
  await d.getByLabel('Beam').check();
  const sel = d.locator('select'); const opts = await sel.locator('option').allTextContents();
  await sel.selectOption({ label: opts.find(o => o.startsWith('ST1 RC stair')) });
  const start = d.locator('.row').filter({ hasText: 'Start' }), end = d.locator('.row').filter({ hasText: 'End' });
  for (const [label, a, b] of members) {
    for (const [r, v] of [[start, a], [end, b]]) for (const [i, k] of ['X', 'Y', 'Z'].entries()) await r.getByLabel(k).fill(String(v[i]));
    n = await S.snapshot(); await d.getByRole('button', { name: 'สร้าง' }).click(); await page.waitForTimeout(200);
    log.push(`${label} (${a}) -> (${b}): ` + (await S.messagesSince(n)).join(' | '));
  }
  await S.close();
  // landing slab
  await S.menu('Model', 'Slab');
  const sd = S.dialog('Slab — พื้น');
  await sd.getByTestId('slab-story').selectOption({ label: 'GROUND-FLOOR' });
  await sd.getByTestId('slab-kind-castInPlace').check();
  await sd.getByTestId('slab-thickness').fill('150');
  await sd.getByLabel('ระดับหลังพื้นจากชั้น').fill('1600');
  await sd.getByTestId('slab-mode-polygon').check();
  await sd.getByTestId('slab-poly-text').fill('0, 7\n2.2, 7\n2.2, 8\n0, 8');
  n = await S.snapshot(); await sd.getByTestId('slab-create').click(); await page.waitForTimeout(300);
  log.push('LANDING SLAB GF+1600 t=150 X0-2.2 Y7-8: ' + (await S.messagesSince(n)).join(' | '));
  if (await sd.isVisible()) await S.close();
  // STEP BLOCKS (risers / treads): 9 risers x 177.8 mm and 9 goings x 222.2 mm per flight (2.0 m / 9), tread 9 is flush
  // with the landing (flight 1) / the 2F floor (flight 2). Each step = a 1.0 m wide slab block, top at the tread level,
  // thickness 178 mm (one riser). Inner corners of the steps lie on the waist top line (= analytical line, cardinal point 8).
  // Slabs are not analytical elements: the blocks add geometry/quantity only (gross volume = 2 x the true step triangle).
  const R = 1600 / 9, G = 2.0 / 9, f4 = v => v.toFixed(4);
  for (const [flight, x0, x1, ys, dir, z0] of [[1, 0, 1.0, 5.0, 1, 0], [2, 1.2, 2.2, 7.0, -1, 1600]]) {
    for (let j = 1; j <= 9; j++) {
      const ya = ys + dir * G * (j - 1), yb = ys + dir * G * j, top = z0 + R * j;
      const [y0, y1] = ya < yb ? [ya, yb] : [yb, ya];
      await S.menu('Model', 'Slab');
      const bd = S.dialog('Slab — พื้น');
      await bd.getByTestId('slab-story').selectOption({ label: 'GROUND-FLOOR' });
      await bd.getByTestId('slab-kind-castInPlace').check();
      await bd.getByTestId('slab-thickness').fill('178');
      await bd.getByLabel('ระดับหลังพื้นจากชั้น').fill(top.toFixed(1));
      await bd.getByTestId('slab-mode-polygon').check();
      await bd.getByTestId('slab-poly-text').fill(`${x0}, ${f4(y0)}
${x1}, ${f4(y0)}
${x1}, ${f4(y1)}
${x0}, ${f4(y1)}`);
      n = await S.snapshot(); await bd.getByTestId('slab-create').click(); await page.waitForTimeout(150);
      log.push(`STEP F${flight}-${j} x ${x0}-${x1} y ${f4(y0)}-${f4(y1)} top ${(top / 1000).toFixed(4)} m: ` + (await S.messagesSince(n)).join(' | '));
      if (await bd.isVisible()) await S.close();
    }
  }
  log.push('VALIDATION ' + JSON.stringify(await S.validationCounts()));
  log.push('STATUS ' + (await S.counts()).replace(/\s+/g, ' '));
  await S.menu('View', 'Isometric View'); await S.menu('View', 'Fit to View'); await page.waitForTimeout(700);
  await page.screenshot({ path: out('screenshots/stage-04c-stair-v3-iso.png') });
  await S.menu('View', 'Elevation View (2D)');
  { const es = page.getByLabel('elevation grid'); const o = await es.locator('option').allTextContents(); await es.selectOption({ label: o.find(x => /Grid S/.test(x)) ?? o[0] }); }
  await page.waitForTimeout(500); await page.screenshot({ path: out('screenshots/stage-04c-stair-v3-elevation-gridS.png') });
  await S.menu('View', 'Elevation View (2D)');
  await S.menu('Analyze', 'Validation Results');
  writeFileSync(out('logs/validation-v3-stair.txt'), await page.getByRole('dialog').first().innerText()); await S.close();
  await S.exportTo(out('model/CVP-BM-001_v3_stair.cvp.json'));
} catch (e) { log.push('FATAL ' + e.message.split('\n')[0]); S.log('FATAL ' + e.stack); }
finally {
  log.push('automation seconds ' + ((Date.now() - t0) / 1000).toFixed(1) + ', UI actions ~' + S.steps);
  writeFileSync(out('logs/stage-04c-stair-v3-result.txt'), log.join('\n')); await S.browser.close(); stopServer(srv); console.log(log.join('\n'));
}
