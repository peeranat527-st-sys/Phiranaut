# PRELIMINARY SIZING WORKFLOW (Master 02 Part 4 · PROPOSED)

## 1. สิ่งที่มีแล้ว (ตรวจโค้ด)
| ความสามารถ | สถานะ | หลักฐาน |
|---|---|---|
| เลือกหน้าตัดก่อนวาด (ค่าเริ่มต้นของเครื่องมือ Column / Beam) | IMPLEMENTED | `web/src/ui/Chrome.tsx:89-90` (`defaults.columnSection` / `beamSection`) |
| เปลี่ยนหน้าตัดใน Properties / หลายชิ้นพร้อมกัน | IMPLEMENTED + TESTED | `core/model/members.ts:266` `updateMembers` |
| Select Similar | IMPLEMENTED + TESTED | `core/model/modeling.ts:139` |
| Copy to Stories | IMPLEMENTED + TESTED | `core/model/modeling.ts:180` |
| Assign Material | IMPLEMENTED (ผ่าน updateMembers) | — |
| Match Properties / Replace Section / Copy Section / Section Group / Section Lock | MISSING | — |
| วาดก่อน กำหนดหน้าตัดภายหลัง (UNASSIGNED) | **MISSING** — `MemberBase.sectionId` เป็น `id` ไม่ nullable (`schema.ts:176`) | ต้อง schema change |

## 2. สถานะที่เสนอ (แยกจาก Section Verification)
| สถานะสมาชิก (`sizingStatus`) | ความหมาย | วิเคราะห์ได้ |
|---|---|---|
| UNASSIGNED | ยังไม่มีหน้าตัด (`sectionId: null`) | ไม่ได้ · ปริมาณ/น้ำหนัก Pending (ไม่ใช่ 0) |
| PRELIMINARY | หน้าตัดสมมติให้วาด/ศึกษาได้ ผู้ใช้เลือกเอง | ได้ (เชิงศึกษา) แสดงสถานะ |
| USER_ASSIGNED | ผู้ใช้ยืนยันหน้าตัด | ได้ |
| DESIGN_VERIFIED | ผ่านการออกแบบ (Phase H) | — ยังไม่มี engine จึงไม่แสดง |

Section verification (SAMPLE/VERIFIED… ของ catalog) ≠ member design status: หน้าตัดที่ catalog ถูกต้องไม่ได้แปลว่าสมาชิกผ่านการออกแบบ · **ห้ามสร้างหน้าตัดซ่อน** ให้สมาชิก UNASSIGNED

## 3. Schema proposal (ต้อง Founder อนุมัติ · รวมใน v9)
- `MemberBase.sectionId: id.nullable()` + `sizingStatus` + `sectionLocked: boolean`
- `sectionGroups[] { id, name, sectionId, memberIds }` — เปลี่ยนหน้าตัดทั้งกลุ่มครั้งเดียว
- Migration v8→v9: ทุก member ที่มี sectionId → `USER_ASSIGNED` (ไม่ใช่ PRELIMINARY เพราะผู้ใช้เลือกเอง) · ไม่เปลี่ยนค่าใด
- Validation: UNASSIGNED → Info ใน draft, Error ที่ readiness gate (MODEL_READINESS_LEVELS)
- quantities/self weight: UNASSIGNED อยู่ใน `excludedMembers` พร้อมเหตุผล

## 4. คำสั่งใหม่ (UI)
| คำสั่ง | พฤติกรรม |
|---|---|
| Match Properties | เลือกต้นแบบ → คลิกเป้าหมาย คัดลอก section/material/rotation/cardinal point (เลือกได้) ผ่าน `updateMembers` + undo |
| Replace Section | แทน A ด้วย B ทั้งโครงการหรือใน selection · preview จำนวนชิ้น |
| Copy Section | สร้าง section ใหม่จากเดิม (ชื่อไม่ซ้ำ, `sample` และ provenance คัดลอกตามจริง) |
| Section Lock | ห้าม Replace/Match แก้ชิ้นที่ lock (เตรียมไว้สำหรับ auto design) |

## 5. ข้อมูลสำหรับระบบแนะนำขนาดในอนาคต (ไม่ทำสูตรในรอบนี้)
span, support condition, structural system, tributary area, expected loads, material, architectural restrictions, deflection criteria, applicable standard · **ห้ามใส่สูตรประมาณขนาดจากความจำ** — สูตร (เช่น span/depth) ต้องมี sourceId และขอบเขตการใช้ และแสดงเป็น PROPOSAL เสมอ

## 6. Acceptance (package ที่ implement)
1. วาดคาน 10 ชิ้นแบบ UNASSIGNED → save/reopen → ยัง UNASSIGNED · ปริมาณ Pending ไม่ใช่ 0
2. Section Group "B1" 10 ชิ้น → เปลี่ยนเป็น 300×600 ครั้งเดียว → undo กลับครบ
3. Match Properties ไม่แก้ชิ้นที่ lock
4. Migration v8 → v9: project fixtures ที่ `samples/manifest.json` ระบุ (ไม่ใช่ไฟล์ contract — NEXT_PACKAGE_IMPLEMENTATION_PLAN §2.4) ได้ `USER_ASSIGNED` และค่าอื่นเท่าเดิม
