/**
 * 3D viewport. Reads the engineering model and draws it through the
 * engineering → render coordinate transform. It never writes coordinates back
 * except through store actions on the engineering model.
 *
 * Performance strategy: one memoised React component per member keyed by id;
 * unchanged member/node/section objects keep identity after an edit (immutable
 * updates), so only edited members re-render. Box/cylinder geometries are shared
 * and scaled per member. Nodes use a single InstancedMesh.
 *
 * Package 01.2 (m02): members in the normal state are drawn in instanced batches
 * (InstancedMembers, see memberBatches.ts) — a fixed number of draw calls for any model size.
 */
import { finiteRange } from '../core/coords/extent';
/** level tag in m (drawing convention); a value the unit system cannot represent shows — instead of throwing in render */
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { OrbitControls, OrthographicCamera, PerspectiveCamera } from '@react-three/drei';
import { memo, useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { engDirToRender, engToRender, memberLocalAxes, RENDER_SCALE } from '../core/coords/transform';
import { addGridLine, gridLineFromPoints, gridsOnStory, lastGridLine, nearestParallel, snapGridDrawPoint, snapToGrid } from '../core/model/grid';
import { fmt } from '../ui/format';
import { memberRenderSpec } from './memberSpec';
import { buildMemberBatches } from './memberBatches';
import { gridBubbleSize, ScreenLabel, WorldLabel } from './labels';
import { FoundationsView } from './FoundationsView';
import { SlabsView } from './SlabsView';
import { createBeamByCoords, createColumnByCoords } from '../core/model/members';
import { ensureNode, findNodeAt } from '../core/model/nodes';
import { indexById } from '../core/model/project';
import { formatStoryLevel, ownerStory, sortedStories, storyBelow } from '../core/model/story'; // formatStoryLevel: D-14 level tags in m
import type { Member, ModelNode, Project, Section } from '../core/model/schema';
import { useApp, type SelRef } from '../store/store';

const C = {
  beam: '#3b82c4', column: '#d9822b', sel: '#e8251a', hover: '#ffd24a', node: '#20262c', grid: '#8a96a0', story: '#6b7a86', pending: '#e8251a', invalid: '#c0161b',
};

/** Member labels are DOM overlays; above this count they are not drawn (performance). */
const MAX_LABELS = 400;

const BOX = new THREE.BoxGeometry(1, 1, 1);
const CYL = new THREE.CylinderGeometry(0.5, 0.5, 1, 24).rotateZ(Math.PI / 2); // axis along local x
const EDGES_BOX = new THREE.EdgesGeometry(BOX);
const EDGES_CYL = new THREE.EdgesGeometry(CYL, 30);


// ---------------------------------------------------------------- members
interface MemberViewProps {
  m: Member;
  a: ModelNode | undefined;
  b: ModelNode | undefined;
  sec: Section | undefined;
  mode: 'solid' | 'wireframe' | 'analytical';
  selected: boolean;
  hovered: boolean;
  showLocal: boolean;
}

const MemberView = memo(function MemberView({ m, a, b, sec, mode, selected, hovered, showLocal }: MemberViewProps) {
  const data = useMemo(() => {
    const spec = memberRenderSpec(m, a, b, sec);
    if (spec.kind === 'invalid') {
      // no made-up geometry: a dashed red centre line only (when both nodes exist)
      return spec.start && spec.end ? { invalid: true as const, line: new Float32Array([...engToRender(spec.start), ...engToRender(spec.end)]), reason: spec.reason } : null;
    }
    const ax = spec.axes;
    const X = new THREE.Vector3(...engDirToRender(ax.x)), Y = new THREE.Vector3(...engDirToRender(ax.y)), Z = new THREE.Vector3(...engDirToRender(ax.z));
    const quat = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(X, Y, Z));
    return {
      invalid: false as const, outline: spec.kind === 'outline',
      pos: engToRender(spec.mid), quat, scale: [spec.phys / RENDER_SCALE, spec.width / RENDER_SCALE, spec.depth / RENDER_SCALE] as [number, number, number],
      line: new Float32Array([...engToRender(spec.start), ...engToRender(spec.end)]),
      round: spec.round, axes: ax, start: engToRender(spec.start), L: spec.L,
    };
  }, [m, a, b, sec]);
  if (!data) return null;
  const userData = { kind: 'member', id: m.id };
  if (data.invalid) return <AnalyticalLine line={data.line} color={selected ? C.sel : hovered ? C.hover : C.invalid} userData={userData} dashed />;
  const color = selected ? C.sel : hovered ? C.hover : m.type === 'column' ? C.column : C.beam;
  const drawMode = data.outline && mode === 'solid' ? 'wireframe' : mode; // pending sections: envelope outline only
  return (
    <group>
      {drawMode !== 'analytical' && (
        <group position={data.pos} quaternion={data.quat} scale={data.scale}>
          {drawMode === 'solid' && (
            <mesh geometry={data.round ? CYL : BOX} userData={userData}>
              <meshStandardMaterial color={color} roughness={0.8} metalness={0} transparent={!selected} opacity={selected ? 1 : 0.92} />
            </mesh>
          )}
          <lineSegments geometry={data.round ? EDGES_CYL : EDGES_BOX} userData={drawMode === 'wireframe' ? userData : undefined}>
            <lineBasicMaterial color={drawMode === 'wireframe' ? color : '#1c2227'} transparent opacity={drawMode === 'wireframe' ? 1 : 0.35} />
          </lineSegments>
          {drawMode === 'wireframe' && (
            <mesh geometry={BOX} userData={userData} visible={false} />
          )}
        </group>
      )}
      {drawMode === 'analytical' && <AnalyticalLine line={data.line} color={color} userData={userData} />}
      {showLocal && selected && <LocalAxes origin={data.start} axes={data.axes} size={Math.min(1, data.L / RENDER_SCALE / 3)} />}
    </group>
  );
});

// ---------------------------------------------------------------- members (instanced, Package 01.2 m02)
type DrawSpec = Extract<ReturnType<typeof memberRenderSpec>, { kind: 'solid' | 'outline' }>;
const PICK_T = 0.12; // render units, thickness of the invisible pick box of analytical lines

