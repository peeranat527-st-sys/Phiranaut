# CHANGELOG

## [0.1.10-grids] — 2026-12-13 — Package 01.10 กริดเฉพาะชั้น + วาดกริดด้วยเมาส์ (schema v9 · HOLD MERGE · D-27 รอ Founder)
- **Schema v9:** `GridLine.storyRange` (`null` = ทุกชั้น) · migration v8 → v9 (TS + Python) · samples regenerate (ค่าเดิมไม่เปลี่ยน เพิ่มเฉพาะ `storyRange: null`) · ADR-037
- **กริดเฉพาะชั้น (ทาง A ของ Founder):** แสดง/snap/คำสั่ง/เสาทุกจุดตัด/คานตามกริด/ช่องพื้น/หลังคาเหล็ก/ผัง 2D ใช้เฉพาะเส้นของชั้น · รูปด้านลากเส้นตามช่วงระดับ · แก้ช่วงชั้นใน Properties และ Grid System · Explorer แสดงช่วง · ลบชั้นปลายช่วง → ช่วงหด
- **Draw Grid (G):** คลิก 2 จุดแบบ AutoCAD ล็อกแนวฉาก · snap จุดตัด/เส้น/50 mm · preview เส้นยาง + เส้นเต็ม + ระยะจากเส้นขนาน · Esc ยกเลิกจุดแรก · ช่วงชั้น "ทุกชั้น / เฉพาะชั้นที่ใช้งาน"
- **คำสั่ง:** `grid`, `grid x|y พิกัด [ชื่อ] [ชั้นจาก ชั้นถึง]`, `offset B 1.5 [ชื่อ]`
- **Validation (TS = Python):** `INVALID_GRID_STORY_RANGE`, `GRID_REF_OUTSIDE_STORY_RANGE`

## [0.1.9-audit.4] — 2026-12-13 — Master 02 Final Patch 02 (ไม่แก้ schema · HOLD MERGE)
- **Independent review (Codex): APPROVE** · Critical/Major/Minor 0 · m01, OBS-01 CLOSED · m02 CLOSED สำหรับ v8 · บันทึกใน INDEPENDENT_REVIEW_RESULT_PATCH_02 · สรุป D-21..D-26 สำหรับ Founder · เอกสารเตรียม Master 03
- **M02-FINAL-m01:** expected ระดับโครงการ 9 กรณีเขียนมือทั้ง TS และ Python · fixture เก็บค่าที่เขียนมือ · `UPDATE_SAMPLES=1` ไม่เขียนเมื่อผลจริงไม่ตรง
- **M02-FINAL-m02:** ป้าย DEMONSTRATION MODEL มาจาก session origin (built-in demo / new / opened / imported) ไม่ใช่ข้อความ · NOT FOR CONSTRUCTION · NOT STRUCTURALLY VERIFIED ทุก origin · ADR-036 · D-26 (ตัวตนถาวรใน schema v9) รอ Founder
- **PATCH02-OBS-01:** `#root { overflow: clip }` — เปิดแอปที่ 375 px ตั้งแต่แรก title bar และป้ายเคยเลื่อนออกนอกจอ (x = −83)

## [0.1.9-audit.3] — 2026-12-13 — Master 02 Final Closeout (ไม่แก้ schema · HOLD MERGE)
- **M02-C01:** contract เดียวสำหรับ `verifiedAt` (TS `timestamp.ts` = Python `timestamp.py`) · material และ section ที่วันที่ผิดปฏิทิน ไม่มีเขตเวลา หรือรูปแบบอื่นนอก contract ไม่ถูกนับ verified อีก · record เดิมคงอยู่ ไฟล์เปิดได้ · fixture ใหม่ `samples/verification-contract.json`
- **D-20:** ทุกโครงการแสดง NOT FOR CONSTRUCTION · NOT STRUCTURALLY VERIFIED · demo เพิ่ม DEMONSTRATION MODEL · ไม่ทับชื่อ/เมนู/ribbon และอยู่ในจอที่ 375 px (`.app` grid `minmax(0, 1fr)`) · ป้ายมี accessible name
- **Obs 8.2:** ป้ายระดับชั้นปัดครึ่งออกจากศูนย์ที่ 0.01 ม. (เดิม `toFixed` ปัด 15 มม. และ 25 มม. ต่างกัน)
- **Obs 8.1:** เทสต์ result validity สำหรับการผูก support/release ที่อ้าง id จริง
- Playwright: `PW_PORT`, `PW_NO_REUSE=1`, `--strictPort`
- Spec: connectivity/readiness (M02-C02), legal acceptance (m02-01), v9 migration plan (m02-02), 51637.pdf = NOT APPLICABLE, Founder decisions D-03b/D-15..D-20 · เอกสารใหม่ FIX_RESPONSE_MASTER_02_FINAL, MASTER_02_FINAL_ACCEPTANCE_MATRIX, INDEPENDENT_REVIEW_REQUEST_MASTER_02_FINAL, PACKAGE_01_10_APPROVAL_REQUEST · ADR-035

