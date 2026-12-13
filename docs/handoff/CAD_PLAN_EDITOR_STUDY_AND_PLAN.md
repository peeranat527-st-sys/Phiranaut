# ศึกษา CADThai DWG Premium → แผนอัปเกรด "Plan Editor" ของ CIVILVERSE PRO (รอ Founder อนุมัติ)

> วันที่ 2026-12-13 · ศึกษาจากโปรแกรม CADThai DWG Premium ที่ Founder เปิดไว้ (เปิดดูเมนูและหน้าต่างตั้งค่าเท่านั้น ไม่ได้วาดหรือบันทึกไฟล์ใด) · ต่อจาก branch `feature/package-01-10-story-grids` (กริดเฉพาะชั้น + Draw Grid ใช้งานได้แล้ว)
> เป้าหมายจาก Founder: เขียนแปลนกริดและองค์อาคารใน **มุมมอง Top ที่ล็อกไว้ หรือหน้าต่างแยก แต่เห็นผลใน 3D ทันที** · Snap ครบ · ขึ้นโมเดลง่ายและสะดวกที่สุด · เริ่มใหม่ได้ถ้าจำเป็น

## 1. สิ่งที่พบใน CADThai DWG
| หัวข้อ | CADThai มี | CIVILVERSE ตอนนี้ |
|---|---|---|
| **Grid Line and Column** (แท็บ CADThai AEC) | หน้าต่างเดียว: ชื่อเริ่มต้นแนวตั้ง (1) / แนวนอน (A) · balloon วงกลม/สามเหลี่ยม · ระยะ balloon · **Automatic** (จำนวนแถว/คอลัมน์ + ระยะห่าง) หรือ **Draw Each Line** · ใส่เสาทุกจุดตัดได้ทันที (กว้าง × ยาว, สี่เหลี่ยม/กลม/หกเหลี่ยม, hatch) | Grid dialog (spacing/uniform/coords) · เสาทุกจุดตัดอยู่อีก dialog · balloon วงกลมอย่างเดียว |
| **Column** / Column Change | คลิกวางเสาทีละต้น (สี่เหลี่ยม/กลม, ขนาด, Save Option) · เปลี่ยนเสาที่วางแล้ว | Column tool คลิกได้ แต่ยังไม่มีหน้าต่างขนาด/รูปทรงตอนวาง |
| **Dimension** | Dimension Line (Select Header / Extension Size / Header Ext Size), Arc Dimension | ไม่มีเส้นบอกระยะในแปลน (มีแค่ตัวเลขใน Grid table) |
| **Level** / Index Line | สัญลักษณ์ระดับ | มีระดับชั้นใน 3D/รูปด้าน |
| **Entity Snaps** | Endpoint, Midpoint, Center, Intersection, Apparent intersection, Nearest, Node, Perpendicular, Insertion, Quadrant, Tangent, Extension, **Parallel** · Entity snap tracking · ปุ่ม Select All / Clear All | จุดต่อ, จุดตัดกริด, เส้นกริด, 50 mm (ไม่มีให้เลือกเปิด/ปิด) |
| **Draw orthogonal / AutoSnap magnet** | เปิด/ปิดได้ | ortho บังคับใน Draw Grid เท่านั้น |
| **Polar Tracking** | มุมเพิ่มทีละ 90° (เพิ่มมุมเองได้) · tracking แบบ orthogonal หรือทุกมุม · มุม absolute / relative | ไม่มี |
| **Dynamic Input** | กล่องพิกัดที่ cursor (พิมพ์ X Y ได้เลย) · กล่องความยาว/มุมระหว่างลาก · คำสั่งและ prompt แสดงข้าง crosshair | มีป้ายตัวเลข แต่พิมพ์ค่าระหว่างวาดไม่ได้ |
| แถบสถานะ | พิกัด · Snap · Grid · Ortho · Polar · Esnap · Tracking · Lineweight · MODEL | พิกัดและชื่อเครื่องมือ |
| Modify | Move, Copy, Clone, Stretch, Rotate, Mirror, Scale, Array, Offset, Trim, Extend, Fillet | Move/Copy (dialog) · Offset กริด (คำสั่ง) |

## 2. แนวทาง (ข้อเสนอ)
**Plan Editor = หน้าต่างแปลน 2D ที่ล็อกมุมมอง Top ของ Active Story วางคู่กับภาพ 3D ที่อัปเดตทันที** (แบ่งจอซ้าย-ขวา หรือขยายแปลนเต็มจอแล้วสลับกลับได้) — ไม่หมุนกล้องได้ จึงคลิกแม่นเหมือน CAD · ทุกการวาดเขียนลงโมเดลเดียวกัน (undo ร่วมกัน) · เปลี่ยนชั้นด้วยแท็บชั้นด้านบนแปลน