function specMatrix(s: DrawSpec, analytical: boolean, out: THREE.Matrix4) {
  const X = new THREE.Vector3(...engDirToRender(s.axes.x)), Y = new THREE.Vector3(...engDirToRender(s.axes.y)), Z = new THREE.Vector3(...engDirToRender(s.axes.z));
  const q = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(X, Y, Z));
  if (analytical) {
    const mid: [number, number, number] = [(s.start[0] + s.end[0]) / 2, (s.start[1] + s.end[1]) / 2, (s.start[2] + s.end[2]) / 2];
    return out.compose(new THREE.Vector3(...engToRender(mid)), q, new THREE.Vector3(s.L / RENDER_SCALE, PICK_T, PICK_T));
  }
  return out.compose(new THREE.Vector3(...engToRender(s.mid)), q, new THREE.Vector3(s.phys / RENDER_SCALE, s.width / RENDER_SCALE, s.depth / RENDER_SCALE));
}

/**
 * All members in the normal state, drawn with a fixed number of draw calls:
 * solid → one InstancedMesh per geometry (box, cylinder) + one merged edge LineSegments;
 * wireframe / analytical → one merged LineSegments (+ invisible instanced boxes for picking).
 * Picking uses instanceId → member id (userData.kind 'member-instances').
 */
function InstancedMembers({ ids, specs, types, mode }: { ids: string[]; specs: Map<string, DrawSpec>; types: Map<string, Member['type']>; mode: 'solid' | 'wireframe' | 'analytical' }) {
  const { box, cyl, lines } = useMemo(() => {
    const box: string[] = [], cyl: string[] = [];
    for (const id of ids) (specs.get(id)!.round && mode !== 'analytical' ? cyl : box).push(id);
    const pos: number[] = [], col: number[] = [];
    const m = new THREE.Matrix4(), v = new THREE.Vector3(), c = new THREE.Color();
    for (const id of ids) {
      const s = specs.get(id)!;
      c.set(mode === 'solid' ? '#1c2227' : types.get(id) === 'column' ? C.column : C.beam);
      if (mode === 'analytical') {
        for (const p of [s.start, s.end]) { pos.push(...engToRender(p)); col.push(c.r, c.g, c.b); }
        continue;
      }
      specMatrix(s, false, m);
      const src = (s.round ? EDGES_CYL : EDGES_BOX).getAttribute('position');
      for (let i = 0; i < src.count; i++) { v.fromBufferAttribute(src, i).applyMatrix4(m); pos.push(v.x, v.y, v.z); col.push(c.r, c.g, c.b); }
    }
    const lines = new THREE.BufferGeometry();
    lines.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    lines.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    return { box, cyl, lines };
  }, [ids, specs, types, mode]);
  useEffect(() => () => lines.dispose(), [lines]);
  return (
    <>
      {box.length > 0 && <MemberInstances ids={box} specs={specs} types={types} geometry={BOX} analytical={mode === 'analytical'} visible={mode === 'solid'} />}
      {cyl.length > 0 && <MemberInstances ids={cyl} specs={specs} types={types} geometry={mode === 'solid' ? CYL : BOX} analytical={false} visible={mode === 'solid'} />}
      <lineSegments geometry={lines}>
        <lineBasicMaterial vertexColors transparent={mode === 'solid'} opacity={mode === 'solid' ? 0.35 : 1} />
      </lineSegments>
    </>
  );
}

function MemberInstances({ ids, specs, types, geometry, analytical, visible }: { ids: string[]; specs: Map<string, DrawSpec>; types: Map<string, Member['type']>; geometry: THREE.BufferGeometry; analytical: boolean; visible: boolean }) {
  const ref = useRef<THREE.InstancedMesh>(null);
  useLayoutEffect(() => {
    const im = ref.current;
    if (!im) return;
    const m = new THREE.Matrix4(), c = new THREE.Color();
    ids.forEach((id, i) => {
      im.setMatrixAt(i, specMatrix(specs.get(id)!, analytical, m));
      im.setColorAt(i, c.set(types.get(id) === 'column' ? C.column : C.beam));
    });
    im.count = ids.length;
    im.instanceMatrix.needsUpdate = true;
    if (im.instanceColor) im.instanceColor.needsUpdate = true;
    im.computeBoundingSphere();
  }, [ids, specs, types, analytical]);
  // capacity grows in steps so small edits do not rebuild the GPU buffers
  const cap = Math.max(16, 2 ** Math.ceil(Math.log2(ids.length)));
  return (
    <instancedMesh ref={ref} key={cap} args={[geometry, undefined, cap]} visible={visible} userData={{ kind: 'member-instances', ids }}>
      <meshStandardMaterial roughness={0.8} metalness={0} transparent opacity={0.92} />
    </instancedMesh>
  );
}

function AnalyticalLine({ line, color, userData, dashed }: { line: Float32Array; color: string; userData: object; dashed?: boolean }) {
  const geo = useMemo(() => {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(line, 3));
    return g;
  }, [line]);
  useEffect(() => () => geo.dispose(), [geo]);
  const segRef = useRef<THREE.LineSegments>(null);
  useLayoutEffect(() => { if (dashed) segRef.current?.computeLineDistances(); }, [dashed, geo]);
  // a thin invisible box makes lines pickable
  const s = new THREE.Vector3(line[0], line[1], line[2]), e = new THREE.Vector3(line[3], line[4], line[5]);
  const mid = s.clone().add(e).multiplyScalar(0.5), len = s.distanceTo(e);
  const pickable = len > 0;
  const q = pickable ? new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(1, 0, 0), e.clone().sub(s).normalize()) : new THREE.Quaternion();
  return (
    <>
      <lineSegments ref={segRef} geometry={geo}>{dashed ? <lineDashedMaterial color={color} dashSize={0.15} gapSize={0.1} /> : <lineBasicMaterial color={color} />}</lineSegments>
      {pickable && <mesh geometry={BOX} position={mid} quaternion={q} scale={[len, 0.12, 0.12]} userData={userData} visible={false} />}
    </>
  );
}

