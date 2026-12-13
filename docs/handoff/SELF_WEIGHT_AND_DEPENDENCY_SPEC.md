# SELF WEIGHT AND DEPENDENCY SPEC (Master 02 Part 5 + review F2-M03)

> **เอกสารหลัก** ของ derived quantity, self weight และ result validity · LOAD_SYSTEM_AND_LOAD_PATH_SPEC §6 อ้างมาที่นี่
> สถานะ: §3 **IMPLEMENTED + TESTED** (key ของ input) · ส่วนอื่น **PROPOSED** (self weight เป็น load ทำใน Package 02)

## 1. แยกปริมาณ (ไม่ปนกัน)
| ปริมาณ | ความหมาย | สถานะวันนี้ |
|---|---|---|
| Geometric volume | ปริมาตรจากรูปทรงของวัตถุเดี่ยว (หน้าตัด × ความยาวสุทธิ, พื้นที่ × ความหนา) | IMPLEMENTED (`memberVolume`, `slabQuantities`, `foundationQuantities`) |
| Net quantity volume | หลังหักส่วนซ้อน (คาน–เสา–พื้น–ฐานราก) ตามนโยบาย §4 สำหรับ BOQ | PROPOSED · ปัจจุบันเป็น **gross** (`quantities.ts:25` "grossVolume") |
| Analysis self-weight basis | ปริมาตรที่ solver ใช้คิด self weight (จาก analytical model) | PROPOSED |
| Mass (kg) | volume × ρ | IMPLEMENTED สำหรับเหล็ก (`steelMass`) |
| Weight (N) | mass × g_analysis (`weightFromMass`) · g_analysis เป็น setting ไม่ใช่ STANDARD_GRAVITY | helper IMPLEMENTED, ยังไม่มี load |
| User-defined dead load | SDL ที่ผู้ใช้กรอก (finishing, ฝ้า, งานระบบ) | PROPOSED (Package 02) |
| Derived self weight | load ที่ระบบสร้างจากวัตถุ (`origin: 'derived'`, อ้าง objectId) | PROPOSED (Package 02) |

ข้อมูลไม่ครบ (หน้าตัด Pending, ไม่มีวัสดุ) → ปริมาณเป็น **null/Pending** ไม่ใช่ 0 (ใช้หลักเดียวกับ `projectQuantities` ที่ block แล้ว และ `excludedMembers`)

## 2. วัตถุที่ต้องรองรับ
column, beam, slab (ราบ — มี), structural wall, stair flight, landing (Package 01.12), roof member (มี), roof sheet (01.11), pedestal, footing, pile cap (มี), pile (มี)

## 3. Dependency / result validity — IMPLEMENTED (ส่วนที่ schema มีวันนี้)
`engineeringInputKey(p)` (`web/src/core/model/dependency.ts`) = stable JSON ของทุกอย่าง **ยกเว้น** รายการ display-only ที่ระบุเหตุผล:
| display-only | เหตุผล |
|---|---|
| `meta` | ชื่อ ลูกค้า วันที่ ตัวนับ save |
| `view` | กล้อง โหมดแสดง ตัวกรอง active story |
| `settings.units` | หน่วยแสดงผล — ค่าที่เก็บเป็น canonical ไม่เปลี่ยน |
| `grids.visible`, `stories[].visible`, `stories[].description` | การแสดงผล / ข้อความ |
นโยบาย **conservative**: field ใหม่ทุกตัวนับเป็น input อัตโนมัติ (ผลเสียคือรันซ้ำเกินจำเป็น ไม่ใช่ผลเก่าถูกถือว่าถูก)

เทสต์ `web/src/regression/resultValidity.test.ts` (6 เทสต์ + mutation 2 แบบ ใน logs/M03_mutation.log):
- Fixed → Pinned (geometry ไม่เปลี่ยน) → key เปลี่ยน = **OUTDATED** ✔
- เปลี่ยนหน่วยแสดงผลทุก preset (mm → m ฯลฯ) → key เดิม = ยัง valid ✔
- กล้อง/การมองเห็น/ป้าย/ชื่อโครงการ → ยัง valid ✔
- node, E, มิติหน้าตัด, หน้าตัดของ member, connectivity, local axis, release, release definition, load, combination, story elevation, merge tolerance → OUTDATED ✔