## [0.1.9-audit.2] — 2026-12-13 — Master Prompt 02: แก้ตาม Independent Review (ไม่แก้ schema · HOLD MERGE)
- **F2-O01:** จำนวนเทสต์ไม่ตรง GitHub เพราะไฟล์ repro ที่ git-excluded อยู่ใน `web/src` → ย้ายออก
- **F2-O02:** e2e shortcut สร้าง undo/redo history จริงและตรวจทั้งโปรเจกต์ · keydown ที่ target ไม่ใช่ Element ไม่ throw
- **F2-O03:** `weightFromMass` ปฏิเสธมวลติดลบ (0 → +0) · `unitWeightFromDensity` ปฏิเสธ ρ ≤ 0 (TS + Python)
- **F2-O04:** contract fixture ไม่สร้างใหม่เอง (`UPDATE_SAMPLES=1` เท่านั้น) · ค่าคำนวณมืออิสระสองภาษา · ค่าปกติต้องไม่ error · fixture +246 บรรทัด ค่าเดิมไม่เปลี่ยน
- **F2-M03:** `engineeringInputKey()` + acceptance (Fixed→Pinned = OUTDATED, mm→m = valid)
- **D-14:** ป้ายระดับชั้น "+3.20 m / ±0.00 m / -1.50 m" · ป้าย demo เพิ่ม NOT STRUCTURALLY VERIFIED
- **F2-M01/M02 และ Part 4–13:** spec/plan/proposal ใน `docs/handoff/` (ดู FIX_RESPONSE_MASTER_02, FOUNDER_DECISIONS_MASTER_02) · ADR-033

## [0.1.9-audit] — 2026-12-13 — Engineering Foundation Audit (ไม่แก้ schema · ไม่ merge main)
- **F-01 (Major):** shortcut Delete / Ctrl+Z / Ctrl+Y / F / Ctrl+S ไม่ทำงานกับโมเดลขณะเปิด dialog (เดิมลบองค์อาคารที่เลือกอยู่หลัง dialog ได้) · e2e `foundation-audit.spec.ts`
- **F-02 (Minor):** ข้อความเตือนระยะแปและป้ายระดับชั้นแปลงหน่วยผ่าน `units.ts` แทน `/1000` (AGENTS.md ข้อ 7) · การแสดงผลไม่เปลี่ยน
- หน่วยใหม่ (TS + Python, ไม่ใช่ display kind): unitWeight, subgradeModulus, massPerLength, massPerArea, translationalStiffness, rotationalStiffness, massMomentOfInertia, temperatureChange (ΔT), thermalExpansion · `weightFromMass`, `unitWeightFromDensity` (ต้องส่ง gravity) · ADR-032
- Unit contract ข้ามภาษา `samples/unit-contract.json` (TS สร้าง, Python ตรวจเท่ากันทุกบิต)
- เอกสาร `docs/handoff/`: FULL_ENGINEERING_GAP_ANALYSIS, THAI_ENGINEERING_STANDARDS_REGISTER (ตรวจกับราชกิจจานุเบกษา/สมอ.), THAI_MATERIAL_AND_SECTION_LIBRARY_PLAN, ENGINEERING_UNIT_AUDIT, MODELLING_WORKFLOW_AND_UX_PLAN, SUPPORT_AND_CONNECTIVITY_SPEC, LOAD_SYSTEM_AND_LOAD_PATH_SPEC, WHOLE_BUILDING_ACCEPTANCE_PLAN, MASTER_DEVELOPMENT_ROADMAP, FOUNDER_DECISION_REQUIRED, INDEPENDENT_REVIEW_REQUEST


## [0.1.9] — 2026-12-11 — Package 01.9 โครงหลังคาเหล็ก และมุมมอง 2D (ไม่แก้ schema)
ต่อจาก 01.8a (ใช้ตัวซี `lippedChannel` และคุณสมบัติหน้าตัดเหล็กของ 01.8a) · ศึกษาแนวคิดจาก Revit / Robot: [ROOF_FRAMING_STUDY.md](ROOF_FRAMING_STUDY.md)
- **01.9a Model › Roof Truss:** โครงถักเหล็ก Howe, Pratt, Warren, Fink, King post แบบจั่ว เพิง และคอร์ดขนาน พร้อมแปและค้ำยัน X ช่องริม
  - ภาพรูปด้านโครงถักแสดงสดในหน้าต่าง
  - หน้าตัดแยกตามบทบาท (คอร์ดบน คอร์ดล่าง ตัวตั้ง/ทแยง แป ค้ำยัน)
- **01.9b Model › Steel Roof:** โครงหลังคาเหล็กกล่อง + แปตัวซี แบบไม่ใช้โครงถัก
  - ทรงจั่ว ปั้นหยา (จัตุรัส = พีระมิด) เพิง และหลังคารูปตัว L/T (ปีกหลังคา + ตะเฆ่ราง)
  - อกไก่ จันทัน ตะเฆ่สัน จันทันพราง แป ดั้ง ขื่อ ค้ำยันจันทัน ค้ำยันทแยง
  - ภาพผังหลังคาแสดงสดในหน้าต่าง
