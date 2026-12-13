# BUG REGISTER — CVP-BM-001 (Part 18)

ไม่ได้แก้ source code ระหว่าง Benchmark ทุกรายการเป็นสิ่งที่โปรแกรม**ทำผิดหรือทำไม่ครบ** ส่วนความสามารถที่ยังไม่ได้พัฒนาอยู่ใน `FEATURE_GAP_REGISTER.md`

| ID | ระดับ | สรุป |
|---|---|---|
| BUG-01 | **CRITICAL (latent)** | Steel Roof (shed) สร้างเสาดั้งซ้อนในเสาเดิม และ node อกไก่อยู่กลางเสาโดยไม่ต่อ — ไม่มีการเตือน |
| BUG-02 | MAJOR | Validation ไม่ตรวจ member ซ้อนตามแนว (collinear overlap) และ T-junction |
| BUG-03 | MAJOR | แก้ระดับชั้นแล้วหลังคาที่ generator สร้างบิดเบี้ยวโดยไม่เตือน |
| BUG-04 | MAJOR | แก้ grid แล้วหลังคาปั้นหยาบิดเบี้ยวโดยไม่เตือน และพื้นไม่ย้ายตาม |
| BUG-05 | MAJOR | คานที่สร้างจากพิกัด/command line ไปตกกลางคานหรือเสา ไม่ถูกแบ่ง และไม่มีทางให้ผู้ใช้ต่อ |
| BUG-06 | MINOR | ลบเสาที่มีคานต่อโดยไม่มีการยืนยัน/แจ้งผลกระทบ |
| BUG-07 | MINOR | Member material ต่างจาก section material ได้โดยไม่เตือน |
| BUG-08 | MINOR | SLAB_ON_GROUND_ABOVE_BASE เตือนทุก SOG เมื่อมี story ฐาน (Mode A) อยู่ใต้ GF |
| BUG-09 | UX | node ที่สร้างจาก command line ด้วย label grid ไม่บันทึก grid reference |
| BUG-10 | UX | เปิดโปรแกรมครั้งแรกโหลด Demonstration Model เอง |

---
### BUG-01 — CRITICAL (latent: ทำให้โมเดลวิเคราะห์ผิดโดยไม่แจ้งเตือนเมื่อมี solver)
- **ขั้นตอน:**
  1. สร้างเสา C1 ชั้น 2→หลังคาที่ A1 และ B1
  2. ใช้ Model › Steel Roof แบบเพิง ที่ story SECOND-FLOOR, grid A–P × CP–1, 10°
- **ผล:**
  - generator สร้างเสาดั้ง C-045 (0,0,3.20→4.17) และ C-046 (4,0,3.20→4.17) ซ้อนตามแนวในเสา C-031/C-032 (3.20→6.40) โดยใช้ node ล่างร่วมกัน
  - node อกไก่ N-289/N-294 อยู่บนเสา C-031/C-032 ที่ 970 mm แต่ไม่ได้เป็น node ของเสา
  - validation ไม่เตือนเลย
- **หลักฐาน:**
  - `logs/independent-audit.json` (T_junctions N-289, N-294)
  - `model/CVP-BM-001.cvp.json`
  - `screenshots/3D-Isometric.png`
- **แก้ในโมเดล v6 แล้ว (workaround ผ่าน UI ตามคำสั่ง Founder):** ลบ C-045/C-046 และแบ่ง C-031/C-032 ที่ N-289/N-294 — ดูท้าย `STAIR_ADDENDUM_V4.md`; **bug ของ generator ใน source ยังเปิดอยู่**
- **Root cause (เท่าที่ตรวจ):** generator ตรวจเฉพาะ "มีชิ้นส่วนที่ตำแหน่งดั้งแล้ว" แบบ node คู่ตรงกัน (ข้อความของ BM-08) แต่ไม่ตรวจเสาที่ผ่านตำแหน่งนั้นทั้งต้น และไม่แบ่งเสาที่จุดอกไก่
- **ผลทางวิศวกรรม:**
  - ความแข็งช่วงล่างของเสานับซ้ำ
  - หลังคาไม่ถ่ายแรงเข้าเสาที่ระดับอกไก่
  - มวลนับซ้ำ