### Phase A — แกนของ Plan Editor (01.11a)
1. หน้าต่างแปลน 2D (canvas) · ล็อก Top · Pan = กดล้อลาก · Zoom = หมุนล้อที่ cursor · Zoom Extents (ดับเบิลคลิกล้อ / `Z E`) · crosshair เต็มจอ
2. **Snap ครบชุด** เปิด/ปิดรายตัว: จุดต่อ (Endpoint/Node), Midpoint, Intersection (กริด×กริด, กริด×คาน), Perpendicular, Nearest, Center (กลางเสา), Extension, Parallel · สัญลักษณ์ AutoSnap แบบ CAD (□ endpoint, △ midpoint, ✕ intersection, ⊥ perpendicular) + tooltip · magnet
3. ปุ่มแถบสถานะ + คีย์ลัดแบบ AutoCAD: **F3** Esnap · **F8** Ortho · **F10** Polar (มุมเพิ่ม 90/45/30) · **F9** snap step (ตั้งระยะ เช่น 50 mm) · **F11** snap tracking
4. **Dynamic Input**: พิมพ์ระยะ/มุมระหว่างลากได้เลย (เช่น ลากไปทางขวาแล้วพิมพ์ `4` Enter = 4 m) · `@dx,dy` พิกัดสัมพัทธ์ · `x,y` พิกัดสัมบูรณ์ · prompt ข้าง cursor
5. Command alias: `G` grid, `O` offset, `CO` copy, `M` move, `AR` array, `TR` trim, `EX` extend, `DIM`, `C`/`COL` column, `B` beam, `SL` slab, `E` erase, `U` undo · Enter/Space = ทำคำสั่งเดิมซ้ำ

### Phase B — กริดแบบ CADThai (01.11b)
1. **Grid Line and Column wizard**: ชื่อเริ่มต้น · balloon วงกลม/สามเหลี่ยม · ระยะ balloon · Automatic (จำนวน + ระยะ หรือรายการระยะ เช่น `4, 4, 3.5`) / Draw Each Line · ช่วงชั้น · ติ๊กใส่เสาทุกจุดตัด (ใช้หน้าตัดจากคลัง)
2. แก้กริดในแปลน: เลือกแล้ว **ลาก grip** ย้าย (ถามเรื่ององค์อาคารที่อ้างอิงเหมือนเดิม) · Offset/Copy/Array ด้วยเมาส์ + พิมพ์ระยะ · Delete
3. **เส้นบอกระยะกริดอัตโนมัติ** (chain dimension ระหว่างกริด + ระยะรวม) ทั้ง 4 ด้านของแปลน · `DIM` วัดระยะเองแบบ CAD
4. (ต้องอนุมัติ schema) **กริดสั้น/ช่วงความยาว** ต่อเส้น เช่นกริดโรงจอดยาวเฉพาะช่วง → field `extent` ใน GridLine (เพิ่มต่อจาก v9)

### Phase C — ขึ้นโมเดลบนแปลน (01.11c)
1. **Column**: คลิกวางทีละต้น หรือลากกรอบเลือกจุดตัดหลายจุดแล้ววางทีเดียว · หน้าต่างเล็กเลือกหน้าตัด/รูปทรง (สี่เหลี่ยม/กลม) จำค่า (Save Option) · Column Change = เปลี่ยนหน้าตัดเสาที่เลือก
2. **Beam**: คลิกต่อเนื่องจากเสาถึงเสาแบบ polyline (Enter จบ) · snap กลางเสา/จุดตัด · ลากกรอบตามแนวกริดสร้างคานทั้งแนว
3. **Slab**: คลิกในช่องที่มีคานล้อม → พื้นทั้งช่อง · ช่องเปิดบันได
4. เลือกแบบ CAD: ลากซ้าย→ขวา = Window, ขวา→ซ้าย = Crossing · Shift ลบออกจากที่เลือก · Properties แก้ได้ทันที

## 3. สิ่งที่ไม่ทำ / ข้อควรระวัง
- ไม่ลอก UI, ไอคอน, ชื่อคำสั่งเฉพาะ หรือไฟล์ของ CADThai — ใช้แนวคิดทั่วไปของโปรแกรม CAD (OSNAP, ORTHO, POLAR, Dynamic Input) ที่เป็นมาตรฐานของวงการ
- ยังไม่นำเข้า/ส่งออก DWG (ถ้าต้องการ ต้องศึกษาไลบรารีและสิทธิ์การใช้งานแยก)
- ไม่มีผลวิเคราะห์/ออกแบบใหม่ · ยังเป็น NOT FOR CONSTRUCTION · NOT STRUCTURALLY VERIFIED
- schema: Phase A ไม่แก้ schema · Phase B ข้อ 4 ต้องอนุมัติ field ใหม่ · การตั้งค่า snap/balloon เก็บใน view/settings ของผู้ใช้ (ไม่กระทบค่าทางวิศวกรรม)

## 4. ลำดับที่เสนอและการทดสอบ
A → B → C แต่ละ phase เป็น commit-set ที่ทดสอบได้เอง (unit test ของ snap/dynamic input จากตัวอย่างคำนวณมือ + e2e คลิกจริงในแปลนแล้วตรวจผลใน 3D) · เปิดให้ Founder ลองทุก phase บน port แยก (5174) ก่อนไป phase ถัดไป