function Arrow({ from, dir, len, color, label }: { from: [number, number, number]; dir: [number, number, number]; len: number; color: string; label: string }) {
  const obj = useMemo(() => new THREE.ArrowHelper(new THREE.Vector3(...dir).normalize(), new THREE.Vector3(...from), len, color, len * 0.18, len * 0.09), [from, dir, len, color]);
  const tip = new THREE.Vector3(...from).add(new THREE.Vector3(...dir).normalize().multiplyScalar(len * 1.12));
  return (
    <>
      <primitive object={obj} />
      <ScreenLabel position={[tip.x, tip.y, tip.z]} text={label} style="axis" color={color} />
    </>
  );
}

function LocalAxes({ origin, axes, size }: { origin: [number, number, number]; axes: ReturnType<typeof memberLocalAxes>; size: number }) {
  return (
    <group>
      <Arrow from={origin} dir={engDirToRender(axes.x)} len={size} color="#e8251a" label="1" />
      <Arrow from={origin} dir={engDirToRender(axes.y)} len={size} color="#1a9e3a" label="2" />
      <Arrow from={origin} dir={engDirToRender(axes.z)} len={size} color="#2b6be8" label="3" />
    </group>
  );
}

// ---------------------------------------------------------------- nodes (instanced)
function NodesView({ nodes, selected, hovered, pending, radius }: { nodes: ModelNode[]; selected: Set<string>; hovered: string | null; pending: string | null; radius: number }) {
  const ref = useRef<THREE.InstancedMesh>(null);
  const geo = useMemo(() => new THREE.SphereGeometry(1, 12, 8), []);
  useLayoutEffect(() => {
    const im = ref.current;
    if (!im) return;
    const m = new THREE.Matrix4(), col = new THREE.Color();
    nodes.forEach((n, i) => {
      const hot = selected.has(n.id) || pending === n.id;
      const s = radius * (hot || hovered === n.id ? 1.6 : 1);
      m.makeScale(s, s, s).setPosition(...engToRender([n.x, n.y, n.z]));
      im.setMatrixAt(i, m);
      im.setColorAt(i, col.set(hot ? C.sel : hovered === n.id ? C.hover : C.node));
    });
    im.count = nodes.length;
    im.instanceMatrix.needsUpdate = true;
    if (im.instanceColor) im.instanceColor.needsUpdate = true;
    im.computeBoundingSphere();
  }, [nodes, selected, hovered, pending, radius]);
  return (
    <instancedMesh ref={ref} args={[geo, undefined, Math.max(1, nodes.length)]} userData={{ kind: 'node-instances', ids: nodes.map(n => n.id) }} key={Math.max(1, nodes.length) > 2000 ? 'big' : 'small'}>
      <meshBasicMaterial />
    </instancedMesh>
  );
}

// ---------------------------------------------------------------- grid + stories
function GridView({ p, z, showLabels, storyId }: { p: Project; z: number; showLabels: boolean; storyId: string | null }) {
  const { segs, labels, bubble } = useMemo(() => {
    // Package 01.10 (v9): only the lines whose story range covers the work-plane story
    const xs = gridsOnStory(p, 'x', storyId), ys = gridsOnStory(p, 'y', storyId);
    if (!xs.length && !ys.length) return { segs: null, labels: [] as { pos: [number, number, number]; text: string }[], bubble: 0 };
    const allX = xs.map(g => g.coord), allY = ys.map(g => g.coord);
    const ext = 1500;
    const x0 = Math.min(0, ...allX) - ext, x1 = Math.max(0, ...allX) + ext, y0 = Math.min(0, ...allY) - ext, y1 = Math.max(0, ...allY) + ext;
    const pts: number[] = [];
    const labels: { pos: [number, number, number]; text: string }[] = [];
    // Package 01.5 (Known Bug 4): bubble size from the grid spacing, placed just past the line end
    const bubble = gridBubbleSize(allX, allY), r = bubble / 2 + 100;
    for (const g of xs) { pts.push(...engToRender([g.coord, y0, z]), ...engToRender([g.coord, y1, z])); labels.push({ pos: engToRender([g.coord, y0 - r, z]), text: g.label }, { pos: engToRender([g.coord, y1 + r, z]), text: g.label }); }
    for (const g of ys) { pts.push(...engToRender([x0, g.coord, z]), ...engToRender([x1, g.coord, z])); labels.push({ pos: engToRender([x0 - r, g.coord, z]), text: g.label }, { pos: engToRender([x1 + r, g.coord, z]), text: g.label }); }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
    return { segs: geo, labels, bubble };
  }, [p, storyId, z]);
  useEffect(() => () => segs?.dispose(), [segs]);
  if (!segs) return null;
  return (
    <group>
      <lineSegments geometry={segs}><lineDashedMaterial color={C.grid} dashSize={0.3} gapSize={0.15} /></lineSegments>
      {showLabels && labels.map((l, i) => <WorldLabel key={i} position={l.pos} text={l.text} style="bubble" height={bubble / RENDER_SCALE} />)}
    </group>
  );
}

function StoriesView({ p, activeId }: { p: Project; activeId: string | null }) {
  const geo = useMemo(() => {
    const xs = p.nodes.map(n => n.x).concat(p.grids.x.map(g => g.coord)), ys = p.nodes.map(n => n.y).concat(p.grids.y.map(g => g.coord));
    const rx = finiteRange(xs), ry = finiteRange(ys); // review M-03: no spread of large arrays
    if (!rx || !ry) return null;
    const x0 = rx[0] - 800, x1 = rx[1] + 800, y0 = ry[0] - 800, y1 = ry[1] + 800;
    return { x0, x1, y0, y1 };
  }, [p.nodes, p.grids]);
  if (!geo) return null;
  return (
    <group>
      {p.stories.filter(s => s.visible).map(s => {
        const pts = [[geo.x0, geo.y0], [geo.x1, geo.y0], [geo.x1, geo.y1], [geo.x0, geo.y1], [geo.x0, geo.y0]].flatMap(([x, y]) => engToRender([x, y, s.elevation]));
        const active = s.id === activeId;
        return (
          <group key={s.id}>
            <line>
              <bufferGeometry><bufferAttribute attach="attributes-position" args={[new Float32Array(pts), 3]} /></bufferGeometry>
              <lineBasicMaterial color={active ? C.sel : C.story} transparent opacity={active ? 0.9 : 0.35} />
            </line>
            <ScreenLabel position={engToRender([geo.x1, geo.y0, s.elevation])} anchor="left" style={active ? 'tag-on' : 'tag'} text={`${s.name} ${formatStoryLevel(s.elevation)}`} />
          </group>
        );
      })}
    </group>
  );
}

