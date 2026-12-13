# DEVELOPMENT_STATUS — Module 02 / Package 01 – 01.7

## Package 01.10 กริดเฉพาะชั้น + Draw Grid (2026-12-13 · branch `feature/package-01-10-story-grids` · HOLD MERGE)
| งาน | สถานะ |
|---|---|
| Schema v9 `GridLine.storyRange` + migration (TS + Python) | IMPLEMENTED + TESTED · **D-27 รอ Founder** (เลข v9 ชนกับแผน 01.10a / D-26) |
| กริดเฉพาะชั้น: แสดง, snap, คำสั่ง, generator, 2D, Properties/Grid dialog/Explorer | IMPLEMENTED + TESTED (unit + e2e) |
| Draw Grid ด้วยเมาส์ (AutoCAD-like) + `grid` / `offset` | IMPLEMENTED + TESTED (unit + e2e) |
| Validation `INVALID_GRID_STORY_RANGE`, `GRID_REF_OUTSIDE_STORY_RANGE` | IMPLEMENTED + TESTED (contract TS = Python) |
| Independent review (Codex) | ยังไม่ส่ง |
| ยังไม่ทำ | กริดเอียง/โค้ง · ลากย้ายเส้นกริดด้วยเมาส์ · วาดกริดในผัง 2D (ตอนนี้วาดในภาพ 3D/Top View) |


## Master 02 Final Patch 02 (2026-12-13 · Codex APPROVE · HOLD MERGE รอ Founder)
| งาน | สถานะ |
|---|---|
| M02-FINAL-m01 expected results อิสระ | **CLOSED** (Codex APPROVE) |
| M02-FINAL-m02 ตัวตน demo | **CLOSED สำหรับ v8** (Codex APPROVE) · ตัวตนถาวรในไฟล์ = D-26 รอ Founder (Codex แนะนำทาง A) |
| PATCH02-OBS-01 title bar ที่ 375 px | **CLOSED** (Codex APPROVE) |
| Founder decisions D-21..D-26 | สรุปภาษาไทยใน `FOUNDER_DECISION_BRIEF_D21_D26.md` · รอ Founder |
| เตรียม Master Prompt 03 (Founder ทดลองใช้) | `MASTER_03_TRIAL_READINESS.md` · ยังไม่เริ่ม |

## Master 02 Final Closeout (2026-12-13 · HOLD MERGE · READY FOR FINAL INDEPENDENT RE-REVIEW)
| งาน | สถานะ |
|---|---|
| M02-C01 verification timestamp contract | IMPLEMENTED + TESTED (TS + Python + fixture + mutation) |
| M02-C02 connectivity / readiness | SPEC FIXED (acceptance matrix §B, §C) · โค้ดใน 01.10b / 01.15 |
| m02-01 legal acceptance · m02-02 v9 migration plan | SPEC FIXED |
| m02-03 documentation | FIXED |
| Obs 8.1 key tests · 8.2 rounding · 8.3 51637.pdf | TESTED · FIXED + TESTED · register updated |
| D-20 notices | IMPLEMENTED + TESTED (รวมจอ 375 px และ accessible name) |
| D-03b, D-15..D-19 | บันทึกแล้ว · spec ปรับตาม |
| Schema v9 / Package 01.10 | REQUIRES FOUNDER APPROVAL (PACKAGE_01_10_APPROVAL_REQUEST) · ยังไม่เริ่ม |

## Master Prompt 02 — แก้ตาม Independent Review ของ audit (2026-12-13 · HOLD MERGE · READY FOR INDEPENDENT RE-REVIEW)
| งาน | สถานะ |
|---|---|
| F2-O01..O04 | IMPLEMENTED + TESTED (repro → root cause → fix → mutation/after logs) |
| F2-M03 result validity key | IMPLEMENTED + TESTED (ส่วนที่ schema มี) · ส่วนอื่น PROPOSED |
| F2-M01 กฎหมายข้อ 12–17, F2-M02 connectivity statuses | PROPOSED (spec + acceptance) — ไม่มี load engine ตามคำสั่ง |
| D-14 ป้ายระดับชั้นเมตร, ป้าย NOT STRUCTURALLY VERIFIED | IMPLEMENTED + TESTED |
| D-01..D-13 | บันทึกใน FOUNDER_DECISIONS_MASTER_02 · schema v9 = REQUIRES FOUNDER APPROVAL |
| Part 4–13 (sizing, foundation, self weight, reference, readiness, acceptance) | PROPOSED (Group B) |
| Part 9–11 (BIM, Home Designer, hiring, mapping) | PROPOSED (Group C — proposal เท่านั้น) |
| D-12 backup branch | ตรวจแล้ว · สำรองเป็น ref + bundle · port plan · ไม่แก้ branch |

