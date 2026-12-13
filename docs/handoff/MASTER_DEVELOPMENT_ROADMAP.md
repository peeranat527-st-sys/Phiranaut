# MASTER DEVELOPMENT ROADMAP (Phase A–H) — Founder เห็นชอบในหลักการ (D-02, 2026-12-13)

> **ปรับตาม Master 02:** ลำดับ package ละเอียดอยู่ใน NEXT_PACKAGE_IMPLEMENTATION_PLAN §1 (01.10 แบ่งเป็น 01.10a schema v9 และ 01.10b supports/connectivity) · เพิ่มงานตาม D-02:
> | งานเพิ่ม | Package | เอกสาร |
> |---|---|---|
> | Preliminary Sizing (UNASSIGNED, group, match/replace) | 01.10a (schema) + 01.15 (UI) | PRELIMINARY_SIZING_WORKFLOW |
> | Foundation Workflow Mode A/B/C | 01.10a (setting) · 01.13 (transition) · Mode B หลัง solver · Mode C อนาคต | FOUNDATION_MODELLING_WORKFLOW |
> | Derived self weight + result validity | key ทำแล้ว · load ใน Package 02 | SELF_WEIGHT_AND_DEPENDENCY_SPEC |
> | Architectural Reference (PNG/PDF → DXF → IFC) | 01.15 (PNG/PDF) · DXF/IFC หลัง Phase 1 | ARCHITECTURAL_REFERENCE_SPEC |
> | Architectural Integration (BIM, Home Designer, hiring, mapping) | **หลัง Phase 1** — proposal เท่านั้น (Group C) | ARCHITECTURAL_BIM_PROPOSAL, HOME_DESIGNER_PROPOSAL, PROJECT_HANDOFF_AND_HIRING_PROPOSAL, ARCHITECTURE_STRUCTURE_MAPPING |
> | Whole Building Acceptance A–D | ปิด Phase 1 | WHOLE_BUILDING_ACCEPTANCE_PLAN, PHASE_01_CLOSEOUT_CRITERIA |


เลข package ตรวจแล้วไม่ชน: บน GitHub ไม่มี branch 01.10 ขึ้นไป (`git fetch` 2026-12-13) · branch ในเครื่อง `backup/local-01-5-to-01-11` ใช้เลข 01.10–01.11 กับงานเก่าที่ยังไม่ port — เลขในแผนนี้ **แทนที่** เลขใน backup (งานในนั้นเป็นวัตถุดิบของ 01.11/01.12)
ต่อยอดจาก ENGINEERING_READINESS_AUDIT §12 (ไม่ทำซ้ำ) โดยเพิ่ม Phase และ Foundation Audit รอบนี้

| Phase | Package | เนื้อหา | Dependency | Schema change |
|---|---|---|---|---|
| **A Foundation** | 01.9 Closeout | ปิด PR #11/#12 หลัง re-review | — | ไม่ |
| | Foundation Audit (branch นี้) | F-01, F-02, unit contract, register, แผน | PR #12 | ไม่ |
| **B Data & standards** | 01.14 (ทำคู่ขนานได้) | Standards registry + ข้อมูล Thai material/section library (field ของ verification 5 ระดับ และ display kinds ย้ายไป schema v9 ใน 01.10a) | เอกสารจาก Founder (F-DOC-01..06) · 01.10a | registry file แยก · ไม่เพิ่ม schema เอง |
| **C Analytical connectivity** | 01.10 | Support, release, connectivity graph, snap tools, support mapping จากฐานราก/เข็ม | ADR 3-layer analytical model | **ใช่** |
| **D Building items** | 01.11 | Surface geometry เอียง, แผ่นมุงหลังคา, ผนัง (wall item) | 01.10 | **ใช่** |
| | 01.12 | บันได ชานพัก คานรับบันได | 01.11 | **ใช่** |
| | 01.13 | ข้อมูลดิน / subgrade (ใช้หน่วย subgradeModulus ใหม่) | 01.10 | **ใช่** |
| **E Model integrity** | 01.15 | Check Model รวม, readiness gate, load path checks (LP), WebGL recovery, Project Wizard | 01.10–01.14 | **ใช่** (settings โครงการ) |
| **F Loads** | Package 02 | Load cases, combinations จาก registry, area/line/point loads, wall & self weight, LL reduction | 01.14, 01.15 | **ใช่** |
| **G Analysis** | Package 03 (เลขเสนอ) | Linear static solver + dependency tracking/result validity + acceptance A–C | 02 | ใช่ (results) |
| **H Design** | Package 04+ (เลขเสนอ) | RC / steel design ตามมาตรฐานที่ Founder เลือกและมีเอกสาร | 03 + เอกสาร วสท./ประกาศ | ใช่ |

## ลำดับที่แนะนำ
A → (B คู่ขนาน) → C → D(01.11 → 01.12, 01.13) → E → F → G → H
เหตุผล: support/connectivity (C) เป็นฐานของ load path และของการวิเคราะห์ · standards (B) ไม่พึ่งโค้ดอื่น ทำได้ทันทีที่ได้เอกสาร

## Package ถัดไปที่เสนอ: 01.10 — Implementation plan
1. ADR-034 analytical model 3 ชั้น (physical → analytical → solver input) — Founder อนุมัติ
2. แปลงตัวอย่างตรวจมือ 5 กรณีใน SUPPORT_AND_CONNECTIVITY_SPEC §5 เป็นเทสต์ (TS + Python) — ต้องล้มก่อน
3. schema v9: `supports[]`, `releases[]` ย้ายจาก `future` + migration v8→v9 + regenerate samples
4. core: connectivity graph + กฎ CN-01..05 + parity Python
5. UI: Support dialog (preset + springs), Release dialog, แสดงสัญลักษณ์ใน 3D/2D, snap endpoint/midpoint
6. Support จากฐานราก: เสนอ + preview + confirm
7. e2e: สร้างโมเดล A บางส่วนแล้ว Check Model = 0 Error
8. docs ครบตาม AGENTS.md ข้อ 3
