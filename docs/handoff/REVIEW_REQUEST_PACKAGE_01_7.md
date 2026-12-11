# REVIEW REQUEST — Package 01.7 พื้นและช่องเปิด (schema v6)

Branch `feature/package-01-7-slabs` → `main` · Claude Code · 2026-12-11

## Founder กำหนด
พื้น 3 ชนิด (วางบนดิน, หล่อในที่บนคาน, สำเร็จรูป) · สร้างได้ทั้งคลิกช่องกริดและวาดรูปหลายเหลี่ยม ใช้คลิกช่องเป็นหลัก · ทำช่องเปิด (บันได ช่องท่อ) ใน 01.7

## ขอให้ตรวจ
1. **Schema v6 / migration v5→v6** ตรงกัน TS (`web/src/core/model/schema.ts`, `serialize.ts`) และ Python (`engine/civilverse_engine/schema.py`) · unknown fields ยังอยู่
2. **เรขาคณิต** `web/src/core/model/slabs.ts` ↔ `engine/civilverse_engine/slabs.py`: `polygonProblem`, `pointInPolygon`, `triangulate`, `polygonsOverlap`, `openingInside`, `polygonWithin`, `slabsOverlap`, `edgeCovered` — กรณีแตะขอบ/มุม, รูปเว้า (ตัว L), พิกัดใหญ่, ค่าเกินช่วง
3. **Validation 11 รายการ** (ดู DATA_SCHEMA หัวข้อ Slab) TS/Python ให้รหัสเดียวกัน — `samples/validation-contract.json` มี 15 เคสพื้น รวมเคส "no issue:" ที่ต้องไม่แจ้งเตือน
4. **ปริมาณ**: พื้นที่สุทธิ, คอนกรีตหล่อในที่ (precast = topping), พื้นที่แผ่นพื้น · ถูกระงับเมื่อมี error · ค่าตรวจมือ 46.4544 ม³ / 120 ม²
5. **ชั้น**: พื้นเลื่อนตามระดับชั้น, ลบชั้นต้องยืนยันและลบพื้นด้วย, Duplicate Story คัดลอกพื้น/ช่องเปิดด้วยรหัสใหม่
6. **UI**: Slab dialog (แปลนคลิกช่อง, พิกัด), Opening dialog, Properties, Schedule/CSV, การเลือกพื้นในภาพ 3D (สมาชิกที่อยู่ใต้ผิวพื้นไม่เกิน ~600 มม. ถูกเลือกก่อนพื้น)
7. **ข้อจำกัดที่ประกาศไว้** (ADR-026) ยอมรับได้หรือไม่: ไม่หักปริมาตรส่วนที่ซ้อนคาน/เสา, ไม่ตรวจพื้นชนฐานราก, หน่วยพื้นที่ m² คงที่, Copy to Stories ไม่คัดลอกพื้น

## คำสั่ง
```
cd web;    npx tsc -b; npx vitest run; npm run build; npx playwright test
cd engine; python -m pytest -q
```
ขอผลเป็น Critical / Major / Minor พร้อมไฟล์ บรรทัด และวิธีทำซ้ำ
