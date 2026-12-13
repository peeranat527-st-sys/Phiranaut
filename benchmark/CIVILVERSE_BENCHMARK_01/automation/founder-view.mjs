// Opens CVP-BM-001 for the Founder in a HEADED Chromium window with its own profile (separate from automation).
// Loads a COPY of the model (never the benchmark original) through File › Open, sets 3D isometric + fit,
// then hands the window to the Founder and stays open until the Founder closes it.
// Usage: node automation/founder-view.mjs <url> <model copy path> <profile dir>
import { chromium } from './lib.mjs';
const [url, file, profile] = process.argv.slice(2);
const ctx = await chromium.launchPersistentContext(profile, { headless: false, channel: 'msedge', viewport: null, args: ['--start-maximized'] });
ctx.on('close', () => process.exit(0));
// hide the File System Access API only while the copy is opened (the app then uses <input type=file>), restore it after
await ctx.addInitScript(() => { window.__cvFs = { s: window.showSaveFilePicker, o: window.showOpenFilePicker }; delete window.showSaveFilePicker; delete window.showOpenFilePicker; });
const page = ctx.pages()[0] ?? await ctx.newPage();
page.on('dialog', d => d.accept());
await page.goto(url);
await page.locator('canvas').waitFor();
await page.locator('.menubar > .menu > button', { hasText: /^File$/ }).click();
const chooser = page.waitForEvent('filechooser');
await page.getByRole('menuitem', { name: 'Open' }).first().click();
await (await chooser).setFiles(file);
await page.waitForTimeout(1500);
await page.evaluate(() => { if (window.__cvFs?.s) { window.showSaveFilePicker = window.__cvFs.s; window.showOpenFilePicker = window.__cvFs.o; } });
await page.locator('.menubar > .menu > button', { hasText: /^View$/ }).click();
await page.getByRole('menuitem', { name: 'Isometric View' }).click();
await page.locator('.menubar > .menu > button', { hasText: /^View$/ }).click();
await page.getByRole('menuitem', { name: 'Fit to View' }).click();
console.log('READY ' + await page.locator('.titlebar').innerText());
await new Promise(() => {}); // keep the window open for the Founder
