import { expect, test, type Page } from '@playwright/test';

/** Read-only access to the app store exposed in main.tsx. */
const state = (page: Page, expr: string) =>
  page.evaluate(e => {
    const s = (window as unknown as { __civilverse: { getState: () => unknown } }).__civilverse.getState();
    return new Function('s', `return (${e});`)(s);
  }, expr);

/** Wait until the 3D scene has drawn `n` more frames (camera moves and React updates applied). */
async function settle(page: Page, n = 5) {
  await page.waitForFunction(() => typeof (window as unknown as { __cvFrames?: number }).__cvFrames === 'number');
  const f0 = await page.evaluate(() => (window as unknown as { __cvFrames: number }).__cvFrames);
  await page.waitForFunction(target => (window as unknown as { __cvFrames: number }).__cvFrames >= target, f0 + n);
}
/** Screen position of a model point (mm), from the live camera. */
const toScreen = (page: Page, p: [number, number, number]) =>
  page.evaluate(q => (window as unknown as { __cvToScreen: (p: [number, number, number]) => [number, number] }).__cvToScreen(q), p);

test.beforeEach(async ({ page }) => {
  page.on('dialog', d => d.dismiss()); // no autosave restore prompt
  await page.goto('/');
  await expect(page.locator('canvas')).toBeVisible();
});

test('opens with the demonstration model and correct counts', async ({ page }) => {
  await expect(page.getByText('DEMONSTRATION MODEL — NOT FOR CONSTRUCTION · NOT STRUCTURALLY VERIFIED').first()).toBeVisible(); // Master 02 Part 13 (command log)
  await expect(page.getByTestId('notice-demo')).toHaveText('DEMONSTRATION MODEL'); // Founder D-20 (title bar)
  await expect(page.getByTestId('notice-status')).toHaveText('NOT FOR CONSTRUCTION · NOT STRUCTURALLY VERIFIED');
  await expect(page.locator('.statusbar')).toContainText('Nodes 48 · Columns 36 · Beams 51');
  expect(await state(page, 's.issues.filter(i => i.severity === "error").length')).toBe(0);
  await page.getByRole('button', { name: /^▸ Beams/ }).click();
  await page.getByRole('button', { name: 'B-020', exact: true }).click();
  await page.waitForTimeout(300);
  await page.screenshot({ path: '../docs/screenshots/package01-demo.png' });
});

test('coming-soon menus are disabled and labelled', async ({ page }) => {
  await page.getByRole('button', { name: 'Analyze' }).click();
  const run = page.getByRole('menuitem', { name: /Run Analysis/ });
  await expect(run).toBeDisabled();
  await expect(run).toContainText('Coming Soon');
});

test('select a member in the 3D viewport and edit its section', async ({ page }) => {
  // review m04: wait for the scene, then click the projected mid-point of a known column
  await settle(page);
  const mid = (await state(page, `(() => { const c = s.project.members.find(m => m.type === 'column'); const n = id => s.project.nodes.find(q => q.id === id); const a = n(c.startNode), b = n(c.endNode); return { id: c.id, p: [(a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2] }; })()`)) as { id: string; p: [number, number, number] };
  const [sx, sy] = await toScreen(page, mid.p);
  await page.mouse.click(sx, sy);
  const picked = (await state(page, 's.selection[0] ?? null')) as { kind: string; id: string } | null;
  expect(picked).not.toBeNull();
  expect(picked!.kind).toBe('member');
  await expect(page.locator('.properties h3')).toBeVisible();
  // select a beam through the explorer, then change its section in the properties panel
  await page.getByRole('button', { name: /^▸ Beams/ }).click();
  await page.getByRole('button', { name: 'B-001', exact: true }).click();
  await expect(page.locator('.properties h3')).toHaveText('BEAM B-001');
  await page.locator('.properties select').first().selectOption('SEC-C400');
  expect(await state(page, 's.project.members.find(m => m.id === "B-001").sectionId')).toBe('SEC-C400');
  await page.keyboard.press('Control+z');
  expect(await state(page, 's.project.members.find(m => m.id === "B-001").sectionId')).toBe('SEC-B250');
});

