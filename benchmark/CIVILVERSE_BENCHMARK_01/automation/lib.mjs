// Shared helpers for the CIVILVERSE PRO benchmark automation (Master Prompt 03A).
// Drives ONLY user-accessible UI: menus, ribbon, dialogs, Properties, Project Explorer and the
// in-app command line. Never touches the store, never edits JSON by hand.
import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
import { appendFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const HERE = path.dirname(fileURLToPath(import.meta.url));
export const BUNDLE = path.resolve(HERE, '..');
export const WEB = path.resolve(BUNDLE, '..', '..', 'web');
const require = createRequire(path.join(WEB, 'package.json'));
export const { chromium } = require('@playwright/test');

export async function startServer(port) {
  // vite dev server of the benchmark worktree (same source as the reviewed commit)
  const srv = spawn(`npx vite --port ${port} --strictPort`, { cwd: WEB, shell: true, stdio: 'ignore' });
  const url = `http://localhost:${port}/`;
  for (let i = 0; i < 120; i++) { try { if ((await fetch(url)).ok) return { srv, url }; } catch {} await new Promise(r => setTimeout(r, 500)); }
  throw new Error('dev server did not start');
}

export function stopServer(srv) {
  if (process.platform === 'win32') spawn('taskkill', ['/PID', String(srv.pid), '/T', '/F'], { stdio: 'ignore' });
  else srv.kill();
}

/** Automation session with an action log. `steps` counts UI actions performed by automation (not user clicks). */
export async function session(url, logFile, { noFsApi = true } = {}) {
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 1600, height: 1000 }, acceptDownloads: true });
  const page = await ctx.newPage();
  // Use the download / <input type=file> path of the app (the path browsers without the File System
  // Access API take). The native save/open pickers cannot be driven by automation.
  if (noFsApi) await page.addInitScript(() => { delete window.showSaveFilePicker; delete window.showOpenFilePicker; });
  const consoleErrors = [];
  page.on('console', m => { if (m.type() === 'error') consoleErrors.push(m.text()); });
  page.on('pageerror', e => consoleErrors.push('pageerror: ' + e.message));
  const dialogs = [];
  const promptAnswers = [];
  page.on('dialog', async d => {
    const ans = d.type() === 'prompt' ? promptAnswers.shift() : undefined;
    dialogs.push(`${d.type()}: ${d.message()}${ans !== undefined ? ` -> "${ans}"` : ''}`);
    if (d.type() === 'prompt') await d.accept(ans ?? d.defaultValue()); else await d.accept();
  });
  writeFileSync(logFile, `# automation log ${new Date().toISOString()}\n`);
  const s = {
    browser, page, consoleErrors, dialogs, promptAnswers, steps: 0,
    log(line) { appendFileSync(logFile, line + '\n'); },
    async menu(menu, item) {
      await page.locator('.menubar > .menu > button', { hasText: new RegExp(`^${menu}$`) }).click();
      await page.getByRole('menuitem', { name: item }).click(); s.steps += 2;
    },
    dialog(title) { return page.getByRole('dialog', { name: title }); },
    async close() { await page.locator('.modal-head button[aria-label=Close]').last().click(); s.steps++; },
    /** run one command line entry; returns the app messages it produced */
    async cmd(text) {
      const before = await s.msgCount();
      const box = page.getByLabel('Command input');
      await box.fill(text); await box.press('Enter'); s.steps += 2;
      await page.waitForTimeout(60);
      const msgs = await s.messagesSince(before);
      s.log(`CMD ${text}\n   ${msgs.join('\n   ')}`);
      return msgs;
    },
    // the app keeps the last 200 log entries: diff two snapshots instead of counting
    async snapshot() { return page.locator('.cmdpanel .log .msg').evaluateAll(els => els.map(e => `${e.className.replace('msg ', '')}: ${e.textContent.replace(/^\S+\s/, '')}`)); },
    async msgCount() { return s.snapshot(); },
    async messagesSince(before) {
      await page.waitForTimeout(80);
      const after = await s.snapshot();
      for (let d = 0; d <= before.length; d++) { const tail = before.slice(d); if (tail.every((x, i) => after[i] === x)) return after.slice(tail.length); }
      return after;
    },
    async activateStory(name) {
      if (!(await page.locator('.explorer li.story-row').count())) { await page.locator('.explorer button.twisty', { hasText: 'Stories' }).click(); s.steps++; }
      const item = page.locator('.explorer li.story-row').filter({ hasText: name }).first();
      await item.locator('button[title="ตั้งเป็น Active Story"]').click(); s.steps++;
      await page.waitForTimeout(50);
    },
    async drawSections(col, beam) {
      if (col) await page.getByRole('combobox', { name: 'Column' }).selectOption({ label: col });
      if (beam) await page.getByRole('combobox', { name: 'Beam' }).selectOption({ label: beam });
      s.steps += (col ? 1 : 0) + (beam ? 1 : 0);
    },
    async exportTo(file) {
      const dl = page.waitForEvent('download');
      await s.menu('File', 'Export Project (JSON)');
      const d = await dl; await d.saveAs(file); s.log(`EXPORT ${path.basename(file)} (app file name: ${d.suggestedFilename()})`);
    },
    async counts() {
      return page.locator('.statusbar').evaluate(el => el.textContent);
    },
    async validationCounts() {
      const t = await page.getByTestId('status-validation').textContent();
      const [e, w, i] = t.match(/\d+/g).map(Number); return { error: e, warning: w, info: i };
    },
  };
  return s;
}
