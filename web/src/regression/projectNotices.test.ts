/**
 * Founder D-20 (Master 02 final closeout): which notices a project shows.
 * Phase 1 has no solver, design engine or engineer sign-off, so every project is
 * NOT FOR CONSTRUCTION · NOT STRUCTURALLY VERIFIED; DEMONSTRATION MODEL only for the built-in demonstration model.
 *
 * Review M02-FINAL-m02: the demo identity is the session origin set by the code path that loaded the
 * project (store `origin`), never text in the description / name / file name. Schema v8 has no field
 * for it, so a saved file reopens as an opened project (persisted identity: ADR-036 / D-26, schema v9).
 */
import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { buildDemoProject, DEMO_NOTICE } from '../core/demo/demoModel';
import { NOTICE_DEMO, NOTICE_NOT_FOR_CONSTRUCTION, NOTICE_NOT_VERIFIED, PROJECT_ORIGINS, projectNotices } from '../core/model/disclaimer';
import { serializeProject, stampSaved } from '../core/model/serialize';
import { importFromText, loadFromText, readAutosave, writeAutosave } from '../io/fileio';
import { useApp } from '../store/store';
import { runAction } from '../ui/actions';

const samples = resolve(dirname(fileURLToPath(import.meta.url)), '../../../samples');
const STATUS = ['NOT FOR CONSTRUCTION', 'NOT STRUCTURALLY VERIFIED'];
const S = () => useApp.getState();
const shown = () => projectNotices(S().origin);

beforeAll(() => {
  // node test environment: minimal browser storage for the autosave cases
  const mem = new Map<string, string>();
  (globalThis as { localStorage?: unknown }).localStorage = {
    getItem: (k: string) => mem.get(k) ?? null, setItem: (k: string, v: string) => void mem.set(k, v), removeItem: (k: string) => void mem.delete(k),
  };
});

function userProject(description: string) {
  S().newProject({ name: 'บ้านผู้ใช้', number: 'U-1', description, client: '', location: '', engineer: '' });
}
function editDescription(text: string) {
  S().apply('edit description', p => ({ ...p, meta: { ...p.meta, description: text } }));
}
/** Save → Open in this app: the saved text is opened again as a file */
function saveAndReopen(name: string) {
  const text = serializeProject(stampSaved(S().project, new Date('2026-12-13T10:30:00.000Z')));
  useApp.setState({ dirty: false });
  expect(loadFromText(text, name)).toBe(true);
}

