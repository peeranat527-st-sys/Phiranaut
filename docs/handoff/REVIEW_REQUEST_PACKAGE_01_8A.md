# REVIEW REQUEST — Package 01.8a หน้าตัดเหล็ก (schema v7)

Branch `feature/package-01-8a-steel-sections` → `main` · Claude Code · 2026-12-11

## Founder กำหนด
หน้าตัดเหล็กรีดเย็น + รีดร้อน + ตารางขนาดมาตรฐาน (ก่อนโครงหลังคา 01.8b)

## ขอให้ตรวจ
1. **สูตร** `web/src/core/library/sections.ts` (`plates`, `steelProps`) ↔ `engine/civilverse_engine/validate.py` (`_plates`, `_steel_props`): A, centroid, Iy, Iz, Sy, Sz, J ของ H, I, channel, angle, lippedChannel, RHS, SHS, CHS · เงื่อนไขสัดส่วนที่เป็นไปไม่ได้ · ค่าเกินช่วง
2. **ข้อสมมติที่ประกาศ** (ADR-027): ไม่รวม fillet/รัศมีมุม/ปีกเรียว, J thin-walled, angle แกนเรขาคณิต — ยอมรับได้สำหรับขั้นสร้างโมเดลหรือไม่
3. **Cardinal point** `physical.ts` `cardinalShift(…, centroid)`: shift = centroid − จุด · cardinal 11 Pending เฉพาะหน้าตัดไม่สมมาตร · กรอบที่วาด (`memberSpec.ts`) เลื่อนจาก centroid ถูกทิศ
4. **ปริมาณ**: คอนกรีต = ปริมาตร, เหล็ก = น้ำหนัก (`quantities.ts`, `modeling.ts`, Python `summary`) · contract มี `steelWeight_kg`
5. **Schema v7 / migration v6→v7** (ไม่เปลี่ยนข้อมูล) TS/Python ตรงกัน
6. **ตารางขนาด** `steelTable.ts` (sample) และการเลือกใน Section Library · คำเตือน `SECTION_MATERIAL_MISMATCH`

## คำสั่ง
```
cd web;    npx tsc -b; npx vitest run; npm run build; npx playwright test
cd engine; python -m pytest -q
```
ขอผลเป็น Critical / Major / Minor พร้อมไฟล์ บรรทัด และวิธีทำซ้ำ