**รายการ input ตาม Founder และที่อยู่ในข้อมูล:**
| Input | อยู่ที่ | ครอบคลุมโดย key |
|---|---|---|
| Geometry / node coordinates | `nodes[]`, `stories[].elevation` | ✔ |
| Material properties | `materials[]` | ✔ |
| Section properties | `sections[]` (dims → props คำนวณ) | ✔ |
| Member behaviour / connectivity / local axis / end offset / level offset | `members[]` (`startNode`, `endNode`, `rotation`, `offsets`, `levelOffsets`, `cardinalPoint`, `usageOverride`) | ✔ |
| Support / restraint DOF | `future.boundaryConditions`, `nodes[].restraintId` | ✔ |
| End release | `members[].releaseId`, `future.endReleases` | ✔ |
| Load, load combination | `future.*Loads`, `future.loadCombinations` | ✔ |
| Foundation geometry | `footings[]`, `piles[]` | ✔ |
| Spring stiffness, partial fixity, member continuity, rigid link, diaphragm, constraint, analytical offset, analysis gravity, load direction, distribution method, mass source, soil properties, foundation stiffness, design standard edition, analysis settings | **ยังไม่มีใน schema** | จะนับอัตโนมัติเมื่อเพิ่ม (conservative) · ADR ของแต่ละ field ต้องระบุว่าเป็น input |

**อนาคต (Package 03+):** ผลลัพธ์เก็บ `inputKey` + รายการ objectId ที่ใช้ · แก้ → ผลเป็น OUTDATED (ไม่ลบ) พร้อมเหตุผล "เปลี่ยน support BC-1" · การหา *ผลกระทบบางส่วน* (เฉพาะ member ที่เกี่ยว) ทำได้สำหรับผลออกแบบรายชิ้น แต่ผลวิเคราะห์ทั้งโครงถือว่า OUTDATED ทั้งชุด (ระบบสมการเดียวกัน)

## 4. นโยบายกันนับซ้ำ (PROPOSED · ต้อง Founder D-17)
- **คอนกรีตเสริมเหล็ก:** ถ้าใช้หน่วยน้ำหนัก "คอนกรีตเสริมเหล็ก" รวม (ค่าที่มีแหล่งอ้างอิง) → **ห้ามบวกน้ำหนักเหล็กเสริมซ้ำ** · ถ้าคิดแยกวัสดุ → ปริมาตรคอนกรีต = ปริมาตรรวม − ปริมาตรเหล็กเสริม (ต้องมีข้อมูลเหล็กเสริม Phase H) · Material ต้องระบุ `densityBasis: 'plain' | 'reinforced-composite'`
- **จุดตัด:** ลำดับสิทธิ์เสนอ เสา > คาน > พื้น สำหรับ net quantity (BOQ) · สำหรับ self weight ใน analysis: ใช้ analytical length (node ถึง node) ของ frame + พื้นเต็มพื้นที่ — ซ้อนที่จุดต่อเป็นการ **over-estimate ที่ทราบ** ต้องแสดงในรายงาน หรือหักตามนโยบายที่ Founder เลือก
- **SDL ที่ผู้ใช้กรอก** ไม่ถูกแตะเมื่อ geometry เปลี่ยน · derived load มี `origin: 'derived'` ห้ามซ้ำกับ load ผู้ใช้ที่ระบุ `includesSelfWeight: true`
- Load case `selfWeight: true` ได้อย่างมากหนึ่ง case ต่อ mass source (กันนับสองครั้ง)

## 5. ลำดับอัปเดตเมื่อแก้ไข (Package 02)
แก้ dims / thickness / length / material / density / opening / geometry / offsets →
1 geometry → 2 section props (`computeSectionProps`) → 3 volume → 4 mass → 5 derived weight (เฉพาะ derived) → 6 คง user load → 7 ตรวจนับซ้ำ → 8 `engineeringInputKey` เปลี่ยน → ผล OUTDATED
ทั้งหมดเป็น **derived ตอนอ่าน** (ไม่เก็บซ้ำในไฟล์) → ไม่มีปัญหาข้อมูลเก่าค้าง · undo/redo ได้เองจาก history

## 6. Acceptance (Package 02)
1. คาน 300×600 ยาว 6 ม. คอนกรีต ρ 2400 g 9.80665 → 0.3×0.6×6 = 1.08 m³ × 2400 = 2,592 kg × 9.80665 = 25,418.8 N (25.42 kN)
2. เปลี่ยนเป็น 300×500 → derived self weight อัปเดต · SDL 2 kN/m ของผู้ใช้คงเดิม · ผลวิเคราะห์ OUTDATED
3. พื้น 120 มม. ที่มีช่องเปิด 1×1 ม. → พื้นที่หักช่องเปิด
4. member หน้าตัด Pending → self weight Pending (ไม่ใช่ 0) + readiness ไม่ผ่าน
5. วัสดุ `reinforced-composite` + มีเหล็กเสริม → ไม่บวกซ้ำ