## Engineering Foundation Audit (2026-12-13 · branch `feature/engineering-foundation-audit` จาก PR #12 · HOLD MERGE)
- ตรวจ repo เทียบ GitHub: main `094e4a6`, PR #11 `7ee79bb`, PR #12 `de789f9`, schema v8 — ตรงทั้งหมด
- แก้ F-01 (shortcut หลัง dialog), F-02 (factor หน่วยนอก units) · ขยายหน่วย + unit contract ข้ามภาษา (ADR-032) · ไม่แก้ schema
- ตรวจกฎกระทรวง 2566 (ราชกิจจาฯ 140/54ก), กฎกระทรวงแผ่นดินไหว 2564, ประกาศ มท. แผ่นดินไหว 2564, มอก. 20, มอก. 1227 จากไฟล์ทางการ · ยังไม่มีค่าใดถูกนำเข้าโปรแกรม
- แผนและสเปก 11 ฉบับใน `docs/handoff/` · Roadmap Phase A–H และคำถาม Founder D-01..D-14, F-DOC-01..06
- **ไม่ได้ทำ (ตามคำสั่ง):** Package 02, solver, design engine, schema change

อัปเดต: 2026-12-11

## Package 01.9 — โครงหลังคาเหล็ก และมุมมอง 2D (ไม่แก้ schema · รอ Codex ตรวจ)
- ต่อจาก branch 01.8a: `web/src/core/model/trusses.ts`, `rafters.ts`, `roofs.ts` (เรขาคณิตระนาบหลังคา), `render/views2d.ts`, `ui/View2DPanel.tsx`
- รวมงานที่พัฒนาในเครื่องก่อนหน้า (local 01.6, 01.9–01.11) เข้ากับ main · สำรองต้นฉบับไว้ใน branch ในเครื่อง `backup/local-01-5-to-01-11`
- ผลทดสอบ: tsc ✅, Vitest 292/292, Playwright 19/19, Pytest 204/204, build ✅
- **ยังไม่ได้ทำ / ไม่ได้นำมา:**
  - ผืนหลังคาแบบแผ่นพื้นลาดเอียง และพื้นบันไดลาด: ต้องแก้ schema เพราะ Slab ของ 01.7 เป็นรูปหลายเหลี่ยมราบ
  - แผ่นมุงหลังคาและน้ำหนักบรรทุก (Package 02)
  - การตรวจเสถียรภาพของ release ทั้งโมเดล (ทำพร้อม solver)
  - ดั้งสร้างได้เฉพาะตรงคาน/จุดต่อที่ระดับชายคา
## Package 01.9 — Independent Review (GPT) (2026-12-12 · HOLD MERGE รอ Independent Re-review)
- แก้ M-02, M-03, M-04, M-05, M-06 (ส่วนหลังคา), m-03 · ได้ schema v8 จาก PR #11 · ADR-031
- ข้อเสนอสถาปัตยกรรม (ยังไม่พัฒนา): analytical model 3 ชั้น, continuous load path, Package 01.10 ก่อน Package 02

## Package 01.8a — Independent Review (GPT) · schema v8 (2026-12-12 · HOLD MERGE รอ Independent Re-review)
- แก้ M-01 (มวลเหล็กที่แทนค่าไม่ได้), M-06 (ที่มา/การตรวจสอบหน้าตัด · schema v8 Founder อนุมัติ), m-01 (เอกสาร schema), m-02 (เทสต์เวลา)
- ADR-030 · ไม่ได้ merge เข้า main