function GlobalAxes({ size }: { size: number }) {
  const o: [number, number, number] = [0, 0, 0];
  return (
    <group>
      <Arrow from={o} dir={engDirToRender([1, 0, 0])} len={size} color="#e8251a" label="X" />
      <Arrow from={o} dir={engDirToRender([0, 1, 0])} len={size} color="#1a9e3a" label="Y" />
      <Arrow from={o} dir={engDirToRender([0, 0, 1])} len={size} color="#2b6be8" label="Z" />
    </group>
  );
}

// ---------------------------------------------------------------- picking plane + tools
function snapPoint(p: Project, x: number, y: number, z: number, radius: number) {
  const n = findNodeAt(p, x, y, z, radius);
  if (n) return { x: n.x, y: n.y, z: n.z, nodeId: n.id as string | null, grid: null as null | { gx: string; gy: string } };
  const g = snapToGrid(p, x, y, radius, workStoryId(p)); // v9: lines of the work-plane story only
  if (g) return { x: g.x, y: g.y, z, nodeId: null, grid: { gx: g.gx.id, gy: g.gy.id } };
  return { x: Math.round(x), y: Math.round(y), z, nodeId: null, grid: null };
}

/** Snap radius on the work plane, mm. */
const SNAP_R = 400;

/** Story of the work plane = active story, else lowest story (Package 01.10). */
function workStoryId(p: Project): string | null {
  return (p.stories.find(s => s.id === p.view.activeStoryId) ?? sortedStories(p)[0])?.id ?? null;
}

/** Package 01.10: Draw Grid snap = node, else snapGridDrawPoint (grid intersection, grid line, 50 mm step). */
function gridDrawPoint(p: Project, x: number, y: number, z: number, radius: number) {
  const n = findNodeAt(p, x, y, z, radius);
  if (n) return { x: n.x, y: n.y, z, nodeId: null };
  const g = snapGridDrawPoint(p, x, y, workStoryId(p), radius);
  return { x: g.x, y: g.y, z, nodeId: null };
}

/** Elevation (mm) of the work plane = active story, else lowest story, else 0. */
function workZ(p: Project): number {
  const a = p.stories.find(s => s.id === p.view.activeStoryId) ?? sortedStories(p)[0];
  return a?.elevation ?? 0;
}

/** Execute the active modelling tool at a snapped point (engineering mm). */
export function placeAt(sp: { x: number; y: number; z: number; nodeId: string | null }) {
  const st = useApp.getState();
  const p = st.project;
  const active = p.stories.find(s => s.id === p.view.activeStoryId) ?? null;
  if (st.tool === 'grid') { placeGridPoint(sp); return; }
  if (st.tool === 'node') {
    let id = '';
    if (st.apply('สร้างจุดต่อ', q => { const r = ensureNode(q, { x: sp.x, y: sp.y, z: sp.z }); id = r.id; if (!r.created) throw new Error(`มีจุดต่อ ${r.id} อยู่แล้วที่ตำแหน่งนี้`); return r.project; })) st.message('success', `สร้างจุดต่อ ${id}`);
    return;
  }
  if (st.tool === 'column') {
    if (!active) return st.message('warning', 'เลือกระดับชั้นที่ใช้งาน (Active Story) ก่อน');
    const below = storyBelow(p, active.id);
    if (!below) return st.message('warning', `ชั้น ${active.name} เป็นชั้นล่างสุด — เสาจะสร้างจากชั้นล่างขึ้นมาถึงชั้นที่ใช้งาน`);
    const sec = st.defaults.columnSection, s = p.sections.find(q => q.id === sec);
    if (!s) return st.message('warning', 'เลือกหน้าตัดเสาก่อน');
    let id = '';
    if (st.apply('สร้างเสา', q => { const r = createColumnByCoords(q, [sp.x, sp.y, below.elevation], [sp.x, sp.y, active.elevation], { sectionId: s.id, materialId: s.materialId }); id = r.id; return r.project; })) {
      st.message('success', `สร้างเสา ${id} (${below.name} → ${active.name})`);
      st.select([{ kind: 'member', id }]);
    }
    return;
  }
  if (st.tool === 'beam') {
    const pend = st.pendingNode ? p.nodes.find(n => n.id === st.pendingNode) : null;
    if (!pend) {
      let id = '';
      if (st.apply('จุดเริ่มคาน', q => { const r = ensureNode(q, { x: sp.x, y: sp.y, z: sp.z }); id = r.id; return r.project; })) {
        st.setPending(id);
        st.message('info', `จุดเริ่มคาน ${id} — คลิกจุดปลาย (Esc เพื่อยกเลิก)`);
      }
      return;
    }
    const sec = st.defaults.beamSection, s = p.sections.find(q => q.id === sec);
    if (!s) return st.message('warning', 'เลือกหน้าตัดคานก่อน');
    let id = '';
    if (st.apply('สร้างคาน', q => { const r = createBeamByCoords(q, [pend.x, pend.y, pend.z], [sp.x, sp.y, sp.z], { sectionId: s.id, materialId: s.materialId }); id = r.id; return r.project; })) {
      st.message('success', `สร้างคาน ${id}`);
      const n2 = useApp.getState().project.members.find(m => m.id === id)!.endNode;
      st.setPending(n2); // chain drawing
    }
  }
}