test('command line creates a node, a column and a beam', async ({ page }) => {
  const cmd = page.getByLabel('Command input');
  await cmd.fill('node 2 2.5');
  await cmd.press('Enter');
  expect(await state(page, 's.project.nodes.length')).toBe(49);
  await cmd.fill('beam A 1 A 2');
  await cmd.press('Enter'); // already exists → error, model unchanged
  expect(await state(page, 's.project.members.length')).toBe(87);
  await page.getByRole('button', { name: /Floor 3/ }).first().click();
  await page.locator('.story-row').filter({ hasText: 'Floor 3' }).locator('.mini').click();
  await cmd.fill('column 2 2.5');
  await cmd.press('Enter');
  expect(await state(page, 's.project.members.filter(m => m.type === "column").length')).toBe(37);
});

test('modelling tool: click the work plane to draw a beam', async ({ page }) => {
  await page.locator('.ribbon button[title="Top View"]').click();
  await page.locator('.ribbon button[title="Beam"]').click();
  await settle(page); // review m04: the camera has moved to Top View before clicking
  const z = (await state(page, '(s.project.stories.find(q => q.id === s.project.view.activeStoryId) ?? s.project.stories[0]).elevation')) as number;
  const before = (await state(page, 's.project.members.length')) as number;
  // two points on the work plane between grid lines (not on existing nodes)
  for (const p of [[1300, 1700, z], [6700, 3300, z]] as [number, number, number][]) {
    const [sx, sy] = await toScreen(page, p);
    await page.mouse.click(sx, sy);
  }
  const after = (await state(page, 's.project.members.length')) as number;
  expect(after).toBe(before + 1);
});

test('validation result selects the related object', async ({ page }) => {
  await page.getByTestId('status-validation').click(); // 01.3: the status bar now also has a Units button
  await expect(page.getByRole('dialog', { name: 'Validation Results' })).toBeVisible();
  await page.locator('.vitem').first().click();
  expect(((await state(page, 's.selection.length')) as number) > 0).toBe(true);
});

// ---------------- Package 01.2
test('merge duplicate nodes goes through a preview; conflicts must be chosen (C03)', async ({ page }) => {
  await page.evaluate(() => {
    const st = (window as unknown as { __civilverse: { getState: () => any } }).__civilverse.getState();
    st.apply('inject twin', (p: any) => {
      const c = p.members.find((m: any) => m.type === 'column');
      const top = p.nodes.find((n: any) => n.id === c.endNode);
      return { ...p, nodes: [...p.nodes, { ...top, id: 'N-900', z: top.z + 0.4, restraintId: null, metadata: {} }],
        members: [...p.members, { ...c, id: 'C-900', endNode: 'N-900', sectionId: 'SEC-B250' }] };
    });
    st.openDialog('merge');
  });
  const conflict = page.getByTestId('member-conflict');
  await expect(conflict).toContainText('sectionId');
  const go = page.locator('.modal').getByRole('button', { name: /ยังต้องเลือก|รวมจุดต่อ/ });
  await expect(go).toBeDisabled();
  await conflict.getByRole('radio').last().check(); // keep C-900
  await expect(go).toBeEnabled();
  await go.click();
  expect(await state(page, 's.project.members.some(m => m.id === "C-900") && !s.project.nodes.some(n => n.id === "N-900")')).toBe(true);
  expect(await state(page, 's.issues.filter(i => i.code === "DUPLICATE_MEMBER" || i.code === "DUPLICATE_NODE").length')).toBe(0);
});

