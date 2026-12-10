# DEVELOPMENT_STATUS — Module 02 / Package 01 + 01.1

อัปเดต: 2026-12-10

## Package 01.4 — Revit-style Modeling Workflows (ไม่แก้ schema)
- Branch: ทำต่อบน `feature/package-01-2-engineering-integrity`
- ศึกษาคู่มือ Revit Structure จาก Autodesk Help และบทความสอน สรุปไว้ใน [REVIT_STUDY.md](REVIT_STUDY.md)
- **ความสามารถใหม่:** Copy to Stories, Select All Instances, Structural Usage และ Member Schedule พร้อม CSV
- โค้ดหลักอยู่ที่ `web/src/core/model/modeling.ts` ส่วน UI อยู่ใน Dialogs, Properties และ actions
- ผลทดสอบ: tsc ✅, Vitest 138/138, Playwright 10/10, Pytest 113/113, build ✅
- **ยังไม่ได้ทำ** (ต้องแก้ schema และต้องรอ Founder อนุมัติ):
  - กำหนด Structural Usage เอง (override)
  - Start/End Level Offset ของคาน
  - y/z Justification (Cardinal point)

## Package 01.3 — Units by Quantity Kind (schema v3)
- Branch: ทำต่อบน `feature/package-01-2-engineering-integrity` ตามที่ Founder เลือก
- ศึกษาแนวทางจาก ETABS (หน้าต่าง Display Units) แล้วปรับให้เข้ากับโปรแกรมของเรา ไม่ได้คัดลอกหน้าตาหรือโค้ด
- **ความสามารถใหม่:**
  - เลือกหน่วยและจำนวนทศนิยมแยกตามชนิดของค่า 15 ชนิด เช่น ระยะอาคารเป็น m แต่ขนาดหน้าตัดเป็น mm
  - มีปุ่ม Units ที่ Status Bar
- **แก้บั๊ก:** ขนาดหน้าตัดใน Section Library ถูกอ่านเป็นเมตร
- ผลทดสอบ: tsc ✅, Vitest 127/127, Playwright 9/9, Pytest 113/113, build ✅
- **แก้เพิ่ม (ปัญหาเดิม):**
  - ป้ายกริด ป้ายชั้น และป้ายชิ้นส่วนของภาพ 3D (drei `<Html>`) ลอยทับหน้าต่าง modal และเมนู
  - ปุ่มหลัก (`.btn.pri`) อ่านไม่ออกตอนเอาเมาส์ชี้
- **ยังไม่ได้ทำ:** `describeSection()` ยังแสดงขนาดหน้าตัดเป็น mm เสมอ

## Package 01.2 — Engineering Integrity & Final Core Acceptance (รอ Independent Re-review)
- Branch: `feature/package-01-2-engineering-integrity` แตกจาก `611ef71`
- แก้ครบ 14 ข้อ (C01–C04, M01–M07, m01–m03) และมี regression test ทุกข้อ ดู [handoff/FIX_RESPONSE_PACKAGE_01_2.md](handoff/FIX_RESPONSE_PACKAGE_01_2.md)
- Founder อนุมัติ schema v2:
  - เพิ่ม `Member.metadata` และ `Material.verification`
  - ไฟล์ v1 จะถูก migrate อัตโนมัติ
- ผลทดสอบ: tsc ✅, Vitest 115/115, Playwright 8/8, Pytest 88/88, build ✅
- **ความสามารถใหม่ (C01–C04):**
  - ตรวจ integrity ของชิ้นส่วนก่อน commit ทุกการแก้ geometry
  - Move รักษาจุดต่อและข้อมูลของจุดต่อ
  - Merge ต้องผ่านหน้าต่าง Preview และให้เลือกวิธีแก้ข้อขัดแย้งเอง
  - แยก session ของแต่ละโปรเจคเวลา Save/Open
- **ความสามารถใหม่ (M01–M07):**
  - ปริมาณถูก block เมื่อโมเดลมี error
  - การแปลงหน่วยและผลคำนวณเรขาคณิตเป็นค่า finite ทุกกรณี
  - บันทึกการตรวจสอบวัสดุย้อนหลังได้ (มาตรฐาน, ข้อ, ผู้ตรวจ, เวลา, ค่า)
  - เก็บ traceability ของโมเดลที่นำเข้าจากระบบเดิม
  - แยกสถานะ "มุมมองยังไม่บันทึก" ออกจากสถานะงาน
  - ฟิลด์ที่ schema ไม่รู้จักไม่หายเมื่อแก้ไข