## Package 01.8a — หน้าตัดเหล็ก (schema v7 · รอ Codex ตรวจ)
- Branch: `feature/package-01-8a-steel-sections` (ฐาน `main` = `094e4a6` หลัง merge 01.7)
- **ทำแล้ว:** คุณสมบัติหน้าตัดเหล็กทุกรูป, ตัวซีรีดเย็น, ตารางขนาด (sample), น้ำหนักเหล็ก, cardinal point ด้วย centroid จริง, เตือนวัสดุไม่ตรงรูปหน้าตัด
- **ค่าตัวอย่างที่ Founder ต้องยืนยัน:** ตารางขนาดเหล็กกับ มอก. 1227 / 1228 / 107
- **ยังไม่ทำ:** shear center ของหน้าตัดไม่สมมาตร, รัศมีมุม/fillet, แกนหลักของเหล็กฉาก, ภาพรูปหน้าตัดจริงใน 3D
- **ต่อไป 01.8b:** โครงหลังคา (จั่ว ปั้นหยา เพิงหมาแหงน · จันทัน + แป และโครงถัก) และพื้น คสล. เอียง

## Package 01.7 — พื้นและช่องเปิด (schema v6 · merge เข้า main แล้ว `094e4a6`)
- Branch: `feature/package-01-7-slabs` (ฐาน `main` = `36fead5` หลัง merge 01.6)
- **ทำแล้ว:** พื้นวางบนดิน, พื้นหล่อในที่บนคาน, พื้นสำเร็จรูป + topping, สร้างจากช่องกริด (คลิกในแปลน) หรือพิกัดรูปหลายเหลี่ยม, ช่องเปิด, validation 11 รายการ, ปริมาณ, ภาพ 3D, Explorer, Properties, Schedule/CSV, โมเดลตัวอย่าง
- **ค่าตัวอย่างที่ Founder ต้องยืนยัน:** ความหนาขั้นต่ำ หล่อในที่/บนดิน 100 มม., แผ่นพื้น 50 มม., topping 50 มม.
- **ยังไม่ทำ:** หักปริมาตรส่วนที่ซ้อนกับคาน/เสา (BOQ), พื้นชนฐานราก, Copy to Stories ของพื้น, แก้รูปขอบพื้นใน Properties (ตอนนี้สร้างใหม่), หน่วยพื้นที่แปลนตามที่ผู้ใช้เลือก, การกระจายน้ำหนักพื้นลงคาน (Package 02)
- ผลทดสอบ: ดู TEST_REPORT หัวข้อ Package 01.7

## Package 01.6 — ฐานรากและเสาเข็ม (schema v5 · merge เข้า main แล้ว `36fead5`)
- Branch: `feature/package-01-6-foundations` (ฐาน `main` = `edc5481` หลัง merge 01.5)
- **ทำแล้ว:** pile cap / spread footing, เข็มตอกสี่เหลี่ยม / เข็มเจาะ, กลุ่มเข็ม 1–6 ต้น, ตำแหน่งตามแบบและตำแหน่งจริง (as-built) กรอกเป็นพิกัดหรือค่าเยื้อง, ค่าเยื้องศูนย์ของกลุ่มเข็ม, validation 12 รายการ, ปริมาตร, ภาพ 3D, Explorer, Schedule/CSV
- **คานคอดิน:** ใช้คานบนชั้นฐาน (คำสั่ง Beam) ไม่ได้สร้างชนิดใหม่
- **ค่าตัวอย่างที่ Founder ต้องยืนยันกับมาตรฐาน:** ระยะห่างเข็ม 3×D, ระยะขอบ 1×D, ค่ายอมให้การเยื้อง 75 มม., หัวเข็มฝัง 75 มม.
- **ยังไม่ทำ (Package 02+):** กำลังรับน้ำหนักเข็ม, แรงในเข็มจากการวิเคราะห์, ออกแบบฐานรากเข็มเยื้องศูนย์, เข็มเอียง, ฐานรากร่วม/แพ
- ผลทดสอบ: ดู TEST_REPORT หัวข้อ Package 01.6

