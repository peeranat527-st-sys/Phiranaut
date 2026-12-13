# FOUNDATION MODELLING WORKFLOW (Master 02 Part 6 · PROPOSED)

> ต่อยอด SUPPORT_AND_CONNECTIVITY_SPEC (support schema) · ไม่ซ้ำ

## 0. สิ่งที่มีแล้ว
- Footing (`pileCap` / `spread`) อ้าง `columnNodeId` (`schema.ts` FootingSchema) · Pile อ้าง `footingId` · as-built (01.6)
- ยังไม่มี support schema ใช้งาน (`future.boundaryConditions` ไม่มี UI) → วันนี้ทำ Mode A ไม่ได้ครบ

## 1. สามโหมดในโครงการเดียว (`project.settings.foundationWorkflow`, ต่อ support ได้ต่างกัน)
| โหมด | ปลายล่างของโครงสร้างส่วนบน | ห้าม |
|---|---|---|
| **A Superstructure only** | Interface Support ที่ node ฐานเสา: Fixed / Pinned / Roller / Spring / Custom 6 DOF — **ผู้ใช้เลือก** ไม่สร้าง Fixed อัตโนมัติ · ไม่บังคับฐานราก ขนาด จำนวนเข็ม ความยาว หรือ soil stiffness | สร้างฐานรากก่อนสร้างอาคาร (ไม่บังคับ) |
| **B Foundation design from reactions** | เหมือน A ในการวิเคราะห์ · ฐานรากออกแบบจาก reaction ที่ support | รวม max ของแต่ละแรงจากคนละ combination |
| **C Integrated** | ฐานราก/เข็ม/ดินอยู่ใน analytical model (soil spring, pile stiffness) | ใช้ pile capacity แทน stiffness · ใช้ bearing capacity แทน subgrade modulus · Fixed ซ้ำกับ soil spring |

## 2. Mode B — Reaction record (contract สำหรับ Package 03/04)
```ts
SupportReaction { analysisRevision /* engineeringInputKey ของผลวิเคราะห์ */, supportId, nodeId,
  caseId | combinationId, F: [Fx, Fy, Fz], M: [Mx, My, Mz] /* N, N·mm */,
  coordinateSystem: 'global-rh-z-up', referencePoint: 'node', signConvention: 'force on support from structure' }
```
- เก็บ **ชุดแรงที่เกิดพร้อมกัน** ต่อ combination · การออกแบบฐานรากวนตาม combination ทีละชุด
- Foundation design input เพิ่ม: foundation self weight, pedestal, soil cover, groundwater, buoyancy, อื่น ๆ (แต่ละอย่างมี source)
- ประเภทฐานราก: isolated, combined, strip, mat, pile cap, pile group — เชื่อม node/column เดิมด้วย id (ไม่สร้างใหม่)

## 3. Mode C — เตรียม architecture
> re-review M02-C02 §4.2: การมี footing/pile object **ไม่เท่ากับ** รองรับแล้ว — ต้องมี active soil/pile/boundary อื่นที่ valid ตามสมมติฐาน, ต่อกับเสาจริง, ทิศของ spring ถูก, ข้อมูลดินไม่ MISSING และไม่มี double restraint · กฎ: LOAD_SYSTEM_AND_LOAD_PATH_SPEC §5.2 · acceptance: MASTER_02_FINAL_ACCEPTANCE_MATRIX B7–B10, C6–C7
soil–structure interaction, foundation/pile stiffness (`translationalStiffness`, `rotationalStiffness`, `subgradeModulus` มีแล้วใน units), pile group, settlement, lateral resistance, pile head connection (fixed/pinned) · ทุกค่ามี source + verification state

## 4. การเปลี่ยนโหมด (A → B / C)
1. Preview: support ที่จะถูกแทน, ฐานราก/เข็มที่จะสร้างหรือผูก, ผลที่จะ OUTDATED
2. รักษา: object ids, geometry, sections, materials, references, ประวัติ support (`supersededBy`), load references, revision
3. กันปัญหา: duplicate support (หนึ่ง node ≤ หนึ่ง support ที่ active), double restraint (Fixed + spring ที่ DOF เดียวกัน → Error), duplicate self-weight (ฐานรากนับใน Mode C เท่านั้น), lost member reference, duplicate node (ใช้ merge preview เดิม)
4. Undo/redo และ save/reopen ได้ผลเดิม

## 5. Acceptance
1. Model A (WHOLE_BUILDING_ACCEPTANCE_PLAN) สร้างทั้งหลังด้วย Mode A โดยไม่มีฐานราก → Check Model ผ่านระดับ SUPERSTRUCTURE INPUT READY
2. เพิ่มฐานรากแผ่ใต้เสาทุกต้นภายหลัง → ไม่สร้าง superstructure ใหม่ · id เสาเดิม · support เดิมถูกแทนพร้อมประวัติ
3. ผู้ใช้ตั้ง Fixed + soil spring ที่ node เดียว → Error double restraint
4. Mode B: reaction 2 combinations (U1: Fz max, U2: Mx max) → ออกแบบตรวจทั้งสองชุดแยกกัน ไม่รวมเป็น (Fz U1, Mx U2)
5. Undo การเปลี่ยนโหมด → กลับเป็น support เดิมทุก DOF
