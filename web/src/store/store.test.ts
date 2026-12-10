import { beforeEach, describe, expect, it } from 'vitest';
import { buildDemoProject } from '../core/demo/demoModel';
import { updateMembers } from '../core/model/members';
import { useApp } from './store';

describe('store: selection, property editing, undo/redo', () => {
  beforeEach(() => useApp.getState().load(buildDemoProject(), null, 'reset'));

  it('selects single and multiple objects', () => {
    const s = useApp.getState();
    s.select([{ kind: 'member', id: 'C-001' }]);
    expect(useApp.getState().selection).toEqual([{ kind: 'member', id: 'C-001' }]);
    s.select([{ kind: 'member', id: 'C-002' }], true);
    expect(useApp.getState().selection.length).toBe(2);
    s.select([{ kind: 'member', id: 'C-001' }], true);
    expect(useApp.getState().selection).toEqual([{ kind: 'member', id: 'C-002' }]);
  });

  it('edits a property, records history, keeps untouched objects identical', () => {
    const before = useApp.getState().project;
    const ok = useApp.getState().apply('change section', p => updateMembers(p, ['B-001'], { sectionId: 'SEC-C400' }));
    expect(ok).toBe(true);
    const after = useApp.getState().project;
    expect(after.members.find(m => m.id === 'B-001')!.sectionId).toBe('SEC-C400');
    expect(after.members.find(m => m.id === 'B-002')).toBe(before.members.find(m => m.id === 'B-002'));
    expect(useApp.getState().dirty).toBe(true);
    useApp.getState().undo();
    expect(useApp.getState().project).toBe(before);
    useApp.getState().redo();
    expect(useApp.getState().project).toBe(after);
  });

  it('failed edits leave the model unchanged and log an error', () => {
    const before = useApp.getState().project;
    const ok = useApp.getState().apply('bad', p => updateMembers(p, ['B-001'], { sectionId: 'NOPE' }));
    expect(ok).toBe(false);
    expect(useApp.getState().project).toBe(before);
    expect(useApp.getState().log.at(-1)!.level).toBe('error');
  });

  it('deleting a selected object clears it from the selection', () => {
    useApp.getState().select([{ kind: 'member', id: 'B-001' }]);
    useApp.getState().apply('delete', p => ({ ...p, members: p.members.filter(m => m.id !== 'B-001') }));
    expect(useApp.getState().selection).toEqual([]);
  });
});