- ทั้งสองแบบ: แปแบ่งที่จุดตัดกับจันทัน/คอร์ดบน, คานเดิมถูกแบ่งที่จุดรองรับ, แปแนวชายคาและคอร์ดล่างที่ทับคานเดิมใช้คานเดิม
  - ตัวตั้ง ตัวทแยง แป ค้ำยัน ดั้ง ขื่อ ปลายเป็นหมุด (`R-PIN` ใน `future.endReleases`) ส่วนคอร์ด จันทัน อกไก่ ตะเฆ่ ต่อเนื่อง
  - ชิ้นส่วนโครงหลังคาใช้ cardinal point 10 (centroid) ให้หน้าตัดอยู่บนเส้น analytical
  - ปุ่มหน้าตัดตัวอย่างใช้ขนาดจากตารางเหล็กตัวอย่างของ 01.8a + เหล็กเส้นกลม RB12 (sample)
- **01.9c View › Plan View (2D) / Elevation View (2D):** มุมมอง 2D ข้างภาพ 3D
  - แปลนรายชั้น: คาน เสาใต้ชั้น/เหนือชั้น (เส้นประ) พื้นพร้อมช่องเปิด ฐานราก (ชั้นล่างสุด)
  - รูปด้านตามเส้นกริด: ระดับชั้นและกริดตัดขวาง
  - คลิกในภาพ 2D เพื่อเลือกชิ้นส่วน/พื้น/ฐานราก
- Validation (TS + Python): `INVALID_RELEASE_REF` (error) และไม่เตือน `VERTICAL_BEAM` สำหรับตัวตั้งของโครงถัก (`metadata.trussRole`)

 — 2026-12-11 — Package 01.8a หน้าตัดเหล็ก (schema v7)
## [0.1.9-r2] — 2026-12-12 — แก้ตาม Independent Review (GPT) ของ PR #12 · ได้ schema v8 จาก PR #11
- **M-02 / M-04:** ตัวสร้างหลังคาไม่แบ่งคานที่มี member load, การอ้างอิงทางวิศวกรรม หรือ extension field — ปฏิเสธทั้งชุดพร้อมบอก path (ADR-031)
- **M-03:** มุมมอง 2D และ preview ไม่ใช้ `Math.min(...array)` แล้ว โมเดล 30,000 ชิ้นแสดงได้
- **M-05:** หน้าตัดตัวอย่างของหลังคาใช้ซ้ำเฉพาะเมื่อข้อมูลตรงกันทุกค่า ไม่ใช่แค่ชื่อ
- **M-06:** หน้าตัดตัวอย่างของตัวสร้างหลังคาเป็น Sample พร้อม source
- **m-03:** แก้ถ้อยคำระยะแปใน TEST_REPORT
- เอกสาร handoff: FIX_RESPONSE, ENGINEERING_READINESS_AUDIT, ANALYTICAL_MODEL_ARCHITECTURE_PROPOSAL, CONTINUOUS_LOAD_PATH_PROPOSAL, REVIEW_REQUEST

## [0.1.9-r1] — 2026-12-11 — แก้ตาม Codex review ของ PR #12
- สร้างโครงหลังคาไม่ได้ (แจ้งเหตุผล) เมื่อจุดรองรับใหม่ตกอยู่ในช่วง end offset ของคานเดิม แทนการสร้างคานที่ยาวติดลบ
- แปลน 2D ชั้น Roof แสดงจันทัน อกไก่ แป ที่อยู่เหนือระดับชั้น
- หลังคาจั่ว/เพิงไม่ต้องเลือกหน้าตัดตะเฆ่ และไม่ต้องเลือกหน้าตัดดั้งเมื่อไม่สร้างดั้ง
## [0.1.8a-r2] — 2026-12-12 — แก้ตาม Independent Review (GPT) ของ PR #11 · schema v8
- **M-01:** มวลเหล็กที่แทนค่าไม่ได้ (ความหนาแน่นเล็ก/ใหญ่มากจน underflow/overflow) เป็น error `STEEL_MASS_OUT_OF_RANGE` / `STEEL_MASS_TOTAL_OUT_OF_RANGE` ปริมาณถูก block แทนการแสดง 0 · TS และ Python ใช้กฎเดียวกัน · UI เรียกเป็น "มวล (kg)"
- **M-06 (schema v8, Founder อนุมัติ):** หน้าตัดมี `source`, `sample`, `verification` (snapshot ของรูป ขนาด วัสดุ)
  - หน้าตัดจากตารางเหล็กตัวอย่างและโมเดลตัวอย่างเป็น Sample · หน้าตัดที่ผู้ใช้ป้อนเองเป็น Unverified
  - บันทึกการตรวจสอบหน้าตัดได้ใน Properties · แก้รูป/ขนาด/วัสดุแล้วการตรวจสอบถูกยกเลิกอัตโนมัติ
  - Section Library มีคอลัมน์ Provenance · ไฟล์ v1–v7 migrate เป็น v8 (Unverified)
