/**
 * 3D text labels drawn INSIDE the WebGL canvas (Package 01.5, Known Bug 1).
 *
 * Until 01.4 labels were drei <Html> elements: DOM nodes positioned over the canvas. Under
 * React 19 StrictMode they logged "Attempted to synchronously unmount a root while React was
 * already rendering", and as DOM they could float above modals and menus.
 * Labels are now sprites with a canvas texture:
 *  - no extra React roots, so the StrictMode error is gone;
 *  - they are part of the canvas, so anything drawn over the canvas (modals, menus) covers them;
 *  - they are never picked (raycast disabled) and are drawn on top of the model (no depth test).
 *
 * Two sizing modes:
 *  - ScreenLabel: constant size in screen pixels (story tags, member ids, axis letters);
 *  - WorldLabel : constant size in model millimetres (grid bubbles — sized from the grid spacing
 *                 so neighbouring bubbles never overlap, Known Bug 4).
 */
import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';

export type LabelStyle = 'bubble' | 'tag' | 'tag-on' | 'member' | 'axis';

interface Tex { tex: THREE.CanvasTexture; w: number; h: number }

const FONT = '"Segoe UI", "Noto Sans Thai", Tahoma, sans-serif';
const PX = 3; // texture pixels per CSS pixel (sharp on HiDPI screens)

/** Pure layout used by the canvas drawing and by the tests: CSS pixel size of a label. */
export function labelBox(text: string, style: LabelStyle, measure: (font: string, s: string) => number): { w: number; h: number; font: string } {
  if (style === 'bubble') return { w: 24, h: 24, font: `600 11px ${FONT}` };
  if (style === 'axis') return { w: 14, h: 16, font: `600 12px ${FONT}` };
  const font = style === 'member' ? '10px ui-monospace, Consolas, monospace' : `${style === 'tag-on' ? '700 ' : ''}11px ${FONT}`;
  const pad = style === 'member' ? 2 : 4;
  return { w: Math.ceil(measure(font, text)) + pad * 2, h: style === 'member' ? 14 : 16, font };
}

let measureCtx: CanvasRenderingContext2D | null = null;
const measure = (font: string, s: string) => {
  measureCtx ??= document.createElement('canvas').getContext('2d');
  if (!measureCtx) return s.length * 7;
  measureCtx.font = font;
  return measureCtx.measureText(s).width;
};

function makeTexture(text: string, style: LabelStyle, color: string): Tex {
  const box = labelBox(text, style, measure);
  const c = document.createElement('canvas');
  c.width = box.w * PX; c.height = box.h * PX;
  const g = c.getContext('2d')!;
  g.scale(PX, PX);
  g.font = box.font;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  if (style === 'bubble') {
    g.beginPath(); g.arc(12, 12, 11, 0, Math.PI * 2);
    g.fillStyle = '#fff'; g.fill();
    g.lineWidth = 1.5; g.strokeStyle = '#4d5961'; g.stroke();
    g.fillStyle = '#1c2227';
  } else if (style !== 'axis') {
    g.fillStyle = style === 'member' ? 'rgba(255,255,255,.85)' : 'rgba(255,255,255,.8)';
    g.fillRect(0, 0, box.w, box.h);
    g.fillStyle = style === 'tag-on' ? '#c0161b' : style === 'tag' ? '#4d5961' : '#1c2227';
  } else g.fillStyle = color;
  g.fillText(text, box.w / 2, box.h / 2 + 0.5);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.minFilter = THREE.LinearFilter;
  tex.generateMipmaps = false;
  return { tex, w: box.w, h: box.h };
}

function useLabelTexture(text: string, style: LabelStyle, color: string) {
  const t = useMemo(() => makeTexture(text, style, color), [text, style, color]);
  useEffect(() => () => t.tex.dispose(), [t]);
  return t;
}

const noRaycast = () => undefined;

interface Common {
  position: readonly [number, number, number];
  text: string;
  style: LabelStyle;
  color?: string;
  /** 'center' (default) or 'left': the anchor point is the left edge, vertically centred */
  anchor?: 'center' | 'left';
}

/** World size of one screen pixel at `pos` for the current camera. */
function worldPerPixel(camera: THREE.Camera, pos: THREE.Vector3, heightPx: number): number {
  if ((camera as THREE.OrthographicCamera).isOrthographicCamera) {
    const o = camera as THREE.OrthographicCamera;
    return (o.top - o.bottom) / o.zoom / heightPx;
  }
  const pc = camera as THREE.PerspectiveCamera;
  // review m03: projection scales with camera-space depth (distance along the view axis), not the
  // straight-line distance — otherwise labels off the view axis are drawn too large
  const d = Math.max(-pos.clone().applyMatrix4(pc.matrixWorldInverse).z, pc.near);
  return (2 * d * Math.tan(THREE.MathUtils.degToRad(pc.fov) / 2)) / pc.zoom / heightPx;
}

/** Label of constant pixel size (like the old DOM labels). */
export function ScreenLabel({ position, text, style, color = '#1c2227', anchor = 'center' }: Common) {
  const ref = useRef<THREE.Sprite>(null);
  const t = useLabelTexture(text, style, color);
  const v = useMemo(() => new THREE.Vector3(), []);
  useFrame(({ camera, size }) => {
    const s = ref.current;
    if (!s) return;
    const k = worldPerPixel(camera, s.getWorldPosition(v), size.height);
    s.scale.set(t.w * k, t.h * k, 1);
  });
  return (
    <sprite ref={ref} position={position as [number, number, number]} center={anchor === 'left' ? new THREE.Vector2(-6 / t.w, 0.5) : new THREE.Vector2(0.5, 0.5)} raycast={noRaycast} renderOrder={10}>
      <spriteMaterial map={t.tex} transparent depthTest={false} depthWrite={false} />
    </sprite>
  );
}

/** Label of constant size in render units (metres): `height` = label height. */
export function WorldLabel({ position, text, style, color = '#1c2227', height }: Common & { height: number }) {
  const t = useLabelTexture(text, style, color);
  return (
    <sprite position={position as [number, number, number]} scale={[(height * t.w) / t.h, height, 1]} raycast={noRaycast} renderOrder={10}>
      <spriteMaterial map={t.tex} transparent depthTest={false} depthWrite={false} />
    </sprite>
  );
}

/**
 * Grid bubble diameter (mm): 0.7 × the smallest spacing between neighbouring grid lines, at most
 * 1200 mm, so bubbles of adjacent lines never touch (Known Bug 4). Pure, unit-tested.
 */
export function gridBubbleSize(coordsX: readonly number[], coordsY: readonly number[]): number {
  let min = Infinity;
  for (const cs of [coordsX, coordsY]) {
    const s = [...cs].sort((a, b) => a - b);
    for (let i = 1; i < s.length; i++) if (s[i] - s[i - 1] > 0) min = Math.min(min, s[i] - s[i - 1]);
  }
  return Number.isFinite(min) ? Math.min(1200, 0.7 * min) : 900; // review m03: no floor, so bubbles never overlap
}
