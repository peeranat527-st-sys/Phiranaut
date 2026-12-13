# WHOLE BUILDING ACCEPTANCE PLAN (ปรับตาม Master 02 Part 13)

> กำหนดเกณฑ์เท่านั้น · ไม่มีผลวิเคราะห์ (ห้ามสร้างผลสมมติ) · ทุกโมเดลแสดง **DEMONSTRATION MODEL · NOT FOR CONSTRUCTION · NOT STRUCTURALLY VERIFIED**
> ระดับความพร้อมใช้ MODEL_READINESS_LEVELS · สร้างเฉพาะความสามารถที่รองรับจริง ส่วนที่เหลือเป็น specification

| โมเดล | เนื้อหา (Founder) | สร้างได้วันนี้ | ต้องรอ |
|---|---|---|---|
| **A** บ้าน คสล. 2 ชั้น | grid/story, เสา คาน คสล., พื้น, ช่องเปิด, ระดับพื้นห้องน้ำต่ำ, บันได, ชานพัก, โครงหลังคาเหล็ก + แป, หลังคามุง, base supports, **ไม่มีฐานรากตอนแรก** แล้วเพิ่มฐานราก/เข็มภายหลังโดยไม่สร้าง superstructure ใหม่ | grid, story, เสา, คาน, พื้นราบ, ช่องเปิด, โครงหลังคาเหล็ก, แป, ฐานราก/เข็มภายหลัง (ผูก node เดิม) | base supports (01.10), ลดระดับพื้นห้องน้ำ (slab offset 01.11), บันได/ชานพัก (01.12), แผ่นมุง (01.11) |
| **B** อาคาร คสล. หลายชั้น | typical floors, copy to stories, ช่องเปิด, ระดับต่างกัน, transfer members, หลายวัสดุ | เกือบทั้งหมด (copy to stories, level offsets, หลายวัสดุ) | transfer member ตรวจ connectivity (01.10) |
| **C** โกดังเหล็ก | เสา/คานเหล็ก, โครงถัก, แป, ค้ำยัน, สมมติฐานจุดต่อ, ชายคายื่น | เสา/คานเหล็ก, โครงถัก, แป, ค้ำยันหลังคา, R-PIN | สมมติฐานจุดต่อรายชิ้น + ค้ำยันผนัง (01.10) |
| **D** อาคารรูปตัว L | grid ไม่สม่ำเสมอ, ช่วงต่างกัน, หลังคาปั้นหยา + ราง (valley), ชิ้นหลังคาตัดกัน, ระเบียงยื่น, ช่องบันได | grid ไม่สม่ำเสมอ, หลังคา L (ปั้นหยา/ตะเฆ่ราง ใน 01.9b), ช่องเปิดพื้น | ระเบียงยื่นที่ connectivity ยอมรับ (01.10), บันได (01.12) |

## Workflow ทดสอบ (e2e ต่อโมเดล)
New Project → (Import Reference เมื่อรองรับ) → Units → Grid → Stories → Materials → Sections → วาดโครงสร้าง → (Assign Supports เมื่อรองรับ) → Validate → Save → Close → Reopen → Change Section → Update Quantity → Undo → Redo → Revalidate

## เกณฑ์ผ่าน
1. สร้างได้จาก UI (e2e) ไม่แก้ JSON ด้วยมือ
2. Check Model ไม่มี Error · Warning มีเหตุผลบันทึก
3. Save → Reopen → Save ได้ไฟล์เท่าเดิม · engine validate ตรงกับ TS
4. ปริมาณตรงคำนวณมือ ±0.5% (ระบุว่าเป็น gross volume)
5. เปลี่ยนหน้าตัดแล้วปริมาณอัปเดต · undo/redo กลับค่าเดิมตรงทุกตัว
6. `engineeringInputKey` เปลี่ยนเมื่อแก้หน้าตัด · ไม่เปลี่ยนเมื่อแก้หน่วยแสดงผล
7. (Package 03+) ผลรวม reaction = ผลรวม load ±0.1%

## Phase 1 (รอบนี้)
ยังไม่ได้สร้างไฟล์ acceptance model — e2e เดิม `modeling.spec.ts` ครอบคลุมส่วนประกอบของ A/C/D แยกกัน (หลังคา Howe, rafter gable, L-hip) แต่ยังไม่เป็นอาคารทั้งหลังในไฟล์เดียว → งานของ PHASE_01_CLOSEOUT_CRITERIA