/**
 * Package 01.10 — Draw Grid (AutoCAD-like): click 1 = a point on the line, click 2 = the direction
 * (ortho: mostly horizontal → a line of constant Y, else constant X). The new line gets the next free
 * label and the story range chosen in the ribbon; the tool stays on for the next line.
 */
export function placeGridPoint(sp: { x: number; y: number; z: number }) {
  const st = useApp.getState();
  const p = st.project;
  const L = (v: number) => fmt('structureLength', v);
  if (!st.gridDraft) {
    st.setGridDraft({ x: sp.x, y: sp.y, z: sp.z });
    st.message('info', `Draw Grid: จุดแรก X ${L(sp.x)} Y ${L(sp.y)} — คลิกจุดที่สองเพื่อกำหนดแนว (Esc ยกเลิก)`);
    return;
  }
  const d = st.gridDraft;
  if (Math.hypot(sp.x - d.x, sp.y - d.y) < p.settings.mergeTolerance) return st.message('warning', 'จุดที่สองต้องไม่อยู่ตำแหน่งเดียวกับจุดแรก');
  const { axis, coord } = gridLineFromPoints(d, sp);
  const story = workStoryId(p);
  const range = st.gridDrawRange === 'active' && story ? { from: story, to: story } : null;
  let label = '';
  if (st.apply('วาดเส้นกริด', q => { const r = addGridLine(q, axis, coord, undefined, range); label = lastGridLine(r, axis).label; return r; })) {
    const g = lastGridLine(useApp.getState().project, axis);
    st.message('success', `สร้างกริด ${label} (${axis === 'x' ? 'X' : 'Y'} = ${L(coord)}, ${range ? 'เฉพาะชั้นที่ใช้งาน' : 'ทุกชั้น'}) — คลิกจุดแรกของเส้นถัดไป หรือ Esc`);
    st.select([{ kind: 'grid', id: g.id }]);
  }
  st.setGridDraft(null);
}

