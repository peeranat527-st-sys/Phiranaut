# PACKAGE 01.10 APPROVAL REQUEST (ขอ Founder อนุมัติ · ยังไม่เริ่ม implement)

> เงื่อนไข D-19: ต้องปิด M02-C01, M02-C02, m02-02 ก่อนอนุมัติ implement schema v9 · สถานะ: M02-C01 **FIXED + TESTED** · M02-C02 **SPEC FIXED** · m02-02 **SPEC FIXED** — ทั้งหมดรอ final independent re-review
> แผนละเอียด: NEXT_PACKAGE_IMPLEMENTATION_PLAN §1–§2 · acceptance: MASTER_02_FINAL_ACCEPTANCE_MATRIX §B, §C, §E

## 1. ขออนุมัติอะไร
| ข้อ | ขอ | หมายเหตุ |
|---|---|---|
| 1 | เริ่ม **01.10a** หลัง final re-review ผ่าน: schema v9 + migration v8→v9 ตาม §2 (ชุดย่อยตามข้อ 3) | bump `schemaVersion` 9 ทั้ง TS และ Python พร้อม migration (AGENTS.md ข้อ 8) |
| 2 | ลำดับ/เลข package ใหม่: 01.10a → 01.10b → 01.10c → 01.11 → 01.12 → 01.13 → 01.14 → 01.15 (D-23) | mapping กับ roadmap เดิมใน §1 ของแผน |
| 3 | แบ่ง 01.10a เป็น 4 commit-set ที่ทดสอบแยกได้: (a) display kinds + engineering settings (b) material + section verification state (c) concrete specimen + nullable section/sizing status/section lock (d) supports + releases จาก `future` | แต่ละชุด: TS+Python schema, migrate, fixture, cross-language test |
| 4 | ระยะสงสัย POSSIBLE_MISSING_CONNECTION (D-21) | จำเป็นก่อน 01.10b |
| 5 | ยืนยันรายละเอียด timestamp contract (D-22) | implement แล้วใน v8 |

## 2. Definition of done ของ 01.10a
1. ทุกแถวใน Matrix §E เป็นเทสต์อัตโนมัติ (TS + Python) และผ่าน
2. `samples/manifest.json` แยกประเภท fixture · project migration อ่านจาก manifest เท่านั้น
3. migration report แสดงทุกการตัดสิน (units fallback, stale verification, missing refs, duplicate ids)
4. ไม่มีค่าวิศวกรรมเปลี่ยน (ตรวจเทียบทุก field ตัวเลขก่อน/หลัง ของ fixture ทุกไฟล์)
5. ไม่มี VERIFIED ใหม่จาก migration (เทสต์นับจำนวน verified ก่อน = หลัง หรือน้อยลง)
6. `engineeringInputKey`: เปลี่ยน `settings.engineering.*` → OUTDATED · เปลี่ยน units → valid
7. Full regression + clean checkout (port แยก, ไม่ reuse server) ตรงกับ GitHub
8. ไม่มี UI ใหม่นอกจากที่จำเป็นต่อการแสดงสถานะ (UI support/connectivity อยู่ 01.10b)

## 3. ความเสี่ยงและวิธีลด
| ความเสี่ยง | วิธีลด |
|---|---|
| ไฟล์ผู้ใช้เก่าเปิดไม่ได้หลัง v9 | migration ไม่ throw จากปัญหารายการเดียว · negative fixtures |
| ยกระดับ verification โดยไม่ตั้งใจ | กฎ §2.2 + เทสต์ข้อ 5 |
| สลับความหมาย fixed/released | เทสต์ mapping ราย DOF + R-PIN (D-11) |
| TS/Python ไม่ตรงกัน | fixture ข้ามภาษาทุกชุด (เหมือน unit/verification contract) |

## 4. ไม่อยู่ในคำขอนี้
solver, design engine, load engine (Package 02), Home Designer, hiring, ArchReference schema (ข้อเสนอแยก D-18)
