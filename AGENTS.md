# AGENTS.md — กติกาการทำงานร่วมกัน (ฉบับเสนอ · รอ Founder อนุมัติ)

> ไฟล์นี้ Claude Code เสนอใน Package 01 เพราะ repository ยังไม่มี AGENTS.md
> Founder แก้ไขหรืออนุมัติได้ เอเจนต์ไม่ควรแก้กติกาในไฟล์นี้เองโดยไม่ได้รับอนุมัติ

## บทบาท
| ผู้ร่วมงาน | หน้าที่หลัก |
|---|---|
| **Founder (Project Owner)** | กำหนดเป้าหมายและลำดับงาน อนุมัติ merge เข้า `main` ตัดสินเรื่องมาตรฐานวิศวกรรมและค่าที่ใช้จริง |
| **ChatGPT** | เขียนสเปก Development Package, ทบทวนสถาปัตยกรรม, ร่างสูตร/ขั้นตอนวิศวกรรมพร้อมตัวอย่างตรวจมือ |
| **Claude Code** | พัฒนาโค้ดใน repository, รันเทสต์, อัปเดตเอกสาร, เปิด branch/PR ให้ Founder ตรวจ |

## กติกา repository
1. ห้าม merge หรือ push ตรงเข้า `main` ถ้า Founder ยังไม่อนุมัติ งานทุกชิ้นต้องทำบน branch `feature/<package>-<topic>`
2. ห้ามลบหรือเขียนทับฟังก์ชันเดิมโดยไม่บันทึกเหตุผลใน `docs/ARCHITECTURE.md` (ADR)
3. ทุก Package ต้องอัปเดต `docs/DEVELOPMENT_STATUS.md`, `docs/TEST_REPORT.md` และ `docs/CHANGELOG.md`
4. **ห้ามรายงานว่าเทสต์ผ่านถ้ายังไม่ได้รันจริง** ต้องระบุคำสั่งและผลจริงไว้ใน TEST_REPORT
5. ห้ามแสดงผลวิเคราะห์หรือผลออกแบบที่สมมติขึ้นเหมือนเป็นผลคำนวณจริง ฟังก์ชันที่ยังไม่พัฒนาต้องแสดง Coming Soon หรือ Pending
6. ค่าวัสดุ สูตร และค่าสัมประสิทธิ์ที่อ้างมาตรฐานไทย (มยผ., วสท., มอก.) ต้องระบุมาตราและที่มา ถ้ายังไม่ได้ตรวจกับเอกสารให้ตั้ง `sample: true`
7. หน่วยภายในคือ N, mm, MPa และ factor การแปลงทั้งหมดต้องอยู่ใน `core/units/units.ts` และ `engine/civilverse_engine/units.py` เท่านั้น
8. การแก้ schema ต้อง bump `schemaVersion` ทั้งฝั่ง TS และ Python เพิ่ม migration และ regenerate `samples/`

## การส่งต่องานระหว่าง ChatGPT กับ Claude Code
- สเปกจาก ChatGPT ควรระบุ: ขอบเขต, input/output, หน่วย, สูตรพร้อมมาตรา, ตัวอย่างตรวจมืออย่างน้อย 1 กรณี และ acceptance criteria
- Claude Code แปลงตัวอย่างตรวจมือเป็น test อัตโนมัติก่อนเขียนโค้ดจริง
- เมื่อจบงาน Claude Code รายงาน: สิ่งที่ทำ, ไฟล์ที่เปลี่ยน, ผลเทสต์จริง, ปัญหาที่พบ, branch/commit และงานที่เสนอต่อ

## คำสั่งมาตรฐาน
```powershell
cd web;    npm test; npx tsc -b; npm run e2e
cd engine; .\.venv\Scripts\python -m pytest -q
```
