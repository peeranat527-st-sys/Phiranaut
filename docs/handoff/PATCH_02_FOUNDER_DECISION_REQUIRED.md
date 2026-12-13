# PATCH 02 — FOUNDER DECISION REQUIRED (D-26 · ตัวตนของ Demonstration Model แบบถาวร)

> ที่มา: review M02-FINAL-m02 · ADR-036 (`docs/ARCHITECTURE.md`) · **ยังไม่เปลี่ยน schema** · ไม่มีการ implement v9 ในรอบนี้

## 1. สิ่งที่ทำได้แล้วใน schema v8
- ป้าย DEMONSTRATION MODEL มาจาก **session origin** (เส้นทางที่โหลดโครงการ) ไม่ใช่ข้อความ description / ชื่อโครงการ / ชื่อไฟล์
- NOT FOR CONSTRUCTION · NOT STRUCTURALLY VERIFIED แสดง **ทุกโครงการ** เสมอ ไม่ขึ้นกับ origin
- งานจริงของผู้ใช้ไม่มีทางถูกติดป้าย demo เพราะพิมพ์ข้อความ

## 2. สิ่งที่ v8 ทำไม่ได้
ไฟล์ project ไม่มี field บอกตัวตน → **demo ที่ Save แล้ว Open ใหม่ จะไม่มีป้าย DEMONSTRATION MODEL** (แสดงเหมือนไฟล์ทั่วไป · ป้ายความปลอดภัย 2 ข้อยังอยู่) · การเก็บตัวตนในไฟล์ต้องเพิ่ม field = แก้ schema (AGENTS.md ข้อ 8 · ต้องได้รับอนุมัติ)

## 3. ทางเลือก (Founder เลือก 1 ข้อ)
| ทาง | สาระ | ผลต่อไฟล์เก่า | ข้อดี / ข้อเสีย |
|---|---|---|---|
| **A (แนะนำ)** | schema v9: `meta.provenance = { origin: 'BUILT_IN_DEMO' \| 'USER_CREATED' \| 'IMPORTED' \| 'LEGACY' \| 'UNKNOWN', demoTemplateId?, derivedFromProjectId?, importedFrom? }` เขียนโดยโปรแกรมเท่านั้น · แยกจาก lifecycle / engineering verification / result validity (ไม่ใช้ร่วมกัน) · Save As ของ demo คง `BUILT_IN_DEMO` จนผู้ใช้สั่ง "แปลงเป็นโครงการของฉัน" | migration v8 → v9: **ทุกไฟล์ = `UNKNOWN`** (ไม่เดาจาก description/ชื่อ) → ไม่มีป้าย demo · ยกเว้น fixture ที่ `samples/manifest.json` ระบุว่าเป็น demo | ไม่ติดป้ายผิดกับงานจริง · demo ที่บันทึกใหม่หลัง v9 คงป้าย · ไฟล์ demo เก่าที่บันทึกไว้ก่อน v9 จะไม่มีป้าย (ปลอดภัย) |
| B | คงแบบ v8 (session เท่านั้น) | ไม่มี | ไม่ต้องแก้ schema · demo ที่บันทึกแล้วเปิดใหม่ไม่มีป้าย demo ตลอดไป |
| C | เก็บ hash เนื้อหา demo แล้วเทียบตอนเปิด | ไม่ต้องแก้ไฟล์ | **ไม่แนะนำ** — แก้นิดเดียวก็หลุด และยังเป็นการเดา |

## 4. ผลกระทบของทาง A (ถ้าเลือก)
- **TypeScript:** `schema.ts` (ProjectMeta), `migrate.ts` v8→v9, `serialize.ts`, store ตั้งค่าเมื่อสร้าง/import, `projectNotices()` อ่านจาก provenance, fixture ทุกไฟล์ regenerate
- **Python:** `schema.py` (ProjectMeta), migration v8→v9, contract test ข้ามภาษา
- **ไฟล์เก่า:** เปิดได้ทุกไฟล์ · origin = `UNKNOWN` เมื่อระบุไม่ได้ · ไม่เปลี่ยนค่าวิศวกรรมใด · ไม่แสดงป้าย demo ให้ `UNKNOWN`
- **ผู้ใช้แก้ไฟล์ด้วย text editor:** เปลี่ยนได้แค่ป้าย demo · NOT FOR CONSTRUCTION · NOT STRUCTURALLY VERIFIED ไม่ขึ้นกับ field นี้
- **ช่วงเวลา:** รวมใน 01.10a (schema v9) ตาม D-19/D-24 — ไม่ต้องทำ schema bump แยก

## 5. คำถามถึง Founder
1. เลือก A / B / C
2. (ถ้า A) Save As ของ demo ควรคงป้าย demo หรือเปลี่ยนเป็นโครงการผู้ใช้ทันที
3. (ถ้า A) ต้องการคำสั่ง "Convert demo to my project" หรือไม่

สถานะ finding ส่วนนี้: **DEFERRED PENDING FOUNDER APPROVAL**
