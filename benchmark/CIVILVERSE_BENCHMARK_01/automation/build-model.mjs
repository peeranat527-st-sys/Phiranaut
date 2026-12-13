// Builds BENCHMARK PROJECT 01 (CVP-BM-001) through the CIVILVERSE PRO user interface, stage by stage.
// Run from anywhere:  node automation/build-model.mjs
// Output: model/stage-0N.cvp.json (File › Export Project (JSON) after every stage), model/CVP-BM-001.cvp.json,
//         logs/build-automation.log, logs/build-summary.json, screenshots/build-*.png
import path from 'node:path';
import { writeFileSync } from 'node:fs';
import { BUNDLE, session, startServer, stopServer } from './lib.mjs';

const PORT = 5181;
const out = f => path.join(BUNDLE, f);
const { srv, url } = await startServer(PORT);
const S = await session(url, out('logs/build-automation.log'));
const { page } = S;
const stages = [];
let stageStart = Date.now(), stageSteps = 0;
const problems = [];
async function endStage(n, title) {
  const file = out(`model/stage-0${n}.cvp.json`);
  await S.exportTo(file);
  const v = await S.validationCounts();
  stages.push({ stage: n, title, automationSeconds: +((Date.now() - stageStart) / 1000).toFixed(1), automationUiActions: S.steps - stageSteps, status: await S.counts(), validation: v });
  S.log(`=== STAGE ${n} ${title} · validation ${JSON.stringify(v)}`);
  await page.screenshot({ path: out(`screenshots/build-stage-0${n}.png`) });
  stageStart = Date.now(); stageSteps = S.steps;
}
async function expectOk(msgs, what) {
  const bad = msgs.filter(m => m.startsWith('error') || m.startsWith('warning'));
  if (bad.length) problems.push({ what, messages: bad });
}