test('material verification is recorded with standard, clause and verifier (M04)', async ({ page }) => {
  await page.evaluate(() => (window as unknown as { __civilverse: { getState: () => any } }).__civilverse.getState().select([{ kind: 'material', id: 'MAT-C24' }]));
  await page.getByRole('button', { name: 'บันทึกการตรวจสอบกับมาตรฐาน…' }).click();
  const form = page.getByTestId('verify-form');
  await form.getByLabel('มาตรฐาน').fill('Example Standard (e2e test)');
  await form.getByLabel('ข้อ/ตาราง').fill('Table 1');
  await expect(form.getByRole('button', { name: 'บันทึก' })).toBeDisabled();
  await form.getByLabel('ผู้ตรวจ').fill('E2E Tester');
  await form.getByRole('checkbox').check();
  await form.getByRole('button', { name: 'บันทึก' }).click();
  await expect(page.getByTestId('mat-verified')).toContainText('Table 1');
  expect(await state(page, 's.project.materials.find(m => m.id === "MAT-C24").verification.values.E === s.project.materials.find(m => m.id === "MAT-C24").E')).toBe(true);
});

test('units per quantity kind: status bar button, presets, section sizes in their own unit (01.3)', async ({ page }) => {
  await page.getByTestId('status-units').click();
  const dlg = page.getByRole('dialog', { name: 'Units & Tolerance' });
  await expect(dlg).toBeVisible();
  await dlg.getByRole('button', { name: 'MKS ไทย (tf, m, ksc)' }).click();
  await expect(page.getByTestId('status-units')).toContainText('MKS ไทย');
  await expect(dlg.getByLabel('unit structureLength')).toHaveValue('m');
  await expect(dlg.getByLabel('unit sectionLength')).toHaveValue('cm');
  // Package 01.5: 3D labels are sprites inside the WebGL canvas (no drei <Html> DOM), so a modal
  // drawn over the canvas always covers them — there must be no label elements in the DOM at all
  expect(await page.locator('.grid-bubble, .member-label, .story-tag').count()).toBe(0);
  await page.screenshot({ path: '../docs/screenshots/package01-3-units.png' });
  // a custom choice is shown as Custom and changes only display settings
  await dlg.getByLabel('unit sectionLength').selectOption('mm');
  await expect(page.getByTestId('unit-preset')).toContainText('Custom');
  expect(await state(page, 's.project.settings.units.sectionLength')).toEqual({ unit: 'mm', digits: 1 });
  await dlg.getByRole('button', { name: 'Close' }).click();
  // Section Library: the default 300 × 600 is entered in mm, not in the building's metres
  await page.evaluate(() => (window as unknown as { __civilverse: { getState: () => any } }).__civilverse.getState().openDialog('section'));
  const sec = page.getByRole('dialog', { name: 'Section Library' });
  await expect(sec.getByText('เพิ่มหน้าตัด (mm)')).toBeVisible();
  await expect(sec.getByPlaceholder('b', { exact: true })).toHaveValue('300');
  await sec.getByPlaceholder('Name').fill('E2E 300x600');
  await sec.getByRole('button', { name: 'เพิ่ม' }).click();
  expect(await state(page, 's.project.sections.find(x => x.name === "E2E 300x600").dims')).toEqual({ b: 300, h: 600 });
});

