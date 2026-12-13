// Part 18 screenshots of model/CVP-BM-001.cvp.json, taken through the real UI (menus, Visibility panel, 2D views).
import path from 'node:path';
import { writeFileSync } from 'node:fs';
import { BUNDLE, session, startServer, stopServer } from './lib.mjs';
const out = f => path.join(BUNDLE, f);
const { srv, url } = await startServer(5183);
const S = await session(url, out('logs/screenshots-automation.log'));
const { page } = S;
const notes = {};
const shot = async (name, note) => { await page.waitForTimeout(700); await page.screenshot({ path: out(`screenshots/${name}.png`) }); notes[name] = note; S.log('shot ' + name); };
const vis = async (label, on) => { const c = page.locator('.visibility label').filter({ hasText: label }).first().locator('input'); if ((await c.isChecked()) !== on) await c.click(); };
const filter = v => page.locator('.visibility select').selectOption(v);
const story = async name => S.activateStory(name);
try {
  await page.goto(url); await page.locator('canvas').waitFor();
  await page.locator('.menubar > .menu > button', { hasText: /^File$/ }).click();
  const ch = page.waitForEvent('filechooser'); await page.getByRole('menuitem', { name: 'Open' }).first().click(); await (await ch).setFiles(out('model/CVP-BM-001.cvp.json'));
  await page.waitForTimeout(1500);
  await vis('Nodes', false); await vis('Member Labels', false);
  await S.menu('View', 'Isometric View'); await S.menu('View', 'Fit to View'); await shot('3D-Isometric', 'View › Isometric View + Fit to View, all stories');
  await S.menu('View', 'Front View'); await S.menu('View', 'Fit to View'); await shot('3D-Front', 'View › Front View + Fit');
  // no Rear preset: orbit 180 deg from Front with the mouse (left drag across the viewport)
  const box = await page.locator('canvas').first().boundingBox();
  const cx = box.x + box.width / 2, cy = box.y + box.height / 2;
  await page.mouse.move(cx - box.width * 0.35, cy); await page.mouse.down(); await page.mouse.move(cx + box.width * 0.35, cy, { steps: 25 }); await page.mouse.up();
  await S.menu('View', 'Fit to View'); await shot('3D-Rear', 'NO rear preset in View menu: obtained by orbiting from Front View with a mouse drag (angle approximate)');
  // plans: 2D plan view per story
  await S.menu('View', 'Plan View (2D)');
  for (const [name, st] of [['Ground-Floor', 'GROUND-FLOOR'], ['Second-Floor', 'SECOND-FLOOR']]) {
    const sel = page.getByLabel('plan story'); const t = (await sel.locator('option').allTextContents()).find(x => x.includes(st)); await sel.selectOption({ label: t });
    await shot(name, `View › Plan View (2D), plan story = ${st}`);
  }
  await S.menu('View', 'Plan View (2D)'); // toggle off
  await vis('Slabs', false); await S.menu('View', 'Top View'); await S.menu('View', 'Fit to View'); await shot('Roof-Framing', 'View › Top View with Slabs hidden (all members incl. hip and carport roof framing)');
  await vis('Slabs', true);
  await S.menu('View', 'Elevation View (2D)');
  for (const [name, g] of [['Front-Elevation', /^1\b|\| ?1$|grid 1|Y.*1/], ['Side-Elevation', /^A\b|grid A|X.*A/]]) {
    const sel = page.getByLabel('elevation grid'); const opts = await sel.locator('option').allTextContents();
    const t = name === 'Front-Elevation' ? opts.find(o => /(^|\s)1(\s|$|\()/.test(o)) : opts.find(o => /(^|\s)A(\s|$|\()/.test(o));
    await sel.selectOption({ label: t ?? opts[0] }); await shot(name, `View › Elevation View (2D), grid option "${t ?? opts[0]}" (options: ${opts.join(' / ')})`);
  }
  await S.menu('View', 'Elevation View (2D)');
  await vis('Nodes', true); await vis('Slabs', false); await S.menu('View', 'Isometric View'); await S.menu('View', 'Fit to View');
  await shot('Node-Connectivity', 'Isometric, Nodes on, Slabs off (all 367 nodes)');
  await vis('Nodes', false); await vis('Member Labels', true); await story('SECOND-FLOOR'); await filter('active');
  await S.menu('View', 'Top View'); await S.menu('View', 'Fit to View'); await shot('Member-Labels', 'Top View, Member Labels on, "Show Active Story only" = SECOND-FLOOR (labels hidden above 400 visible members)');
  await filter('all'); await vis('Member Labels', false); await vis('Slabs', true);
  await S.menu('Analyze', 'Validation Results'); await shot('Validation', 'Analyze › Validation Results');
  writeFileSync(out('logs/validation-dialog.txt'), await page.getByRole('dialog').first().innerText());
} catch (e) { S.log('FATAL ' + e.stack); console.error(e); }
finally {
  writeFileSync(out('logs/screenshot-notes.json'), JSON.stringify(notes, null, 1));
  await S.browser.close(); stopServer(srv); console.log(JSON.stringify(notes, null, 1));
}
