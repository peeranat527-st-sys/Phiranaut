/**
 * Founder D-20 (Master 02 final closeout): which notices a project shows.
 * Phase 1 has no solver, design engine or engineer sign-off, so every project is
 * NOT FOR CONSTRUCTION · NOT STRUCTURALLY VERIFIED; DEMONSTRATION MODEL only for the demonstration model.
 */
import { describe, expect, it } from 'vitest';
import { buildDemoProject } from '../core/demo/demoModel';
import { NOTICE_DEMO, NOTICE_NOT_FOR_CONSTRUCTION, NOTICE_NOT_VERIFIED, projectNotices } from '../core/model/disclaimer';
import { createProject } from '../core/model/project';
import { parseProject, serializeProject } from '../core/model/serialize';

describe('D-20 project notices', () => {
  it('texts are the ones the Founder decided', () => {
    expect([NOTICE_DEMO, NOTICE_NOT_FOR_CONSTRUCTION, NOTICE_NOT_VERIFIED]).toEqual(['DEMONSTRATION MODEL', 'NOT FOR CONSTRUCTION', 'NOT STRUCTURALLY VERIFIED']);
  });
  it('demonstration model: demo + both status notices, also after save → reopen', () => {
    const p = buildDemoProject(new Date(0));
    for (const q of [p, parseProject(serializeProject(p))]) expect(projectNotices(q)).toEqual({ demo: true, status: ['NOT FOR CONSTRUCTION', 'NOT STRUCTURALLY VERIFIED'] });
  });
  it('a project the user creates: status notices, never the demo flag', () => {
    const p = createProject({ name: 'บ้านพักอาศัย 2 ชั้น', number: 'P-01', description: 'งานจริงของผู้ใช้', client: '', location: '', engineer: '' });
    expect(projectNotices(p)).toEqual({ demo: false, status: ['NOT FOR CONSTRUCTION', 'NOT STRUCTURALLY VERIFIED'] });
    expect(projectNotices(parseProject(serializeProject(p)))).toEqual(projectNotices(p));
  });
});