test('Revit-style workflows: structural usage, select all instances, copy to stories, member schedule (01.4)', async ({ page }) => {
  await page.getByRole('button', { name: /^▸ Beams/ }).click();
  await page.getByRole('button', { name: 'B-020', exact: true }).click();
  await expect(page.getByTestId('beam-usage')).toContainText('Girder');
  // Select All Instances on the same story: 17 beams of the same section
  await page.getByRole('button', { name: 'ชั้นเดียวกัน' }).click();
  expect(await state(page, 's.selection.length')).toBe(17);
  const from = await state(page, 's.project.members.find(m => m.id === s.selection[0].id).storyId');
  // Copy to Stories: every other story; Base gets new beams, upper stories already have them (skipped)
  await page.getByRole('button', { name: 'Edit' }).click();
  await page.getByRole('menuitem', { name: /Copy to Stories/ }).click();
  const dlg = page.getByRole('dialog', { name: 'Copy to Stories' });
  await dlg.getByRole('button', { name: 'เลือกทุกชั้น' }).click();
  await dlg.getByRole('button', { name: 'Copy', exact: true }).click();
  await expect(page.locator('.statusbar')).toContainText('Beams 68');
  expect(await state(page, 's.project.members.filter(m => m.type === "beam" && m.storyId === s.project.stories.find(t => t.name === "Base").id).length')).toBe(17);
  expect(await state(page, `s.project.members.filter(m => m.type === "beam" && m.storyId === "${from}").length`)).toBe(17);
  expect(await state(page, 's.issues.filter(i => i.severity === "error").length')).toBe(0);
  // Member Schedule from the View menu
  await page.getByRole('button', { name: 'View' }).click();
  await page.getByRole('menuitem', { name: /Member Schedule/ }).click();
  const sch = page.getByRole('dialog', { name: 'Member Schedule' });
  await expect(sch.getByTestId('schedule-groups')).toContainText('36');
  await expect(sch.getByTestId('schedule-groups')).toContainText('68');
  await expect(sch.getByTestId('schedule-rows').locator('tbody tr')).toHaveCount(104);
  await page.screenshot({ path: '../docs/screenshots/package01-4-schedule.png' });
});

test('schema v4 beam fields in Properties; no React unmount error from 3D labels (01.5)', async ({ page }) => {
  const errors: string[] = [];
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  await page.reload();
  await expect(page.locator('canvas')).toBeVisible();
  await page.evaluate(() => (window as unknown as { __civilverse: { getState: () => any } }).__civilverse.getState().select([{ kind: 'member', id: 'B-020' }]));
  await expect(page.getByTestId('beam-cardinal')).toHaveValue('8');
  await page.getByTestId('beam-cardinal').selectOption('10');
  expect(await state(page, 's.project.members.find(m => m.id === "B-020").cardinalPoint')).toBe(10);
  const auto = await page.getByTestId('beam-usage').textContent();
  await page.getByTestId('beam-usage-override').selectOption('secondary');
  await expect(page.getByTestId('beam-usage')).toContainText('กำหนดเอง');
  expect(await state(page, 's.project.members.find(m => m.id === "B-020").usageOverride')).toBe('secondary');
  await page.getByTestId('beam-usage-override').selectOption('');
  await expect(page.getByTestId('beam-usage')).toHaveText(auto ?? '');
  // every change is one undo step: usage back to auto, usage override, cardinal point
  await page.evaluate(() => { const g = (window as unknown as { __civilverse: { getState: () => any } }).__civilverse.getState; g().undo(); g().undo(); g().undo(); });
  expect(await state(page, 's.project.members.find(m => m.id === "B-020").cardinalPoint')).toBe(8);
  // toggle labels on and off (the old drei <Html> labels logged an unmount error here under StrictMode)
  await page.evaluate(() => { const s = (window as unknown as { __civilverse: { getState: () => any } }).__civilverse.getState(); s.setView({ show: { ...s.project.view.show, labels: true } }); });
  await page.waitForTimeout(300);
  expect(errors.filter(e => /synchronously unmount/.test(e))).toEqual([]);
  expect(await page.locator('.grid-bubble, .member-label, .story-tag').count()).toBe(0);
});

test('Copy to Stories: the reference story can be chosen (re-review M03)', async ({ page }) => {
  await page.evaluate(() => (window as unknown as { __civilverse: { getState: () => any } }).__civilverse.getState().select([{ kind: 'member', id: 'B-020' }]));
  await page.evaluate(() => (window as unknown as { __civilverse: { getState: () => any } }).__civilverse.getState().openDialog('copyStories'));
  const sel = page.getByTestId('copy-ref-story');
  await expect(sel).toBeVisible();
  await expect(sel.locator('option').first()).toContainText('อัตโนมัติ');
  const stories = (await state(page, 's.project.stories.slice().sort((a, b) => a.elevation - b.elevation).map(x => x.id)')) as string[];
  await sel.selectOption(stories[0]);
  await expect(sel).toHaveValue(stories[0]);
});