- **m-01:** DATA_SCHEMA.md ระบุ v8 ทุกที่ และเพิ่มตาราง Migration chain
- **m-02:** เทสต์สร้าง ID แยกเป็น correctness / complexity (นับจำนวนการทำงาน ไม่ขึ้นกับภาระเครื่อง) / benchmark (median 5 รอบ งบเวลาเดิม 150 ms)

## [0.1.8a-r1] — 2026-12-11 — แก้ตาม Codex review ของ PR #11
- รวมจุดต่อซ้ำ: คานตัวซีที่หันคนละด้านนับเป็นความขัดแย้ง (ต้องให้ผู้ใช้เลือก ไม่ลบเงียบ)

## [0.1.8a] — 2026-12-11 — Package 01.8a หน้าตัดเหล็ก (schema v7)
- คำนวณคุณสมบัติหน้าตัดเหล็ก H, I, รางน้ำ, ฉาก, ตัวซีรีดเย็น (ใหม่), กล่องสี่เหลี่ยม, กล่องจัตุรัส, ท่อกลม จากขนาด (แทน Pending)
- ตารางขนาดเหล็กที่ใช้ทั่วไป (sample) เลือกได้ใน Section Library
- ชิ้นส่วนเหล็กถอดปริมาณเป็นน้ำหนัก (กก.) แยกจากปริมาตรคอนกรีต ใน Properties, Member Schedule, CSV และ engine summary
- Cardinal point ใช้ centroid จริงของหน้าตัดไม่สมมาตร · cardinal 11 ยัง Pending · เตือนเมื่อรูปหน้าตัดเหล็กใช้วัสดุที่ไม่ใช่เหล็ก

## [0.1.7-r1] — 2026-12-11 — แก้ตาม Codex review ของ PR #10
- พื้นที่วางคร่อมรอยเว้าของช่องเปิดถูกตรวจว่าซ้อน (แบ่งขอบตรวจทุกช่วง)
- ช่องเปิดจากพิกัดที่มีบรรทัดผิดสร้างไม่ได้ · ลบพื้นพร้อมวัตถุอื่นได้ในคำสั่งเดียว
- การแก้พื้น/ฐานราก/เข็มนับเป็นงานที่ยังไม่บันทึก (Undo/Redo, autosave)
- รูปพื้น/ช่องเปิดไม่เกิน 1,000 จุด · ลบวัสดุที่พื้นหรือฐานราก/เข็มใช้อยู่ไม่ได้

## [0.1.7] — 2026-12-11 — Package 01.7 พื้นและช่องเปิด (schema v6)
- พื้น 3 ชนิด: วางบนดิน, หล่อในที่บนคาน, แผ่นพื้นสำเร็จรูป + topping (มีทิศทางพาด)
- สร้างพื้นโดยคลิกช่องกริดในแปลน (ช่องที่มีคานครบ 4 ด้านแสดงสีเขียว เลือกทั้งหมดได้คลิกเดียว) หรือวางพิกัดรูปหลายเหลี่ยม (รูปตัว L ฯลฯ)
- ช่องเปิด (บันได ช่องท่อ อื่น ๆ) แบบสี่เหลี่ยมหรือรูปหลายเหลี่ยม · หลังพื้นเลื่อนตามระดับชั้น
- Validation 11 รายการ TS/Python ตรงกัน, ปริมาณพื้นใน Schedule/CSV และ engine summary, ภาพ 3D, Explorer, Properties
- โมเดลตัวอย่าง: พื้นบนดิน, พื้นหล่อในที่ชั้น 2–3 (ช่องบันได 1.2 × 2.4 ม.), พื้นสำเร็จรูปชั้นหลังคา

## [0.1.6-r2] — 2026-12-11 — แก้ตามรายงานตรวจซ้ำ PR #9
- ค่าคลาดเคลื่อนเชิงตัวเลขร่วม `GEOM_EPS_MM = 1e-6` มม. (TS/Python): เข็มแตะกันพอดีบนฐานหมุนไม่ถูกนับว่าซ้อน
- รายการ as-built ที่มีพิกัดเกินช่วง (หลังแปลงหน่วย หรือหลังบวกค่าเยื้อง) แจ้งเลขบรรทัดและบันทึกไม่ได้
- หมายเหตุที่มีตัวเลข (เช่น "สำรวจครั้งที่ 1") ไม่ถูกนับเป็นตัวคั่นกำกวม

## [0.1.6-r1] — 2026-12-11 — แก้ตาม Codex review ของ PR #7
- เข็มสี่เหลี่ยมซ้อนกันตรวจจากรูปหน้าตัดจริงในแกนฐานราก (`pilesOverlap`)
- รายการผลสำรวจที่วางต้องมีรูปแบบชัดเจน: แจ้งพิกัดขาด / ตัวคั่นกำกวม พร้อมเลขบรรทัด
- error ใหม่ `FOOTING_COLUMN_OUTSIDE` เมื่อโคนเสาอยู่นอกขอบฐานราก
- ขนาดฐานรากอัตโนมัติสมมาตรรอบศูนย์กลุ่มเข็ม (แก้ฐาน 3 เข็มที่ระยะขอบไม่พอ)

