# THAI MATERIAL AND SECTION LIBRARY PLAN (แผน · ยังไม่พัฒนา)

> ข้อเสนอสำหรับ Package 01.14 · การเปลี่ยน schema ต้อง ADR + migration + Founder อนุมัติ (D-06)
> ห้ามใส่ค่าที่ไม่มีเอกสาร · ค่าที่ยังไม่ตรวจต้องเป็น SAMPLE หรือ UNVERIFIED

## 1. สถานะการตรวจสอบ (เสนอแทน boolean `sample`)
| สถานะ | เงื่อนไข | ใช้ออกแบบได้ |
|---|---|---|
| SAMPLE | ค่าตัวอย่างของโปรแกรม | ไม่ได้ (Check Model เตือน) |
| UNVERIFIED | ผู้ใช้กรอกหรือนำเข้า ยังไม่ระบุเอกสาร | ไม่ได้ (เตือน) |
| VERIFIED | มี sourceId + clause/table + ผู้ตรวจ + วันที่ + snapshot ค่า (มีแล้วใน v2/v8) | ได้ |
| OUTDATED | sourceId ถูกแทนด้วยฉบับใหม่ใน registry | ได้แต่เตือน · ผลลัพธ์ที่อ้างค่านี้แสดง OUTDATED |
| USER OVERRIDE | ค่าเปลี่ยนจากค่า VERIFIED โดยผู้ใช้ (snapshot ไม่ตรง) | ได้ เมื่อผู้ใช้ยืนยันเหตุผล · รายงานแสดงชัด |

D-06: เก็บสามเรื่องแยกกัน — **provenance** (ที่มา: sourceId/catalog/user/sample) · **verification state** (5 ระดับข้างบน) · **user override** (ค่าเดิม → ค่าใหม่, เหตุผล, ผู้แก้, วันที่) · Sample และ source เดิมคงอยู่ทุกกรณี

การ migrate: `sample: true` → SAMPLE · `verification != null && snapshot ตรง` → VERIFIED · ที่เหลือ → UNVERIFIED (ไม่ auto-upgrade ใด ๆ)

## 2. คอนกรีต
- เก็บ `specimen: { type: 'cylinder' | 'cube' | 'unknown', ageDays, standardRef, conversionMethod: null | sourceId }` และค่าที่ผู้ใช้กรอกตามฐานนั้น (D-07 · ไฟล์เดิม migrate เป็น `unknown` ไม่เดาว่า cylinder) **ห้ามแปลง cube↔cylinder** จนกว่าจะมีเอกสารอ้างอิงที่ Founder อนุมัติ (D-07)
- E: ปัจจุบัน `4700√fc′` (`core/library/materials.ts:15`) เป็นค่า sample → ต้องผูกกับ sourceId ของมาตรฐานออกแบบที่โครงการเลือก หรือให้ผู้ใช้กรอก
- density (มวล kg/m³) แยกจาก unit weight (แรง/ปริมาตร) · unit weight = ρ·g ด้วย `unitWeightFromDensity(ρ, g)` หรือค่าที่ประกาศกระทรวง (SRC-TH-LAW-005 ยัง UNVERIFIED)

## 3. เหล็กเสริม
| ชั้น | เอกสาร | สถานะ |
|---|---|---|
| SR24 | มอก. 20-2559 ข้อ 3.1 · fy ≥ 235 MPa (ข้อ 6.2.1.2) · ขนาด RB6–RB34 ตารางที่ 1 | VERIFIED-OFFICIAL (ต้องวิศวกรตรวจทาน) |
| SD30 / SD40 / SD50 | มอก. 24-2559 | UNVERIFIED (เปิดไฟล์ไม่ได้) |
ตารางขนาดเก็บ: ชื่อ, เส้นผ่านศูนย์กลาง, พื้นที่, มวลต่อเมตร (`massPerLength`) — ไม่เก็บน้ำหนัก

## 4. เหล็กรูปพรรณ
- ชั้นคุณภาพ มอก. 1227: SM400, SM490, SM520, SM570, SS400, SS490, SS540 (VERIFIED ชื่อ) · ค่า fy/fu ตามตารางที่ 12 ยังต้องถอดค่าด้วยวิศวกร
- คุณสมบัติหน้าตัดที่ต้องมี: A, Ix, Iy, Sx, Sy, Zx, Zy, rx, ry, J, Cw, ตำแหน่ง shear centre, รัศมีมุม r, ความหนา tw/tf, มวลต่อเมตร
- ค่าจากตาราง มอก. เก็บเป็นค่าตาราง (tabulated) แยกจากค่าคำนวณ (`computeSectionProps`) และแสดงผลต่างถ้าเกินเกณฑ์
- ค่าจาก catalog ผู้ผลิต = category `manufacturer` ไม่ใช่กฎหมาย/มาตรฐาน
- ห้ามสมมติว่าทุกขนาดมีทุกชั้นคุณภาพ

## 5. วัสดุอื่น (ภายหลัง)
masonry (ผนังก่อ), timber, soil (สำหรับ subgrade/ฐานราก) — ต้องมีเอกสารก่อน

## 6. Library file
`library/thai-materials.json` + `library/thai-sections.json` แต่ละรายการมี `sourceId` ชี้ STANDARDS_REGISTER · มี version แยก · โครงการ copy ค่าเข้าไฟล์ (snapshot) จึงไม่เปลี่ยนเองเมื่อ library อัปเดต

## 7. Acceptance
- เทสต์: ทุกรายการใน library มี sourceId ที่มีอยู่จริงใน registry
- เทสต์: พื้นที่ × 0.00785 = มวลระบุ ของ RB ทุกขนาด (ตรวจเทียบตาราง มอก. 20 ข้อ 4.1 หมายเหตุ 2)
- เทสต์ข้ามภาษา TS/Python ของ library เหมือน unit contract
