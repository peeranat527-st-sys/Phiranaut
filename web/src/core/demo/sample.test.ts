/**
 * Keeps samples/demo-project.cvp.json (shared with the Python engine tests) in sync
 * with buildDemoProject(). Regenerate with:  UPDATE_SAMPLES=1 npx vitest run sample
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { parseProject, serializeProject } from '../model/serialize';
import { buildDemoProject } from './demoModel';

const file = resolve(dirname(fileURLToPath(import.meta.url)), '../../../../samples/demo-project.cvp.json');
const FIXED = new Date('2026-12-10T00:00:00.000Z');

describe('sample project file', () => {
  it('matches the demonstration model and re-opens without loss', () => {
    const demo = buildDemoProject(FIXED);
    demo.meta.projectId = 'demo-0000-0000-0000-000000000001';
    const text = serializeProject(demo) + '\n';
    if (process.env.UPDATE_SAMPLES || !existsSync(file)) {
      mkdirSync(dirname(file), { recursive: true });
      writeFileSync(file, text, 'utf8');
    }
    const onDisk = readFileSync(file, 'utf8');
    expect(onDisk).toBe(text);
    expect(parseProject(onDisk)).toEqual(demo);
  });
});