- **ประสิทธิภาพ (m01–m03):**
  - สร้าง id แบบ linear time
  - วาดชิ้นส่วนแบบ instanced: 4,896 ชิ้นใช้ 23 draw calls ได้ 144 FPS (วัดจริง)
  - จำกัดขนาด request ของ engine
- ยังไม่มี Structural Solver และยังไม่เริ่ม Package 02
- ยังไม่ได้ merge เข้า `main`

## Package 01.1 — Correctness & Stability (ส่งต่อเป็น 01.2 แล้ว)
- Branch: `feature/package-01-1-correctness-stability` แตกจาก `db578b0`
- แก้ครบ 17 ข้อตาม Review Decision (R01–R17) โดยมี regression test ทุกข้อ ดูรายละเอียดใน [handoff/FIX_RESPONSE_PACKAGE_01.md](handoff/FIX_RESPONSE_PACKAGE_01.md)
- ผลทดสอบ: tsc ✅, Vitest 87/87, Playwright 6/6, Pytest 65/65, build ✅
- **ทำได้แค่บางส่วน:**
  - R17: การสร้างเสาและคานยังค้นหา node แบบ linear (4,080 ชิ้นใช้ 1.4 s)
  - R17: ยังไม่มี instancing และยังไม่ได้วัด FPS
- **รอ Founder ตัดสิน:**
  - จะ bump schemaVersion หรือไม่
  - จะเพิ่ม `metadata` ให้ Member หรือไม่
  - จะเพิ่ม dialog ยืนยันก่อนลบชิ้นส่วนซ้ำต่างประเภทตอน merge หรือไม่
- ยังไม่ได้ merge เข้า `main`

## Completed Features
- **Project management:**
  - New, Open, Save, Save As, Import, Export
  - Auto Save ลง localStorage และเตือนเมื่อมีงานยังไม่บันทึก
  - ไฟล์ `.cvp.json` มี schema version และตรวจด้วย zod ฝั่ง web / Pydantic ฝั่ง engine
- **Unit system:** ใช้หน่วยภายในเดียว (N, mm, MPa) มี preset 3 ชุด (SI kN-m, SI N-mm, MKS ไทย tf-m-ksc) และแปลงหน่วยเฉพาะตอนรับและแสดงค่า
- **Coordinate system:** right-handed Z-up พร้อม transform layer ไปยัง three.js Y-up, local axes ของชิ้นส่วน และแสดงแกน global/local
- **Grid:**
  - สร้างแบบ uniform / variable / custom
  - เพิ่ม ลบ แก้ชื่อหรือระยะ เปิดหรือปิดการแสดง
  - วิเคราะห์ผลกระทบก่อนแก้ (ย้ายองค์อาคารตาม หรือยกเลิกการอ้างอิง)
  - snap จุดตัด และแสดง label แบบวงกลม
- **Story:** Add, Edit, Delete (มี cascade พร้อมเตือน), Duplicate, Activate, Show Active/All, ตรวจระดับและชื่อซ้ำ
- **Node:**
  - สร้างจากพิกัด, จุดตัดกริด, คลิกในภาพ หรือคำสั่งพิมพ์
  - Edit, Move, Delete (เตือนเรื่องชิ้นส่วนที่ต่ออยู่)
  - Merge duplicates และ snap กับจุดต่อเดิม ปรับ tolerance ได้
- **Material library:** คอนกรีต, เหล็กเสริม, เหล็กรูปพรรณ เพิ่ม/แก้/คัดลอก/ลบได้ ค่าตัวอย่างระบุ Sample Data และป้องกันการลบวัสดุที่ถูกใช้อยู่
- **Section library:**
  - คำนวณคุณสมบัติหน้าตัดสี่เหลี่ยม จัตุรัส และวงกลมตัน
  - หน้าตัดเหล็ก 7 แบบเก็บขนาดได้และแสดงสถานะ *Pending*
- **Column / Beam:**
  - สร้างจากจุดตัดกริด, พิกัด, ระหว่างสองจุดต่อ, คลิกในภาพ หรือสร้างอัตโนมัติทั้งชั้น
  - Modify, Move, Copy (หลายชุด), Delete
  - Rotation, End Offset, Length, Clear length, Volume
- **3D Viewport:**
  - Orbit, Pan, Zoom, Fit; มุม 3D/Top/Front/Side/Iso; Perspective หรือ Orthographic
  - โหมด Solid, Wireframe, Analytical centerline
  - เปิดหรือปิดการแสดงผลได้ทีละชนิด
  - hover และ selection highlight, เลือกหลายชิ้น