test('foundations: create pile caps, paste as-built offsets, see the eccentricity (01.6)', async ({ page }) => {
  const g = 'window.__civilverse.getState()'; // string evaluated in the page (plain JS)
  // start from the demo without foundations
  await page.evaluate(`(() => { const s = ${g}; s.apply('clear', p => ({ ...p, footings: [], piles: [] })); })()`);
  expect(await state(page, 's.project.footings.length')).toBe(0);
  await page.locator('.ribbon button[title="Foundation"]').click();
  await page.getByTestId('fd-count').selectOption('4');
  await page.getByTestId('fd-create').click();
  expect(await state(page, 's.project.footings.length')).toBe(12);
  expect(await state(page, 's.project.piles.length')).toBe(48);
  const pid = (await state(page, 's.project.piles[0].id')) as string;
  await page.locator('.ribbon button[title="Pile As-built"]').click();
  const unit = await page.locator('.modal .note code').first().textContent();
  expect(unit).toContain('dx, dy');
  // the dialog takes values in the section-length display unit (mm in the default units)
  // re-review N02: a value out of range on line 2 blocks the whole list
  await page.getByTestId('asbuilt-text').fill(`${pid}, 60, -40\n${pid}, 1e309, 0`);
  await expect(page.getByTestId('asbuilt-error')).toHaveText(['บรรทัด 2: พิกัดเกินช่วงตัวเลข']);
  await expect(page.getByTestId('asbuilt-apply')).toBeDisabled();
  await page.getByTestId('asbuilt-text').fill(`${pid}, 60, -40`);
  await page.getByTestId('asbuilt-apply').click();
  const dev = (await state(page, `(() => { const q = s.project.piles.find(x => x.id === '${pid}'); return [q.asBuilt.x - q.design.x, q.asBuilt.y - q.design.y]; })()`)) as number[];
  const su = (await state(page, 's.project.settings.units.sectionLength.unit')) as string;
  const k = su === 'mm' ? 1 : su === 'cm' ? 10 : 1000;
  expect(dev[0]).toBeCloseTo(60 * k, 6);
  expect(dev[1]).toBeCloseTo(-40 * k, 6);
  const fid = (await state(page, `s.project.piles.find(x => x.id === '${pid}').footingId`)) as string;
  await page.evaluate(`(() => { ${g}.select([{ kind: 'footing', id: '${fid}' }]); })()`);
  await expect(page.getByTestId('ecc-asbuilt')).not.toContainText('ยังไม่มีผลสำรวจ');
});