- **ผลต่อผู้ใช้:** มองในภาพไม่เห็นเพราะซ้อนกัน
- **เสนอแก้:** ถ้ามีเสาผ่านตำแหน่งดั้ง ให้แบ่งเสาที่ระดับอกไก่แทนการสร้างเสาดั้ง หรือหยุดและแจ้งผู้ใช้
- **Regression test:** สร้างเสาต่อเนื่องแล้ว generate หลังคาเพิง จากนั้น assert ว่าไม่มี member คู่ใดซ้อนตามแนว และ node อกไก่เป็น node ของเสา

### BUG-02 — MAJOR
- **ขั้นตอน:** build รอบแรกสร้าง `beam P CP P 1` แล้วสร้าง `beam P 1 P BL`
- **ผล:** B-042 (y −5.5→0) และ B-043 (y 0→−1.5) ซ้อนกัน 1.5 m validation ไม่เตือน
- **หลักฐาน:**
  - `logs/first-build-with-overlap-B042-B043.cvp.json`
  - `logs/first-build-independent-audit.json`
- BUG-01 ก็เป็นกรณีเดียวกัน
- **ผลทางวิศวกรรม:** member ซ้อนทำให้ stiffness และมวลนับซ้ำ
- **เสนอแก้:** เพิ่ม validation code OVERLAPPING_MEMBERS และ POSSIBLE_MISSING_CONNECTION (ปลาย member อยู่บนช่วงของ member อื่นภายในระยะ tolerance)
- **Regression test:** fixture จากไฟล์รอบแรกนี้

### BUG-03 — MAJOR
- **ขั้นตอน:** BM-04 เปลี่ยน elevation ของ SECOND-FLOOR จาก 3.20 เป็น 3.50
- **ผล:**
  - node ของ story ย้าย 31 จุด
  - node ของหลังคาโรงจอด (ไม่มี storyId: 256 node ในโมเดลนี้ไม่มี story) ไม่ย้าย
  - C-045 เริ่มที่ 3.50 แต่ปลายยังอยู่ที่ 4.17
  - จันทันปลายต่ำเอียงผิด pitch (10°)
  - T-junction เพิ่มจาก 10 เป็น 12
  - warning ยังเป็น 7 เท่าเดิม
- **หลักฐาน:** `model/bm/BM-04.cvp.json`, `logs/bm-validation-readout.json`
- **เสนอแก้:** ผูก node ของ roof generator กับ story หรือ roof group แล้ว regenerate หรือแจ้งเตือนว่า "หลังคาที่สร้างแล้วไม่สอดคล้องกับระดับใหม่"

### BUG-04 — MAJOR
- **ขั้นตอน:** BM-05 เปลี่ยน grid B จาก 4.00 เป็น 4.50
- **ผล:**
  - node ทุกจุดที่ x = 4.0 ย้าย (33 จุด) รวมอกไก่และดั้งของหลังคาปั้นหยา ส่วน node อื่นของหลังคาไม่ย้าย
  - ตะเฆ่ไม่อยู่ที่ 45° อีกต่อไป (มุมในแปลนเป็น 31.6°/110.6°) ระนาบหลังคาจึงไม่เป็นระนาบเดียว
  - พื้นไม่ย้ายตาม: มี warning SLAB_EDGE_UNSUPPORTED 12 รายการ ซึ่งเตือนถูกต้อง
  - หลังคาบิดเบี้ยวแต่ไม่มีการเตือน