- **Properties panel:** อ่านค่าจริงจากโมเดลและแก้ไขได้ ทุกการแก้บันทึกใน undo history
- **Validation engine:** มี 20+ รหัสตรวจ แบ่ง 3 ระดับ คลิกผลตรวจแล้วเลือกองค์อาคารที่เกี่ยวข้อง
- **Undo/Redo:** 200 ขั้น
- **Command panel:** log ทุกการทำงาน และพิมพ์คำสั่ง node / column / beam / select
- **Demonstration model** (48 / 36 / 51) และไฟล์ `samples/demo-project.cvp.json`
- **Legacy import:** นำเข้า JSON จาก Artifact "3D Frame วิเคราะห์โครงสร้าง" เดิมได้
- **Engine (Python):** schema mirror, validation, model summary และ unit API (FastAPI)

## Partially Completed Features
- **Save / Open:** เลือกไฟล์จริงได้เฉพาะ Chrome และ Edge (File System Access API) เบราว์เซอร์อื่นจะดาวน์โหลดไฟล์แทน
- **Auto Save:** เก็บในเบราว์เซอร์เท่านั้น ยังไม่เขียนลงดิสก์
- **Grid dimension ใน 2D view:** มี label และ Top View แต่ยังไม่มีเส้นบอกระยะ (dimension line) ระหว่างกริด ดูระยะได้ในตาราง Grid dialog
- **Mouse picking เพื่อสร้าง node:** ทำได้บนระนาบ Active Story เท่านั้น ยังวางจุดกลางอากาศด้วยเมาส์ไม่ได้
- **Engine:** ยังไม่เชื่อมกับ web (web ทำงาน offline ได้)

## Pending Features
- Slab, Wall, Foundation (ปุ่มแสดง Coming Soon)
- Load cases, combinations, boundary conditions, end releases (มี schema รอไว้แล้ว)
- Structural solver (ย้ายจาก Artifact เดิมมาเป็น Python), Design, Drawing, Quantity, BOQ
- สูตรคุณสมบัติหน้าตัดเหล็ก
- ยืนยันค่าวัสดุตามมาตรฐาน มยผ., วสท. และ มอก. (รอเอกสารมาตรฐาน)

## Known Bugs
1. ใน dev mode มี console error *"Attempted to synchronously unmount a root while React was already rendering"* จาก drei `<Html>` (label กริดและระดับชั้น) ภายใต้ React 19 StrictMode ไม่กระทบการทำงาน แต่ต้องแก้ เช่น เปลี่ยน label เป็น sprite หรือ troika text
2. Vite build เตือน chunk 3D ขนาด 957 kB (ยังไม่ได้แยก three.js เป็น chunk ย่อย)
3. คานแสดงโดยให้กึ่งกลางหน้าตัดอยู่ที่แนว node (ยังไม่มี cardinal point หรือ insertion point) ทำให้ภาพคานกับเสาซ้อนกันที่จุดต่อ
4. ป้าย label กริดซ้อนกันในบางมุมกล้องเมื่อโมเดลมีขนาดเล็ก

## Technical Limitations
- render ทีละชิ้นส่วน (1 draw call ต่อชิ้น) เพียงพอระดับหลายพันชิ้น ถ้ามากกว่านั้นต้องใช้ instancing ตามหน้าตัด
- Validation รันทั้งโมเดลทุกครั้งที่แก้ (O(n) ด้วย spatial hash) ถ้าโมเดลใหญ่มากควรทำแบบ incremental
- ระบบพิกัดมีแค่ Global ยังไม่มี user coordinate system
- Python 3.15 และ TypeScript 7 เป็นรุ่นใหม่มาก ถ้าเครื่องอื่นใช้รุ่นต่ำกว่าควรตรวจ compatibility

## Next Development Tasks (เสนอสำหรับ Package 02)
1. Boundary conditions และ end releases (UI + schema ที่มีอยู่)
2. Load cases, combinations และ nodal/member loads
3. ย้าย direct-stiffness solver จาก Artifact เดิมมาเป็น `engine/` (NumPy/SciPy sparse) พร้อม verification test กับตัวอย่างตำราหรือ SAP2000
4. เชื่อม web กับ engine (POST โมเดล → ผลวิเคราะห์) และแสดงไดอะแกรม M/V/N
5. Slab objects และการถ่ายน้ำหนักลงคาน
6. แก้ Known Bugs ข้อ 1–3
