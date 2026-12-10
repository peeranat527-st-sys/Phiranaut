/**
 * 3D viewport. Reads the engineering model and draws it through the
 * engineering → render coordinate transform. It never writes coordinates back
 * except through store actions on the engineering model.
 *
 * Performance strategy: one memoised React component per member keyed by id;
 * unchanged member/node/section objects keep identity after an edit (immutable
 * updates), so only edited members re-render. Box/cylinder geometries are shared
 * and scaled per member. Nodes use a single InstancedMesh.
 */
import { Canvas, useThree } from '@react-three/fiber';
import { Html, OrbitControls, OrthographicCamera, PerspectiveCamera } from '@react-three/drei';
import { memo, useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { engDirToRender, engToRender, memberLocalAxes, RENDER_SCALE } from '../core/coords/transform';
import { snapToGrid } from '../core/model/grid';
import { memberRenderSpec } from './memberSpec';
import { createBeamByCoords, createColumnByCoords } from '../core/model/members';
import { ensureNode, findNodeAt } from '../core/model/nodes';
import { indexById } from '../core/model/project';
import { sortedStories, storyBelow } from '../core/model/story';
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
      <Html position={tip} center style={{ color, font: '600 12px Inter Tight, sans-serif', pointerEvents: 'none' }}>{label}</Html>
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
function GridView({ p, z, showLabels }: { p: Project; z: number; showLabels: boolean }) {
  const { segs, labels } = useMemo(() => {
    const xs = p.grids.x, ys = p.grids.y;
    if (!xs.length && !ys.length) return { segs: null, labels: [] as { pos: [number, number, number]; text: string }[] };
    const allX = xs.map(g => g.coord), allY = ys.map(g => g.coord);
    const ext = 1500;
    const x0 = Math.min(0, ...allX) - ext, x1 = Math.max(0, ...allX) + ext, y0 = Math.min(0, ...allY) - ext, y1 = Math.max(0, ...allY) + ext;
    const pts: number[] = [];
    const labels: { pos: [number, number, number]; text: string }[] = [];
    for (const g of xs) { pts.push(...engToRender([g.coord, y0, z]), ...engToRender([g.coord, y1, z])); labels.push({ pos: engToRender([g.coord, y0 - 600, z]), text: g.label }, { pos: engToRender([g.coord, y1 + 600, z]), text: g.label }); }
    for (const g of ys) { pts.push(...engToRender([x0, g.coord, z]), ...engToRender([x1, g.coord, z])); labels.push({ pos: engToRender([x0 - 600, g.coord, z]), text: g.label }, { pos: engToRender([x1 + 600, g.coord, z]), text: g.label }); }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
    return { segs: geo, labels };
  }, [p.grids, z]);
  useEffect(() => () => segs?.dispose(), [segs]);
  if (!segs) return null;
  return (
    <group>
      <lineSegments geometry={segs}><lineDashedMaterial color={C.grid} dashSize={0.3} gapSize={0.15} /></lineSegments>
      {showLabels && labels.map((l, i) => (
        <Html key={i} position={l.pos} center style={{ pointerEvents: 'none' }}><div className="grid-bubble">{l.text}</div></Html>
      ))}
    </group>
  );
}

function StoriesView({ p, activeId }: { p: Project; activeId: string | null }) {
  const geo = useMemo(() => {
    const xs = p.nodes.map(n => n.x).concat(p.grids.x.map(g => g.coord)), ys = p.nodes.map(n => n.y).concat(p.grids.y.map(g => g.coord));
    if (!xs.length) return null;
    const x0 = Math.min(...xs) - 800, x1 = Math.max(...xs) + 800, y0 = Math.min(...ys) - 800, y1 = Math.max(...ys) + 800;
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
            <Html position={engToRender([geo.x1, geo.y0, s.elevation])} style={{ pointerEvents: 'none' }}>
              <div className={'story-tag' + (active ? ' on' : '')}>{s.name} {s.elevation >= 0 ? '+' : ''}{(s.elevation / 1000).toFixed(2)}</div>
            </Html>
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
  const g = snapToGrid(p, x, y, radius);
  if (g) return { x: g.x, y: g.y, z, nodeId: null, grid: { gx: g.gx.id, gy: g.gy.id } };
  return { x: Math.round(x), y: Math.round(y), z, nodeId: null, grid: null };
}

/** Snap radius on the work plane, mm. */
const SNAP_R = 400;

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
      if (m.type === 'beam') return Math.abs(a.z - active.elevation) < 1 && Math.abs(b.z - active.elevation) < 1;
      return Math.max(a.z, b.z) >= active.elevation - 1 && Math.min(a.z, b.z) < active.elevation + 1;
    }
    if (hidden.size) return m.type === 'beam' ? !(m.storyId && hidden.has(m.storyId)) : !(m.topStoryId && hidden.has(m.topStoryId));
    return true;
  }), [p.members, v.show.columns, v.show.beams, v.storyFilter, active, nodes, hidden]);
  const selMembers = useMemo(() => new Set(selection.filter(r => r.kind === 'member').map(r => r.id)), [selection]);
  const visNodes = useMemo(() => {
    if (!v.show.nodes && tool === 'select') return [];
    return v.storyFilter === 'active' && active ? p.nodes.filter(n => Math.abs(n.z - active.elevation) < 1) : p.nodes;
  }, [p.nodes, v.show.nodes, v.storyFilter, active, tool]);

  const bounds = useMemo(() => {
    const b = new THREE.Box3();
    for (const n of p.nodes) b.expandByPoint(new THREE.Vector3(...engToRender([n.x, n.y, n.z])));
    for (const g of p.grids.x) b.expandByPoint(new THREE.Vector3(...engToRender([g.coord, 0, zWork])));
    for (const g of p.grids.y) b.expandByPoint(new THREE.Vector3(...engToRender([0, g.coord, zWork])));
    if (b.isEmpty()) b.set(new THREE.Vector3(-5, 0, -5), new THREE.Vector3(5, 3, 5));
    return b;
  }, [p.nodes, p.grids, zWork]);
  const extent = bounds.getSize(new THREE.Vector3()).length();
  const selNodes = useMemo(() => new Set(selection.filter(r => r.kind === 'node').map(r => r.id)), [selection]);

  return (
    <>
      <ambientLight intensity={0.65} />
      <directionalLight position={[20, 40, 25]} intensity={1.1} />
      <directionalLight position={[-25, 15, -20]} intensity={0.35} />
      {p.grids.visible && v.show.grid && <GridView p={p} z={zWork} showLabels />}
      {v.show.stories && <StoriesView p={p} activeId={active?.id ?? null} />}
      {v.show.globalAxes && <GlobalAxes size={Math.max(1, extent * 0.08)} />}
      {visibleMembers.map(m => (
        <MemberView key={m.id} m={m} a={nodes.get(m.startNode)} b={nodes.get(m.endNode)} sec={secs.get(m.sectionId)} mode={v.displayMode}
          selected={selMembers.has(m.id)} hovered={hover?.kind === 'member' && hover.id === m.id} showLocal={v.show.localAxes} />
      ))}
      {visNodes.length > 0 && <NodesView nodes={visNodes} selected={selNodes} hovered={hover?.kind === 'node' ? hover.id : null} pending={pending} radius={Math.max(0.05, extent * 0.004)} />}
      {v.show.labels && visibleMembers.length > MAX_LABELS && (
        <Html position={engToRender([0, 0, zWork])} style={{ pointerEvents: 'none' }}><div className="member-label">ป้ายชื่อซ่อนอยู่: ชิ้นส่วนที่แสดง {visibleMembers.length} ชิ้น เกิน {MAX_LABELS} — ใช้ตัวกรองชั้นเพื่อดูป้ายชื่อ</div></Html>
      )}
      {v.show.labels && visibleMembers.length <= MAX_LABELS && visibleMembers.map(m => {
        const a = nodes.get(m.startNode), b = nodes.get(m.endNode);
        if (!a || !b) return null;
        return <Html key={'l' + m.id} position={engToRender([(a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2])} center style={{ pointerEvents: 'none' }}><div className="member-label">{m.id}</div></Html>;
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
  if (!cursor) return null;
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

/** Resolve a pick from an intersection list → model reference. */
function refFromHits(hits: THREE.Intersection[]): SelRef | null {
  for (const h of hits) {
    const ud = h.object.userData as { kind?: string; id?: string; ids?: string[] };
    if (ud.kind === 'node-instances' && h.instanceId !== undefined && ud.ids) return { kind: 'node', id: ud.ids[h.instanceId] };
    if (ud.kind === 'member' && ud.id) return { kind: 'member', id: ud.id };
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
      <Scene />
    </Canvas>
  );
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
      return hit ? snapPoint(p, hit.x * RENDER_SCALE, -hit.z * RENDER_SCALE, z, SNAP_R) : null;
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