- **หมายเหตุ:** brief ระบุว่าการแก้ grid ไม่จำเป็นต้องย้ายทุกชิ้นเสมอ — ปัญหาอยู่ที่การย้าย**บางส่วน**ของวัตถุที่ generator สร้างเป็นชุดเดียวกันโดยไม่บอกผู้ใช้
- **เสนอแก้:** ให้ grid move ข้าม node ที่ไม่ได้อ้างอิง grid (ใช้ grid reference ไม่ใช่การจับพิกัด) หรือย้ายทั้ง roof group พร้อมคำเตือน

### BUG-05 — MAJOR
- **ขั้นตอน:**
  - `beam 0 5 2.2 5` (ปลายอยู่บนคาน A2–A3)
  - Column/Beam by Coordinates สร้างคาน (0,8,1.6)→(4,8,1.6)
- **ผล:** คานหลักและเสาไม่ถูกแบ่ง ทำให้มี member ลอย 5 ตัว (B-046…B-050) และไม่มีคำสั่ง split ให้ผู้ใช้แก้
- **สิ่งที่ทำงานถูกต้อง:** validation เตือน DISCONNECTED_MEMBER/GROUPS และ Properties แสดง Usage "Unsupported"
- **ขัดแย้งกับ generator:** roof generator แบ่งคานเองได้ (splitBeamsAt)
- **เสนอแก้:** เมื่อปลาย member ใหม่ตกบนช่วงของ member เดิมภายใน tolerance ให้แบ่งอัตโนมัติ (มีตัวเลือก) และเพิ่มคำสั่ง Divide/Split member
- **Regression test:** คานฝากตั้งฉากเข้ากลางคาน → assert ว่ามี node ร่วม

### BUG-06 — MINOR
- **ขั้นตอน:** BM-20 เลือก C-021 แล้วสั่ง Edit › Delete
- **ผล:** ลบทันทีโดยไม่ถามยืนยันหรือบอกว่าคาน 4 ตัวสูญเสียที่รองรับ (undo ได้)
- **เสนอแก้:** ถามยืนยันเมื่อลบเสาที่มี member อื่นต่ออยู่

### BUG-07 — MINOR
- **ขั้นตอน:** BM-10 กำหนด MAT-005 ให้ C-016
- **ผล:** member ใช้ MAT-005 แต่ section SEC-002 ยังอ้าง MAT-001 และไม่มีการเตือน
- **ผล:** ไม่ชัดเจนว่าค่าใดใช้ในการคำนวณในอนาคต
- **เสนอแก้:** เพิ่ม validation info MEMBER_SECTION_MATERIAL_MISMATCH

### BUG-08 — MINOR
- **ผล:** warning SLAB_ON_GROUND_ABOVE_BASE 3 รายการเกิดเพราะ BASE-SUPPORT (−1.00) อยู่ใต้ GF ทั้งที่การวาง SOG บน GF ถูกต้องสำหรับ Mode A
- **เสนอแก้:** ให้กฎพิจารณา story ที่ผู้ใช้ระบุเป็น ground หรือ story ที่มีพื้นโครงสร้างต่ำสุด

### BUG-09 — UX
- **ผล:** `column B 2` สร้าง node โดยไม่มี grid reference — ใน 367 node มี grid ref เพียง 188 จุด
- **ผลกระทบ:** grid move (BUG-04) ต้องจับ node จากพิกัดแทนการใช้ grid reference

### BUG-10 — UX
- **ผล:**
  - browser profile ใหม่เปิดโปรแกรมแล้วโหลด "เปิดโมเดลตัวอย่าง: DEMONSTRATION MODEL" ก่อน (เห็นใน message log ของ `screenshots/*.png`)
  - reload ทุกครั้งมี confirm ให้กู้ autosave
- **ผลกระทบ:** Founder ระบุว่าห้ามแสดง Demo แทนโมเดลจริง — ผู้ใช้ต้องสังเกต title bar ว่าเปิดไฟล์ใดอยู่
