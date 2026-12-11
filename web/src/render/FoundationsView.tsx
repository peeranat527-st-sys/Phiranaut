/**
 * Foundations in the 3D view (Package 01.6): pile caps / spread footings as boxes, piles as square
 * prisms (driven) or cylinders (bored) from the cut-off level down. A surveyed pile is drawn at its
 * AS-BUILT position; its design position is marked with a ring at the head and joined to the pile
 * by a line, so the deviation is visible. Piles deviating more than the (sample) tolerance are red.
 */
import { memo } from 'react';
import * as THREE from 'three';
import { engToRender, RENDER_SCALE } from '../core/coords/transform';
import { FOUNDATION_RULES, pileDeviation, pilePlan } from '../core/model/foundations';
import type { Footing, Pile } from '../core/model/schema';

const BOX = new THREE.BoxGeometry(1, 1, 1);
const EDGES = new THREE.EdgesGeometry(BOX);
const CYL = new THREE.CylinderGeometry(0.5, 0.5, 1, 20); // axis along render Y = global Z
const COL = { footing: '#b9b3a6', pile: '#8f8b84', warn: '#c0161b', sel: '#e8251a', hover: '#ffd24a', design: '#2f6fb0' };
const S = RENDER_SCALE;

interface Props {
  footings: readonly Footing[];
  piles: readonly Pile[];
  selected: ReadonlySet<string>;
  hovered: string | null;
  wireframe: boolean;
}

export const FoundationsView = memo(function FoundationsView({ footings, piles, selected, hovered, wireframe }: Props) {
  const rotOf = new Map(footings.map(f => [f.id, f.rotation]));
  return (
    <group>
      {footings.map(f => {
        const key = 'footing:' + f.id;
        const color = selected.has(key) ? COL.sel : hovered === key ? COL.hover : COL.footing;
        const pos = engToRender([f.center.x, f.center.y, f.topZ - f.size.H / 2]);
        return (
          <group key={f.id} position={pos} rotation={[0, f.rotation, 0]} scale={[f.size.B / S, f.size.H / S, f.size.L / S]}>
            {!wireframe && <mesh geometry={BOX} userData={{ kind: 'footing', id: f.id }}><meshStandardMaterial color={color} transparent opacity={0.85} /></mesh>}
            {wireframe && <mesh geometry={BOX} userData={{ kind: 'footing', id: f.id }} visible={false} />}
            <lineSegments geometry={EDGES}><lineBasicMaterial color={selected.has(key) ? COL.sel : '#5a554c'} /></lineSegments>
          </group>
        );
      })}
      {piles.map(q => {
        const key = 'pile:' + q.id;
        const dev = pileDeviation(q);
        const over = !!dev && dev.d > FOUNDATION_RULES.asBuiltTolerance;
        const color = selected.has(key) ? COL.sel : hovered === key ? COL.hover : over ? COL.warn : COL.pile;
        const at = pilePlan(q);
        const pos = engToRender([at.x, at.y, q.headZ - q.length / 2]);
        const rotY = q.footingId ? rotOf.get(q.footingId) ?? 0 : 0;
        const head = engToRender([q.design.x, q.design.y, q.headZ]);
        const now = engToRender([at.x, at.y, q.headZ]);
        return (
          <group key={q.id}>
            <mesh geometry={q.type === 'bored' ? CYL : BOX} position={pos} rotation={[0, rotY, 0]} scale={[q.size / S, q.length / S, q.size / S]} userData={{ kind: 'pile', id: q.id }}>
              <meshStandardMaterial color={color} wireframe={wireframe} />
            </mesh>
            {dev && dev.d > 0 && (
              <>
                <mesh position={head} rotation={[-Math.PI / 2, 0, 0]}>
                  <ringGeometry args={[(q.size / 2) / S, (q.size / 2 + 25) / S, 24]} />
                  <meshBasicMaterial color={COL.design} side={THREE.DoubleSide} depthTest={false} />
                </mesh>
                <line>
                  <bufferGeometry><bufferAttribute attach="attributes-position" args={[new Float32Array([...head, ...now]), 3]} /></bufferGeometry>
                  <lineBasicMaterial color={COL.design} depthTest={false} />
                </line>
              </>
            )}
          </group>
        );
      })}
    </group>
  );
});
