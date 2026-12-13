# NEXT PACKAGE IMPLEMENTATION PLAN (Master 02 · Group B)

## 1. ลำดับ package (ปรับตาม Master 02 Final §10 · ยังไม่เริ่ม implement)
| Package | เนื้อหา | Dependency | Schema |
|---|---|---|---|
| **01.10a** | Schema v9 + migration v8→v9 (§2), engineering display kinds (D-05), material & section verification state (D-06), concrete specimen (D-07), preliminary sizing data (nullable section, sizingStatus, sectionLocked), project setup/engineering settings data (D-04, §2.6) | Founder อนุมัติ implement (D-19 ต้องปิด M02-C01 ✔, M02-C02, m02-02 ก่อน) | **v9** |
| **01.10b** | Support assignment, release assignment, connectivity validation (LOAD spec §5), base support workflow, สัญลักษณ์ support 2D/3D | 01.10a | ใช้ v9 |
| **01.10c** | Grid improvements ("n@s", offset/rotated grid), snap (endpoint/midpoint/perpendicular), drawing precision + coordinate input (relative), multi-edit, section assignment workflow (Match Properties, Replace Section, section groups) | 01.10a (nullable section) | ใช้ v9 |
| **01.11** | Inclined surfaces, roof sheets, architectural walls, physical roof cover geometry (port อัลกอริทึมจาก backup §4) | 01.10b | v10 (เสนอแยก) |
| **01.12** | Stair flights, landings, stair integration | 01.11 | v10 |
| **01.13** | Foundation workflow A→B, foundation/pile integration, support transition | 01.10b | v10 |
| **01.14** | Architectural reference (PNG/JPG → PDF ตาม D-18), Project Wizard UI, material library improvements | 01.10a | ArchReference (ข้อเสนอแยก D-18) |
| **01.15** | Whole building modelling acceptance A–D, Check Model, engineering input readiness, Phase 1 final closeout | ทั้งหมด | — |
| Package 02 | Loads + derived self weight + mass conservation (D-17) | Phase 1 closeout | — |

**Mapping กับ roadmap เดิม (เหตุผลที่เปลี่ยน):** เดิม 01.10b รวม snap/"n@s" ไว้ → แยกเป็น **01.10c** ให้ support/connectivity ตรวจได้โดยไม่ปนงาน UI วาด · เดิม 01.14 = standards registry + Thai library (รอเอกสาร F-DOC) → ย้ายข้อมูล verification ไป 01.10a และให้ 01.14 = architectural reference + wizard + library improvements ตาม Founder · registry ทำคู่ขนานได้เมื่อได้เอกสาร F-DOC (ไม่ผูกเลข package) · เดิม 01.15 มี reference/wizard → ย้ายไป 01.14 · ไม่มีเลข package ชนกับ GitHub (ไม่มี branch 01.10+ ณ 2026-12-13)

## 2. Schema v9 — migration plan (แก้ตาม re-review m02-02 · ยังไม่ implement · ต้อง ADR-034 + Founder อนุมัติ)
หลักทั่วไป: **ไม่เปลี่ยนค่าวิศวกรรมเดิม · ไม่ยกระดับความน่าเชื่อถือ · ไม่สร้าง boundary condition ใหม่โดยเดา · unknown fields คงอยู่ · ทุกการตัดสินบันทึกใน migration report ที่ผู้ใช้เห็น** · TS และ Python ทำเหมือนกันและตรวจด้วย fixture ข้ามภาษา

