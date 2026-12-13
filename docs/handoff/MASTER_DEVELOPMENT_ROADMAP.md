# MASTER DEVELOPMENT ROADMAP (Phase A–H) — ข้อเสนอ รอ Founder อนุมัติ

เลข package ตรวจแล้วไม่ชน: บน GitHub ไม่มี branch 01.10 ขึ้นไป (`git fetch` 2026-12-13) · branch ในเครื่อง `backup/local-01-5-to-01-11` ใช้เลข 01.10–01.11 กับงานเก่าที่ยังไม่ port — เลขในแผนนี้ **แทนที่** เลขใน backup (งานในนั้นเป็นวัตถุดิบของ 01.11/01.12)
ต่อยอดจาก ENGINEERING_READINESS_AUDIT §12 (ไม่ทำซ้ำ) โดยเพิ่ม Phase และ Foundation Audit รอบนี้

| Phase | Package | เนื้อหา | Dependency | Schema change |
|---|---|---|---|---|
| **A Foundation** | 01.9 Closeout | ปิด PR #11/#12 หลัง re-review | — | ไม่ |
| | Foundation Audit (branch นี้) | F-01, F-02, unit contract, register, แผน | PR #12 | ไม่ |
| **B Data & standards** | 01.14 (ทำคู่ขนานได้) | Standards registry + Thai material/section library + verification states 5 ระดับ + display kinds ใหม่ | เอกสารจาก Founder (F-DOC-01..05) | **ใช่** (v9) |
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
1. ADR-033 analytical model 3 ชั้น (physical → analytical → solver input) — Founder อนุมัติ
2. แปลงตัวอย่างตรวจมือ 5 กรณีใน SUPPORT_AND_CONNECTIVITY_SPEC §5 เป็นเทสต์ (TS + Python) — ต้องล้มก่อน
3. schema v9: `supports[]`, `releases[]` ย้ายจาก `future` + migration v8→v9 + regenerate samples
4. core: connectivity graph + กฎ CN-01..05 + parity Python
5. UI: Support dialog (preset + springs), Release dialog, แสดงสัญลักษณ์ใน 3D/2D, snap endpoint/midpoint
6. Support จากฐานราก: เสนอ + preview + confirm
7. e2e: สร้างโมเดล A บางส่วนแล้ว Check Model = 0 Error
8. docs ครบตาม AGENTS.md ข้อ 3
