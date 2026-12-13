# FOUNDER DECISION D-27 — ใช้ schema v9 สำหรับ "กริดเฉพาะชั้น" หรือไม่ (รอ Founder)

> branch `feature/package-01-10-story-grids` · ADR-037 · spec `PACKAGE_01_10_STORY_GRIDS_SPEC.md` · **ยังไม่ merge**

## เรื่องที่ต้องตัดสิน
Founder สั่งให้อัปเกรด "การวาดกริดไลน์ของแต่ละชั้น" และเลือกทาง A (กริดชุดเดียว แต่ละเส้นมีช่วงชั้น) + วาดด้วยเมาส์แบบ AutoCAD
การเก็บช่วงชั้นต้องเพิ่ม field ในไฟล์ → ต้อง bump schema (AGENTS.md ข้อ 8) · งานนี้ใช้ **v9** แล้วใน branch

แต่เอกสารเดิมจอง v9 ไว้ให้งานอื่นที่ยังไม่เริ่ม:
- `PACKAGE_01_10_APPROVAL_REQUEST.md` — 01.10a (display kinds, verification state, supports/releases)
- D-26 ทาง A — `meta.provenance` (ตัวตน demo ถาวร)

## ทางเลือก
| ทาง | ความหมาย | ผล |
|---|---|---|
| **A (แนะนำ)** | v9 = ช่วงชั้นของกริด (งานนี้) · งาน 01.10a / D-26 ขยับเป็น v10, v11… | ทำต่อได้ทันที · ไฟล์ v8 ทุกไฟล์เปิดได้ (migration ใส่ `storyRange: null` = เหมือนเดิม) · เลข package ของงานนี้เปลี่ยนเป็น "01.10-G" หรือเลขที่ Founder กำหนด |
| B | รวมช่วงชั้นของกริดเข้าไปใน v9 ชุดเดียวกับ 01.10a | ต้องรอ 01.10a เสร็จก่อน merge · branch นี้ค้างนาน |
| C | ไม่ bump schema: เก็บช่วงชั้นใน `metadata` | **ไม่แนะนำ** · ไม่มี validation ใน schema และ Python ไม่เห็น |

## สิ่งที่ไม่เปลี่ยนไม่ว่าเลือกทางไหน
- ไฟล์ v8 เดิมเปิดได้และผลเหมือนเดิมทุกประการ (เทสต์ hand check 8)
- ไม่มีค่าวิศวกรรมเปลี่ยน · ไม่มีอะไรถูกตั้งเป็น verified
- ยังไม่มีผลวิเคราะห์/ออกแบบใด ๆ — โปรแกรมยังเป็น NOT FOR CONSTRUCTION · NOT STRUCTURALLY VERIFIED
