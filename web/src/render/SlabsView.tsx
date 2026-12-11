/**
 * Slabs in the 3D view (Package 01.7): each slab is its plan polygon extruded by its depth (precast:
 * plank + topping), with its openings cut out, top at story elevation + level offset. Precast slabs
 * show their span direction with a line through the centroid of the boundary.
 */
import { memo, useMemo } from 'react';
import * as THREE from 'three';
import { engToRender, RENDER_SCALE } from '../core/coords/transform';
import { slabDepth } from '../core/model/slabs';
import type { Slab } from '../core/model/schema';

const S = RENDER_SCALE;
const COL = { onGround: '#c9c3b5', castInPlace: '#cfd6dc', precast: '#d9ccb4', sel: '#e8251a', hover: '#ffd24a', edge: '#6b7680' };

function SlabMesh({ s, top, selected, hovered, wireframe }: { s: Slab; top: number; selected: boolean; hovered: boolean; wireframe: boolean }) {
  const depth = slabDepth(s);
  const { geo, edges } = useMemo(() => {
    const shape = new THREE.Shape(s.boundary.map(q => new THREE.Vector2(q.x / S, q.y / S)));
    for (const o of s.openings) shape.holes.push(new THREE.Path(o.boundary.map(q => new THREE.Vector2(q.x / S, q.y / S))));
    const g = new THREE.ExtrudeGeometry(shape, { depth: depth / S, bevelEnabled: false });
    return { geo: g, edges: new THREE.EdgesGeometry(g, 20) };
  }, [s.boundary, s.openings, depth]);
  const color = selected ? COL.sel : hovered ? COL.hover : COL[s.kind];
  // shape plane (x, y) → render (x, −z); extrusion → render +y: rotate −90° about X, bottom of slab at y
  const y = (top - depth) / S;
  const span = useMemo(() => {
    if (s.kind !== 'precast') return null;
    const n = s.boundary.length, cx = s.boundary.reduce((a, q) => a + q.x, 0) / n, cy = s.boundary.reduce((a, q) => a + q.y, 0) / n;
    const r = Math.min(...s.boundary.map(q => Math.hypot(q.x - cx, q.y - cy))) * 0.8, dx = Math.cos(s.spanAngle) * r, dy = Math.sin(s.spanAngle) * r;
    return new Float32Array([...engToRender([cx - dx, cy - dy, top + 5]), ...engToRender([cx + dx, cy + dy, top + 5])]);
  }, [s.kind, s.boundary, s.spanAngle, top]);
  return (
    <group>
      <group position={[0, y, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <mesh geometry={geo} userData={{ kind: 'slab', id: s.id }} visible={!wireframe}>
          <meshStandardMaterial color={color} transparent opacity={0.55} side={THREE.DoubleSide} depthWrite={false} />
        </mesh>
        <lineSegments geometry={edges}><lineBasicMaterial color={selected ? COL.sel : COL.edge} /></lineSegments>
      </group>
      {span && (
        <line>
          <bufferGeometry><bufferAttribute attach="attributes-position" args={[span, 3]} /></bufferGeometry>
          <lineBasicMaterial color="#8a5a1a" />
        </line>
      )}
    </group>
  );
}

interface Props {
  slabs: readonly { slab: Slab; top: number }[];
  selected: ReadonlySet<string>;
  hovered: string | null;
  wireframe: boolean;
}

export const SlabsView = memo(function SlabsView({ slabs, selected, hovered, wireframe }: Props) {
  return (
    <group>
      {slabs.map(({ slab, top }) => (
        <SlabMesh key={slab.id} s={slab} top={top} selected={selected.has(slab.id)} hovered={hovered === slab.id} wireframe={wireframe} />
      ))}
    </group>
  );
});
