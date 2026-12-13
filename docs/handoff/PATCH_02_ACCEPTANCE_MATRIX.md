# PATCH 02 ACCEPTANCE MATRIX (M02-FINAL-m01, M02-FINAL-m02)

สถานะ: TESTED = มีเทสต์อัตโนมัติผ่าน · DEFERRED = รอ Founder · ทุกแถวรอ independent re-review

## A. M02-FINAL-m01 — expected results อิสระ
| # | Acceptance (Codex §3) | หลักฐาน | สถานะ |
|---|---|---|---|
| A1 | ตาราง expected 9 กรณีเขียนมือ (8 timestamp + snapshot mismatch) | `PROJECT_CASES` (TS) · `HAND_PROJECTS` (Python) | TESTED |
| A2 | แยก expected กับ actual · ห้ามใช้ฟังก์ชันที่ทดสอบสร้าง expected | `outcome()` ใช้เฉพาะ actual · fixture เก็บ expected | TESTED |
| A3 | TS และ Python ใช้ข้อมูลอ้างอิงเดียวกัน | Python: fixture == HAND_PROJECTS และ actual == HAND | TESTED |
| A4 | ครอบคลุม materialVerified, sectionVerified, sectionProvenance, materialSample, sectionSample, codes, snapshot mismatch | `Outcome` interface + 9 กรณี | TESTED |
| A5 | actual ผิด + `UPDATE_SAMPLES=1` → fail และไม่เขียน fixture | MUT-08: 2 failed · SHA-256 ก่อน = หลัง | TESTED |
| A6 | Normal run ไม่เปลี่ยน fixture | `git diff samples/` ว่างหลัง full regression | TESTED |
| A7 | ไม่เปลี่ยน schema · ไม่แก้ expected ให้ตรง bug | fixture เนื้อหาเดิม · schema v8 | TESTED |

## B. M02-FINAL-m02 — ตัวตน demo
| # | กรณี (Codex §4) | Expected | เทสต์ | สถานะ |
|---|---|---|---|---|
| B1 | Built-in demo (เริ่มโปรแกรม, คำสั่ง) | DEMO + NFC + NSV | `projectNotices.test.ts` | TESTED |
| B2 | User created (+ ข้อความ DEMO_NOTICE) | NFC + NSV, ไม่มี DEMO | unit + e2e | TESTED |
| B3 | Imported (CIVILVERSE copy) | NFC + NSV | unit | TESTED |
| B4 | Legacy (ไฟล์ v1) | NFC + NSV | unit (เปิด `legacy-v1-demo-project.cvp.json`) | TESTED |
| B5 | Save / Save As ใน session | origin เดิม | unit (`markSaved`) | TESTED |
| B6 | Save → Reopen | opened: NFC + NSV ไม่มี DEMO | unit | TESTED (ข้อจำกัด v8) |
| B7 | Copy Project | ไม่มีคำสั่งแยก: Save As / Import ครอบคลุม | B3, B5 | TESTED ตามความสามารถปัจจุบัน |
| B8 | แก้ description | ไม่เปลี่ยน origin | unit | TESTED |
| B9 | เปลี่ยนชื่อโครงการ / ชื่อไฟล์ / ลบ description | ป้าย 2 ข้อไม่หาย · demo flag ไม่เปลี่ยน | unit | TESTED |
| B10 | load ไม่ระบุ origin | opened (ไม่ใช่ demo) | unit | TESTED |
| B11 | autosave (มี/ไม่มี/ค่าผิด origin) | คง origin / opened / opened | unit | TESTED |
| B12 | ไฟล์ไม่มี field ใหม่ | ไม่มี `"origin"` ใน JSON | unit | TESTED |
| B13 | Demo ที่บันทึกแล้วเปิดใหม่คงป้าย DEMO | ต้องมี field ในไฟล์ | — | **DEFERRED (D-26, schema v9)** |
| B14 | ห้ามใช้สถานะ demo แทนสถานะการรับรอง | status 2 ข้อแสดงทุก origin | unit "every origin…" | TESTED |

## B2. PATCH02-OBS-01 (พบเอง)
| # | กรณี | Expected | เทสต์ | สถานะ |
|---|---|---|---|---|
| B2-1 | เปิดแอปที่ 375 px ตั้งแต่แรก | ชื่อ/ป้ายอยู่ในจอ ไม่มีการเลื่อนแนวนอน | e2e "opened directly on a 375px window" | TESTED |

## C. Mutation (Codex §7)
| ID | ผล |
|---|---|
| MUT-01..07 | DETECTED (assertion ที่เกี่ยวข้อง) |
| MUT-08 | DETECTED · fixture SHA-256 ไม่เปลี่ยน |
| MUT-09 | DETECTED สำหรับ v8 fix · ส่วน persisted identity = BLOCKED BY FOUNDER DECISION (D-26) |
| MUT-10 (เพิ่ม) | `#root` กลับเป็น `overflow: hidden` → e2e เปิดที่ 375 px fail |