## [0.1.6] — 2026-12-11 — Development Package 01.6 (ฐานรากและเสาเข็ม · schema v5)
ดู ADR-025
### Added
- schema v5: `footings` (pile cap, spread footing) และ `piles` (เข็มตอกสี่เหลี่ยม, เข็มเจาะ) · migration v4 → v5 อัตโนมัติ
- คำสั่ง **Foundation**: สร้างฐานรากที่โคนเสาที่เลือกหรือทั้งหมด, กลุ่มเข็ม 1–6 ต้น, ขนาดฐานรากคำนวณจากรูปแบบกลุ่มเข็มได้
- **ตำแหน่งเข็มจริง (as-built):** กรอกเป็นพิกัดหรือค่าเยื้อง dx/dy ทีละต้นใน Properties หรือวางรายการผลสำรวจในคำสั่ง **Pile As-built** · เข็มย้ายไปตำแหน่งจริงในโมเดล ตำแหน่งตามแบบยังเก็บไว้ · กลับไปใช้ตำแหน่งตามแบบได้
- ค่าเยื้องศูนย์ของกลุ่มเข็มเทียบเสา ทั้งตามแบบและตามจริง (เรขาคณิต) ใน Properties ของฐานราก
- ภาพ 3D ของฐานรากและเข็ม, วงกลมตำแหน่งตามแบบพร้อมเส้นไปตำแหน่งจริง, เข็มที่เยื้องเกินค่าตัวอย่างเป็นสีแดง
- validation ฐานรากและเข็ม 12 รายการ (TS/Python ตรงกัน) · ปริมาตรฐานรากและเข็มใน Member Schedule และ CSV · engine summary มี `footingVolume_m3`, `pileVolume_m3`
- โมเดลตัวอย่างมีฐานรากบนเข็ม 4 ต้น 12 ฐาน และตัวอย่างผลสำรวจเข็ม 2 ต้น

## [0.1.5-r2] — 2026-12-11 — แก้ตาม Re-review (Codex, PR #5)
- **C01** พิกัดปลายของชิ้นส่วนจริงต้องเป็นตัวเลข (`physicalEndsFinite`) ใน validation, integrity, ปริมาณและภาพ ทั้ง TS/Python
- **C02** Merge Preview เทียบการจัดวางจริง (centroid line + ทิศหน้าตัด) แทนการเทียบเลข cardinal/|dot|
- **M03** เลือกชั้นอ้างอิงได้ในหน้าต่าง Copy to Stories
- **M04** เส้นทางรองรับต้องไม่ย้อนผ่านคานที่กำลังจำแนก
- **m02** ภาพใช้เวกเตอร์ผลต่างพิกัดเดียวกับปริมาณ (`physicalVector`)
- **m06** DATA_SCHEMA และ `transform.ts` ระบุขอบเขตกติกาหน่วยกับ `RENDER_SCALE`

## [0.1.5-r1] — 2026-12-11 — แก้ตาม Independent Review (Codex)
ดูรายละเอียดทุกข้อใน `docs/handoff/FIX_RESPONSE_INDEPENDENT_REVIEW_01_TO_01_5.md`
- **C01** validation, integrity, reconcile และปริมาณใช้ physical line เดียวกัน (`physicalLength`) · error ใหม่ `ZERO_LENGTH_PHYSICAL`
- **C02** Merge Preview เทียบ level offset, cardinal point (กลับซ้าย/ขวาเมื่อทิศกลับ) และ usage override
- **M01** สถานะปริมาณ ok/pending/invalid ใน Properties, Schedule และ CSV (คอลัมน์ Quantity status + หมายเหตุ provisional)
- **M02** warning `CARDINAL_POINT_PENDING` สำหรับ cardinal 10/11 ของ Channel/Angle
- **M03** กติกา owner story สำหรับ Copy to Stories และตัวกรอง Active Story · ระบุชั้นอ้างอิงเองได้
- **M04** Structural Usage ต้องเชื่อมถึงเสาหรือ boundary condition ที่ยึด Uz
- **M05** Save As ที่เขียนไม่สำเร็จไม่เปลี่ยนไฟล์ปลายทางของ Save
- **M06** นโยบาย unknown fields ร่วม TS/Python (ลบเฉพาะ `__proto__`) · ชุดหน่วยไม่ทิ้ง extension
- m01–m06: ขอบเขตจำนวนเต็ม, ป้าย analytical/physical, ขนาดป้าย perspective, e2e รอ scene และคลิกตำแหน่งจริง, autosave ค่าวิว, factor หน่วยและ DATA_SCHEMA v4

## [0.1.5] — 2026-12-11 — Development Package 01.5 (ปิดงานค้าง 01.1–01.4 · schema v4)
Founder อนุมัติ schema v4 เมื่อ 2026-12-11 ดู ADR-022 ถึง ADR-024

### Changed (schema v4)
- `schemaVersion` 3 → 4 ทั้ง TS และ Python
- Beam เพิ่ม `usageOverride`, `levelOffsets`, `cardinalPoint`
  - ไฟล์ v1–v3 migrate อัตโนมัติ และคานเดิมคงภาพเดิม (cardinal 10)
  - คานที่สร้างใหม่ใช้ cardinal 8 หลังคานจึงเสมอระดับชั้น
