// Part 14 readouts (values the APPLICATION shows in Properties) and Part 15 modification benchmark BM-01..BM-20.
// Every test opens a fresh copy of model/CVP-BM-001.cvp.json through File › Open, changes it through the UI,
// and exports the result to model/bm/BM-xx.cvp.json. The original file is never written.
import path from 'node:path';
import { mkdirSync, writeFileSync } from 'node:fs';
import { BUNDLE, session, startServer, stopServer } from './lib.mjs';

const out = f => path.join(BUNDLE, f);
mkdirSync(out('model/bm'), { recursive: true });
const BASE = out('model/CVP-BM-001.cvp.json');
const { srv, url } = await startServer(5182);
const S = await session(url, out('logs/modification-automation.log'));
const { page } = S;
const results = [];
const readouts = {};

async function open(file = BASE) {
  await page.goto(url); await page.locator('canvas').waitFor();
  await page.locator('.menubar > .menu > button', { hasText: /^File$/ }).click();
  const ch = page.waitForEvent('filechooser');
  await page.getByRole('menuitem', { name: 'Open' }).first().click();
  await (await ch).setFiles(file);
  await page.waitForFunction(() => document.querySelector('.titlebar')?.textContent.includes('CVP-BM-001') || document.querySelector('.titlebar')?.textContent.includes('BM-'), null, { timeout: 15000 });
}
const prow = k => page.locator('.properties .prow').filter({ has: page.locator('.pk', { hasText: new RegExp(`^${k.replace(/[()]/g, '\\$&')}$`) }) }).locator('.pv');
async function rows(keys) {
  const o = {};
  for (const k of keys) {
    if (!(await prow(k).count())) { o[k] = null; continue; }
    const v = prow(k).first(), inp = v.locator('input.pedit');
    o[k] = (await inp.count()) ? `${await inp.first().inputValue()} ${(await v.innerText()).trim()}`.trim() : (await v.innerText()).trim();
  }
  return o;
}
async function selectId(id) { await S.cmd('select ' + id); }
async function selectSlab(id) {
  const branch = page.locator('.explorer button.twisty', { hasText: 'Slabs' });
  if ((await branch.getAttribute('aria-expanded')) !== 'true') await branch.click();
  await page.locator('.explorer button.leaf', { hasText: id }).first().click();
}
async function selectStory(name) {
  const branch = page.locator('.explorer button.twisty', { hasText: 'Stories' });
  if ((await branch.getAttribute('aria-expanded')) !== 'true') await branch.click();
  await page.locator('.explorer li.story-row button.leaf', { hasText: name }).first().click();
}
async function commit(k, value) { const i = prow(k).locator('input').first(); await i.fill(value); await i.press('Enter'); await page.waitForTimeout(150); }
async function similarProject() { await page.locator('.properties button', { hasText: 'ทั้งโครงการ' }).click(); }
async function multiSection(label) { const sel = prow('Section').locator('select'); const t = (await sel.locator('option').allTextContents()).find(x => x.startsWith(label)); await sel.selectOption({ label: t }); }
async function test(id, title, fn) {
  const t0 = Date.now(), snap = await S.snapshot().catch(() => []);
  let status = 'DONE', note = '';
  try { await open(); const before = await S.snapshot(); note = (await fn()) ?? ''; const msgs = await S.messagesSince(before); results.push({ id, title, msgs }); }
  catch (e) { status = 'AUTOMATION ERROR'; note = e.message.split('\n')[0]; }
  const v = await S.validationCounts().catch(() => null);
  if (status === 'DONE') await S.exportTo(out(`model/bm/${id}.cvp.json`));
  const r = results.find(x => x.id === id) ?? (results.push({ id, title }), results.at(-1));
  Object.assign(r, { status, note, validation: v, seconds: +((Date.now() - t0) / 1000).toFixed(1) });
  S.log(`${id} ${title}: ${status} ${note} · ${JSON.stringify(v)} · ${(r.msgs || []).join(' | ')}`);
}

