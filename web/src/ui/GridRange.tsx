/**
 * Package 01.10 (schema v9): editor of a grid line's story range — "ทุกชั้น" (null) or
 * "จากชั้น … ถึงชั้น …" (inclusive, by elevation). Used by Properties and the Grid System dialog.
 */
import { sortedStories } from '../core/model/story';
import type { GridStoryRange, Project } from '../core/model/schema';

export function GridRangeEdit({ p, value, onChange, testId, compact = false }: {
  p: Project;
  value: GridStoryRange | null;
  onChange: (r: GridStoryRange | null) => void;
  testId?: string;
  compact?: boolean;
}) {
  const st = sortedStories(p);
  const all = value === null;
  const lo = st[0]?.id ?? '', hi = st.at(-1)?.id ?? '';
  const opts = st.map(s => <option key={s.id} value={s.id}>{s.name}</option>);
  return (
    <span className={'grid-range' + (compact ? ' compact' : '')} data-testid={testId}>
      <label title="เส้นกริดนี้ใช้กับทุกชั้น">
        <input type="checkbox" aria-label="ทุกชั้น" checked={all} disabled={!st.length}
          onChange={e => onChange(e.target.checked ? null : { from: lo, to: hi })} /> ทุกชั้น
      </label>
      {!all && value && (
        <>
          <select aria-label="จากชั้น" value={value.from} onChange={e => onChange({ ...value, from: e.target.value })}>{opts}</select>
          <span>ถึง</span>
          <select aria-label="ถึงชั้น" value={value.to} onChange={e => onChange({ ...value, to: e.target.value })}>{opts}</select>
        </>
      )}
    </span>
  );
}
