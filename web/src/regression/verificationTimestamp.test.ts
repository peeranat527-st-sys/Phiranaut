/**
 * Master 02 final closeout — M02-C01: strict verification timestamp contract (TS ↔ Python).
 *
 * Contract (docs/DATA_SCHEMA.md, "Verification timestamp"):
 *   YYYY-MM-DDTHH:MM:SS[.f{1,9}](Z | ±HH:MM)
 *   year 0001–9999 · real calendar day (Gregorian leap years: ÷4, not ÷100 unless ÷400) · hour 00–23 ·
 *   minute 00–59 · second 00–59 (no leap second) · ASCII digits, upper-case T and Z only ·
 *   offset hour 00–23, minute 00–59, "-00:00" (unknown offset, RFC 3339 §4.3) rejected ·
 *   timezone required · nothing before or after (no whitespace, no newline).
 * The expected answers below are written by hand from that contract — they are NOT produced by
 * Date.parse() or datetime.fromisoformat().
 *
 * samples/verification-contract.json is written ONLY with UPDATE_SAMPLES='1' and is checked by
 * engine/tests/test_verification_contract.py.
 */
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { buildDemoProject } from '../core/demo/demoModel';
import { materialValues, verificationProblem } from '../core/library/materials';
import { sectionProvenance, sectionSnapshot, sectionVerificationProblem } from '../core/library/sections';
import { verificationTimestampProblem } from '../core/model/timestamp';
import type { Project } from '../core/model/schema';
import { parseProjectWithReport, serializeProject } from '../core/model/serialize';
import { validateProject } from '../core/validation/validate';

const file = resolve(dirname(fileURLToPath(import.meta.url)), '../../../samples/verification-contract.json');

/** [text, valid by the contract] — hand-written */
export const TIMESTAMP_CASES: [string, boolean][] = [
  // valid
  ['2024-02-29T00:00:00Z', true], // leap year
  ['2025-02-28T23:59:59Z', true],
  ['2026-12-13T10:30:00.000Z', true], // what the program writes (toISOString)
  ['2000-02-29T12:00:00Z', true], // century divisible by 400 → leap
  ['2026-01-31T00:00:00Z', true],
  ['2026-04-30T00:00:00Z', true],
  ['0001-01-01T00:00:00Z', true],
  ['9999-12-31T23:59:59Z', true],
  ['2026-12-13T17:30:00+07:00', true],
  ['2026-12-13T05:00:00-03:30', true],
  ['2026-12-13T10:30:00+00:00', true],
  ['2026-12-13T23:59:59+23:59', true],
  ['2026-12-13T10:30:00.5Z', true],
  ['2026-12-13T10:30:00.123456789Z', true],
  ['2026-12-13T10:30:00.123+07:00', true],
  // invalid calendar
  ['2025-02-29T00:00:00Z', false],
  ['2025-02-30T00:00:00Z', false],
  ['2025-04-31T00:00:00Z', false],
  ['2025-06-31T00:00:00Z', false],
  ['2025-13-01T00:00:00Z', false],
  ['2025-00-01T00:00:00Z', false],
  ['2025-01-00T00:00:00Z', false],
  ['2025-01-32T00:00:00Z', false],
  ['1900-02-29T00:00:00Z', false], // century not divisible by 400
  ['2100-02-29T00:00:00Z', false],
  ['0000-01-01T00:00:00Z', false],
  // invalid time
  ['2026-12-13T24:00:00Z', false],
  ['2026-12-13T25:00:00Z', false],
  ['2026-12-13T10:60:00Z', false],
  ['2026-12-13T10:30:60Z', false], // leap second not in the contract
  ['2026-12-13T10:30Z', false],
  ['2026-12-13T10:30:00.Z', false],
  ['2026-12-13T10:30:00.1234567890Z', false],
  // invalid / missing timezone
  ['2026-12-13T10:30:00', false],
  ['2026-12-13T10:30:00+24:00', false],
  ['2026-12-13T10:30:00+07:60', false],
  ['2026-12-13T10:30:00-00:00', false],
  ['2026-12-13T10:30:00+0700', false],
  ['2026-12-13T10:30:00+07', false],
  ['2026-12-13T10:30:00 UTC', false],
  ['2026-12-13T10:30:00z', false],
  // shape
  ['2026-12-13', false], // date only
  ['', false],
  ['yesterday', false],
  ['2026-12-13t10:30:00Z', false],
  ['2026-12-13 10:30:00Z', false],
  ['+02026-12-13T10:30:00Z', false],
  [' 2026-12-13T10:30:00Z', false],
  ['2026-12-13T10:30:00Z ', false],
  ['2026-12-13T10:30:00Z\n', false],
  ['２０２６-12-13T10:30:00Z', false], // full-width digits
  ['2026-1-13T10:30:00Z', false],
  ['20261213T103000Z', false], // basic format not in the profile
];

/** Timestamps used in whole-project cases (material + section records) */
// '' is not here: the schema (verifiedAt min length 1) rejects the file on load in both languages, so it never reaches these checks
const PROJECT_STAMPS = ['2026-12-13T10:30:00.000Z', '2024-02-29T00:00:00Z', '2025-02-30T00:00:00Z', '2025-02-29T00:00:00Z', '1900-02-29T00:00:00Z', '2026-12-13', '2026-12-13T10:30:00', '2026-12-13T10:30:00+0700'];