// ---------------------------------------------------------------- camera
function CameraRig({ bounds }: { bounds: THREE.Box3 }) {
  const req = useApp(s => s.cameraRequest);
  const { camera, controls, size } = useThree() as unknown as { camera: THREE.PerspectiveCamera | THREE.OrthographicCamera; controls: { target: THREE.Vector3; update: () => void } | null; size: { width: number; height: number } };
  const projection = useApp(s => s.project.view.projection);
  const last = useRef<string>('iso');
  useEffect(() => {
    const view = req.view === 'fit' ? last.current : req.view;
    last.current = view;
    const c = bounds.getCenter(new THREE.Vector3()), r = Math.max(2, bounds.getSize(new THREE.Vector3()).length() / 2);
    const dirs: Record<string, [number, number, number]> = {
      iso: engDirToRender([1, -1.2, 0.9]), top: engDirToRender([0, -0.0001, 1]), front: engDirToRender([0, -1, 0]), side: engDirToRender([1, 0, 0]),
    };
    const d = new THREE.Vector3(...(dirs[view] ?? dirs.iso)).normalize();
    const persp = camera instanceof THREE.PerspectiveCamera;
    const dist = persp ? r / Math.sin(THREE.MathUtils.degToRad(camera.fov / 2)) * 1.05 : r * 4;
    camera.position.copy(c.clone().add(d.multiplyScalar(dist)));
    camera.up.set(0, 1, 0);
    if (!persp) {
      const oc = camera as THREE.OrthographicCamera;
      oc.zoom = Math.min(size.width, size.height) / (2.3 * r);
      oc.updateProjectionMatrix();
    }
    camera.lookAt(c);
    if (controls) { controls.target.copy(c); controls.update(); }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [req.n, projection, controls]);
  return null;
}

// ---------------------------------------------------------------- scene
function Scene() {
  const p = useApp(s => s.project);
  const selection = useApp(s => s.selection);
  const hover = useApp(s => s.hover);
  const pending = useApp(s => s.pendingNode);
  const tool = useApp(s => s.tool);
  const v = p.view;
  const nodes = useMemo(() => indexById(p.nodes), [p.nodes]);
  const secs = useMemo(() => indexById(p.sections), [p.sections]);
  const active = p.stories.find(s => s.id === v.activeStoryId) ?? sortedStories(p)[0] ?? null;
  const zWork = active?.elevation ?? 0;

  // story filter: show only members touching the active story level (computed once per change, not per member per frame)
  const hidden = useMemo(() => new Set(p.stories.filter(s => !s.visible).map(s => s.id)), [p.stories]);
  const visibleMembers = useMemo(() => p.members.filter(m => {
    if (m.type === 'column' && !v.show.columns) return false;
    if (m.type === 'beam' && !v.show.beams) return false;
    if (v.storyFilter === 'active' && active) {
      const a = nodes.get(m.startNode), b = nodes.get(m.endNode);
      if (!a || !b) return false;
      // review M03: a beam belongs to its owner story (highest story at/below its lowest end), so
      // sloped beams and beams off the story levels are shown on the story they start from
      if (m.type === 'beam') return ownerStory(p, Math.min(a.z, b.z))?.id === active.id;
      return Math.max(a.z, b.z) >= active.elevation - 1 && Math.min(a.z, b.z) < active.elevation + 1;
    }
    if (hidden.size) return m.type === 'beam' ? !(m.storyId && hidden.has(m.storyId)) : !(m.topStoryId && hidden.has(m.topStoryId));
    return true;
  }), [p, v.show.columns, v.show.beams, v.storyFilter, active, nodes, hidden]);
  const selMembers = useMemo(() => new Set(selection.filter(r => r.kind === 'member').map(r => r.id)), [selection]);
  // Package 01.2 (m02): members in the normal state go to instanced batches; selected, hovered,
  // pending-section (outline) and invalid members are drawn one by one on top
  const drawSpecs = useMemo(() => {
    const out = new Map<string, DrawSpec>();
    for (const m of visibleMembers) {
      const s = memberRenderSpec(m, nodes.get(m.startNode), nodes.get(m.endNode), secs.get(m.sectionId));
      if (s.kind === 'solid') out.set(m.id, s);
    }
    return out;
  }, [visibleMembers, nodes, secs]);
  const memberTypes = useMemo(() => new Map(visibleMembers.map(m => [m.id, m.type])), [visibleMembers]);
  const hoverId = hover?.kind === 'member' ? hover.id : null;
  const batches = useMemo(() => buildMemberBatches(visibleMembers.map(m => ({
    id: m.id, round: drawSpecs.get(m.id)?.round ?? false,
    state: !drawSpecs.has(m.id) ? 'special' : selMembers.has(m.id) ? 'selected' : hoverId === m.id ? 'hovered' : 'normal',
  }))), [visibleMembers, drawSpecs, selMembers, hoverId]);
  const instancedIds = useMemo(() => batches.filter(b => b.instanced).flatMap(b => b.ids), [batches]);
  const singleMembers = useMemo(() => {
    const ids = new Set(batches.filter(b => !b.instanced).flatMap(b => b.ids));
    return visibleMembers.filter(m => ids.has(m.id));
  }, [batches, visibleMembers]);
  const visNodes = useMemo(() => {
    if (!v.show.nodes && tool === 'select') return [];
    return v.storyFilter === 'active' && active ? p.nodes.filter(n => Math.abs(n.z - active.elevation) < 1) : p.nodes;
  }, [p.nodes, v.show.nodes, v.storyFilter, active, tool]);

  const bounds = useMemo(() => {
    const b = new THREE.Box3();
    for (const n of p.nodes) b.expandByPoint(new THREE.Vector3(...engToRender([n.x, n.y, n.z])));
    for (const g of p.grids.x) b.expandByPoint(new THREE.Vector3(...engToRender([g.coord, 0, zWork])));
    for (const g of p.grids.y) b.expandByPoint(new THREE.Vector3(...engToRender([0, g.coord, zWork])));
    for (const q of p.piles) b.expandByPoint(new THREE.Vector3(...engToRender([q.design.x, q.design.y, q.headZ - q.length])));
    for (const s of p.slabs) for (const q of s.boundary) if (Number.isFinite(q.x) && Number.isFinite(q.y)) b.expandByPoint(new THREE.Vector3(...engToRender([q.x, q.y, zWork])));
    if (b.isEmpty()) b.set(new THREE.Vector3(-5, 0, -5), new THREE.Vector3(5, 3, 5));
    return b;
  }, [p.nodes, p.grids, p.piles, p.slabs, zWork]);
  const extent = bounds.getSize(new THREE.Vector3()).length();
  const selNodes = useMemo(() => new Set(selection.filter(r => r.kind === 'node').map(r => r.id)), [selection]);
  // Package 01.6: foundations belong to the lowest story (shown with 'all' or when that story is active)
  const selFoundation = useMemo(() => new Set(selection.filter(r => r.kind === 'footing' || r.kind === 'pile').map(r => `${r.kind}:${r.id}`)), [selection]);
  // Package 01.7: slabs of visible stories (with 'active', only the active story)
  const visSlabs = useMemo(() => {
    if (!v.show.slabs) return [];
    const st = new Map(p.stories.map(s => [s.id, s]));
    return p.slabs
      .filter(s => { const t = st.get(s.storyId); return t && t.visible && (v.storyFilter !== 'active' || !active || t.id === active.id); })
      .map(s => ({ slab: s, top: st.get(s.storyId)!.elevation + s.levelOffset }))
      .filter(x => Number.isFinite(x.top) && x.slab.boundary.every(q => Number.isFinite(q.x) && Number.isFinite(q.y)));
  }, [p.slabs, p.stories, v.show.slabs, v.storyFilter, active]);
  const selSlabs = useMemo(() => new Set(selection.filter(r => r.kind === 'slab').map(r => r.id)), [selection]);
  const showFoundations = v.show.columns && (v.storyFilter !== 'active' || !active || sortedStories(p)[0]?.id === active.id);

  return (
    <>
      <ambientLight intensity={0.65} />
      <directionalLight position={[20, 40, 25]} intensity={1.1} />
      <directionalLight position={[-25, 15, -20]} intensity={0.35} />
      {p.grids.visible && v.show.grid && <GridView p={p} z={zWork} showLabels storyId={active?.id ?? null} />}
      {v.show.stories && <StoriesView p={p} activeId={active?.id ?? null} />}
      {v.show.globalAxes && <GlobalAxes size={Math.max(1, extent * 0.08)} />}
      {instancedIds.length > 0 && <InstancedMembers ids={instancedIds} specs={drawSpecs} types={memberTypes} mode={v.displayMode} />}
      {singleMembers.map(m => (
        <MemberView key={m.id} m={m} a={nodes.get(m.startNode)} b={nodes.get(m.endNode)} sec={secs.get(m.sectionId)} mode={v.displayMode}
          selected={selMembers.has(m.id)} hovered={hover?.kind === 'member' && hover.id === m.id} showLocal={v.show.localAxes} />
      ))}
      {showFoundations && (p.footings.length > 0 || p.piles.length > 0) && (
        <FoundationsView footings={p.footings} piles={p.piles} wireframe={v.displayMode !== 'solid'}
          selected={selFoundation} hovered={hover && (hover.kind === 'footing' || hover.kind === 'pile') ? `${hover.kind}:${hover.id}` : null} />
      )}
      {visSlabs.length > 0 && <SlabsView slabs={visSlabs} selected={selSlabs} hovered={hover?.kind === 'slab' ? hover.id : null} wireframe={v.displayMode !== 'solid'} />}
      {visNodes.length > 0 && <NodesView nodes={visNodes} selected={selNodes} hovered={hover?.kind === 'node' ? hover.id : null} pending={pending} radius={Math.max(0.05, extent * 0.004)} />}
      {v.show.labels && visibleMembers.length > MAX_LABELS && (
        <ScreenLabel position={engToRender([0, 0, zWork])} anchor="left" style="member" text={`ป้ายชื่อซ่อนอยู่: ชิ้นส่วนที่แสดง ${visibleMembers.length} ชิ้น เกิน ${MAX_LABELS} — ใช้ตัวกรองชั้นเพื่อดูป้ายชื่อ`} />
      )}
      {v.show.labels && visibleMembers.length <= MAX_LABELS && visibleMembers.map(m => {
        const a = nodes.get(m.startNode), b = nodes.get(m.endNode);
        if (!a || !b) return null;
        return <ScreenLabel key={'l' + m.id} position={engToRender([(a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2])} style="member" text={m.id} />;
      })}
      {tool !== 'select' && <CursorMark />}
      <CameraRig bounds={bounds} />
    </>
  );
}

/** Snap marker at the cursor on the work plane, plus a rubber band from the pending node. */
function CursorMark() {
  const cursor = useApp(s => s.cursor);
  const pending = useApp(s => s.pendingNode);
  const p = useApp(s => s.project);
  const tool = useApp(s => s.tool);
  if (!cursor) return null;
  if (tool === 'grid') return <GridDraftMark p={p} cursor={cursor} />;
  const pn = pending ? p.nodes.find(n => n.id === pending) : null;
  const at = engToRender([cursor.x, cursor.y, cursor.z]);
  return (
    <group>
      <mesh position={at} rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[0.12, 0.18, 24]} />
        <meshBasicMaterial color={C.pending} side={THREE.DoubleSide} depthTest={false} />
      </mesh>
      {pn && (
        <line>
          <bufferGeometry><bufferAttribute attach="attributes-position" args={[new Float32Array([...engToRender([pn.x, pn.y, pn.z]), ...at]), 3]} /></bufferGeometry>
          <lineBasicMaterial color={C.pending} />
        </line>
      )}
    </group>
  );
}

/**
 * Package 01.10: Draw Grid feedback — snap ring, ortho rubber band from the first point, the whole
 * new line (dashed, across the model) and a readout "Y = 5.050 m · ห่างจาก 2 +1.050 m".
 */
function GridDraftMark({ p, cursor }: { p: Project; cursor: { x: number; y: number; z: number } }) {
  const draft = useApp(s => s.gridDraft);
  const L = (v: number) => fmt('structureLength', v);
  const plan = useMemo(() => {
    if (!draft) return null;
    const { axis, coord } = gridLineFromPoints(draft, cursor);
    const end: [number, number, number] = axis === 'y' ? [cursor.x, draft.y, draft.z] : [draft.x, cursor.y, draft.z];
    const xs = [...p.grids.x.map(g => g.coord), draft.x, cursor.x], ys = [...p.grids.y.map(g => g.coord), draft.y, cursor.y];
    const rx = finiteRange(xs) ?? [draft.x, draft.x], ry = finiteRange(ys) ?? [draft.y, draft.y];
    const full: [number, number, number][] = axis === 'y' ? [[rx[0] - 1500, coord, draft.z], [rx[1] + 1500, coord, draft.z]] : [[coord, ry[0] - 1500, draft.z], [coord, ry[1] + 1500, draft.z]];
    const band = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(...engToRender([draft.x, draft.y, draft.z])), new THREE.Vector3(...engToRender(end))]);
    const whole = new THREE.BufferGeometry().setFromPoints(full.map(q => new THREE.Vector3(...engToRender(q))));
    const near = nearestParallel(p, axis, coord, workStoryId(p));
    const text = `กริด ${axis === 'x' ? 'X' : 'Y'} = ${L(coord)}` + (near ? ` · ห่างจาก ${near.line.label} ${near.distance >= 0 ? '+' : ''}${L(near.distance)}` : '') + ' — คลิกเพื่อสร้าง';
    return { band, whole, end, text };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [draft, cursor.x, cursor.y, p]);
  useEffect(() => () => { plan?.band.dispose(); plan?.whole.dispose(); }, [plan]);
  const ring = (
    <mesh position={engToRender([cursor.x, cursor.y, cursor.z])} rotation={[-Math.PI / 2, 0, 0]}>
      <ringGeometry args={[0.12, 0.18, 24]} />
      <meshBasicMaterial color={C.pending} side={THREE.DoubleSide} depthTest={false} />
    </mesh>
  );
  if (!plan) {
    return <group>{ring}<ScreenLabel position={engToRender([cursor.x, cursor.y, cursor.z])} anchor="left" style="tag-on" text={`Draw Grid · X ${L(cursor.x)} Y ${L(cursor.y)} — คลิกจุดแรก`} /></group>;
  }
  return (
    <group>
      {ring}
      <lineSegments geometry={plan.band}><lineBasicMaterial color={C.pending} depthTest={false} /></lineSegments>
      <lineSegments geometry={plan.whole} onUpdate={o => o.computeLineDistances()}><lineDashedMaterial color={C.pending} dashSize={0.3} gapSize={0.15} depthTest={false} /></lineSegments>
      <ScreenLabel position={engToRender(plan.end)} anchor="left" style="tag-on" text={plan.text} />
    </group>
  );
}

