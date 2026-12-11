/**
 * Sample table of common steel section sizes (Package 01.8a, ADR-027).
 *
 * SAMPLE — designations and dimensions of sizes commonly sold in Thailand, typed from general
 * practice for modelling; NOT checked against มอก. 1227 (hot-rolled), มอก. 1228 (cold-formed
 * C/lipped channel) or มอก. 107 (hollow sections). Only dimensions are listed: properties are
 * computed by computeSectionProps() from these dimensions (no fillets / corner radii), so they
 * differ slightly from manufacturers' tables. The Founder confirms the table before real use.
 */
import type { SectionShape } from '../model/schema';

export const STEEL_TABLE_SOURCE = 'SAMPLE — ขนาดที่ใช้ทั่วไปในตลาด ยังไม่ได้ตรวจกับ มอก. 1227 / 1228 / 107 · คุณสมบัติคำนวณจากขนาด (ไม่รวมรัศมีมุม)';

export interface SteelTableRow {
  group: string;
  name: string;
  shape: SectionShape;
  /** mm */
  dims: Record<string, number>;
}

const H = (h: number, b: number, tw: number, tf: number): SteelTableRow => ({ group: 'H-beam (รีดร้อน)', name: `H-${h}×${b}×${tw}×${tf}`, shape: 'H', dims: { h, b, tw, tf } });
const I = (h: number, b: number, tw: number, tf: number): SteelTableRow => ({ group: 'I-beam (รีดร้อน)', name: `I-${h}×${b}×${tw}×${tf}`, shape: 'I', dims: { h, b, tw, tf } });
const CH = (h: number, b: number, tw: number, tf: number): SteelTableRow => ({ group: 'Channel รางน้ำ (รีดร้อน)', name: `[-${h}×${b}×${tw}×${tf}`, shape: 'channel', dims: { h, b, tw, tf } });
const L = (h: number, b: number, t: number): SteelTableRow => ({ group: 'Angle ฉาก', name: `L-${h}×${b}×${t}`, shape: 'angle', dims: { h, b, t } });
const C = (h: number, b: number, c: number, t: number): SteelTableRow => ({ group: 'C ตัวซี (รีดเย็น)', name: `C-${h}×${b}×${c}×${t}`, shape: 'lippedChannel', dims: { h, b, c, t } });
const R = (h: number, b: number, t: number): SteelTableRow => ({ group: 'กล่องสี่เหลี่ยม RHS', name: `RHS-${h}×${b}×${t}`, shape: 'RHS', dims: { h, b, t } });
const Q = (b: number, t: number): SteelTableRow => ({ group: 'กล่องจัตุรัส SHS', name: `SHS-${b}×${b}×${t}`, shape: 'SHS', dims: { b, t } });
const P = (d: number, t: number): SteelTableRow => ({ group: 'ท่อกลม CHS', name: `CHS-Ø${d}×${t}`, shape: 'CHS', dims: { d, t } });

export const STEEL_TABLE: readonly SteelTableRow[] = [
  H(100, 100, 6, 8), H(125, 125, 6.5, 9), H(150, 150, 7, 10), H(200, 200, 8, 12), H(250, 250, 9, 14), H(300, 300, 10, 15),
  H(150, 75, 5, 7), H(200, 100, 5.5, 8), H(250, 125, 6, 9), H(300, 150, 6.5, 9), H(350, 175, 7, 11), H(400, 200, 8, 13),
  I(150, 75, 5.5, 9.5), I(200, 100, 7, 10), I(250, 125, 7.5, 12.5), I(300, 150, 8, 13),
  CH(100, 50, 5, 7.5), CH(125, 65, 6, 8), CH(150, 75, 6.5, 10), CH(200, 80, 7.5, 11),
  L(50, 50, 5), L(65, 65, 6), L(75, 75, 6), L(100, 100, 7),
  C(75, 45, 15, 2.3), C(100, 50, 20, 2.3), C(100, 50, 20, 3.2), C(125, 50, 20, 3.2), C(150, 50, 20, 3.2), C(150, 65, 20, 3.2),
  R(50, 25, 2.3), R(75, 38, 2.3), R(100, 50, 2.3), R(100, 50, 3.2), R(150, 50, 3.2),
  Q(50, 2.3), Q(75, 3.2), Q(100, 3.2),
  P(42.7, 2.3), P(48.6, 2.3), P(60.5, 2.3), P(76.3, 3.2), P(89.1, 3.2),
];
