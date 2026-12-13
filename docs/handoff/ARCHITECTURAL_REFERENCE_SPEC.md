# ARCHITECTURAL REFERENCE SPEC (Master 02 Part 7 · Group B · PROPOSED)

> Reference = ภาพ/แบบสถาปัตย์ที่ใช้ "วาดตาม" · **ไม่ใช่ structural object** และไม่เข้า analysis จนกว่าวิศวกรยืนยันสร้างวัตถุโครงสร้างเอง

## 1. รูปแบบไฟล์และ library (D-18 **APPROVED ROADMAP** 2026-12-13: PNG/JPG → PDF → DXF → IFC → DWG · ระยะแรกให้ export DWG เป็น DXF/PDF · ยังไม่อนุมัติซื้อ commercial library · ArchReference schema เป็นข้อเสนอแยกจาก v9)
| ลำดับ | รูปแบบ | วิธี | License (ต้องตรวจซ้ำตอนนำเข้า) | ความเสี่ยง |
|---|---|---|---|---|
| 1 | PNG / JPG | browser decode → texture | — | ภาพสแกนบิดเบี้ยว · ไม่มี vector snap |
| 2 | PDF | pdf.js (Mozilla) render หน้า → raster + ดึง vector path ได้บางส่วน | Apache-2.0 | PDF ปรับขนาดตอนพิมพ์ (scale ไม่ตรง) · ไฟล์ใหญ่ → render ใน worker |
| 3 | DXF | parser JS (เช่น dxf-parser) → เส้น/arc/polyline เป็น vector, snap ได้ | MIT (ตรวจซ้ำ) | หน่วยใน `$INSUNITS` อาจไม่ตั้ง · block/xref ซ้อน |
| 4 | DWG | ไม่มี parser browser แบบ open-source ที่ license เข้ากับโปรแกรมปิดได้ชัดเจน (LibreDWG = GPL-3.0; ODA = เชิงพาณิชย์ต้องเป็นสมาชิก) | D-18: ยังไม่ซื้อ · ไม่ใช้ GPL ใน browser | **ข้อเสนอ:** ให้ผู้ใช้ส่งออก DXF/PDF จาก CAD ก่อน · ไม่ฝัง GPL ในฝั่ง browser |
| 5 | IFC | web-ifc (That Open Company) WASM | MPL-2.0 (ตรวจซ้ำ) | ไฟล์ใหญ่ · ความหมายของ object ต่างกันตามโปรแกรมต้นทาง |
Security: parse ใน Web Worker, จำกัดขนาดไฟล์/จำนวน entity, ไม่ execute script ใน PDF, ไม่โหลด external reference/xref จาก URL ในไฟล์ · ไฟล์อยู่ในเครื่องผู้ใช้ (ไม่อัปโหลดโดยไม่ได้รับอนุญาต)

## 2. Data model (ข้อเสนอ schema · D-18)
```ts
ArchReference { id, name, fileHash /* sha256 */, fileName, format, revision, storyId | null,
  transform: { scale /* mm per drawing unit */, rotation, origin: [x, y], mirrored: false },
  calibration: { known: { a, b, lengthMm }, check: { a, b, lengthMm, errorPct } | null },
  opacity, locked, visible, layers: { name, visible }[] }
```
เก็บไฟล์ต้นฉบับแยก (ไม่ฝังในโครงการ JSON) · โครงการเก็บ hash เพื่อตรวจว่าไฟล์ที่เปิดคือไฟล์เดิม

## 3. ขั้นตอน
Import → assign story → set scale (พิมพ์ หรือ **calibrate** ด้วยระยะที่รู้) → **validate ด้วยระยะที่สอง** (แสดง error % ถ้า > 0.5% เตือน) → move/rotate/align to grid/set origin → opacity/lock/hide → snap to vector (DXF/IFC) → reload revision → compare revision (เส้นที่เพิ่ม/ลบ/ย้าย)

## 4. ระดับที่ต้องแยก (ห้ามถือว่าเท่ากัน)
FFL (Finished Floor Level) · SSL (Structural Slab Level) · Top of Beam · Bottom of Beam · Ground Level · Foundation Level · Analytical Axis
- Story ของโปรแกรมวันนี้ = ระดับเดียว (`elevation`) → เสนอ `story.levels { ffl, ssl }` และ offset พื้นห้องน้ำ (ใช้ `levelOffsets` ที่มีสำหรับคาน, และ slab offset ใน 01.11)
- Import แบบสถาปัตย์ที่บอก FFL → ระบบ **ไม่** ตั้ง SSL = FFL เอง ต้องให้ผู้ใช้กรอกความหนา finishing หรือ SSL

## 5. ความเสี่ยงที่ต้องตรวจ
unit mismatch (DXF ไม่มีหน่วย → ถามผู้ใช้), PDF/scan distortion (calibrate สองแกน แสดงความต่าง X/Y), origin ผิด, แบบหมุน, geometry ซ้ำ (import ซ้ำสองครั้ง → hash เดิม เตือน), จับคู่ชั้นผิด, ระบบพิกัดผสม

## 6. Acceptance
1. PNG แบบแปลน calibrate 8.000 ม. ตรวจระยะที่สอง 6.000 ม. วัดได้ 6.03 → error 0.5% แสดงเตือน
2. DXF ไม่มี `$INSUNITS` → ถามหน่วยก่อนวาง
3. Snap ไปปลายเส้น DXF → node ที่ตำแหน่งตรงตาม transform (ทดสอบตัวเลข)
4. Reload revision B → แสดง 3 เส้นที่ย้าย · ไม่แก้ structural object ใดอัตโนมัติ
5. ซ่อน reference → ไม่มีผลต่อ `engineeringInputKey` (reference เป็น display-only ต่อการวิเคราะห์)