test('slabs: pick framed bays, paste a polygon, add a stair opening, click a slab in 3D (01.7)', async ({ page }) => {
  const g = 'window.__civilverse.getState()';
  const f3 = (await state(page, 's.project.stories.find(x => x.name === "Floor 3").id')) as string;
  await page.evaluate(`(() => { const s = ${g}; s.apply('clear', p => ({ ...p, slabs: p.slabs.filter(x => x.storyId !== '${f3}') })); })()`);
  await page.locator('.ribbon button[title="Slab"]').click();
  await page.getByTestId('slab-story').selectOption(f3);
  await page.getByTestId('slab-kind-castInPlace').check();
  await page.getByTestId('slab-pick-supported').click();
  await page.getByTestId('slab-bay-A-B/1-2').click(); // toggle one bay off …
  await page.getByTestId('slab-bay-A-B/1-2').click(); // … and on again
  await page.getByTestId('slab-create').click();
  expect(await state(page, `s.project.slabs.filter(x => x.storyId === '${f3}').length`)).toBe(6);
  // polygon mode, in the structure-length display unit: a cantilever slab without beams → warning only
  const u = (await state(page, 's.project.settings.units.structureLength.unit')) as string;
  const k = u === 'm' ? 0.001 : u === 'cm' ? 0.1 : 1;
  await page.locator('.ribbon button[title="Slab"]').click();
  await page.getByTestId('slab-story').selectOption(f3);
  await page.getByTestId('slab-mode-polygon').check();
  await page.getByTestId('slab-poly-text').fill([[20000, 0], [26000, 0], [26000, 3000], [23000, 3000], [23000, 6000], [20000, 6000]].map(([x, y]) => `${x * k}, ${y * k}`).join('\n'));
  await page.getByTestId('slab-create').click();
  const L = (await state(page, `s.project.slabs.at(-1)`)) as { id: string; boundary: { x: number; y: number }[] };
  expect(L.boundary).toHaveLength(6);
  expect(await state(page, `s.issues.filter(i => i.code === 'SLAB_EDGE_UNSUPPORTED' && i.refs[0].id === '${L.id}').length`)).toBe(1);
  // stair opening in bay A-B/1-2 of floor 3 (default 1200 × 2400 at the slab centre)
  const sid = (await state(page, `s.project.slabs.find(x => x.storyId === '${f3}' && x.name === 'A-B/1-2').id`)) as string;
  await page.evaluate(`(() => { ${g}.select([{ kind: 'slab', id: '${sid}' }]); })()`);
  await expect(page.locator('.properties h3')).toHaveText(`SLAB ${sid}`);
  await page.getByTestId('slab-add-opening').click();
  // PR #10 review: a polygon with an unreadable line cannot be created
  await page.getByText('พิกัดรูปหลายเหลี่ยม').last().click();
  await page.getByTestId('op-poly-text').fill(`${1 * k}, ${1 * k}\n${3 * k}, ${1 * k}\n${3 * k}, x\n${1 * k}, ${3 * k}`);
  await expect(page.getByTestId('op-create')).toBeDisabled();
  await page.getByText('สี่เหลี่ยม (ศูนย์กลาง + ขนาด)').click();
  await page.getByTestId('op-create').click();
  await expect(page.getByTestId('slab-area')).toHaveText('17.12 m²');
  expect(await state(page, 's.issues.filter(i => i.severity === "error").length')).toBe(0);
  // top view, floor 3 only: click the middle of bay B-C/2-3 (no beam below) → the slab is picked
  await page.evaluate(`(() => { ${g}.select([]); ${g}.setView({ storyFilter: 'active', activeStoryId: '${f3}' }); ${g}.requestCamera('top'); })()`);
  await settle(page, 8);
  const [sx, sy] = await toScreen(page, [6000, 7500, 6000]);
  await page.mouse.click(sx, sy);
  const picked = (await state(page, 's.selection[0] ?? null')) as { kind: string; id: string } | null;
  expect(picked?.kind).toBe('slab');
  expect(await state(page, `s.project.slabs.find(x => x.id === '${picked!.id}').name`)).toBe('B-C/2-3');
  await page.screenshot({ path: '../docs/screenshots/package01-7-slabs.png' });
});