describe('D-20 project notices', () => {
  beforeEach(() => useApp.setState({ dirty: false }));

  it('texts are the ones the Founder decided', () => {
    expect([NOTICE_DEMO, NOTICE_NOT_FOR_CONSTRUCTION, NOTICE_NOT_VERIFIED]).toEqual(['DEMONSTRATION MODEL', 'NOT FOR CONSTRUCTION', 'NOT STRUCTURALLY VERIFIED']);
  });

  it('every origin shows both status notices; only the built-in demo shows DEMONSTRATION MODEL', () => {
    for (const o of PROJECT_ORIGINS) expect(projectNotices(o), o).toEqual({ demo: o === 'builtin-demo', status: STATUS });
  });

  it('built-in demonstration model: at start-up and from the Open Demonstration Model command', () => {
    expect(useApp.getInitialState().origin).toBe('builtin-demo');
    userProject('');
    useApp.setState({ dirty: false });
    runAction('demo');
    expect(S().project.meta.name).toBe(buildDemoProject().meta.name);
    expect(shown()).toEqual({ demo: true, status: STATUS });
  });

  it('a project the user creates is never the demo — also with DEMO_NOTICE in its description (review m02 reproduction)', () => {
    userProject(`อ้างอิงข้อความ ${DEMO_NOTICE} จากตัวอย่าง`);
    expect(S().origin).toBe('new');
    expect(shown()).toEqual({ demo: false, status: STATUS });
    saveAndReopen('user.cvp.json');
    expect(shown()).toEqual({ demo: false, status: STATUS });
  });

  it('editing the description changes nothing: a user project stays a user project, the demo stays the demo', () => {
    userProject('');
    editDescription(DEMO_NOTICE);
    expect(shown().demo).toBe(false);
    useApp.setState({ dirty: false }); // discard confirmed
    runAction('demo');
    editDescription('ข้อความใหม่ของผู้ใช้');
    expect(shown().demo).toBe(true);
  });

  it('renaming the project or the file, or clearing the description, never removes the safety notices or changes the demo flag', () => {
    for (const start of ['demo', 'user'] as const) {
      if (start === 'demo') runAction('demo'); else userProject(DEMO_NOTICE);
      const demo = start === 'demo';
      S().apply('rename project', p => ({ ...p, meta: { ...p.meta, name: demo ? 'บ้านของฉัน' : 'Demo RC Frame (3 storeys)' } }));
      editDescription('');
      expect(shown(), `${start}: renamed + empty description`).toEqual({ demo, status: STATUS });
      const snap = S().project;
      S().markSaved(snap, stampSaved(snap, new Date('2026-12-13T10:30:00.000Z')), demo ? 'my-house.cvp.json' : 'demo-project.cvp.json');
      expect(shown(), `${start}: saved under another file name`).toEqual({ demo, status: STATUS });
      useApp.setState({ dirty: false });
    }
  });

  it('Save / Save As of the demo keep it the demo in this session; Save of a user project keeps it a user project', () => {
    runAction('demo');
    const snap = S().project;
    S().markSaved(snap, stampSaved(snap, new Date('2026-12-13T10:30:00.000Z')), 'my-copy.cvp.json');
    expect(S().fileName).toBe('my-copy.cvp.json');
    expect(shown().demo).toBe(true);
    userProject(DEMO_NOTICE);
    const u = S().project;
    S().markSaved(u, stampSaved(u, new Date('2026-12-13T10:30:00.000Z')), 'user.cvp.json');
    expect(shown().demo).toBe(false);
  });

  it('save → reopen: a file never claims to be the demo (schema v8 has no identity field) — status notices stay', () => {
    runAction('demo');
    saveAndReopen('demo-copy.cvp.json');
    expect(S().origin).toBe('opened');
    expect(shown()).toEqual({ demo: false, status: STATUS });
  });

  it('opened files, including the shipped demo sample and a legacy v1 file, are opened projects', () => {
    for (const f of ['demo-project.cvp.json', 'legacy-v1-demo-project.cvp.json']) {
      useApp.setState({ dirty: false });
      expect(loadFromText(readFileSync(resolve(samples, f), 'utf8'), f), f).toBe(true);
      expect(S().project.meta.description, f).toContain(DEMO_NOTICE); // the text is there …
      expect(shown(), f).toEqual({ demo: false, status: STATUS }); // … and it is not evidence
    }
  });

  it('a load that names no origin is an opened project — never the demo (safe default for any future caller)', () => {
    S().load(buildDemoProject(), null, 'no origin given');
    expect(S().origin).toBe('opened');
    expect(shown().demo).toBe(false);
  });

  it('Import (a CIVILVERSE file as an unsaved copy) is an imported project, never the demo', () => {
    expect(importFromText(serializeProject(buildDemoProject()), 'demo.json')).toBe(true);
    expect(S().origin).toBe('imported');
    expect(shown()).toEqual({ demo: false, status: STATUS });
  });

  it('autosave restore keeps the session origin; an autosave without an origin is restored as an opened project', () => {
    runAction('demo');
    editDescription('แก้ไขแล้ว'); // dirty → autosave writes
    expect(writeAutosave()).toBe(true);
    const a = readAutosave()!;
    expect(a.origin).toBe('builtin-demo');
    userProject('');
    useApp.setState({ dirty: false });
    loadFromText(a.text, a.fileName, { dirty: true, origin: a.origin });
    expect(shown().demo).toBe(true);
    // written before this change: no origin field
    localStorage.setItem('civilverse.autosave.v1', JSON.stringify({ at: a.at, fileName: null, text: a.text }));
    expect(readAutosave()!.origin).toBe('opened');
    localStorage.setItem('civilverse.autosave.v1', JSON.stringify({ at: a.at, fileName: null, origin: 'something-else', text: a.text }));
    expect(readAutosave()!.origin).toBe('opened');
  });

  it('the project file content is the same whatever the origin (nothing is added to schema v8)', () => {
    runAction('demo');
    const demoText = serializeProject(S().project);
    useApp.setState({ dirty: false });
    loadFromText(demoText, 'x.cvp.json');
    // origin lives only in the session: neither the saved demo nor the reopened file carries it
    expect(demoText).not.toMatch(/"origin"/);
    expect(serializeProject(S().project)).not.toMatch(/"origin"/);
    expect(JSON.parse(serializeProject(S().project)).meta).toEqual(JSON.parse(demoText).meta);
  });
});