/** Resolve a pick from an intersection list → model reference. */
function refFromHits(hits: THREE.Intersection[]): SelRef | null {
  // Package 01.7: slabs cover the beams they sit on; a member/node just behind the slab surface
  // (within 0.6 scene units ≈ 600 mm) wins, otherwise the slab is picked
  const slab = hits.find(h => (h.object.userData as { kind?: string }).kind === 'slab');
  const other = refFromHitsNoSlab(hits.filter(h => (h.object.userData as { kind?: string }).kind !== 'slab'));
  if (other && (!slab || other.distance <= slab.distance + 0.6)) return other.ref;
  if (slab) return { kind: 'slab', id: (slab.object.userData as { id: string }).id };
  return null;
}

function refFromHitsNoSlab(hits: THREE.Intersection[]): { ref: SelRef; distance: number } | null {
  const r = (h: THREE.Intersection, ref: SelRef) => ({ ref, distance: h.distance });
  for (const h of hits) {
    const ud = h.object.userData as { kind?: string; id?: string; ids?: string[] };
    if (ud.kind === 'node-instances' && h.instanceId !== undefined && ud.ids) return r(h, { kind: 'node', id: ud.ids[h.instanceId] });
    if (ud.kind === 'member-instances' && h.instanceId !== undefined && ud.ids?.[h.instanceId]) return r(h, { kind: 'member', id: ud.ids[h.instanceId] });
    if (ud.kind === 'member' && ud.id) return r(h, { kind: 'member', id: ud.id });
    if ((ud.kind === 'footing' || ud.kind === 'pile') && ud.id) return r(h, { kind: ud.kind, id: ud.id });
  }
  return null;
}

