# MODEL READINESS LEVELS (Master 02 Part 13 · แก้ตาม re-review M02-C02 §4.6 · PROPOSED)

> ระดับคำนวณตอนอ่าน (derived) ไม่เก็บในไฟล์ · แสดงพร้อมรายการที่ทำให้ยังไม่ถึงระดับถัดไป · Acceptance: MASTER_02_FINAL_ACCEPTANCE_MATRIX §C

## 1. ระดับและเงื่อนไข
| ระดับ | ต้องผ่านทั้งหมด | Phase 1 |
|---|---|---|
| DRAFT | ไฟล์ผ่าน schema (เปิด/บันทึกได้) | ✔ วันนี้ |
| GEOMETRY COMPLETE | DRAFT + ไม่มี Error ด้านเรขาคณิตและการอ้างอิง (โหนดซ้ำ ชิ้นสั้น พื้นผิดรูป อ้างอิงหาย) | ✔ วันนี้ — ใกล้เคียง `projectQuantities().status === 'provisional'` ซึ่งเข้มกว่า (ต้องไม่มี validation Error ใดเลย รวมวัสดุ/หน้าตัด) |
| ENGINEERING DATA COMPLETE | + ทุก member มีหน้าตัดและวัสดุ (ไม่ UNASSIGNED) · หน้าตัด properties ไม่ PENDING · ไม่มี INVALID_MATERIAL / UNVERIFIED_MATERIAL Error · SAMPLE แสดงสถานะ (ไม่ขัดขวาง ตาม D-10) | หลัง 01.10a |
| SUPERSTRUCTURE INPUT READY | + workflow = A หรือ B · ทุก component ถึง **ACTIVE_BOUNDARY** (FREE ไม่นับ) · ไม่มี MISSING_CONNECTION Error · ทุก POSSIBLE_MISSING_CONNECTION ได้รับการตัดสิน (merge หรือ intent) · ไม่มี double restraint | หลัง 01.10b |
| FOUNDATION INPUT READY | + workflow = B · ทุก support ที่ออกแบบฐานรากมีฐานราก/เข็มผูกกับ node · ข้อมูลออกแบบฐานรากที่ workflow ต้องใช้ไม่ MISSING/PENDING | หลัง 01.13 |
| INTEGRATED MODEL INPUT READY | + workflow = C · ทุก footing/pile มี active soil/pile boundary ที่ทิศถูกต้อง · ข้อมูลดิน/ความแข็งไม่ MISSING · ไม่มี Fixed ซ้ำกับ spring | อนาคต |
| ANALYSIS COMPLETED | ผล solver ที่ `inputKey` ตรงกับโมเดลปัจจุบัน | **ห้ามแสดง** จนกว่ามี solver |
| DESIGN COMPLETED | ผลออกแบบที่ไม่ OUTDATED | **ห้ามแสดง** จนกว่ามี design engine |
| ENGINEER VERIFIED | การรับรองโดยวิศวกรผู้มีสิทธิ์ สำหรับ revision ปัจจุบัน | อนาคต |

## 2. Gate rule (M02-C02 §4.6)
- ข้อมูลแต่ละรายการมีสถานะ: OK / **MISSING / INVALID / UNSUPPORTED / PENDING**
- แต่ละรายการระบุ "จำเป็นสำหรับ workflow ใด" (เช่น soil data จำเป็นเฉพาะ C, ฐานรากจำเป็นเฉพาะ B/C)
- รายการที่ **จำเป็นสำหรับ workflow ที่เลือก** และไม่ OK → **ห้ามเลื่อนเป็น READY** ของระดับนั้น · รายการที่ไม่จำเป็นสำหรับ workflow นั้นแสดงเป็นข้อมูลประกอบ ไม่ขัดขวาง
- connectivity ที่ผ่าน ≠ stability ≠ capacity · **ห้ามใช้จำนวน node หรือจำนวน support เป็นเหตุผลให้ READY** · ทุกระดับ READY แสดง REQUIRES_SOLVER_VERIFICATION
- UNSUPPORTED_MODELLING_METHOD ในส่วนที่ workflow ต้องใช้ (เช่น flat slab ก่อนมี slab analytical model) = ไม่ READY ของระดับที่ต้องใช้ส่วนนั้น

## 3. ข้อความสถานะบนหน้าจอ (Founder D-20 · IMPLEMENTED + TESTED)
| โมเดล | Title bar | Command log เมื่อเปิด demo |
|---|---|---|
| Demonstration model ในตัวโปรแกรม (session origin `builtin-demo` — ไม่ใช้ข้อความ description · review M02-FINAL-m02) | `DEMONSTRATION MODEL` + `NOT FOR CONSTRUCTION · NOT STRUCTURALLY VERIFIED` | "เปิดโมเดลตัวอย่าง: DEMONSTRATION MODEL — NOT FOR CONSTRUCTION · NOT STRUCTURALLY VERIFIED" |
| โครงการที่ผู้ใช้สร้าง / เปิดไฟล์ / import (รวมไฟล์ที่บันทึกจาก demo แล้วเปิดใหม่ — v8 ไม่มี field ตัวตน, D-26) | `NOT FOR CONSTRUCTION · NOT STRUCTURALLY VERIFIED` (ไม่มี DEMONSTRATION MODEL) | — |
โค้ด: `web/src/core/model/disclaimer.ts` (`projectNotices`), `web/src/ui/Chrome.tsx` · เทสต์: `projectNotices.test.ts`, `e2e/disclaimer.spec.ts` (ไม่ทับชื่อโครงการ เมนู ribbon ที่ 1440/1024/375 px)
- เหตุผล: Phase 1 ไม่มี solver, design engine หรือบันทึกการรับรอง → **ทุกโมเดล** ไม่มีผลรับรองทางโครงสร้าง
- สถานะ Draft / Preliminary / Unverified / Outdated / Engineer Verified **ยังไม่แสดง** เพราะยังไม่มีข้อมูลรองรับใน schema v8 (sizingStatus, ผลวิเคราะห์, บันทึกรับรอง) → เพิ่มเมื่อ schema v9 และ package ที่เกี่ยวข้องพร้อม ไม่แสดงสถานะที่คำนวณไม่ได้
- วัสดุ SAMPLE (D-10): แสดงสถานะ SAMPLE ใน Properties และ Validation (`SAMPLE_MATERIAL`, `SAMPLE_SECTION`) แล้ว
