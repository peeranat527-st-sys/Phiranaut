# CIVILVERSE PRO — BENCHMARK PROJECT 01 (CVP-BM-001)

**BENCHMARK MODEL · PRELIMINARY MEMBER SIZES · NOT STRUCTURALLY VERIFIED · NOT FOR CONSTRUCTION**
**STATUS: AWAITING CODEX INDEPENDENT REVIEW · HOLD MERGE**

บ้านพักอาศัย 2 ชั้น 8 × 12 m (แนวบ้านจัดสรรไทย) สร้างใน CIVILVERSE PRO ผ่าน UI จริงทั้งหมด
(เมนู, dialog, Properties และ Command Line ของโปรแกรม ขับด้วย Playwright) ไม่แก้ JSON และไม่เขียน store ตรง

| รายการ | ค่า |
|---|---|
| Repository commit ที่ทดสอบ | `381754e` (branch `feature/engineering-foundation-audit`, โค้ดเท่ากับ reviewed commit `984a21b` + เอกสารเท่านั้น) |
| Branch ของ Benchmark | `test/benchmark-residential-01` (worktree แยก ไม่แตะ source code ของผลิตภัณฑ์) |
| Schema | v8 (ไม่เปลี่ยน) |
| โมเดลหลัก | `model/CVP-BM-001.cvp.json` |
| Stage | `model/stage-01.cvp.json` … `stage-06.cvp.json` |
| **โมเดล v2 (เพิ่มบันได ตามคำขอ Founder)** | `model/CVP-BM-001_v2_stair.cvp.json` — ดู `STAIR_ADDENDUM_V2.md` (v1 ไม่เปลี่ยน รายงานอื่นอ้าง v1) |
| **โมเดล v3 (ล่าสุด: แนวแกนถึงกึ่งกลางชานพัก + ลูกตั้ง/ลูกนอน 18 ขั้น)** | `model/CVP-BM-001_v3_stair.cvp.json` — ดู `STAIR_ADDENDUM_V3.md` |
| **โมเดล v4 (ล่าสุด: บันไดต่อกับโครงหลัก + ปริมาณชานพักไม่นับซ้ำ)** | `model/CVP-BM-001_v4_stair.cvp.json` — ดู `STAIR_ADDENDUM_V4.md` |
| **โมเดล v5 (ล่าสุด: v4 + ต่อ B-048/B-049 — ทั้งโมเดลเป็นกลุ่มเดียว)** | `model/CVP-BM-001_v5.cvp.json` — ดูท้าย `STAIR_ADDENDUM_V4.md` |
| **โมเดล v6 (ล่าสุด: v5 + แก้ BUG-01 ในโมเดล — ไม่มี member ซ้อน/T-junction)** | `model/CVP-BM-001_v6.cvp.json` — ดูท้าย `STAIR_ADDENDUM_V4.md` |
| สำเนาทดสอบแก้ไข | `model/bm/BM-01.cvp.json` … `BM-21.cvp.json` (ต้นฉบับไม่ถูกเขียนทับ) |

## อ่านตามลำดับนี้
1. `PROJECT_INFORMATION.md` — ข้อมูลโครงการ grid ชั้น ขนาดหน้าตัด จำนวนวัตถุ
2. `MODEL_ASSUMPTIONS.md` — สมมติฐานทั้งหมด และสิ่งที่โมเดลไม่ได้/ทำไม่ได้
3. `ENGINEERING_READINESS_REPORT.md` — ระดับความพร้อม (ไม่มี ANALYSIS/DESIGN COMPLETED)
4. `MODEL_VALIDATION_REPORT.md`, `MODEL_CONNECTIVITY_AUDIT.md`, `LOAD_PATH_AUDIT.md`
5. `PROPOSED_LOAD_SCHEDULE.md` (ข้อเสนอเท่านั้น ค่าที่ไม่มีแหล่งอ้างอิง = PENDING)
6. `MATERIAL_AND_SECTION_AUDIT.md`, `QUANTITY_VERIFICATION.md`, `HAND_CALCULATION_CHECK.md`
7. `MODEL_MODIFICATION_TESTS.md` (BM-01…BM-21)
8. `USER_WORKFLOW_AUDIT.md`, `FEATURE_GAP_REGISTER.md`, `BUG_REGISTER.md`, `RECOMMENDED_UPGRADE_ROADMAP.md`
9. `STAIR_ADDENDUM_V2.md` — บันไดใน v2 (คานเอียง ST1 + พื้นชานพัก)
10. `STAIR_ADDENDUM_V3.md` — บันไดใน v3 (ลูกตั้ง/ลูกนอน)
11. `STAIR_ADDENDUM_V4.md` — แก้ข้อจำกัด v3 (แบ่งชิ้นส่วนด้วยมือผ่าน UI)
12. `CODEX_INDEPENDENT_REVIEW_REQUEST.md`

