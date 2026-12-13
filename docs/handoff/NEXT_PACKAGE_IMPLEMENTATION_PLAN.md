# NEXT PACKAGE IMPLEMENTATION PLAN (Master 02 · Group B)

## 1. ลำดับที่เสนอ (รอ Founder D-02 / D-19)
1. **01.10a — Schema v9 foundation** (data only + migration, ไม่มี UI ใหม่มาก): display kinds (D-05), verification 5 ระดับ (D-06), concrete specimen (D-07), nullable sectionId + sizingStatus (Part 4), supports/releases ย้ายจาก `future` (D-08), project settings ของ wizard (D-04), foundationWorkflow (Part 6)
2. **01.10b — Supports, releases, connectivity** (SUPPORT_AND_CONNECTIVITY_SPEC + LOAD spec §5 acceptance 1–10) + snap endpoint/midpoint/perpendicular + "n@s" grid input
3. **01.11 — Inclined surfaces, roof sheets, walls** (port จาก backup §4)
4. **01.12 — Stairs and landings** (port จาก backup §4)
5. **01.13 — Foundation workflow Mode A→B transition, soil data**
6. **01.14 — Standards registry + Thai library** (คู่ขนาน, รอเอกสาร F-DOC)
7. **01.15 — Check Model, readiness levels, Project Wizard UI, architectural reference (PNG/PDF)**
8. Package 02 — Loads + derived self weight

## 2. Schema v9 — migration plan (ร่าง · ต้อง ADR-034 + Founder อนุมัติก่อนเขียนโค้ด)
| เปลี่ยน | Migration v8 → v9 (ไม่เปลี่ยนค่าเดิม) |
|---|---|
| `settings.units` + 9 kinds | เติมค่าเริ่มต้นตาม preset ปัจจุบันของไฟล์ (SI → kN/m³ ฯลฯ) |
| `Material.verification` → `{ provenance, state, override }` | `sample: true` → SAMPLE · verification snapshot ตรง → VERIFIED · อื่น → UNVERIFIED · **ไม่มี auto VERIFIED** |
| `Concrete.specimen: { type: 'cylinder' \\| 'cube' \\| 'unknown', ageDays, standardRef }` | ไฟล์เดิม → `unknown` (ไม่เดาว่า cylinder) |
| `MemberBase.sectionId` nullable + `sizingStatus` + `sectionLocked` | มี section → USER_ASSIGNED, locked false |
| `supports[]`, `releases[]` (ย้ายจาก `future.boundaryConditions/endReleases`) | ย้ายตาม id เดิม · `R-PIN` คงค่าเดิมทุก DOF (D-11) |
| `project.settings.setup { occupancy[], province, terrain, importance, standards: pinned editions, foundationWorkflow }` | ทุก field `null` = ยังไม่กรอก (empty project ได้ D-04) |
ทุกข้อ: TS + Python schema, `migrate()` ทั้งสองภาษา, regenerate `samples/` (ตรวจ diff), เทสต์ v1→v9 ทุก sample, unknown fields คงอยู่

## 3. ADR-034 (ร่าง) — Physical / Analytical / Load model
- Physical member (มีวันนี้) → analytical segments (derived ตอนอ่าน: แบ่งที่ node ภายใน) → analytical nodes (= model nodes + จุดแบ่ง)
- Support / release / connection behaviour อ้าง physical member + ปลาย (`start|end`) หรือ node id — ไม่อ้าง segment (segment เปลี่ยนเมื่อแบ่งใหม่)
- Load reference อ้าง physical member + ตำแหน่งสัมพัทธ์ (0–1 ของความยาว physical) → remap ได้เมื่อแบ่งคาน (แก้ M-02 เดิม)
- Analytical override (rigid link, offset) เป็นข้อมูลแยก · `engineeringInputKey` ครอบคลุมทั้งหมด

## 4. D-12 — Port plan จาก `backup/local-01-5-to-01-11` (ตรวจแล้ว 2026-12-13 · ไม่แก้ branch เดิม)
| ส่วนใน backup | สถานะเทียบปัจจุบัน | แผน |
|---|---|---|
| Roof truss / rafter roof / roof planes (`trusses.ts`, `rafters.ts`, `roofs.ts`) | ported แล้วใน 01.9 | ไม่ต้อง port |
| Steel section props / lipped C | ported แล้วใน 01.8a | ไม่ต้อง port |
| 2D views | ported แล้วใน 01.9c | — |
| **Slab แบบ 3D loop** (`SLAB_KINDS = floor, roof, stair, landing`, nodes บนผิวบน, ความหนาตาม normal, `polygonGeometry` Newell normal + planarity deviation + slopeDeg, `planeCoords`, `selfIntersects` ในระนาบ) | **ไม่เข้ากัน**: ปัจจุบัน slab เป็น polygon ราบ (`onGround/castInPlace/precast`) · เลข schema v5/v6 ใน backup **ชนกับความหมาย** v5/v6 ปัจจุบัน | นำ **อัลกอริทึม** เรขาคณิต (Newell normal, planarity, plane coords) มาเขียนใหม่ใน 01.11 พร้อมเทสต์เดิมเป็นตัวอย่างตรวจมือ · ไม่ copy schema · kind ใหม่เป็น field แยก (`geometry: 'flat' \\| 'inclined'`, `role: 'floor' \\| 'roof' \\| 'stair-flight' \\| 'landing'`) |
| Stair = inclined waist slab | สมมติฐาน: ความหนาวัดตั้งฉากผิว, ไม่มีขั้นบันได (steps) ในเรขาคณิต | 01.12: stair flight เป็น object ของตัวเอง (riser, tread, waist, จำนวนขั้น) → สร้าง waist slab + น้ำหนักขั้นบันไดเป็น derived load · ต้องตัวอย่างตรวจมือใหม่ |
| `generateSlabs` / `unsupportedEdges` (ตรวจขอบที่ไม่มีคาน) | ปัจจุบันมี generate ของตัวเอง | `unsupportedEdges` **ห้ามใช้เป็น Error** (F2-M02: cantilever/flat slab ถูกต้อง) → เป็นข้อมูลประกอบเท่านั้น |
| `placement.ts`, `serialize.ts` ส่วนเพิ่ม | ต้อง diff ทีละฟังก์ชัน | ตรวจใน 01.11 |
สำรอง: ref `backup/local-01-5-to-01-11-copy-2026-12-13` และ `deliverables/foundation-audit-02/backup-local-01-5-to-01-11.bundle`

## 5. Acceptance ของ package ถัดไป (01.10a/b)
- migration v1→v9 ของทุกไฟล์ใน `samples/` ผ่าน TS และ Python ได้ค่าเดิม + field ใหม่ตามตาราง §2
- LOAD spec §5 acceptance 1–10 · SUPPORT spec §5 ตัวอย่าง 1–5
- Model A แบบ Mode A (ไม่มีฐานราก) ถึง SUPERSTRUCTURE INPUT READY