test('steel sections: pick from the sample table (marked sample), properties computed, beam mass shown (01.8a)', async ({ page }) => {
  const g = 'window.__civilverse.getState()';
  await page.locator('.ribbon button[title="Section"]').click();
  await page.getByTestId('sec-table').selectOption('H-200×100×5.5×8');
  await expect(page.getByTestId('sec-name')).toHaveValue('H-200×100×5.5×8');
  await page.getByTestId('sec-add').click();
  const sec = (await state(page, `s.project.sections.find(x => x.name === 'H-200×100×5.5×8')`)) as { id: string; shape: string; materialId: string; dims: Record<string, number> };
  expect(sec.shape).toBe('H');
  expect(sec.dims).toEqual({ h: 200, b: 100, tw: 5.5, tf: 8 });
  expect(sec.materialId).toBe('MAT-S245');
  // schema v8 (review M-06): a section taken unchanged from the sample table is marked sample, and stays so
  expect(await state(page, `s.project.sections.find(x => x.name === 'H-200×100×5.5×8').sample`)).toBe(true);
  await expect(page.getByTestId('sec-prov-' + sec.id)).toHaveText('Sample');
  await page.keyboard.press('Escape');
  // assign to one beam (section + steel material) and read its weight in Properties
  const bid = (await state(page, `s.project.members.find(m => m.type === 'beam').id`)) as string;
  await page.evaluate(`(() => { const s = ${g}; s.apply('steel', p => ({ ...p, members: p.members.map(m => m.id === '${bid}' ? { ...m, sectionId: '${sec.id}', materialId: 'MAT-S245' } : m) })); s.select([{ kind: 'member', id: '${bid}' }]); })()`);
  await expect(page.getByTestId('member-weight')).toBeVisible();
  const kg = (await state(page, `(() => { const m = s.project.members.find(x => x.id === '${bid}'); const n = id => s.project.nodes.find(q => q.id === id); const a = n(m.startNode), b = n(m.endNode); return 2612 * Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z) / 1e9 * 7850; })()`)) as number;
  await expect(page.getByTestId('member-weight')).toContainText(kg.toFixed(1).slice(0, -2)); // e.g. "82.0" → "82"
  expect(await state(page, 's.issues.filter(i => i.code === "SECTION_PROPS_PENDING").length')).toBe(0);
});

test('2D plan and elevation views beside the 3D view; picking selects the member (01.9c)', async ({ page }) => {
  await page.getByRole('button', { name: 'View' }).click();
  await page.getByRole('menuitem', { name: /Plan View \(2D\)/ }).click();
  const panel = page.getByTestId('view2d');
  await expect(panel).toContainText('Plan View — Floor 2');
  await expect(panel.locator('g.v2-member')).toHaveCount(41); // 17 beams + 12 columns below + 12 above
  await expect(page.locator('canvas')).toBeVisible(); // 3D stays beside it
  await panel.locator('g.v2-member[data-member="B-001"]').click();
  expect(await state(page, 's.selection')).toEqual([{ kind: 'member', id: 'B-001' }]);
  await expect(page.locator('.properties h3')).toHaveText('BEAM B-001');
  await expect(panel.locator('g.v2-member.sel')).toHaveCount(1);
  await panel.getByLabel('plan story').selectOption({ label: 'Roof' });
  await expect(panel.locator('g.v2-member')).toHaveCount(29); // 17 beams + 12 columns below, none above
  await page.waitForTimeout(200);
  await page.screenshot({ path: '../docs/screenshots/package01-9c-plan.png' });
  await panel.getByRole('button', { name: 'Elevation' }).click();
  await panel.getByLabel('elevation grid').selectOption({ label: 'Grid A' });
  await expect(panel).toContainText('Elevation — Grid A');
  await expect(panel.locator('g.v2-member')).toHaveCount(15); // 9 columns + 6 beams
  await expect(panel.locator('.v2-level')).toHaveCount(4);
  await page.waitForTimeout(200);
  await page.screenshot({ path: '../docs/screenshots/package01-9c-elevation.png' });
  await panel.getByRole('button', { name: 'close 2D view' }).click();
  await expect(page.getByTestId('view2d')).toHaveCount(0);
});


test('steel roof framing: Howe trusses, purlins and bracing on the Roof level (01.9a)', async ({ page }) => {
  await page.getByRole('button', { name: '△ Roof Truss', exact: true }).click();
  const dlg = page.getByRole('dialog');
  await dlg.getByRole('button', { name: '＋ หน้าตัดเหล็กตัวอย่าง' }).click();
  await expect(dlg.getByLabel('section purlin')).toHaveValue(/.+/);
  await expect(dlg.getByTestId('truss-summary')).toContainText('โครงถัก 5 ชุด');
  await expect(dlg.getByTestId('truss-summary')).toContainText('10 ช่อง');
  await expect(dlg.getByTestId('truss-preview').locator('line')).toHaveCount(39); // 12 top + 10 bottom + 9 verticals + 8 diagonals
  await dlg.getByRole('button', { name: 'สร้างโครงหลังคาเหล็ก' }).click();
  await page.keyboard.press('Escape');
  expect(await state(page, 's.project.members.filter(m => m.metadata.trussRole === "purlin").length')).toBe(44);
  expect(await state(page, 's.issues.filter(i => i.severity === "error").length')).toBe(0);
  expect(await state(page, 's.issues.map(i => i.code).includes("DISCONNECTED_GROUPS")')).toBe(false);
  await page.waitForTimeout(300);
  await page.screenshot({ path: '../docs/screenshots/package01-9a-roof-truss.png' });
});