- ความยาว ปริมาตร และ Member Schedule คิดจาก physical line ของคาน (รวม level offset)
- Copy to Stories คัดลอกชิ้นส่วนที่จุดต่อไม่อยู่บนระดับชั้นได้ โดยรักษาระยะสูงจากชั้นอ้างอิง

### Added
- Properties ของคาน (ทั้งเลือกชิ้นเดียวและหลายชิ้น): Structural Usage (อัตโนมัติหรือกำหนดเอง), Cardinal point, Level offset start/end
- Member Schedule แสดง "กำหนดเอง" เมื่อ usage มาจาก override
- `updateBeams()`, `memberPhysicalLength()`, `derivedBeamUsage()`, `core/model/physical.ts`, `render/labels.tsx`

### Fixed
- **Known Bug 1:** console error "synchronously unmount a root" จาก drei `<Html>` เปลี่ยนป้าย 3D เป็น sprite ใน WebGL
- **Known Bug 2:** chunk 3D 958 kB แยกเป็น three 742 kB, r3f 187 kB, Viewport 29 kB และหน้าแรกไม่ preload 3D แล้ว
- **Known Bug 3:** คานกับเสาซ้อนกันที่จุดต่อ แก้ด้วย cardinal point (คานใหม่หลังคานเสมอระดับ)
- **Known Bug 4:** วงกลมกริดซ้อนกันเมื่อโมเดลเล็ก ขนาดวงกลมคิดจากระยะกริด
- **01.3:** `describeSection()` แสดงขนาดหน้าตัดตามหน่วยที่ตั้งไว้ (เช่น 25 × 50 cm) ไม่ใช่ mm เสมอ
- **01.1 R17:** วัดใหม่แล้ว สร้าง 4,080 ชิ้นด้วย generator ใช้ 69 ms (เดิม 1.4 s) ปิดข้อนี้
- `DEVELOPMENT_STATUS.md` ระบุว่างาน 01.2–01.4 อยู่บน `main` แล้ว (เดิมเขียนว่ายังไม่ merge)
- merge branch `feature/ci-github-actions` (Issue #1) เข้ามาใน branch นี้

## [0.1.4] — 2026-12-10 — Development Package 01.4 (Revit-style Modeling Workflows)
ศึกษาคู่มือ Revit Structure แล้วนำแนวคิดมาปรับใช้ ไม่ได้คัดลอกหน้าตาหรือโค้ด ไม่มีการแก้ schema ดู ADR-021 และ [REVIT_STUDY.md](REVIT_STUDY.md)

### Added
- **Copy to Stories** (Edit menu, Ribbon MODIFY) จากแนวคิด Paste Aligned to Selected Levels คัดลอกชิ้นส่วนที่เลือกไปหลายชั้นพร้อมกัน
  - ตำแหน่งในแปลนเหมือนเดิม ระดับเลื่อนตามระยะระหว่างชั้น
  - ชิ้นส่วนที่มีอยู่แล้วจะถูกข้ามและแจ้งให้ทราบ
  - ไม่คัดลอกไปชั้นที่ทำให้จุดต่อไม่อยู่บนระดับชั้น เช่น เสาที่จะเกินชั้นบนสุด
- **Select All Instances** (Edit menu, Ribbon, Properties) เลือกชิ้นส่วนชนิดและหน้าตัดเดียวกัน ได้ทั้งโครงการหรือเฉพาะชั้นเดียวกัน
- **Structural Usage** ของคาน แสดงใน Properties จำแนกจากการเชื่อมต่อของโมเดล ไม่ใช่ผลวิเคราะห์
  - Girder: ปลายทั้งสองข้างอยู่บนเสาหรือจุดรองรับ
  - Secondary: มีปลายข้างใดข้างหนึ่งวางบนคาน
  - Cantilever: มีปลายอิสระหนึ่งข้าง
  - Unsupported: ไม่มีจุดรองรับเลย
  - คานหลักที่ถูกแบ่งเป็นช่วงกลางคานยังจัดเป็น Girder
- **Member Schedule** (View menu, Ribbon VIEW)
  - ตารางชิ้นส่วนทุกชิ้น และสรุปจำนวน ความยาว และปริมาตรรวมแยกตามหน้าตัด
  - กรองตามชนิดได้ และ Export CSV ได้
  - หน้าตัดที่คำนวณคุณสมบัติไม่ได้แสดงปริมาตรเป็น Pending ไม่แสดงเป็น 0


## [0.1.3] — 2026-12-10 — Development Package 01.3 (Units by Quantity Kind)
ปรับระบบหน่วยตามแนวทางโปรแกรมโครงสร้างอย่าง ETABS ส่วนที่ดีอยู่แล้วคงไว้ ดู ADR-020

### Changed (schema v3)
- `schemaVersion` 2 → 3 ทั้ง TS และ Python
  - `settings.units` เก็บ `{ unit, digits }` แยกตามชนิดของค่า 15 ชนิด
  - ไฟล์ v1 / v2 จะ migrate อัตโนมัติ โดยคงหน่วยเดิมของผู้ใช้
- preset SI (kN, m), SI (N, mm), MKS ไทย ครอบคลุมทุกชนิดของค่า
  - SI: หน้าตัดเป็น mm / cm² / cm³ / cm⁴
  - MKS: หน้าตัดเป็น cm
- หน้าต่าง Units & Tolerance เป็นตารางแบ่งกลุ่ม มีหน่วย, จำนวนทศนิยม และตัวอย่างค่า พร้อมบอกว่าตรงกับ preset หรือเป็น Custom
- Status Bar มีปุ่ม Units กดเปิดหน้าต่างหน่วยได้ทันที
- Properties ของหน้าตัดแสดง A, I, S, J ตามหน่วยที่ตั้งไว้ (เดิมฝังเป็น ×10⁶ mm⁴)

### Added
- หน่วยใหม่:
  - inertia (mm⁴, cm⁴, m⁴)
  - forcePerLength (N/mm, N/m, kN/m, kgf/m, tf/m)
  - stress เพิ่ม kN/m², kgf/m²
- ชนิดของค่าสำหรับ Package 02 (`displacement`, `lineLoad`, `areaLoad`)

### Fixed
- Section Library อ่านขนาดหน้าตัดด้วยหน่วยระยะอาคาร ค่าเริ่มต้น 300 × 600 จึงกลายเป็น 300 ม. × 600 ม. เมื่อใช้หน่วย m
- ป้ายกริด ป้ายชั้น และป้ายชิ้นส่วนในภาพ 3D ลอยทับหน้าต่าง modal และเมนู (`.viewport` ใช้ `isolation: isolate`)
- ปุ่มหลักอ่านไม่ออกตอนเอาเมาส์ชี้ (ตัวอักษรขาวบนพื้นสีอ่อน)

## [0.1.2] — 2026-12-10 — Development Package 01.2 (Engineering Integrity)
ตอบ Independent Re-review ของ 611ef71 รายละเอียดอยู่ใน `docs/handoff/FIX_RESPONSE_PACKAGE_01_2.md`

### Changed (schema v2 — Founder อนุมัติ)
- `schemaVersion` 1 → 2 ทั้ง TS และ Python
  - ไฟล์ v1 จะ migrate อัตโนมัติ: Member ได้ `metadata: {}` และ Material ได้ `verification: null`
  - การ migrate ไม่เปลี่ยนค่าเดิมและไม่ลบฟิลด์ที่ schema ไม่รู้จัก
- `samples/` สร้างใหม่ทั้งหมด และเก็บไฟล์ v1 ไว้ที่ `samples/legacy-v1-demo-project.cvp.json`

### Fixed
- **C01:** ตรวจ integrity ของชิ้นส่วนก่อน commit ทุกการแก้ geometry
  - Move ทับชิ้นส่วนที่มีอยู่จะถูกปฏิเสธ
  - Copy รายงานชิ้นที่ข้ามไป
- **C02:** Move รักษา id, จุดรองรับ และ metadata ของจุดต่อ และไม่ลบจุดต่อที่มีข้อมูลโดยไม่แจ้ง
- **C03:** Merge Preview และการเลือกวิธีแก้ข้อขัดแย้ง (section, material, type, rotation, offset, release, restraint, metadata) ต้องทำก่อนลบข้อมูล
- **C04:** Save หรือ Open ข้ามโปรเจคไม่ปนกันอีก
  - มี session id
  - file handle ผูกกับ session
  - ล็อกการบันทึกแยกตาม session
- **M01:** ปริมาณเป็นสถานะ `blocked` เมื่อโมเดลมี error และเป็น `provisional` เมื่อไม่มี (ยังไม่ได้ตรวจสอบ)
- **M02:** ตรวจ overflow และ underflow หลังแปลงหน่วยทั้ง TS และ Python
- **M03:** เพิ่ม `NON_FINITE_GEOMETRY` และคุณสมบัติหน้าตัดที่เกินช่วงตัวเลขให้ถือว่า invalid
- **M04:** บันทึกการตรวจสอบวัสดุย้อนหลังได้
  - ใช้ error `UNVERIFIED_MATERIAL` แทน warning `UNVERIFIED_MATERIAL_SOURCE`
  - มีฟอร์มบันทึกการตรวจสอบ
- **M05:** โมเดลที่นำเข้าจากระบบเดิมเก็บ `metadata.legacy` (id, i/j, endpointsReversed, axisMap)
- **M06:** เพิ่มสถานะ `viewDirty` แยกจาก `dirty`
- **M07:** ฟิลด์ที่ schema ไม่รู้จักไม่หายเมื่อแก้ไขทุกคำสั่ง
- **m01:**
  - `nextIds` เป็น linear time
  - generator ใช้ spatial index (4,080 ชิ้นจาก 1,445 ms เหลือ 130 ms)
- **m02:** วาดชิ้นส่วนแบบ instanced (draw calls คงที่) และวัด FPS ที่ 2,000 และ 5,000 ชิ้นได้จริง
- **m03:** Engine ตอบ 413, 400 หรือ 422 เมื่อ body ใหญ่เกิน, JSON ซ้อนลึกเกิน หรือจำนวน object เกินกำหนด

### Added
- `core/model/quantities.ts`
- `render/memberBatches.ts`
- `dev/perfModel.ts` (DEV เท่านั้น, `?perf=N`)
- regression tests 01.2 (web 28, python 12) และ e2e 2 ชุด
- contract cases ใหม่ 13 กรณี พร้อมผลปริมาณข้ามภาษา

## [0.1.1] — 2026-12-10 — Development Package 01.1 (Correctness & Stability)
ตอบ Independent Review (REQUEST CHANGES) ตามรายละเอียดใน `docs/handoff/FIX_RESPONSE_PACKAGE_01.md`

### Fixed
- **Save และ I/O**
  - R01: Save ไม่เขียนทับการแก้ไขที่เกิดระหว่างบันทึก และบันทึกได้ครั้งละ 1 งาน
  - R13: Open/Import ที่ล้มเหลวไม่เปลี่ยนโปรเจค, จำกัดไฟล์ 50 MB และแจ้งเมื่อ Auto Save ล้มเหลว
  - R14: field ที่ schema ไม่รู้จักถูกเก็บไว้และแจ้งผู้ใช้ (TS และ Python)
- **Legacy import**
  - R02: แปลง E, G และ γ จากไฟล์ 3D Frame เดิม (ไม่คำนวณใหม่)
  - R02: map local axis ให้ h ชี้ทิศเดิม และใช้เกณฑ์เสาเดิม
- **Engine (Python)**
  - R03: ตรวจ `DUPLICATE_MEMBER`
  - R07: section ผิดไม่ทำให้เกิด HTTP 500
  - R08: schema และ validator ตรงกับ TS ตรวจด้วย contract files
- **Model core**
  - R04: ตรวจ offset ติดลบหรือยาวเกินชิ้นส่วน ทั้งใน validation และตอนย้ายจุดต่อ
  - R05: local axis ไม่พลิกเมื่อแก้พิกัด
  - R10: Merge ไม่เหลือชิ้นส่วนซ้ำ และเก็บ restraint/metadata
  - R11: ย้ายจุดต่อ ระดับชั้น หรือกริดแล้วอัปเดต story reference และทิศเสา
- **วัสดุ**
  - R06: เปลี่ยนวัสดุเป็นไม่ใช่ Sample ได้เฉพาะเมื่อยืนยันพร้อมเอกสารอ้างอิง
- **Store**
  - R09: Undo/Redo ไม่ย้อน view settings และเวอร์ชันที่บันทึก ตัด selection และ pending node ที่หายไป และคำนวณ dirty ถูกต้อง
- **Input และหน่วย**
  - R12: แปลงตัวเลขแบบเข้มงวด (ช่องว่าง, hex และ `1,0` ไม่ถูกตีความเป็นตัวเลข)
  - R16: ตรวจ unit factor และค่า NaN/Infinity ตอน runtime
- **Render และ performance**
  - R15: ไม่วาดขนาดสมมติให้ชิ้นส่วนที่ข้อมูลผิด แสดงเป็นเส้นประสีแดงแทน
  - R17: Viewport คำนวณการแสดงผลครั้งเดียวต่อการเปลี่ยนแปลง, จำกัด label 400 ป้าย และ Python ตรวจ node ซ้ำด้วย spatial hash

### Added
- หน่วย stress `tf/m²`
- validation codes ใหม่: `MEMBER_STORY_MISMATCH`, `COLUMN_REVERSED`, `UNVERIFIED_MATERIAL_SOURCE` และ `INVALID_STORY_REF` สำหรับชิ้นส่วน
- `samples/schema-contract.json` และ `samples/validation-contract.json`
- Tests: Vitest 44 → 87, Pytest 7 → 65

### Changed
- ADR-005 ถูกแทนด้วย ADR-010
- ADR ใหม่ 009–014 ใน `docs/ARCHITECTURE.md`

## [0.1.0] — 2026-12-10 — Module 02 / Development Package 01 (Core Foundation)

### Added
- โครง repository: `web/` (React 19, TypeScript 7, Vite 8, three 0.187, R3F 9, drei 10, Zustand 5, zod 4), `engine/` (FastAPI, Pydantic 2, NumPy, SciPy), `samples/`, `docs/`
- Engineering core (`web/src/core`): units, coordinate transform, project schema v1, grid, story, node, material, section, column/beam, validation, demo model, legacy import
- UI: title bar, main menu (มี Coming Soon), ribbon, project explorer, 3D viewport, properties panel, status bar, command & notification panel, dialogs
- Save / Open / Save As / Import / Export / Auto Save / unsaved-changes warning
- Undo/Redo (200 ขั้น)
- Tests: Vitest 44, Playwright 6, Pytest 7
- เอกสาร: README, ARCHITECTURE, DATA_SCHEMA, MODELING_GUIDE, TEST_REPORT, DEVELOPMENT_STATUS, AGENTS (ฉบับเสนอ)