### 2.1 Display units (custom units)
| กรณีไฟล์ v8 | Migration |
|---|---|
| `matchPreset(units)` = SI-kN-m / SI-N-mm / MKS-tf-m | คง kinds เดิมทุกตัว (unit + digits) · เติม **เฉพาะ kinds ใหม่** จาก preset เดียวกัน |
| `matchPreset` = **null** (custom) | คง kinds เดิมทุกตัวและ digits เดิม · kinds ใหม่: เลือก preset ที่ `force` และ `structureLength` ตรงกับไฟล์ (ถ้ามี) · ถ้าไม่ตรง preset ใด → ใช้ค่าเริ่มต้น SI **เฉพาะ kinds ใหม่** และแจ้งรายการใน report · **ห้ามเปลี่ยนทั้งโครงการเป็น SI** |
| มี key ใน `settings.units` ชื่อเดียวกับ kind ใหม่ (extension เดิม) | ถ้าค่าผ่าน schema ของ kind นั้น → ใช้ค่านั้น · ไม่ผ่าน → **ไม่เขียนทับ**: ย้ายค่าเดิมไป `settings.unitsExtensions[key]` แล้วเติม default พร้อม report |
| ค่าวิศวกรรม (mm, N, MPa) | ไม่แตะ — display เท่านั้น |

### 2.2 Material และ Section verification (re-review M02-C01 §3.4)
`verification` → `{ provenance, state, record, override }` สำหรับ **ทั้ง** `Material` และ `Section`
| เงื่อนไขของไฟล์ v8 | state v9 |
|---|---|
| `sample: true` | SAMPLE (record เดิม ถ้ามี เก็บไว้) |
| record ครบ **ทุกข้อ**: standard (ไม่ใช่ข้อความ sample), clause, verifiedBy, **verifiedAt ผ่าน strict timestamp contract** (DATA_SCHEMA), snapshot ตรงค่าปัจจุบัน, `sample: false`, ข้อมูลวิศวกรรมผ่าน validation (material: ไม่มี INVALID_MATERIAL · section: ไม่ invalid) | VERIFIED |
| มี record แต่ขาดข้อใดข้อหนึ่ง (รวม timestamp ผิดปฏิทิน/ไม่มีเขตเวลา, snapshot ไม่ตรง) | **STALE** พร้อมเหตุผล (`verificationProblem` เดิม) · record เดิมคง byte-for-byte · **ไม่แก้ timestamp ให้ถูกเอง** |
| ไม่มี record, `sample: false` | UNVERIFIED |
**ห้ามใช้ "snapshot ตรง" อย่างเดียว** ย้ายเป็น VERIFIED · ไฟล์ที่ record ผิดยังเปิดได้ (ปัญหารายการเดียวไม่ทำให้ทั้งโครงการเปิดไม่ได้) · migration ไม่เพิ่มสถานะใดที่สูงกว่าที่ v8 คำนวณได้

### 2.3 Supports และ releases (re-review m02-02 §6.3)
| ข้อมูล v8 | v9 | กฎ |
|---|---|---|
| `future.boundaryConditions[] {id, name, dof[6]}` (`true` = **ยึด**) | `supports[] {id, name, fixed[6], springs: [null×6], source: 'legacy', sourceId: id เดิม}` | `fixed[i] = dof[i]` **ไม่กลับค่า** · springs = null ทั้งหมด (v8 ไม่มี spring) · ทุก DOF false → FREE (เก็บไว้ แต่ไม่ active) |
| `Node.restraintId` | `Node.supportId` (หรือคงชื่อเดิม — ตัดสินใน ADR) | อ้าง id เดิม · id ที่ไม่มีอยู่ (missing reference) → คงค่า + Error `MISSING_SUPPORT_REF` · **ไม่สร้าง support ใหม่แทน** |
| `future.endReleases[] {id, name, start[6], end[6]}` (`true` = **ปล่อย**) | `releases[]` เดิมทุก field | ไม่กลับค่า · `R-PIN` คงทุก DOF (D-11) |
| `members[].releaseId` | เดิม | id ที่ไม่มี → Error `MISSING_RELEASE_REF` คงค่าไว้ |
| id ซ้ำใน boundaryConditions / endReleases | ไม่รวมเอง | Error `DUPLICATE_SUPPORT_ID` / `DUPLICATE_RELEASE_ID` · migration ยังเปิดไฟล์ได้ · ห้ามเลือกตัวใดตัวหนึ่งเงียบ ๆ |
| `dof` ยาวไม่เท่า 6 | — | v8 schema ปฏิเสธอยู่แล้ว (`.length(6)`) → ไม่ถึง migration · ทดสอบเป็น negative case |
| unknown field ใน support/release หรือ engineering extension | คงไว้ (`unknownFields` เหมือนเดิม) | ไม่ตีความ |
| node ฐานเสาที่ไม่มี restraintId | ไม่มี support | **ห้ามสร้าง Fixed/Pinned อัตโนมัติ** |

