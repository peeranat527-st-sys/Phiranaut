import { describe, expect, it } from 'vitest';
import { cross, dot, engDirToRender, engToRender, memberLocalAxes, renderDirToEng, renderToEng } from './transform';

const close = (a: readonly number[], b: readonly number[], d = 12) => a.forEach((v, i) => expect(v).toBeCloseTo(b[i], d));

describe('engineering ↔ render transform', () => {
  it('maps Z-up mm to Y-up metres', () => {
    close(engToRender([1000, 2000, 3000]), [1, 3, -2]);
    close(engDirToRender([0, 0, 1]), [0, 1, 0]);
  });

  it('round-trips points and directions', () => {
    for (const p of [[0, 0, 0], [12000, -5000, 9000], [1.5, 2.25, -3.125]] as const) {
      close(renderToEng(engToRender(p)), p, 9);
      close(renderDirToEng(engDirToRender(p)), p, 9);
    }
  });

  it('preserves handedness (X × Y = Z maps to x × y = z)', () => {
    const X = engDirToRender([1, 0, 0]), Y = engDirToRender([0, 1, 0]), Z = engDirToRender([0, 0, 1]);
    close(cross(X, Y), Z);
  });
});

describe('member local axes', () => {
  it('beam along +X: y = +Y, z = +Z', () => {
    const a = memberLocalAxes([0, 0, 3000], [4000, 0, 3000]);
    close(a.x, [1, 0, 0]); close(a.y, [0, 1, 0]); close(a.z, [0, 0, 1]);
  });

  it('beam along +Y: z stays up', () => {
    const a = memberLocalAxes([0, 0, 0], [0, 5000, 0]);
    close(a.z, [0, 0, 1]);
  });

  it('vertical column: z = +X global, right-handed', () => {
    const a = memberLocalAxes([0, 0, 0], [0, 0, 3000]);
    close(a.x, [0, 0, 1]); close(a.z, [1, 0, 0]);
    close(cross(a.x, a.y), a.z);
  });

  it('rotation keeps the triad orthonormal', () => {
    const a = memberLocalAxes([0, 0, 0], [3000, 4000, 1000], Math.PI / 6);
    expect(dot(a.x, a.y)).toBeCloseTo(0, 12);
    expect(dot(a.y, a.z)).toBeCloseTo(0, 12);
    close(cross(a.x, a.y), a.z);
  });
});
