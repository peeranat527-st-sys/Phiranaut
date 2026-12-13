# MODELLING WORKFLOW AND UX PLAN (Parts 5–8, 13, 14)

## 1. Project Wizard (แทน `NewProjectDialog` `ui/Dialogs.tsx:40`)
ขั้นตอน: (1) ข้อมูลโครงการ → (2) ประเภทอาคารและการใช้ (occupancy ตามกฎกระทรวง 2566 ข้อ 11) → (3) ที่ตั้ง: จังหวัด (→ บริเวณแผ่นดินไหว SRC-TH-LAW-003 ข้อ 3) และสภาพภูมิประเทศสำหรับแรงลม (เมือง/ชานเมือง หรือ โล่ง/ชายฝั่ง ข้อ 17) → (4) มาตรฐานและฉบับ (pinning) → (5) หน่วยแสดงผล → (6) grid/story → (7) วัสดุเริ่มต้นจาก library (แสดงสถานะ SAMPLE/VERIFIED) → (8) สรุปและสร้าง
- ทุกค่าที่มาจากกฎหมายแสดง sourceId + ข้อ · ค่าที่เลือกเก็บใน `project.settings` (ต้อง schema change → D-04)
- แก้ภายหลังได้ใน Project Settings ผ่าน preview ผลกระทบ

## 2. Grid / Story
มี impact preview แล้ว (`grid.ts:71`, `story.ts:64`) · เพิ่ม: grid เอียง/โค้ง (ภายหลัง), story ที่มี sub-level (ชานพัก) สำหรับบันได 01.12

## 3. Grid, snap และเครื่องมือแก้ไข — Gap ตามที่มีจริง (Master 02 Part 8)
| กลุ่ม | มีแล้ว (หลักฐาน) | ยังไม่มี |
|---|---|---|
| Grid | Cartesian · ระยะไม่เท่ากันแบบรายการ "4, 3.5, 4, 5" (`ui/Dialogs.tsx:37,114` `lenList` + `coordsFromSpacings`) · แบบเท่ากัน · แบบพิกัด · แก้เส้นพร้อม impact preview (`grid.ts:71`) | รูปแบบ **"3@4.00"** (ป้อนแล้วขึ้น "ค่าระยะไม่ถูกต้อง") · offset/secondary/rotated/local grid · construction line · working plane |
| พิกัด | Node / Column / Beam by Coordinates (absolute) | relative coordinate (@dx,dy) |
| Snap | grid intersection (`grid.ts:144`) · node เดิม | endpoint, midpoint, intersection, perpendicular, nearest, extension, ortho, angle, distance · การแสดง snap ก่อนคลิก |
| แก้ไข | Move, Copy, Delete, Copy to Stories, Select Similar ("Select All Instances"), multi-object edit (`members.ts:266`), Merge Duplicate Nodes (preview) | Rotate, Mirror, Array, Offset, Trim, Extend, Divide, Join, Align, Match Properties, Select by Property |
| Tolerance | `settings.mergeTolerance` (engineering) | **visual snap tolerance แยก** (หน่วยพิกเซล ไม่ใช่ mm) — ห้ามใช้ค่าเดียวกัน |

**วาดคานชนกลางคานเดิม** → preview ก่อนยืนยัน แยก 6 กรณี: connected intersection (แบ่งคานเดิมผ่าน `splitBeamsAt` + `splitBlockers` เดิม) · crossing without connection (ต่างระดับ/ผู้ใช้เลือกไม่ต่อ) · different elevation · eccentric connection · rigid offset · intentional free end — **เส้นตัดกันในภาพไม่ได้แปลว่าต่อกันทางวิศวกรรม**
ลำดับเสนอ: snap endpoint/midpoint/perpendicular + visual tolerance + "n@s" (01.10) → Rotate/Mirror/Array/Divide (01.10) → Trim/Extend/Offset/Join/Align (01.15)

## 4. UI/UX issues ที่พบ
| ID | ปัญหา | สถานะ |
|---|---|---|
| UX-01 | shortcut ทำงานหลัง dialog (F-01) | แก้แล้ว |
| UX-02 | ไม่มี recovery เมื่อ WebGL context lost (จอดำถาวร) | เสนอ 01.15 |
| UX-03 | Coming Soon ปรากฏในเมนูโดยไม่บอก package ที่จะมา | เสนอให้ tooltip ระบุ |
| UX-04 | ไม่มีหน้ารวม "สถานะความพร้อมวิเคราะห์" | Check Model 01.15 |
| UX-05 | ป้ายแสดงหน่วยเมตรเสมอ (ระดับชั้น "+3.00") ไม่ตามหน่วยแสดงผล | Minor · เปลี่ยนการแสดงผลต้องแก้เทสต์ `package01_5.test.ts:245` → ไม่ทำรอบนี้ |

## 5. Check Model (01.15)
หน้าเดียวรวม: validation ปัจจุบัน (`validate.py:278`) + connectivity (CN-xx) + load path (LP-xx) + live load (LL-xx) + สถานะวัสดุ/หน้าตัด (SAMPLE/UNVERIFIED) + standards edition · แต่ละรายการ: ระดับ, element, เหตุผล, ปุ่ม "ไปที่", ปุ่มแก้แบบ preview (ไม่ auto-fix เงียบ)
Readiness gate: Error > 0 → ห้ามวิเคราะห์ · SAMPLE material → อนุญาตวิเคราะห์แต่รายงานมีลายน้ำ "SAMPLE — ไม่ใช่ผลออกแบบ" (D-10)

## 6. Architecture (Part 16)
- core (pure TS, ไม่มี React — ตรวจแล้ว) / render / ui / engine (Python) แยกแล้ว
- เสนอเพิ่ม `core/analytical/` (สร้าง analytical model จาก physical model, read-only) และ `core/standards/` (registry reader) — ดู ANALYTICAL_MODEL_ARCHITECTURE_PROPOSAL
- กฎเดิมคงไว้: การคำนวณทางวิศวกรรมทุกอย่างมี parity TS↔Python และ contract sample