try {
  await page.goto(url);
  await page.locator('canvas').waitFor();
  // ================================================================ STAGE 01 — project setup
  await page.locator('button[title^="New Project"]').click(); S.steps++;
  const np = S.dialog('New Project');
  await np.getByLabel('Project Name').fill('CIVILVERSE PRO BENCHMARK PROJECT 01 — TWO-STOREY RESIDENTIAL HOUSE');
  await np.getByLabel('Project Number').fill('CVP-BM-001');
  await np.getByLabel('Description').fill('BENCHMARK MODEL · PRELIMINARY MEMBER SIZES · NOT STRUCTURALLY VERIFIED · NOT FOR CONSTRUCTION. Benchmark assumptions only (Master Prompt 03A); sizes are not designed; materials are sample data.');
  await np.getByLabel('Client Name').fill('— (benchmark, no client)');
  await np.getByLabel('Project Location').fill('Thailand (hypothetical housing-estate lot)');
  await np.getByLabel('Engineer').fill('— (not engineer-verified)');
  S.steps += 6;
  await np.getByRole('button', { name: 'Create' }).click(); S.steps++;
  // Grid dialog opens by itself after Create
  const gd = S.dialog('Grid System');
  await gd.getByLabel(/แกน X/).fill('4, 4');
  await gd.getByLabel(/แกน Y/).fill('4, 4, 4');
  await gd.getByRole('button', { name: 'สร้างกริด' }).click(); S.steps += 3;
  // secondary grids (label, axis, coord in m)
  const secondary = [['x', '2.2', 'S'], ['x', '5.6', 'P'], ['y', '-5.5', 'CP'], ['y', '-1.5', 'BL'], ['y', '5', 'ST'], ['y', '10.5', 'WB'], ['y', '14', 'LD']];
  for (const [ax, c, l] of secondary) {
    const row = gd.locator('.row').filter({ has: page.getByPlaceholder(/พิกัด/) });
    await row.locator('select').selectOption(ax);
    await row.getByPlaceholder(/พิกัด/).fill(c);
    await row.getByPlaceholder('ชื่อ (อัตโนมัติ)').fill(l);
    await row.getByRole('button', { name: 'เพิ่ม' }).click(); S.steps += 4;
  }
  await page.screenshot({ path: out('screenshots/dialog-grid.png') });
  await S.close();
  // units: keep the SI preset (m, kN, MPa); record what the dialog shows
  await S.menu('Tools', 'Units & Tolerance');
  await page.screenshot({ path: out('screenshots/dialog-units.png') });
  S.log('UNITS preset: ' + await S.dialog('Units & Tolerance').getByTestId('unit-preset').textContent());
  await S.close();
  // stories
  await S.menu('Model', 'Story');
  const sd = S.dialog('Story Levels');
  for (const [n, e] of [['BASE-SUPPORT', '-1.00'], ['GROUND-FLOOR', '0'], ['SECOND-FLOOR', '3.2'], ['ROOF-SUPPORT', '6.4']]) {
    await sd.getByPlaceholder(/ชื่อ เช่น/).fill(n); await sd.getByPlaceholder(/ระดับ/).fill(e);
    await sd.getByRole('button', { name: 'เพิ่ม', exact: true }).click(); S.steps += 3;
  }
  await page.screenshot({ path: out('screenshots/dialog-story.png') });
  await S.close();
  // materials (all are created as SAMPLE by the app; values are benchmark assumptions, see MODEL_ASSUMPTIONS.md)
  await S.menu('Assign', 'Material');
  const md = S.dialog('Material Library');
  const mats = [
    ['concrete', 'Concrete fc′ 240 ksc cylinder (SAMPLE)', '', '23.536', '', '22801'],
    ['rebar', 'SD40 deformed bar (SAMPLE)', 'SD40', '392.27', '558.98', '200000'],
    ['rebar', 'SR24 round bar (SAMPLE)', 'SR24', '235.36', '382.46', '200000'],
    ['steel', 'Structural steel SS400 (SAMPLE)', 'SS400', '245', '400', '200000'],
  ];
  for (const [kind, name, grade, a, b, E] of mats) {
    const row = md.locator('.row').filter({ has: page.getByPlaceholder('Name') });
    await row.locator('select').selectOption(kind);
    await row.getByPlaceholder('Name', { exact: true }).fill(name);
    if (kind !== 'concrete') { await row.getByPlaceholder('Grade', { exact: true }).fill(grade); await row.getByPlaceholder('fu', { exact: true }).fill(b); }
    await row.getByPlaceholder(kind === 'concrete' ? 'fc′' : 'fy', { exact: true }).fill(a);
    await row.getByPlaceholder('E', { exact: true }).fill(E);
    await row.getByRole('button', { name: 'เพิ่ม' }).click(); S.steps += 6;
  }
  await page.screenshot({ path: out('screenshots/dialog-material.png') });
  await S.close();
  // RC sections
  await S.menu('Assign', 'Section');
  const xd = S.dialog('Section Library');
  for (const [n, b, h] of [['C1 RC 250x250', 250, 250], ['C2 RC 300x300', 300, 300], ['B1 RC 200x400', 200, 400], ['B2 RC 200x450', 200, 450], ['B3 RC 250x500', 250, 500]]) {
    await xd.getByTestId('sec-shape').selectOption('rect');
    await xd.getByTestId('sec-name').fill(n);
    await xd.getByTestId('sec-dim-b').fill(String(b)); await xd.getByTestId('sec-dim-h').fill(String(h));
    await xd.getByTestId('sec-material').selectOption({ label: 'Concrete fc′ 240 ksc cylinder (SAMPLE)' });
    await xd.getByTestId('sec-add').click(); S.steps += 6;
  }
  await page.screenshot({ path: out('screenshots/dialog-section.png') });
  await S.close();
  await endStage(1, 'Project setup: project info, units, grid, story, material, section');

  // ================================================================ STAGE 02 — ground floor
  // columns BASE-SUPPORT -> GROUND-FLOOR (stubs from the assumed support level)
  await S.activateStory('GROUND-FLOOR');
  await S.drawSections('C2 RC 300x300', 'B1 RC 200x400');
  const mainCols = ['A 1', 'B 1', 'P 1', 'C 1', 'A 2', 'B 2', 'C 2', 'A 3', 'B 3', 'C 3', 'A 4', 'B 4', 'C 4'];
  const carportCols = ['A CP', 'P CP'];
  for (const g of mainCols) await expectOk(await S.cmd('column ' + g), 'GF stub column ' + g);
  await S.drawSections('C1 RC 250x250');
  for (const g of carportCols) await expectOk(await S.cmd('column ' + g), 'GF stub column ' + g);
  // ground beams (คานคอดิน) at GROUND-FLOOR
  const gridBeams = ['A 1 B 1', 'B 1 P 1', 'P 1 C 1', 'A 2 B 2', 'B 2 C 2', 'A 3 B 3', 'B 3 C 3', 'A 4 B 4', 'B 4 C 4',
    'A 1 A 2', 'A 2 A 3', 'A 3 A 4', 'B 1 B 2', 'B 2 B 3', 'B 3 B 4', 'C 1 C 2', 'C 2 C 3', 'C 3 C 4'];
  for (const b of gridBeams) await expectOk(await S.cmd('beam ' + b), 'GF beam ' + b);
  for (const b of ['A CP P CP', 'A CP A 1', 'P CP P 1']) await expectOk(await S.cmd('beam ' + b), 'GF carport tie beam ' + b);
  // ground floor slabs: suspended slab on ground beams (castInPlace) for the house; slab-on-ground for carport, porch, laundry
  async function slab(story, kind, thick, offset, poly, label) {
    await S.menu('Model', 'Slab');
    const d = S.dialog('Slab — พื้น');
    await d.getByTestId('slab-story').selectOption({ label: story });
    await d.getByTestId('slab-kind-' + kind).check();
    await d.getByTestId('slab-thickness').fill(String(thick));
    await d.getByLabel('ระดับหลังพื้นจากชั้น').fill(String(offset));
    await d.getByTestId('slab-mode-polygon').check();
    await d.getByTestId('slab-poly-text').fill(poly.map(p => p.join(', ')).join('\n'));
    const n = await S.msgCount();
    await d.getByTestId('slab-create').click(); S.steps += 8;
    const msgs = await S.messagesSince(n);
    S.log(`SLAB ${label} (${story}, ${kind}, t=${thick} mm, offset ${offset} mm): ${msgs.join(' | ')}`);
    await expectOk(msgs, 'slab ' + label);
    if (await d.isVisible()) { problems.push({ what: 'slab ' + label, messages: ['dialog stayed open'] }); await S.close(); }
  }
  const panels = { 'A-B/1-2': [[0, 0], [4, 0], [4, 4], [0, 4]], 'B-C/1-2': [[4, 0], [8, 0], [8, 4], [4, 4]], 'A-B/2-3': [[0, 4], [4, 4], [4, 8], [0, 8]], 'B-C/2-3': [[4, 4], [8, 4], [8, 8], [4, 8]], 'A-B/3-4': [[0, 8], [4, 8], [4, 12], [0, 12]], 'B-C/3-4': [[4, 8], [8, 8], [8, 12], [4, 12]] };
  for (const [k, poly] of Object.entries(panels)) await slab('GROUND-FLOOR', 'castInPlace', 120, -50, poly, 'GF S1 ' + k);
  await slab('GROUND-FLOOR', 'onGround', 100, -150, [[0, -5.5], [5.6, -5.5], [5.6, 0], [0, 0]], 'GF carport slab-on-ground');
  await slab('GROUND-FLOOR', 'onGround', 100, -100, [[5.6, -1.5], [8, -1.5], [8, 0], [5.6, 0]], 'GF porch slab-on-ground');
  await slab('GROUND-FLOOR', 'onGround', 100, -100, [[0, 12], [4, 12], [4, 14], [0, 14]], 'GF laundry slab-on-ground');
  await endStage(2, 'Ground floor: column stubs, ground beams, slabs');

  // ================================================================ STAGE 03 — second floor
  await S.activateStory('SECOND-FLOOR');
  await S.drawSections('C2 RC 300x300', 'B2 RC 200x450');
  for (const g of mainCols) await expectOk(await S.cmd('column ' + g), 'GF->2F column ' + g);
  await S.drawSections('C1 RC 250x250');
  for (const g of carportCols) await expectOk(await S.cmd('column ' + g), 'GF->2F carport column ' + g);
  for (const b of gridBeams) await expectOk(await S.cmd('beam ' + b), '2F beam ' + b);
  await S.drawSections(null, 'B1 RC 200x400');
  // carport side beam on line P stops at BL: from BL to 1 the balcony cantilever beam (P 1 P BL) is the member on that line
  // (first build had both: collinear overlap B-042/B-043 that the program did not flag — BUG_REGISTER)
  for (const b of ['A CP P CP', 'A CP A 1', 'P CP P BL']) await expectOk(await S.cmd('beam ' + b), '2F carport beam ' + b);
  // balcony: cantilever beams from P1 and C1, edge beam
  for (const b of ['P 1 P BL', 'C 1 C BL', 'P BL C BL']) await expectOk(await S.cmd('beam ' + b), '2F balcony beam ' + b);
  // secondary beams (คานฝาก) framing into the middle of main beams: stair opening and bathroom drop slab
  const secondaryBeams = { 'stair opening edge y=5.0': 'A ST S ST', 'stair opening edge x=2.2': 'S 2 S 3', 'bath wall x=6.0': '6 8 6 10.5', 'bath wall y=10.5': '6 10.5 8 10.5' };
  for (const [k, b] of Object.entries(secondaryBeams)) S.log(`SECONDARY ${k}: ` + (await S.cmd('beam ' + b)).join(' | '));
  // slabs
  await slab('SECOND-FLOOR', 'castInPlace', 120, 0, panels['A-B/1-2'], '2F S1 A-B/1-2');
  await slab('SECOND-FLOOR', 'castInPlace', 120, 0, panels['B-C/1-2'], '2F S1 B-C/1-2');
  await slab('SECOND-FLOOR', 'castInPlace', 120, 0, [[0, 4], [4, 4], [4, 8], [2.2, 8], [2.2, 5], [0, 5]], '2F S1 A-B/2-3 (L-shape around stair opening)');
  await slab('SECOND-FLOOR', 'castInPlace', 120, 0, panels['B-C/2-3'], '2F S1 B-C/2-3');
  // shaft opening in B-C/2-3 (slab is selected after creation)
  {
    await page.getByTestId('slab-add-opening').click(); S.steps++;
    const od = page.getByRole('dialog', { name: /Opening/ });
    await od.getByLabel('ชนิด').selectOption({ label: 'ช่องท่อ' });
    await od.getByLabel('ชื่อ').fill('Plumbing shaft');
    await od.getByTestId('op-cx').fill('7.5'); await od.getByTestId('op-cy').fill('7.5');
    await od.getByTestId('op-w').fill('0.4'); await od.getByTestId('op-l').fill('0.6');
    const n = await S.msgCount();
    await od.getByTestId('op-create').click(); S.steps += 7;
    S.log('OPENING shaft in B-C/2-3: ' + (await S.messagesSince(n)).join(' | '));
  }
  await slab('SECOND-FLOOR', 'castInPlace', 120, 0, panels['A-B/3-4'], '2F S1 A-B/3-4');
  await slab('SECOND-FLOOR', 'castInPlace', 120, 0, [[4, 8], [6, 8], [6, 10.5], [8, 10.5], [8, 12], [4, 12]], '2F S1 B-C/3-4 (L-shape)');
  await slab('SECOND-FLOOR', 'castInPlace', 120, -100, [[6, 8], [8, 8], [8, 10.5], [6, 10.5]], '2F S2 bathroom drop slab');
  await slab('SECOND-FLOOR', 'castInPlace', 120, -100, [[5.6, -1.5], [8, -1.5], [8, 0], [5.6, 0]], '2F S3 balcony');
  await endStage(3, 'Second floor: columns, beams, secondary beams, slabs, opening');

  // ================================================================ STAGE 04 — staircase (what the program can hold)
  // landing beam at +1.60 between columns A3 and B3 (by coordinates: Model › Column / Beam by Coordinates)
  await S.menu('Model', 'Column / Beam by Coordinates');
  {
    const d = S.dialog('Create Column / Beam by Coordinates');
    await d.getByLabel('Beam').check();
    const sel = d.locator('select');
    const opts = await sel.locator('option').allTextContents();
    await sel.selectOption({ label: opts.find(o => o.startsWith('B1 RC 200x400')) });
    const start = d.locator('.row').filter({ hasText: 'Start' }), end = d.locator('.row').filter({ hasText: 'End' });
    for (const [r, v] of [[start, ['0', '8', '1.6']], [end, ['4', '8', '1.6']]]) for (const [i, k] of ['X', 'Y', 'Z'].entries()) await r.getByLabel(k).fill(v[i]);
    const n = await S.msgCount();
    await d.getByRole('button', { name: 'สร้าง' }).click(); S.steps += 9;
    S.log('LANDING BEAM (0,8,1.6)-(4,8,1.6): ' + (await S.messagesSince(n)).join(' | '));
    await S.close();
  }
  S.log('STAIR FLIGHTS: not modelled — the program has no stair object and no inclined slab (see FEATURE_GAP_REGISTER FG-B01). The stair opening and landing beam are modelled.');
  await endStage(4, 'Staircase: landing beam only (stair object not supported)');

  // ================================================================ STAGE 05 — roof structure
  await S.activateStory('ROOF-SUPPORT');
  await S.drawSections('C1 RC 250x250', 'B1 RC 200x400');
  for (const g of mainCols.filter(g => g !== 'P 1')) await expectOk(await S.cmd('column ' + g), '2F->ROOF column ' + g);
  for (const b of gridBeams.filter(b => !b.includes('P 1'))) await expectOk(await S.cmd('beam ' + b), 'ROOF beam ' + b);
  await expectOk(await S.cmd('beam A 1 B 1'), 'ROOF beam A 1 B 1'); // already present -> expect a duplicate message
  await expectOk(await S.cmd('beam B 1 C 1'), 'ROOF beam B 1 C 1');
  async function roof(o) {
    await S.menu('Model', 'Steel Roof');
    const d = page.getByRole('dialog', { name: /Steel Rafter Roof/ });
    await d.getByLabel('rafter shape').selectOption(o.shape);
    { const sel = d.getByLabel('rafter story'); const t = (await sel.locator('option').allTextContents()).find(x => o.storyLabel.test(x)); await sel.selectOption({ label: t }); }
    for (const [k, v] of Object.entries(o.bay)) await d.getByLabel('rafter grid ' + k).selectOption({ label: v });
    await d.getByLabel('rafter pitch').fill(o.pitch);
    await d.getByLabel('rafter overhang').fill(o.overhang);
    if (o.axis) await d.getByLabel('rafter axis').selectOption(o.axis);
    await d.getByLabel('rafter spacing').fill(o.rafterSp);
    await d.getByLabel('rafter purlin spacing').fill(o.purlinSp);
    await d.getByLabel('rafter material').selectOption({ label: 'Structural steel SS400 (SAMPLE)' });
    if (o.samples) { await d.getByRole('button', { name: /หน้าตัดเหล็กกล่อง/ }).click(); S.steps++; }
    if (o.ties) await d.getByLabel('rafter ties').check();
    S.log(`ROOF PREVIEW ${o.label}: ` + await d.getByTestId('rafter-summary').textContent());
    await page.screenshot({ path: out(`screenshots/dialog-roof-${o.key}.png`) });
    const n = await S.msgCount();
    await d.getByRole('button', { name: 'สร้างโครงหลังคาเหล็ก' }).click(); S.steps += 12;
    const msgs = await S.messagesSince(n);
    S.log(`ROOF ${o.label}: ${msgs.join(' | ')}`);
    await expectOk(msgs, 'roof ' + o.label);
    if (await d.isVisible()) await S.close();
  }
  await roof({ key: 'main', label: 'main hip roof', shape: 'hip', storyLabel: /ROOF-SUPPORT/, bay: { x1: 'A', x2: 'C', y1: '1', y2: '4' }, pitch: '25', overhang: '0.8', rafterSp: '1.0', purlinSp: '1.0', samples: true, ties: false });
  await roof({ key: 'carport', label: 'carport shed roof', shape: 'shed', storyLabel: /SECOND-FLOOR/, bay: { x1: 'A', x2: 'P', y1: 'CP', y2: '1' }, pitch: '10', overhang: '0.3', axis: 'x', rafterSp: '1.0', purlinSp: '1.0', samples: false, ties: false });
  await endStage(5, 'Roof: roof beams, upper columns, hip roof, carport shed roof');

  // ================================================================ STAGE 06 — foundation interface (Mode A)
  // The program has no support / restraint assignment UI (Properties shows "Restraint none (Package 02)").
  // Nothing is created: the proposed support schedule is an external document (schedules/supports.csv).
  S.log('STAGE 06: no support assignment UI — proposed support schedule written outside the program; model is NOT analysis-ready.');
  await S.menu('Analyze', 'Validation Results');
  await page.screenshot({ path: out('screenshots/Validation.png') });
  const vtext = await S.dialog('Validation Results').locator('.vlist').innerText();
  writeFileSync(out('logs/validation-results-app.txt'), vtext);
  await S.close();
  await endStage(6, 'Foundation interface (Mode A): supports documented externally');
  await S.exportTo(out('model/CVP-BM-001.cvp.json'));
} catch (e) {
  S.log('FATAL ' + e.stack);
  await page.screenshot({ path: out('screenshots/build-FATAL.png') });
  console.error(e);
} finally {
  writeFileSync(out('logs/build-summary.json'), JSON.stringify({ stages, problems, dialogs: S.dialogs, consoleErrors: S.consoleErrors, totalAutomationUiActions: S.steps }, null, 1));
  writeFileSync(out('logs/browser-console-build.txt'), S.consoleErrors.join('\n') || '(no console errors)');
  await S.browser.close(); stopServer(srv);
  console.log(JSON.stringify({ stages: stages.map(s => [s.stage, s.automationSeconds, s.validation]), problems: problems.length }, null, 0));
}