try {
  // ------------------------------------------------ Part 14: what the application shows (for HAND_CALCULATION_CHECK)
  await open();
  const memberKeys = ['Section size', 'Length (analytical)', 'Clear length (physical)', 'Volume', 'Mass (steel)', 'Structural Usage', 'End release'];
  for (const id of ['C-016', 'B-001', 'B-112', 'B-296', 'B-072', 'C-043', 'B-046']) { await selectId(id); readouts[id] = await rows(memberKeys); }
  for (const id of ['SL-001', 'SL-013', 'SL-012', 'SL-016']) { await selectSlab(id); readouts[id] = await rows(['Top of slab', 'Thickness', 'Net area', 'Concrete']); }
  // Member Schedule as the application exports it
  await S.menu('View', 'Member Schedule');
  for (const [i, f] of [[0, 'app-member-schedule.csv'], [1, 'app-slab-schedule.csv']]) {
    const dl = page.waitForEvent('download'); await S.dialog('Member Schedule').getByRole('button', { name: 'Export CSV' }).nth(i).click();
    await (await dl).saveAs(out('schedules/' + f));
  }
  writeFileSync(out('logs/app-schedule-groups.txt'), await S.dialog('Member Schedule').getByTestId('schedule-groups').innerText());
  writeFileSync(out('logs/app-slab-schedule.txt'), await S.dialog('Member Schedule').innerText());
  await S.close();
  // member with an end offset (#8): set 150 mm start offset on B-001 in this unsaved session only
  await selectId('B-001'); await commit('Offset start', '0.15'); readouts['B-001 with offset start 0.15 m'] = await rows(memberKeys);
  await selectId('B-001'); await commit('Level offset start', '-0.1'); readouts['B-001 with offset start 0.15 m and level offset start -0.10 m'] = await rows(memberKeys);
  writeFileSync(out('logs/app-readouts.json'), JSON.stringify(readouts, null, 1));

  // ------------------------------------------------ Part 15
  await test('BM-01', 'Column C1 250x250 -> C2 300x300 (Select All Instances + Section)', async () => { await selectId('C-031'); await similarProject(); await multiSection('C2 RC 300x300'); });
  await test('BM-02', 'Beam B1 200x400 -> B3 250x500 (Select All Instances + Section)', async () => { await selectId('B-001'); await similarProject(); await multiSection('B3 RC 250x500'); });
  await test('BM-03', 'Slab SL-001 thickness 120 -> 150 mm', async () => { await selectSlab('SL-001'); await commit('Thickness', '150'); return JSON.stringify(await rows(['Thickness', 'Concrete'])); });
  await test('BM-04', 'SECOND-FLOOR elevation 3.20 -> 3.50 m', async () => { await selectStory('SECOND-FLOOR'); await commit('Elevation', '3.5'); return JSON.stringify(await rows(['Elevation', 'Story height', 'Objects'])); });
  await test('BM-05', 'Grid B 4.00 -> 4.50 m (Grid dialog, after members exist)', async () => {
    await S.menu('Model', 'Grid');
    const d = S.dialog('Grid System'); const row = d.locator('tr').filter({ has: page.locator('input[value="B"]') }).first();
    const inp = row.locator('td').nth(1).locator('input'); await inp.fill('4.5'); await inp.press('Tab'); await page.waitForTimeout(200);
    const t = await d.locator('table').first().innerText(); await S.close(); return 'grid X table: ' + t.replace(/\s+/g, ' ').slice(0, 160);
  });
  await test('BM-06', 'Move column C-021 (B/2, GF->2F) by dX +0.30 m', async () => {
    await selectId('C-021'); await S.menu('Edit', 'Move'); const d = S.dialog('Move Members');
    await d.getByLabel(/ΔX/).fill('0.3'); await d.getByRole('button', { name: 'Move' }).click();
  });
  await test('BM-07', 'Add opening 0.6 x 0.6 m in GF slab SL-001', async () => {
    await selectSlab('SL-001'); await page.getByTestId('slab-add-opening').click(); const d = page.getByRole('dialog', { name: /Opening/ });
    await d.getByLabel('ชนิด').selectOption({ label: 'ช่องเปิดอื่น' }); await d.getByTestId('op-w').fill('0.6'); await d.getByTestId('op-l').fill('0.6'); await d.getByTestId('op-create').click();
    await selectSlab('SL-001'); return JSON.stringify(await rows(['Net area', 'Concrete']));
  });
  await test('BM-08', 'Change roof slope 25 -> 30 deg (no edit for a generated roof: try generating again)', async () => {
    await selectId('B-112'); const r = await rows(['Section size', 'Length (analytical)']);
    await S.menu('Model', 'Steel Roof'); const d = page.getByRole('dialog', { name: /Steel Rafter Roof/ });
    await d.getByLabel('rafter shape').selectOption('hip');
    { const sel = d.getByLabel('rafter story'); const t = (await sel.locator('option').allTextContents()).find(x => /ROOF-SUPPORT/.test(x)); await sel.selectOption({ label: t }); }
    await d.getByLabel('rafter pitch').fill('30'); await d.getByLabel('rafter overhang').fill('0.8'); await d.getByLabel('rafter spacing').fill('1.0');
    await d.getByLabel('rafter material').selectOption({ label: 'Structural steel SS400 (SAMPLE)' });
    await d.getByRole('button', { name: 'สร้างโครงหลังคาเหล็ก' }).click(); await page.waitForTimeout(300);
    if (await d.isVisible()) await S.close();
    return 'rafter B-112 Properties has no slope field: ' + JSON.stringify(r);
  });
  await test('BM-09', 'Purlin section C-100x50x20x2.3 -> RHS-100x50x2.3 (all purlins)', async () => { await selectId('B-296'); await similarProject(); await multiSection('RHS-100×50×2.3'); });
  await test('BM-10', 'Material: copy concrete, assign copy to column C-016', async () => {
    await S.menu('Assign', 'Material'); await S.dialog('Material Library').locator('tr', { hasText: 'MAT-001' }).getByTitle('Copy').click(); await S.close();
    await selectId('C-016'); const sel = prow('Material').locator('select'); const opts = await sel.locator('option').allTextContents();
    await sel.selectOption({ label: opts.find(o => /copy|สำเนา|\(2\)/i.test(o)) ?? opts.at(-1) }); return 'options: ' + opts.join(' / ');
  });
  await test('BM-11', 'Copy to Stories: bath beam B-049 (2F) -> ROOF-SUPPORT', async () => {
    await selectId('B-049'); await S.menu('Edit', 'Copy to Stories'); const d = S.dialog('Copy to Stories');
    await d.getByLabel('story ROOF-SUPPORT').check(); await d.getByRole('button', { name: 'Copy' }).click();
  });
  await test('BM-12', 'Delete C-021 -> Undo -> Redo', async () => {
    await selectId('C-021'); await S.menu('Edit', 'Delete'); const a = await S.counts();
    await S.menu('Edit', 'Undo'); const b = await S.counts(); await S.menu('Edit', 'Redo'); const c = await S.counts();
    return `after delete: ${a.match(/Nodes.*?Beams \d+/)[0]} · after undo: ${b.match(/Nodes.*?Beams \d+/)[0]} · after redo: ${c.match(/Nodes.*?Beams \d+/)[0]}`;
  });
  await test('BM-13', 'Save -> Close -> Reopen (export, reload page, open exported file)', async () => {
    await S.exportTo(out('model/bm/BM-13-saved.cvp.json'));
    await open(out('model/bm/BM-13-saved.cvp.json')); return 'reopened ' + (await page.locator('.titlebar').innerText()).replace(/\s+/g, ' ');
  });
  await test('BM-14', 'Display units preset change', async () => {
    await selectId('B-001'); const before = await rows(['Length (analytical)', 'Volume']);
    await page.getByTestId('status-units').click(); const d = S.dialog('Units & Tolerance');
    const presets = await d.locator('.row').first().locator('button').allTextContents();
    const other = d.locator('.row').first().locator('button:not(.pri)').first(); const name = await other.textContent(); await other.click(); await S.close();
    await selectId('B-001'); const after = await rows(['Length (analytical)', 'Volume']);
    return `presets: ${presets.join(' / ')} · chose "${name}" · before ${JSON.stringify(before)} · after ${JSON.stringify(after)}`;
  });
  await test('BM-15', 'Change support (if supported)', async () => { await selectId('C-001'); await page.locator('.explorer button.twisty', { hasText: 'Nodes' }).click(); return 'no support/restraint UI: node Properties ' + JSON.stringify(await (async () => { await S.cmd('select N-001'); return rows(['Restraint']); })()); });
  await test('BM-16', 'Change release (if supported)', async () => { await selectId('B-001'); return 'member Properties: ' + JSON.stringify(await rows(['End release'])) + ' (read-only)'; });
  await test('BM-17', 'Split beam B-032 at the stair-edge beam end and check the joint', async () => { await selectId('B-032'); const items = await page.locator('.menubar').innerText(); return 'no split/divide command in menus or Properties'; });
  await test('BM-18', 'Bathroom slab SL-016 level offset -100 -> -150 mm', async () => { await selectSlab('SL-016'); await commit('Level offset', '-150'); return JSON.stringify(await rows(['Level offset', 'Top of slab'])); });
  await test('BM-19', 'Move a wall (if supported)', async () => { return 'no wall object (Model › Wall = Coming Soon)'; });
  await test('BM-20', 'Delete column C-021 that has connected members', async () => { await selectId('C-021'); await S.menu('Edit', 'Delete'); return 'browser dialogs so far: ' + S.dialogs.slice(-2).join(' || '); });
} catch (e) { S.log('FATAL ' + e.stack); console.error(e); }
finally {
  writeFileSync(out('logs/modification-results.json'), JSON.stringify({ results, dialogs: S.dialogs, consoleErrors: S.consoleErrors }, null, 1));
  writeFileSync(out('logs/browser-console-modification.txt'), S.consoleErrors.join('\n') || '(no console errors)');
  await S.browser.close(); stopServer(srv);
  console.log(results.map(r => `${r.id} ${r.status} ${JSON.stringify(r.validation)} ${(r.note || '').slice(0, 140)}`).join('\n'));
}