## โฟลเดอร์
| โฟลเดอร์ | เนื้อหา |
|---|---|
| `architectural-reference/` | แบบสถาปัตย์อ้างอิงภายนอก (SVG/CSV สร้างโดย `automation/make_reference_drawings.py`) — **ไม่ได้มาจากโปรแกรม** |
| `schedules/` | CSV "INDEPENDENT EXTRACTION" (สคริปต์ Python อ่านไฟล์โมเดลโดยไม่ใช้โค้ดของโปรแกรม) + `app-member-schedule.csv`, `app-slab-schedule.csv` (export จากโปรแกรมผ่าน View › Member Schedule) |
| `screenshots/` | ภาพจาก UI จริง 11 ภาพตาม Part 18 + ภาพแต่ละ stage + dialog + BM-21 |
| `logs/` | log automation, validation, ผลเทียบ app/independent, ผล BM, console (ไม่มี console error) |
| `automation/` | สคริปต์ทั้งหมด รันซ้ำได้ (ดู README ในหัวข้อถัดไป) |

## รันซ้ำ
```powershell
cd benchmark\CIVILVERSE_BENCHMARK_01
node automation\build-model.mjs              # สร้างโมเดล Stage 01–06 ผ่าน UI (vite port 5181)
python automation\independent_audit.py model\CVP-BM-001.cvp.json
node automation\modification-tests.mjs       # readouts + BM-01..BM-20 (port 5182)
node automation\bm21-foundation.mjs          # BM-21 (port 5185)
python automation\compare_app_vs_independent.py
node automation\screenshots.mjs              # (port 5183)
python automation\make_reference_drawings.py
node automation\stage-04b-stair.mjs          # v2: เพิ่มบันไดบนสำเนา v1 (port 5187)
node automation\stage-04c-stair-v3.mjs       # v3: บันไดแนวแกนถึงกึ่งกลางชานพัก + ขั้นบันได 18 ก้อน (port 5189)
node automation\stage-04d-stair-v4.mjs       # v4: ต่อบันไดเข้าโครงหลัก (แบ่งชิ้นส่วนด้วยมือ) (port 5190)
node automation\stage-04e-wb-v5.mjs          # v5: ต่อ B-048/B-049 (port 5191)
node automation\stage-04f-bug01-v6.mjs       # v6: แก้ BUG-01 ในโมเดล (port 5192)
```
ต้องติดตั้ง `web/node_modules` (npm ci) และ Playwright Chromium ไว้ก่อน

## ผลสรุปสั้น
- สร้างได้: grid หลัก+รอง 14 เส้น, 4 ชั้น, เสา RC 42, คาน RC 110, พื้น 17 (1 ช่องเปิด), หลังคาปั้นหยาเหล็ก + หลังคาเพิงโรงจอดรถ (528 สมาชิก) รวม 367 node / 680 member
- บันได: v1 มีเฉพาะคานชานพัก; **v2 เพิ่มบันไดแบบคานเอียงเทียบเท่า (ST1 1000×150) + พื้นชานพัก** แต่ยังต่อกับโครงหลักไม่ได้ (ไม่มี split)
- สร้างไม่ได้ (Feature gap): วัตถุบันได/พื้นเอียง, ผนัง, จุดรองรับ (restraint), แก้ end release, แบ่ง/เชื่อมคาน (split/join), แก้พารามิเตอร์หลังคาที่สร้างแล้ว, น้ำหนักบรรทุก, การวิเคราะห์/ออกแบบ
- ปริมาณจากโปรแกรมตรงกับการคำนวณอิสระครบ 680 สมาชิก + 17 พื้น (ภายใน rounding ของการแสดงผล) และ hand calc 10 รายการ PASS
- พบ Bug 10 รายการ (CRITICAL-latent 1, MAJOR 4, MINOR 3, UX 2) — ดู `BUG_REGISTER.md`
- ไม่มีผลวิเคราะห์/ผลออกแบบใดในชุดนี้ ขนาดหน้าตัดเป็นสมมติฐานเพื่อทดสอบ workflow เท่านั้น