### 2.4 การแยกประเภท fixture ใน `samples/` (re-review m02-02 §6.4)
| ไฟล์ | ประเภท | ผ่าน project migration ไหม |
|---|---|---|
| `demo-project.cvp.json` | Project sample | ✔ (v8 → v9) |
| `legacy-v1-demo-project.cvp.json` | Migration fixture | ✔ (v1 → v9) |
| `schema-contract.json` | Validation contract (raw text รวม negative cases) | ✘ — ตรวจผ่าน test ของมันเอง |
| `validation-contract.json` | Validation contract | ✘ (project ภายในถูก regenerate โดย contract test) |
| `unit-contract.json` | Unit contract | ✘ |
| `verification-contract.json` | Verification timestamp contract (ใหม่ Master 02 final) | ✘ |
| (ใหม่ใน 01.10a) `samples/migration/v{1..8}-*.cvp.json` | Migration fixtures รายเวอร์ชัน + negative cases | ✔ ตาม matrix |
**ห้ามวนทุก `*.json` ใน samples/ ผ่าน migration** — test ต้องอ่านรายชื่อจาก manifest (`samples/manifest.json`, ใหม่) ที่ระบุประเภท
Migration acceptance matrix v1 → v9: MASTER_02_FINAL_ACCEPTANCE_MATRIX §E

### 2.5 อื่น ๆ (เดิม)
| เปลี่ยน | Migration |
|---|---|
| `Concrete.specimen { type: 'cylinder' \| 'cube' \| 'unknown', ageDays, standardRef }` | ไฟล์เดิม → `unknown` (ไม่เดาว่า cylinder) |
| `MemberBase.sectionId` nullable + `sizingStatus` + `sectionLocked` | มี section → USER_ASSIGNED, locked false |

### 2.6 Engineering settings (re-review observation 8.1)
ข้อมูลที่มีผลต่อการคำนวณต้องอยู่ใน `settings.engineering` (หรือโครงสร้างที่ **ไม่ใช่** display-only) ไม่อยู่ใน `meta`:
site coordinates, province, wind zone, seismic zone, terrain category, soil class, importance category, standard editions (pinned), foundation workflow, analysis gravity
- `meta.location` (ข้อความอิสระ) คงเป็น display-only · migration **ไม่แปลงข้อความ location เป็น province เอง** (ทุก field ใหม่ = null จนผู้ใช้กรอก)
- `engineeringInputKey` ต้องนับ `settings.engineering` ทั้งก้อน (เป็นค่าเริ่มต้นอยู่แล้วเพราะ key ตัดเฉพาะ `settings.units`) · เพิ่มเทสต์ใน 01.10a ว่าเปลี่ยน province/terrain → OUTDATED

ทุกข้อ: TS + Python schema, `migrate()` ทั้งสองภาษา, fixture รายเวอร์ชัน, unknown fields คงอยู่, migration report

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
- migration v1→v9 ของ **project fixtures ที่ manifest ระบุ** (ไม่ใช่ทุกไฟล์ใน `samples/` — §2.4) ผ่าน TS และ Python ได้ค่าเดิม + field ใหม่ตามตาราง §2
- MASTER_02_FINAL_ACCEPTANCE_MATRIX §B (connectivity) และ §E (migration) · SUPPORT spec §5 ตัวอย่าง 1–6
- Model A แบบ Mode A (ไม่มีฐานราก) ถึง SUPERSTRUCTURE INPUT READY
