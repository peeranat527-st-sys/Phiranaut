// Opens each BM result file and saves the application's Validation Results text (read-only).
import path from 'node:path';
import { writeFileSync } from 'node:fs';
import { BUNDLE, session, startServer, stopServer } from './lib.mjs';
const out = f => path.join(BUNDLE, f);
const { srv, url } = await startServer(5186);
const S = await session(url, out('logs/bm-validation-readout.log'));
const { page } = S; const res = {};
try {
  for (const id of process.argv.slice(2)) {
    await page.goto(url); await page.locator('canvas').waitFor();
    await page.locator('.menubar > .menu > button', { hasText: /^File$/ }).click();
    const ch = page.waitForEvent('filechooser'); await page.getByRole('menuitem', { name: 'Open' }).first().click(); await (await ch).setFiles(out(`model/bm/${id}.cvp.json`));
    await page.waitForTimeout(1200); await S.menu('Analyze', 'Validation Results');
    res[id] = (await page.getByRole('dialog').first().innerText()).split('\n').filter(l => /^(WARNING|ERROR|INFO) /.test(l));
    await S.close();
  }
} catch (e) { res.error = e.message.split('\n')[0]; }
finally { writeFileSync(out('logs/bm-validation-readout.json'), JSON.stringify(res, null, 1)); await S.browser.close(); stopServer(srv); }
for (const [k, v] of Object.entries(res)) console.log(k, (Array.isArray(v) ? v.filter(l => !l.startsWith('INFO')) : [v]).join('\n   '));