function verifiedProject(stamp: string, opts: { snapshotMismatch?: boolean } = {}): Project {
  const p = buildDemoProject(new Date('2026-12-10T00:00:00.000Z'));
  p.meta.projectId = 'demo-0000-0000-0000-000000000001';
  const m = p.materials[0], s = p.sections[0];
  const values = materialValues(m);
  if (opts.snapshotMismatch) values[Object.keys(values).find(k => typeof values[k] === 'number')!] = -1;
  // TEST-* strings: test fixtures only, not a real standard or clause
  m.sample = false;
  m.verification = { standard: 'TEST-STANDARD-REF', clause: 'TEST-CLAUSE', verifiedBy: 'Test Engineer', verifiedAt: stamp, values, note: '' };
  s.sample = false;
  s.verification = { standard: 'TEST-STANDARD-REF', clause: 'TEST-CLAUSE', verifiedBy: 'Test Engineer', verifiedAt: stamp, snapshot: sectionSnapshot(s), note: '' };
  return JSON.parse(JSON.stringify(p));
}

function outcome(p: Project) {
  const m = p.materials[0], s = p.sections[0];
  const codes = validateProject(p).filter(i => i.refs?.some(r => (r.kind === 'material' && r.id === m.id) || (r.kind === 'section' && r.id === s.id))).map(i => `${i.severity}:${i.code}`);
  return {
    materialVerified: verificationProblem(m) === null,
    sectionVerified: sectionVerificationProblem(s) === null,
    sectionProvenance: sectionProvenance(s),
    materialSample: m.sample,
    sectionSample: s.sample,
    codes: [...new Set(codes)].sort(),
  };
}

describe('M02-C01 strict verification timestamp contract', () => {
  it('contract function: every hand-written case', () => {
    const wrong = TIMESTAMP_CASES.filter(([t, ok]) => (verificationTimestampProblem(t) === null) !== ok).map(([t, ok]) => `${JSON.stringify(t)} expected ${ok ? 'valid' : 'invalid'}`);
    expect(wrong).toEqual([]);
  });

  it('material and section use the same contract (an impossible date is never verified)', () => {
    for (const [t, ok] of TIMESTAMP_CASES) {
      const o = outcome(verifiedProject(t));
      expect(o.materialVerified, `material ${JSON.stringify(t)}`).toBe(ok);
      expect(o.sectionVerified, `section ${JSON.stringify(t)}`).toBe(ok);
      expect(o.sectionProvenance, `section provenance ${JSON.stringify(t)}`).toBe(ok ? 'verified' : 'stale');
    }
  });

  it('reproduction from the review: 2025-02-30 — Error for the material, stale warning for the section, record kept', () => {
    const p = verifiedProject('2025-02-30T00:00:00Z');
    const o = outcome(p);
    expect(o.codes).toEqual(['error:UNVERIFIED_MATERIAL', 'warning:SECTION_VERIFICATION_STALE']);
    expect(verificationProblem(p.materials[0])).toMatch(/วันที่ตรวจสอบ/);
    expect(sectionVerificationProblem(p.sections[0])).toMatch(/วันที่ตรวจสอบ/);
    // the record is never removed or rewritten
    expect(p.materials[0].verification?.verifiedAt).toBe('2025-02-30T00:00:00Z');
    expect(p.sections[0].verification?.verifiedAt).toBe('2025-02-30T00:00:00Z');
  });

  it('a valid timestamp with a changed value is still stale (snapshot check unchanged)', () => {
    const o = outcome(verifiedProject('2026-12-13T10:30:00.000Z', { snapshotMismatch: true }));
    expect(o.materialVerified).toBe(false);
    expect(o.codes).toContain('error:UNVERIFIED_MATERIAL');
  });

  it('save → reopen keeps an invalid timestamp byte for byte and still not verified (file still opens)', () => {
    for (const t of ['2025-02-30T00:00:00Z', '2026-12-13', '2026-12-13T10:30:00.000Z']) {
      const p = verifiedProject(t);
      const r = parseProjectWithReport(serializeProject(p));
      expect(r.project, t).not.toBeNull();
      const q = r.project!;
      expect(q.materials[0].verification?.verifiedAt).toBe(t);
      expect(q.sections[0].verification?.verifiedAt).toBe(t);
      expect(outcome(q)).toEqual(outcome(p));
    }
  });

  it('timestamps the program writes always satisfy the contract', () => {
    for (const ms of [0, 951782400000, 1797165000000, 253402300799999]) expect(verificationTimestampProblem(new Date(ms).toISOString()), String(ms)).toBeNull();
  });

  it('samples/verification-contract.json is up to date (a normal run never writes it)', () => {
    const data = {
      generatedBy: 'web/src/regression/verificationTimestamp.test.ts',
      contract: 'YYYY-MM-DDTHH:MM:SS[.f{1,9}](Z|±HH:MM) — see docs/DATA_SCHEMA.md',
      timestamps: TIMESTAMP_CASES.map(([text, valid]) => ({ text, valid })),
      projects: [
        ...PROJECT_STAMPS.map(t => ({ name: `verifiedAt=${JSON.stringify(t)}`, project: verifiedProject(t), outcome: outcome(verifiedProject(t)) })),
        { name: 'snapshot mismatch with a valid timestamp', project: verifiedProject('2026-12-13T10:30:00.000Z', { snapshotMismatch: true }), outcome: outcome(verifiedProject('2026-12-13T10:30:00.000Z', { snapshotMismatch: true })) },
      ],
    };
    const text = JSON.stringify(data, null, 1) + '\n';
    if (process.env.UPDATE_SAMPLES === '1') writeFileSync(file, text, 'utf8');
    expect(existsSync(file), `missing ${file} — regenerate on purpose with UPDATE_SAMPLES='1'`).toBe(true);
    expect(readFileSync(file, 'utf8')).toBe(text);
  });
});
