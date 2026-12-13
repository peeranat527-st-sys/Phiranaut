# FULL ENGINEERING GAP ANALYSIS — CIVILVERSE PRO (2026-12-13)

Branch `feature/engineering-foundation-audit` · base `de789f930e3fcce561fa34458c36e2800fa6231d` (PR #12) · schema v8
เทียบกับ Founder directive Parts 1–17 · ทุกสถานะอ้าง file:line (path ฝั่ง web สัมพัทธ์กับ `web/src/`)

## 0. สถานะ repository (ตรวจ `git fetch` 2026-12-13)
| รายการ | ค่าที่ Founder ระบุ | ค่าที่พบจริง | ผล |
|---|---|---|---|
| origin/main | 094e4a6 | 094e4a6 | ตรง |
| PR #11 steel (`feature/package-01-8a-steel-sections`) | 7ee79bb | 7ee79bb61b5d57360f5d93d9bfa0d78fe8f98820 | ตรง |
| PR #12 roof (`feature/package-01-9-roofs-views`) | de789f9 | de789f930e3fcce561fa34458c36e2800fa6231d | ตรง |
| Schema | v8 | `SCHEMA_VERSION = 8` (core/model/schema.ts) และ engine | ตรง |
| Worktree | — | ไม่มี worktree เพิ่ม | — |
| Branch backup ในเครื่อง | — | `backup/local-01-5-to-01-11` (ไม่ได้ push · มีงานพื้นเอียง/บันไดยังไม่ port) | บันทึกไว้ ห้ามลบ |
| ไฟล์ค้าง | — | `web/tsconfig.tsbuildinfo` (artifact ของ build) · ไม่ commit | — |
| main ถูกแก้ในรอบนี้ | ห้าม | ไม่ได้แตะ | ✔ |

> **อัปเดต Master 02:** gap เครื่องมือ grid/snap/แก้ไข (Part 8) อยู่ใน MODELLING_WORKFLOW_AND_UX_PLAN §3 · preliminary sizing ใน PRELIMINARY_SIZING_WORKFLOW · ฐานรากใน FOUNDATION_MODELLING_WORKFLOW · dependency/self weight ใน SELF_WEIGHT_AND_DEPENDENCY_SPEC

## 1. สถานะรายหัวข้อ
ตัวย่อ: **IT** = IMPLEMENTED AND TESTED · **II** = IMPLEMENTED BUT INCOMPLETE · **SO** = SCHEMA ONLY · **UO** = UI ONLY · **PO** = PROPOSAL ONLY · **MI** = MISSING · **RV** = REQUIRES ENGINEERING VERIFICATION

### 1.1 Project / units / standards
| หัวข้อ | สถานะ | หลักฐาน |
|---|---|---|
| New Project dialog | II | `ui/Dialogs.tsx:40` — ชื่อ/grid/story เท่านั้น ไม่มีประเภทอาคาร จังหวัด มาตรฐาน ระบบโครงสร้าง (Part 5) |
| Display units | IT | `core/units/units.ts`, `ui/format.ts`, Units dialog · เทสต์ package01_3 |
| Unit contract TS↔Python | IT (ใหม่) | `regression/unitContract.test.ts`, `engine/tests/test_unit_contract.py` |
| Unit weight / subgrade / spring / ΔT | II (ใหม่: มี conversion แต่ยังไม่มี display kind) | `core/units/units.ts:41-52` |
| Standards registry | PO | THAI_ENGINEERING_STANDARDS_REGISTER §E |
| Edition pinning ต่อโครงการ | MI | — |

### 1.2 Grid / story / drawing
| หัวข้อ | สถานะ | หลักฐาน |
|---|---|---|
| Grid แก้ไข + impact preview | IT | `core/model/grid.ts:71` gridImpact |
| Story แก้ไข + impact preview | IT | `core/model/story.ts:64` storyImpact |
| Snap to grid | IT | `core/model/grid.ts:144` |
| Snap endpoint/midpoint/perpendicular/extension | MI | — |
| Tools: select / node / column / beam | IT | `store/store.ts:14` |
| Wall / brace / slab drawing tool | UO (Coming Soon) | `ui/actions.ts:106` (wall comingSoon) · slab ผ่าน dialog `SlabDialog` |
| Multi-select edit | IT | `core/model/members.ts:266` updateMembers |
| Copy to stories / select similar | IT | `core/model/modeling.ts:180`, `:139` |
| Merge duplicate nodes (preview) | IT | `core/model/nodes.ts:255` |
| Keyboard shortcuts ขณะเปิด dialog | **IT (แก้แล้ว F-01)** | `App.tsx:26-28`, `e2e/foundation-audit.spec.ts` |

### 1.3 Materials / sections
| หัวข้อ | สถานะ | หลักฐาน |
|---|---|---|
| Concrete / Rebar / Steel material | II | `core/model/schema.ts:114-139` — ไม่มี cylinder/cube, ไม่มี masonry/timber/soil |
| Verification snapshot (sample → verified) | IT | `schema.ts:98-113`, engine `validate.py:222` |
| Sample values | RV | `core/library/materials.ts:26-29` — ไม่อ้าง มอก. (ถูกต้อง) |
| Section shapes 10 แบบ + provenance v8 | IT | `schema.ts:142`, `:148-168` |
| Section properties (A, I, S, Z, J) | II | `core/library/sections.ts:90` — ไม่มี shear centre, Cw, rts, ไม่รวมรัศมีมุม |
| Steel table | RV | `core/library/steelTable.ts:12` SAMPLE |

### 1.4 Building items
| หัวข้อ | สถานะ | หลักฐาน |
|---|---|---|
| Column / beam | IT | Package 01–01.5 |
| Footing (pile cap / spread) + piles | IT | `schema.ts:205-206`, `core/model/foundations.ts:348` |
| Slab (flat polygon, openings) | IT | `schema.ts:244`, `core/model/slabs.ts:258` |
| Inclined slab / ramp / stair | MI (มีงานใน backup branch ยังไม่ port) | — |
| Roof truss / rafter roof | IT | Package 01.9 (`core/model/trusses.ts`, `roofs.ts`) |
| Roof sheeting / cladding | MI | — |
| Wall (masonry, RC) | UO | `ui/actions.ts:106` |
| Brace | MI | — |
| Quantities (concrete, steel mass) | IT | `core/model/quantities.ts:41` |

### 1.5 Analytical model
| หัวข้อ | สถานะ | หลักฐาน |
|---|---|---|
| Node restraints | SO | `schema.ts:89` `restraintId` + `future.boundaryConditions` |
| End releases | II | `schema.ts:180` `releaseId` · ใช้จริงเฉพาะ R-PIN ของโครงถัก `trusses.ts:168` |
| R-PIN torsion | RV | ปล่อย DOF 5,6 ทั้งสองปลาย ยึดบิด — ต้องมีจุดใดจุดหนึ่งยึดบิด (ENGINEERING_READINESS_AUDIT §6.3) |
| Member splitting safety | IT | `trusses.ts:220` splitBlockers (all-or-nothing) |
| Connectivity check (floating members) | II | validation มีโหนดซ้ำ/องค์อาคารสั้น ไม่มีกราฟเสถียรภาพ |
| Analytical/physical separation | PO | ANALYTICAL_MODEL_ARCHITECTURE_PROPOSAL |
| Support from footing/pile | MI | — |

### 1.6 Loads / analysis / design
| หัวข้อ | สถานะ | หลักฐาน |
|---|---|---|
| Load cases / combinations / member loads | SO | `schema.ts:277-289` FutureSchema |
| Loads UI | UO (Coming Soon) | `ui/actions.ts:135` |
| Thai legal live loads | PO (ตรวจกับราชกิจจาฯ แล้ว ยังไม่นำเข้า) | STANDARDS_REGISTER ตาราง L |
| Wall / self weight | MI | — |
| Load path | PO | CONTINUOUS_LOAD_PATH_PROPOSAL, LOAD_SYSTEM_AND_LOAD_PATH_SPEC |
| Solver | MI (ห้ามทำรอบนี้) | engine `app.py:31,66,79` มีเฉพาะ health/validate/summary |
| Design (RC/steel) | MI (ห้ามทำรอบนี้) | — |
| Result validity / dependency tracking | MI | — |

### 1.7 Check Model / UX / architecture
| หัวข้อ | สถานะ | หลักฐาน |
|---|---|---|
| Validation dialog | IT | `ui/Dialogs.tsx:509`, engine `validate.py:278` (TS↔Python parity tests) |
| Readiness gate ก่อนวิเคราะห์ | MI | — |
| 2D plan / elevation | IT | `render/views2d.ts:109`, `:135` |
| Labels เหนือ modal | IT | `render/labels.tsx:1-12` (sprite) |
| WebGL context lost handling | MI | ไม่พบ handler ทั้ง repo |
| Undo/redo ครอบคลุมทุกคำสั่ง | IT | store `apply/undo/redo` |
| Literal unit factors นอก units | **IT (แก้แล้ว F-02)** | `core/model/trusses.ts`, `render/Viewport.tsx` |
| แยก core/render/ui/engine | IT | โครงสร้างโฟลเดอร์ · core ไม่ import React |

## 2. Findings รอบนี้
| ID | ระดับ | ปัญหา | สถานะ |
|---|---|---|---|
| F-01 | **Major** | กด Delete / Ctrl+Z / F ขณะเปิด dialog แล้วไปแก้โมเดลที่อยู่ข้างหลัง (ลบองค์อาคารที่เลือกโดยผู้ใช้ไม่เห็น) | แก้แล้ว + e2e (ก่อนแก้: Expected 87, Received 86) |
| F-02 | Minor | แปลง mm→m ด้วย `/1000` ตรงในข้อความเตือนและป้ายชั้น (ผิดกติกา AGENTS ข้อ 7) | แก้แล้ว · ป้ายแสดงเหมือนเดิม (เทสต์ `package01_5.test.ts:245` ผ่าน) |
| F-03 | Major (ช่องว่าง) | ไม่มีเทสต์ที่ยืนยันว่าตาราง TS กับ Python ตรงกัน | เพิ่ม contract แล้ว |
| G-01 | Critical (ก่อน Package 02) | ไม่มี support/connectivity → วิเคราะห์ไม่ได้ | แผน SUPPORT_AND_CONNECTIVITY_SPEC |
| G-02 | Critical (ก่อน Package 02) | ไม่มีระบบ load และ standards registry | แผน LOAD_SYSTEM_AND_LOAD_PATH_SPEC |
| G-03 | Major | Project Wizard ไม่เก็บประเภทอาคาร/ที่ตั้ง (จำเป็นต่อ LL, แรงลม, แผ่นดินไหว) | แผน MODELLING_WORKFLOW_AND_UX_PLAN §1 |
| G-04 | Major | ไม่มี wall / inclined slab / stair / brace | Roadmap 01.11–01.12 |
| G-05 | Minor | ไม่มี WebGL context lost recovery | Roadmap 01.15 |
| G-06 | Minor | Section properties ไม่รวม Cw, shear centre (จำเป็นต่อ LTB ใน design) | Library plan |

ไม่พบ Critical bug ที่ทำให้ข้อมูลเสียหายในโค้ดปัจจุบัน (Critical ข้างบนเป็นช่องว่างของฟีเจอร์ที่ต้องมีก่อนวิเคราะห์)