test('steel rafter roof: gable of box rafters and C purlins with posts (01.9b)', async ({ page }) => {
  await page.getByRole('button', { name: '⋀ Steel Roof', exact: true }).click();
  const dlg = page.getByRole('dialog');
  await dlg.getByRole('button', { name: '＋ หน้าตัดเหล็กกล่อง/ตัวซี ตัวอย่าง' }).click();
  await expect(dlg.getByLabel('rafter section purlin')).toHaveValue(/.+/);
  await expect(dlg.getByTestId('rafter-summary')).toContainText('จันทัน @ 1.200 m');
  await expect(dlg.getByTestId('rafter-preview').locator('line')).toHaveCount(37); // 1 ridge + 11 × 2 rafters + 7 × 2 purlin rows
  await dlg.getByRole('button', { name: 'สร้างโครงหลังคาเหล็ก' }).click();
  await page.keyboard.press('Escape');
  expect(await state(page, 's.project.members.filter(m => m.metadata.framingRole === "post" && m.type === "column").length')).toBe(4);
  expect(await state(page, 's.project.sections.some(x => x.shape === "lippedChannel")')).toBe(true);
  expect(await state(page, 's.issues.filter(i => i.severity === "error").length')).toBe(0);
  expect(await state(page, 's.issues.map(i => i.code).includes("DISCONNECTED_GROUPS")')).toBe(false);
  await page.waitForTimeout(300);
  await page.screenshot({ path: '../docs/screenshots/package01-9b-rafter-roof.png' });
});

test('steel rafter roof: L-shaped hip with valley, ties and struts (01.9b)', async ({ page }) => {
  await page.getByRole('button', { name: '⋀ Steel Roof', exact: true }).click();
  const dlg = page.getByRole('dialog');
  await dlg.getByRole('button', { name: '＋ หน้าตัดเหล็กกล่อง/ตัวซี ตัวอย่าง' }).click();
  await dlg.getByLabel('rafter shape').selectOption('hip');
  await dlg.getByLabel('rafter grid y2').selectOption({ index: 1 }); // main: A–D × 1–2 (12 × 5 m)
  await dlg.getByLabel('rafter wing').check(); // wing: A–B × 1–3 (4 × 10 m)
  await dlg.getByLabel('rafter ties').check();
  await dlg.getByLabel('rafter struts').check();
  await expect(dlg.getByTestId('rafter-preview').locator('line[data-role="valley"]')).toHaveCount(1);
  await dlg.getByRole('button', { name: 'สร้างโครงหลังคาเหล็ก' }).click();
  await page.keyboard.press('Escape');
  for (const role of ['valley', 'tie', 'strut', 'brace']) expect(await state(page, `s.project.members.filter(m => m.metadata.framingRole === "${role}").length`)).toBeGreaterThan(0);
  expect(await state(page, 's.issues.filter(i => i.severity === "error").length')).toBe(0);
  expect(await state(page, 's.issues.map(i => i.code).includes("DISCONNECTED_GROUPS")')).toBe(false);
  expect(await state(page, 's.issues.map(i => i.code).includes("SECTION_PROPS_PENDING")')).toBe(false);
  await page.waitForTimeout(300);
  await page.screenshot({ path: '../docs/screenshots/package01-9b-l-roof.png' });
});