export default function Viewport() {
  const projection = useApp(s => s.project.view.projection);
  const tool = useApp(s => s.tool);
  return (
    <Canvas
      className="viewport-canvas"
      dpr={[1, 2]}
      gl={{ antialias: true, powerPreference: 'high-performance' }}
      raycaster={{ params: { Line: { threshold: 0.08 }, Points: { threshold: 0.1 }, Mesh: {}, LOD: {}, Sprite: {} } }}
    >
      <color attach="background" args={['#f4f6f8']} />
      {projection === 'perspective'
        ? <PerspectiveCamera makeDefault fov={45} near={0.05} far={5000} position={[20, 15, 20]} />
        : <OrthographicCamera makeDefault near={-5000} far={5000} position={[20, 15, 20]} zoom={30} />}
      <OrbitControls makeDefault enableDamping={false} />
      <PickLayer tool={tool} />
      {import.meta.env.DEV && <PerfProbe />}
      {import.meta.env.DEV && <TestProbe />}
      <Scene />
    </Canvas>
  );
}

/**
 * DEV only, for the e2e tests (Package 01.5 review m04): a frame counter, so a test can wait until
 * the scene has rendered after a camera change, and a model→screen projection, so a test clicks a
 * known member instead of a guessed fraction of the canvas.
 */
function TestProbe() {
  const { camera, gl } = useThree();
  const w = window as unknown as { __cvFrames?: number; __cvToScreen?: (p: [number, number, number]) => [number, number] };
  useEffect(() => {
    w.__cvToScreen = p => {
      const v = new THREE.Vector3(...engToRender(p)).project(camera);
      const r = gl.domElement.getBoundingClientRect();
      return [r.left + ((v.x + 1) / 2) * r.width, r.top + ((1 - v.y) / 2) * r.height];
    };
    return () => { delete w.__cvToScreen; };
  }, [camera, gl, w]);
  useFrame(() => { w.__cvFrames = (w.__cvFrames ?? 0) + 1; });
  return null;
}

/** DEV only: exposes renderer counters for performance measurement (window.__cvPerf). */
function PerfProbe() {
  const { gl } = useThree();
  useFrame(() => {
    const w = window as unknown as { __cvPerf?: { frames: number; calls: number; triangles: number } };
    const s = (w.__cvPerf ??= { frames: 0, calls: 0, triangles: 0 });
    s.frames++;
    s.calls = gl.info.render.calls;
    s.triangles = gl.info.render.triangles;
  });
  return null;
}

/** Click / hover handling for model objects (separate from the work plane). */
function PickLayer({ tool }: { tool: string }) {
  const { gl, camera, scene, raycaster, pointer } = useThree();
  const down = useRef<[number, number] | null>(null);
  useEffect(() => {
    const el = gl.domElement;
    const pickAt = (ev: PointerEvent) => {
      const r = el.getBoundingClientRect();
      pointer.set(((ev.clientX - r.left) / r.width) * 2 - 1, -((ev.clientY - r.top) / r.height) * 2 + 1);
      raycaster.setFromCamera(pointer, camera);
      return refFromHits(raycaster.intersectObjects(scene.children, true).filter(h => h.object.visible || (h.object.userData as { kind?: string }).kind));
    };
    /** Ray ∩ horizontal work plane → snapped engineering point. */
    const planeAt = () => {
      const p = useApp.getState().project, z = workZ(p);
      const hit = raycaster.ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 1, 0), -z / RENDER_SCALE), new THREE.Vector3());
      if (!hit) return null;
      return useApp.getState().tool === 'grid' ? gridDrawPoint(p, hit.x * RENDER_SCALE, -hit.z * RENDER_SCALE, z, SNAP_R) : snapPoint(p, hit.x * RENDER_SCALE, -hit.z * RENDER_SCALE, z, SNAP_R);
    };
    const onDown = (ev: PointerEvent) => { down.current = [ev.clientX, ev.clientY]; };
    const onUp = (ev: PointerEvent) => {
      const d = down.current; down.current = null;
      if (!d || Math.hypot(ev.clientX - d[0], ev.clientY - d[1]) > 4 || ev.button !== 0) return; // orbit drag
      const ref = pickAt(ev);
      const st = useApp.getState();
      if (st.tool === 'select') {
        if (ref) st.select([ref], ev.shiftKey || ev.ctrlKey);
        else if (!ev.shiftKey && !ev.ctrlKey) st.select([]); // click on empty space clears the selection
        return;
      }
      // modelling tools: an existing node is used exactly, otherwise the snapped work-plane point
      const n = ref?.kind === 'node' ? st.project.nodes.find(q => q.id === ref.id) : null;
      if (n && st.tool === 'grid') return placeAt({ x: n.x, y: n.y, z: workZ(st.project), nodeId: null }); // grid: plan position of the node
      if (n) return placeAt({ x: n.x, y: n.y, z: n.z, nodeId: n.id });
      const sp = planeAt();
      if (sp) placeAt(sp);
    };
    let raf = 0;
    const onMove = (ev: PointerEvent) => {
      if (raf) return;
      raf = requestAnimationFrame(() => {
        raf = 0;
        const st = useApp.getState();
        st.setHover(pickAt(ev));
        if (st.tool !== 'select') { const sp = planeAt(); st.setCursor(sp ? { x: sp.x, y: sp.y, z: sp.z } : null); }
      });
    };
    el.addEventListener('pointerdown', onDown);
    el.addEventListener('pointerup', onUp);
    el.addEventListener('pointermove', onMove);
    return () => { el.removeEventListener('pointerdown', onDown); el.removeEventListener('pointerup', onUp); el.removeEventListener('pointermove', onMove); cancelAnimationFrame(raf); };
  }, [gl, camera, scene, raycaster, pointer, tool]);
  return null;
}
