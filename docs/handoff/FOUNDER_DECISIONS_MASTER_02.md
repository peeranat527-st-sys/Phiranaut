# FOUNDER DECISION REGISTER — Master Prompt 02 (2026-12-13)

> **เอกสารหลัก** ของการตัดสินใจ Founder · `FOUNDER_DECISION_REQUIRED.md` (รอบก่อน) เก็บไว้เป็นประวัติคำถาม
> การอนุมัติแนวทาง ≠ อนุมัติให้ implement ทุก feature · schema change ทุกครั้งต้องเสนอ migration plan ก่อน

| ID | การตัดสินใจ (สรุปจาก Master 02 Part 3) | ผลต่องาน | สถานะในโค้ด |
|---|---|---|---|
| D-01 | **HOLD MERGE** PR #11, #12 และ Foundation Audit จนกว่า independent review ผ่านและ Founder อนุมัติ | ไม่ merge, ไม่ปิด PR, ไม่ force push, ไม่เปิด PR ใหม่จนผ่าน re-review | ปฏิบัติแล้ว |
| D-02 | เห็นชอบ Roadmap A–H ในหลักการ · เพิ่ม Preliminary Sizing, Foundation Workflow, Architectural Reference, Architectural Integration, Whole Building Acceptance | MASTER_DEVELOPMENT_ROADMAP ปรับแล้ว | — |
| D-03 | เก็บค่ากฎหมาย: original value / original unit / interpretation / canonical / conversion method · kgf, tf ใช้ 9.80665 · **ห้ามใช้ค่าปัดเศษในวงเล็บสร้าง factor** · การตีความ kg/m² → kgf/m² รอวิศวกรยืนยัน | Register §D-03 + LegalValue ใน LOAD spec | spec |
| D-04 | Project Setup Wizard (project info, location, occupancy, occupancy by area, stories, terrain, importance, standard edition, material defaults, units, foundation workflow, architectural reference) · เริ่มจาก empty project แล้วกรอกภายหลังได้ | MODELLING_WORKFLOW_AND_UX_PLAN §1 · ต้อง schema v9 | spec |
| D-05 | เพิ่ม display units 9 ชนิด | conversion มีแล้ว (ADR-032) · display kinds ต้อง schema v9 + migration | spec + migration plan ใน NEXT_PACKAGE_IMPLEMENTATION_PLAN |
| D-06 | Verification 5 ระดับ · แยก provenance / verification state / user override · migration ห้าม auto VERIFIED | THAI_MATERIAL_AND_SECTION_LIBRARY_PLAN §1 | spec |
| D-07 | Cube ≠ Cylinder · ห้ามแปลงอัตโนมัติ · เก็บ specimen type, strength, test age, standard reference, conversion method (ถ้ามี) | Library plan §2 (เพิ่ม test age) | spec |
| D-08 | แยก Physical / Analytical / Load model + ความสัมพันธ์ member → segments, nodes, supports, releases, connection behaviour, load references · ADR + schema proposal ก่อน | ADR-034 (ร่างใน NEXT_PACKAGE_IMPLEMENTATION_PLAN) | spec |
| D-09 | บันทึก draft ได้ · LL ต่ำกว่าขั้นต่ำที่ VERIFIED และใช้บังคับ → **Error** พร้อมแหล่ง ค่าขั้นต่ำ ค่าที่ป้อน · ห้ามรายงานว่าผ่าน/รับรอง | LOAD spec LL-01 | spec |
| D-10 | Sample ใช้ได้กับ modelling, learning, demo, preliminary study · วิเคราะห์เชิงศึกษาในอนาคตต้องแสดงข้อจำกัด · ห้ามรายงานว่ารับรอง | MODEL_READINESS_LEVELS | spec |
| D-11 | R-PIN คงเดิม: ปล่อย My, Mz · Rx ต่อ ส่ง torsion · ≠ axial truss · ห้ามเปลี่ยนเหมารวม | SUPPORT_AND_CONNECTIVITY_SPEC §0 | พฤติกรรมเดิมไม่แตะ |
| D-12 | ตรวจ `backup/local-01-5-to-01-11` · สำรอง · port plan · ห้ามลบ · ห้ามเอาโค้ดเก่าทับ | สำรองเป็น ref `backup/local-01-5-to-01-11-copy-2026-12-13` + git bundle ใน deliverables · port plan ใน NEXT_PACKAGE_IMPLEMENTATION_PLAN §4 | ทำแล้ว (ไม่แก้ branch เดิม) |
| D-13 | รองรับ ASD และ Strength · กำหนดแยกตามระบบ/วัสดุได้ · ห้ามปน combination และ φ คนละวิธี | LOAD spec §2: combination set ผูกกับ design method; φ ใช้ได้เฉพาะกับ strength set | spec |
| D-14 | ป้ายระดับชั้นเป็นเมตร มีหน่วย m: "-1.50 m", "±0.00 m", "+3.20 m" | `formatStoryLevel()` (`core/model/story.ts`) ใช้ใน Viewport | **IMPLEMENTED + TESTED** (`storyLevelLabel.test.ts`) |

## คำถามใหม่ที่ต้อง Founder / วิศวกรตัดสิน
| ID | เรื่อง | ข้อเสนอ |
|---|---|---|
| D-03b | วิธีนับ "ชั้นที่…ถัดจากหลังคาหรือดาดฟ้า" เมื่อมีชั้นลอย หลังคาหลายระดับ หรืออาคารหลายส่วนสูงไม่เท่ากัน | ไม่ลดอัตโนมัติในกรณีกำกวม (LL-07) จนกว่าวิศวกรกำหนดวิธี |
| D-15 | ข้อ 14(1) ใช้กับ "ส่วนของอาคาร" (เช่น ห้องประชุมในอาคารสำนักงาน) — ห้ามลดเฉพาะส่วนนั้นหรือทั้งเสาที่รับส่วนนั้น | ห้ามลดส่วนแรงที่มาจากพื้นส่วนนั้น · รอวิศวกรยืนยัน |
| D-16 | นิยาม "อาคารสาธารณะ" และ "พื้นที่ตั้งแต่ 1,000 ม.²" ในข้อ 17 · จุดอ้างอิงความสูง | ผู้ใช้ยืนยันเองใน Wizard · ไม่ตัดสินอัตโนมัติ |
| D-17 | นโยบายกันนับซ้ำ self weight ที่จุดต่อ และ density basis (plain / reinforced composite) | SELF_WEIGHT_AND_DEPENDENCY_SPEC §4 |
| D-18 | รูปแบบ reference ที่รับ (DWG: ให้ export DXF/PDF ก่อน หรือซื้อ library เชิงพาณิชย์) และ schema ของ ArchReference | ARCHITECTURAL_REFERENCE_SPEC §1–2 |
| D-19 | Schema v9 รวมครั้งเดียว: display kinds, verification 5 ระดับ, nullable sectionId + sizing status, supports/releases, project settings (wizard), foundation workflow | NEXT_PACKAGE_IMPLEMENTATION_PLAN §2 |
| D-20 | การแสดง "NOT STRUCTURALLY VERIFIED" — ทำแล้วใน title bar ของ demo · ต้องการบนทุกโมเดล (ไม่ใช่เฉพาะ demo) หรือไม่ | แสดงทุกโมเดลจนกว่ามี ENGINEER VERIFIED |