## Package 01.5 — ปิดงานค้าง 01.1–01.4 (schema v4 · รอ Independent Review)
- Branch: `feature/package-01-5-closeout` แตกจาก `main` (`834cdec`) และ merge `feature/ci-github-actions` เข้ามาแล้ว
- **สถานะ `main`:** ชี้ที่ commit Package 01.4 (`834cdec`) อยู่แล้ว ข้อความ "ยังไม่ได้ merge เข้า main" ในหัวข้อ 01.1 และ 01.2 ด้านล่างเป็นสถานะ ณ ตอนนั้น
- Founder อนุมัติ schema v4 (2026-12-11): Beam `usageOverride`, `levelOffsets`, `cardinalPoint`
- ปิดงานค้างทั้งหมดของ 01.1–01.4:

| งานค้าง | มาจาก | ผล |
|---|---|---|
| Structural Usage override | 01.4 | ✅ ทำแล้ว (schema v4) |
| Start/End Level Offset ของคาน | 01.4 | ✅ ทำแล้ว (schema v4) |
| Cardinal point ของคาน | 01.4 | ✅ ทำแล้ว (schema v4) แก้ Known Bug 3 |
| `describeSection()` แสดงเป็น mm เสมอ | 01.3 | ✅ แก้แล้ว |
| drei `<Html>` unmount error | Known Bug 1 | ✅ แก้แล้ว (sprite) |
| chunk 3D 957 kB | Known Bug 2 | ✅ แยก chunk แล้ว (three.js ก้อนเดียว 742 kB แยกต่อไม่ได้) |
| วงกลมกริดซ้อนกัน | Known Bug 4 | ✅ แก้แล้ว |
| R17 สร้างชิ้นส่วนช้า | 01.1 | ✅ วัดใหม่ 69 ms สำหรับ 4,080 ชิ้น |
| CI branch ยังไม่ merge | Issue #1 | ✅ merge เข้า branch นี้ |
| Independent Re-review ของ 01.2 | 01.2 | ✅ Codex ตรวจทั้ง 01–01.5 แล้ว ([รายงาน](handoff/INDEPENDENT_REVIEW_FULL_01_TO_01_5.md)) แก้ครบ 2 Critical, 6 Major, 6 Minor ([fix response](handoff/FIX_RESPONSE_INDEPENDENT_REVIEW_01_TO_01_5.md)) · Re-review (PR #5) เหลือ 6 ข้อ แก้แล้ว ([fix response 2](handoff/FIX_RESPONSE_RE_REVIEW_01_TO_01_5.md)) · รอ Codex ตรวจซ้ำ |

- ผลทดสอบ (รันจริง 2026-12-11 ดู TEST_REPORT): tsc ✅, Vitest 157/157, Pytest 122/122, build ✅ (ไม่มีคำเตือน), GitHub Actions ผ่านทั้งหมด (e2e 11/11) หลังแก้ลำดับแถวใน Properties (`e45daa7`)
- **ยังไม่ได้ทำ (เสนอสำหรับ 01.6+):**
  - คลิกวางจุดต่อนอกระดับชั้นด้วยเมาส์ (ตอนนี้ใช้พิมพ์พิกัดหรือคำสั่ง `node`)
  - ป้ายชั้นที่ใช้งานอยู่ซ้อนกับวงกลมกริดได้ในบางมุมกล้อง

## Package 01.4 — Revit-style Modeling Workflows (ไม่แก้ schema)
- Branch: ทำต่อบน `feature/package-01-2-engineering-integrity`
- ศึกษาคู่มือ Revit Structure จาก Autodesk Help และบทความสอน สรุปไว้ใน [REVIT_STUDY.md](REVIT_STUDY.md)
- **ความสามารถใหม่:** Copy to Stories, Select All Instances, Structural Usage และ Member Schedule พร้อม CSV
- โค้ดหลักอยู่ที่ `web/src/core/model/modeling.ts` ส่วน UI อยู่ใน Dialogs, Properties และ actions
- ผลทดสอบ: tsc ✅, Vitest 138/138, Playwright 10/10, Pytest 113/113, build ✅
- **ยังไม่ได้ทำ** (ต้องแก้ schema และต้องรอ Founder อนุมัติ):
  - กำหนด Structural Usage เอง (override)
  - Start/End Level Offset ของคาน
  - y/z Justification (Cardinal point)

## Package 01.3 — Units by Quantity Kind (schema v3)
- Branch: ทำต่อบน `feature/package-01-2-engineering-integrity` ตามที่ Founder เลือก
- ศึกษาแนวทางจาก ETABS (หน้าต่าง Display Units) แล้วปรับให้เข้ากับโปรแกรมของเรา ไม่ได้คัดลอกหน้าตาหรือโค้ด
- **ความสามารถใหม่:**
  - เลือกหน่วยและจำนวนทศนิยมแยกตามชนิดของค่า 15 ชนิด เช่น ระยะอาคารเป็น m แต่ขนาดหน้าตัดเป็น mm
  - มีปุ่ม Units ที่ Status Bar
- **แก้บั๊ก:** ขนาดหน้าตัดใน Section Library ถูกอ่านเป็นเมตร
- ผลทดสอบ: tsc ✅, Vitest 127/127, Playwright 9/9, Pytest 113/113, build ✅
- **แก้เพิ่ม (ปัญหาเดิม):**
  - ป้ายกริด ป้ายชั้น และป้ายชิ้นส่วนของภาพ 3D (drei `<Html>`) ลอยทับหน้าต่าง modal และเมนู
  - ปุ่มหลัก (`.btn.pri`) อ่านไม่ออกตอนเอาเมาส์ชี้
- **ยังไม่ได้ทำ:** `describeSection()` ยังแสดงขนาดหน้าตัดเป็น mm เสมอ

## Package 01.2 — Engineering Integrity & Final Core Acceptance (รอ Independent Re-review)
- Branch: `feature/package-01-2-engineering-integrity` แตกจาก `611ef71`
- แก้ครบ 14 ข้อ (C01–C04, M01–M07, m01–m03) และมี regression test ทุกข้อ ดู [handoff/FIX_RESPONSE_PACKAGE_01_2.md](handoff/FIX_RESPONSE_PACKAGE_01_2.md)
- Founder อนุมัติ schema v2:
  - เพิ่ม `Member.metadata` และ `Material.verification`
  - ไฟล์ v1 จะถูก migrate อัตโนมัติ
- ผลทดสอบ: tsc ✅, Vitest 115/115, Playwright 8/8, Pytest 88/88, build ✅
- **ความสามารถใหม่ (C01–C04):**
  - ตรวจ integrity ของชิ้นส่วนก่อน commit ทุกการแก้ geometry
  - Move รักษาจุดต่อและข้อมูลของจุดต่อ
  - Merge ต้องผ่านหน้าต่าง Preview และให้เลือกวิธีแก้ข้อขัดแย้งเอง
  - แยก session ของแต่ละโปรเจคเวลา Save/Open
- **ความสามารถใหม่ (M01–M07):**
  - ปริมาณถูก block เมื่อโมเดลมี error
  - การแปลงหน่วยและผลคำนวณเรขาคณิตเป็นค่า finite ทุกกรณี
  - บันทึกการตรวจสอบวัสดุย้อนหลังได้ (มาตรฐาน, ข้อ, ผู้ตรวจ, เวลา, ค่า)
  - เก็บ traceability ของโมเดลที่นำเข้าจากระบบเดิม
  - แยกสถานะ "มุมมองยังไม่บันทึก" ออกจากสถานะงาน
  - ฟิลด์ที่ schema ไม่รู้จักไม่หายเมื่อแก้ไข
- **ประสิทธิภาพ (m01–m03):**
  - สร้าง id แบบ linear time
  - วาดชิ้นส่วนแบบ instanced: 4,896 ชิ้นใช้ 23 draw calls ได้ 144 FPS (วัดจริง)
  - จำกัดขนาด request ของ engine
- ยังไม่มี Structural Solver และยังไม่เริ่ม Package 02
- ยังไม่ได้ merge เข้า `main`

## Package 01.1 — Correctness & Stability (ส่งต่อเป็น 01.2 แล้ว)
- Branch: `feature/package-01-1-correctness-stability` แตกจาก `db578b0`
- แก้ครบ 17 ข้อตาม Review Decision (R01–R17) โดยมี regression test ทุกข้อ ดูรายละเอียดใน [handoff/FIX_RESPONSE_PACKAGE_01.md](handoff/FIX_RESPONSE_PACKAGE_01.md)
- ผลทดสอบ: tsc ✅, Vitest 87/87, Playwright 6/6, Pytest 65/65, build ✅
- **ทำได้แค่บางส่วน:**
  - R17: การสร้างเสาและคานยังค้นหา node แบบ linear (4,080 ชิ้นใช้ 1.4 s)
  - R17: ยังไม่มี instancing และยังไม่ได้วัด FPS
- **รอ Founder ตัดสิน:**
  - จะ bump schemaVersion หรือไม่
  - จะเพิ่ม `metadata` ให้ Member หรือไม่
  - จะเพิ่ม dialog ยืนยันก่อนลบชิ้นส่วนซ้ำต่างประเภทตอน merge หรือไม่
- ยังไม่ได้ merge เข้า `main`

## Completed Features
- **Project management:**
  - New, Open, Save, Save As, Import, Export
  - Auto Save ลง localStorage และเตือนเมื่อมีงานยังไม่บันทึก
  - ไฟล์ `.cvp.json` มี schema version และตรวจด้วย zod ฝั่ง web / Pydantic ฝั่ง engine
- **Unit system:** ใช้หน่วยภายในเดียว (N, mm, MPa) มี preset 3 ชุด (SI kN-m, SI N-mm, MKS ไทย tf-m-ksc) และแปลงหน่วยเฉพาะตอนรับและแสดงค่า
- **Coordinate system:** right-handed Z-up พร้อม transform layer ไปยัง three.js Y-up, local axes ของชิ้นส่วน และแสดงแกน global/local
- **Grid:**
  - สร้างแบบ uniform / variable / custom
  - เพิ่ม ลบ แก้ชื่อหรือระยะ เปิดหรือปิดการแสดง
  - วิเคราะห์ผลกระทบก่อนแก้ (ย้ายองค์อาคารตาม หรือยกเลิกการอ้างอิง)
  - snap จุดตัด และแสดง label แบบวงกลม
- **Story:** Add, Edit, Delete (มี cascade พร้อมเตือน), Duplicate, Activate, Show Active/All, ตรวจระดับและชื่อซ้ำ
- **Node:**
  - สร้างจากพิกัด, จุดตัดกริด, คลิกในภาพ หรือคำสั่งพิมพ์
  - Edit, Move, Delete (เตือนเรื่องชิ้นส่วนที่ต่ออยู่)
  - Merge duplicates และ snap กับจุดต่อเดิม ปรับ tolerance ได้
- **Material library:** คอนกรีต, เหล็กเสริม, เหล็กรูปพรรณ เพิ่ม/แก้/คัดลอก/ลบได้ ค่าตัวอย่างระบุ Sample Data และป้องกันการลบวัสดุที่ถูกใช้อยู่
- **Section library:**
  - คำนวณคุณสมบัติหน้าตัดสี่เหลี่ยม จัตุรัส และวงกลมตัน
  - หน้าตัดเหล็ก 7 แบบเก็บขนาดได้และแสดงสถานะ *Pending*
- **Column / Beam:**
  - สร้างจากจุดตัดกริด, พิกัด, ระหว่างสองจุดต่อ, คลิกในภาพ หรือสร้างอัตโนมัติทั้งชั้น
  - Modify, Move, Copy (หลายชุด), Delete
  - Rotation, End Offset, Length, Clear length, Volume
- **3D Viewport:**
  - Orbit, Pan, Zoom, Fit; มุม 3D/Top/Front/Side/Iso; Perspective หรือ Orthographic
  - โหมด Solid, Wireframe, Analytical centerline
  - เปิดหรือปิดการแสดงผลได้ทีละชนิด
  - hover และ selection highlight, เลือกหลายชิ้น
- **Properties panel:** อ่านค่าจริงจากโมเดลและแก้ไขได้ ทุกการแก้บันทึกใน undo history
- **Validation engine:** มี 20+ รหัสตรวจ แบ่ง 3 ระดับ คลิกผลตรวจแล้วเลือกองค์อาคารที่เกี่ยวข้อง
- **Undo/Redo:** 200 ขั้น
- **Command panel:** log ทุกการทำงาน และพิมพ์คำสั่ง node / column / beam / select
- **Demonstration model** (48 / 36 / 51) และไฟล์ `samples/demo-project.cvp.json`
- **Legacy import:** นำเข้า JSON จาก Artifact "3D Frame วิเคราะห์โครงสร้าง" เดิมได้
- **Engine (Python):** schema mirror, validation, model summary และ unit API (FastAPI)

## Partially Completed Features
- **Save / Open:** เลือกไฟล์จริงได้เฉพาะ Chrome และ Edge (File System Access API) เบราว์เซอร์อื่นจะดาวน์โหลดไฟล์แทน
- **Auto Save:** เก็บในเบราว์เซอร์เท่านั้น ยังไม่เขียนลงดิสก์
- **Grid dimension ใน 2D view:** มี label และ Top View แต่ยังไม่มีเส้นบอกระยะ (dimension line) ระหว่างกริด ดูระยะได้ในตาราง Grid dialog
- **Mouse picking เพื่อสร้าง node:** ทำได้บนระนาบ Active Story เท่านั้น ยังวางจุดกลางอากาศด้วยเมาส์ไม่ได้
- **Engine:** ยังไม่เชื่อมกับ web (web ทำงาน offline ได้)

## Pending Features
- Slab, Wall, Foundation (ปุ่มแสดง Coming Soon)
- Load cases, combinations, boundary conditions, end releases (มี schema รอไว้แล้ว)
- Structural solver (ย้ายจาก Artifact เดิมมาเป็น Python), Design, Drawing, Quantity, BOQ
- สูตรคุณสมบัติหน้าตัดเหล็ก
- ยืนยันค่าวัสดุตามมาตรฐาน มยผ., วสท. และ มอก. (รอเอกสารมาตรฐาน)

## Known Bugs
- ข้อ 1–4 เดิมแก้แล้วใน Package 01.5 (ดู CHANGELOG 0.1.5)
- e2e ที่คลิกในภาพ 3D ไม่เสถียรใน Chromium headless + SwiftShader บน container Linux (บน GitHub Actions ผ่าน)

## Technical Limitations
- render ทีละชิ้นส่วน (1 draw call ต่อชิ้น) เพียงพอระดับหลายพันชิ้น ถ้ามากกว่านั้นต้องใช้ instancing ตามหน้าตัด
- Validation รันทั้งโมเดลทุกครั้งที่แก้ (O(n) ด้วย spatial hash) ถ้าโมเดลใหญ่มากควรทำแบบ incremental
- ระบบพิกัดมีแค่ Global ยังไม่มี user coordinate system
- Python 3.15 และ TypeScript 7 เป็นรุ่นใหม่มาก ถ้าเครื่องอื่นใช้รุ่นต่ำกว่าควรตรวจ compatibility

## Next Development Tasks (ตามที่ Founder กำหนด 2026-12-11)
Founder ให้ปิดเฟส 1 ให้ครบก่อน: โมเดลอาคารจริงทั้งหลังในภาพ 3D ตั้งแต่เสาเข็มถึงโครงหลังคา แล้วค่อยเริ่มวิเคราะห์ (Package 02)
1. ~~**01.6** เสาเข็ม ตอหม้อ/ฐานราก และคานคอดิน~~ ทำแล้ว (รอตรวจ)
2. **01.7** พื้นวางบนดินและพื้นวางบนคาน รวมช่องเปิด
3. **01.8** สูตรคุณสมบัติหน้าตัดเหล็ก และโครงหลังคา (จันทัน แป โครงถัก ชิ้นส่วนลาดเอียง)
4. **01.9** ปิดเฟส: โมเดลบ้านตัวอย่างตั้งแต่เข็มถึงหลังคา, ถอดปริมาณ, Independent Review แล้ว merge เข้า `main`
5. ทุกชิ้นใหม่ต้องกำหนดใน schema ว่าจะแปลงเป็นโมเดลวิเคราะห์อย่างไร (เช่น เข็มเป็นจุดรองรับแบบไหน พื้นถ่ายน้ำหนักแบบไหน) เพื่อไม่ต้องรื้อ schema ตอน Package 02
6. Package 02 (หลังปิดเฟส 1): boundary conditions, load cases, solver, เชื่อม web กับ engine
