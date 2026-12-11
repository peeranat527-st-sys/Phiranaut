# FIX RESPONSE — Independent Review ของ Package 01 ถึง 01.5

ตอบรายงาน [INDEPENDENT_REVIEW_FULL_01_TO_01_5.md](INDEPENDENT_REVIEW_FULL_01_TO_01_5.md) (Codex, 2026-12-11)
Branch: `feature/package-01-5-closeout` · แก้โดย Claude Code · 2026-12-11

## สรุป

| รหัส | เรื่อง | ผล | หลักฐาน |
|---|---|---|---|
| **C01** | Validation/integrity ใช้ความยาวคนละเส้นกับรูปทรงและปริมาณ | ✅ แก้แล้ว | `physicalLength()` ใช้ที่เดียวใน `physical.ts` (Python `_physical_length` สูตรและลำดับเดียวกัน) ทั้ง validate, integrity, reconcile และปริมาณใช้เส้นนี้ · error ใหม่ `ZERO_LENGTH_PHYSICAL` · `NON_FINITE_GEOMETRY` ครอบ physical line · `geometryChangedMembers` เห็นการแก้ level offset · contract 4 เคส (สั้นลง/ยาวขึ้น/ยุบ/เกินช่วง) |
| **C02** | Merge Preview ทิ้งค่า v4 | ✅ แก้แล้ว | `memberDifferences` เทียบ `levelOffsets` (สลับปลายเมื่อทิศกลับ), `cardinalPoint` (กลับซ้าย/ขวา 1↔3, 4↔6, 7↔9 เมื่อทิศกลับ ผ่าน `cardinalInDirection`) และ `usageOverride` · merge ไม่ทำงานจนผู้ใช้เลือก |
| **M01** | Properties/Schedule/CSV แสดงปริมาตรจาก geometry ที่ผิด | ✅ แก้แล้ว | `memberQuantityStatus()` = ok / pending / invalid ใช้กติกาเดียวกับ validation · Properties แสดง `Invalid — ดู Validation` · Schedule แสดง Invalid/Blocked · CSV มีคอลัมน์ `Quantity status` (provisional/blocked/pending/invalid), เว้นปริมาตรเมื่อใช้ไม่ได้ และมีบรรทัดหมายเหตุ provisional/ไม่ใช่ BOQ |
| **M02** | Cardinal 11 ใช้ค่าจำลอง | ✅ แก้แล้ว | `cardinalPointPending()` สำหรับ 10/11 ของ Channel/Angle → warning `CARDINAL_POINT_PENDING` ทั้ง TS/Python, ข้อความใน Properties และป้ายตัวเลือก · รูปทรงสมมาตรสองแกน (rect, circle, H, I, RHS, SHS, CHS) 10/11 = กึ่งกลางกรอบจริง จึงไม่ Pending |
| **M03** | Copy to Stories ต่ำกว่าชั้นล่างสุด / ตัวกรองซ่อนสำเนา | ✅ แก้แล้ว | กติกา owner story (`ownerStory()`): ชั้นสูงสุดที่ ≤ จุดล่างสุด หรือชั้นต่ำสุดเมื่ออยู่ใต้ทุกชั้น · ใช้ทั้งชั้นอ้างอิงของ Copy to Stories และตัวกรอง Active Story ของคาน · ระบุชั้นอ้างอิงเองได้ (`fromStoryId`) |
| **M04** | Structural Usage ไม่ไล่ไปถึงจุดรองรับ | ✅ แก้แล้ว | คานต้อง grounded (เชื่อมผ่านคานไปถึงเสาหรือ restraint) จึงนับเป็นตัวรองรับ · restraint นับเมื่ออ้างถึง `future.boundaryConditions` ที่มีอยู่จริงและยึด Uz (`dof[2]`) · วงคานสามเหลี่ยมไม่มีเสา = Unsupported |
| **M05** | Save As ที่ล้มเหลวเปลี่ยนปลายทางของ Save | ✅ แก้แล้ว | ผูก handle ใหม่หลังเขียนและปิดไฟล์สำเร็จเท่านั้น · regression: A เขียน → Save As B ล้ม → Save เขียน A โดยไม่เรียก picker |
| **M06** | unknown fields สูญ (constructor, preset) | ✅ แก้แล้ว | นโยบายร่วม TS/Python: ลบเฉพาะ `__proto__` และรายงาน `<path> (ignored)`, key อื่นรวม `constructor`/`prototype` เก็บไว้ · TS ใช้ own-property check · `applyUnitPreset()` เปลี่ยนเฉพาะ unit/digits เก็บ extension · contract case ใหม่ |
| m01 | ขอบเขตจำนวนเต็ม TS/Python ต่างกัน | ✅ แก้แล้ว | Python `NonNegInt` จำกัด ≤ 2⁵³ − 1 เท่ากับ zod `.int()` |
| m02 | ป้าย Length ไม่ชัด / precision ต่างกัน | ✅ แก้แล้ว (บางส่วน) | ป้ายเป็น `Length (analytical)`, `Clear length (physical)`, `Local axes (analytical line)`, CSV `Analytical length` · TS/Python คำนวณ dz ลำดับเดียวกันแล้ว · renderer ยังบวก offset เข้าพิกัดก่อน (มีผลเฉพาะภาพที่ระดับพิกัด ~10¹⁶ มม.) |
| m03 | ขนาดป้าย perspective / bubble ชิด | ✅ แก้แล้ว | ใช้ camera-space depth · ตัด floor 100 มม. ของ grid bubble |
| m04 | E2E คลิกตามสัดส่วนจอ | ✅ แก้แล้ว | DEV probe: `__cvFrames` (รอ scene วาด) และ `__cvToScreen` (คลิกตำแหน่งชิ้นส่วนจริง) · รันในเครื่องผ่าน 11/11 สองรอบติดกัน |
| m05 | autosave ไม่เก็บค่าวิวอย่างเดียว | ✅ แก้แล้ว | timer และ beforeunload เช็ก `dirty || viewDirty` (เตือนปิดหน้าเฉพาะเมื่อแก้โมเดล) |
| m06 | factor หน่วยกระจาย / DATA_SCHEMA เก่า | ✅ แก้แล้ว | summary ใช้ `UNIT_TABLE["volume"]["m³"]`, legacy γ ใช้ `toCanonical('density', γ, 'tonne/m³')` · DATA_SCHEMA เป็น v4 · `RENDER_SCALE` เป็น scale ของภาพ ไม่ใช่การแปลงหน่วยข้อมูล จึงคงไว้ |

## เทสต์ที่ให้หลักฐานไม่พอ (ตามรายงาน)
- `generateColumns` typeof → เปลี่ยนเป็นตรวจ defaults ของชิ้นส่วนที่ generator สร้างจริง
- เทสต์หมุน cardinal ใช้ `Math.abs` → ตรวจเวกเตอร์พร้อมเครื่องหมายเทียบกับแกน local z หลังหมุน
- validation contract ตรวจได้ทั้งสองฝั่งแต่ผ่านได้ถ้าผิดเหมือนกัน → เพิ่มค่าคาดหมายจากการตรวจมือใน `package01_5.test.ts` และ `test_regression_015.py` (เช่น +0.0625 m³)
- **ยังไม่ได้ทำ:** ตรวจพิกเซลหรือ projected bounds ของป้าย sprite ใน e2e — เสนอทำพร้อมงานภาพของ 01.6

## เรื่องที่ยังเปิดอยู่ (ไม่ได้อยู่ในขอบเขตแก้รอบนี้)
- กติกา ownership ของชิ้นส่วนข้ามหลายชั้น (เช่น เสาเข็มยาวผ่านหลายระดับ) ยังใช้จุดล่างสุดเป็นหลัก ควรทบทวนเมื่อออกแบบ schema ของเสาเข็มใน 01.6
- cardinal point สำหรับเสา และการคำนวณ centroid/shear center ของ Channel/Angle รอสูตรคุณสมบัติหน้าตัดเหล็ก (01.8)

## ผลทดสอบ
ดู [TEST_REPORT.md](../TEST_REPORT.md) หัวข้อ "Package 01.5 — แก้ตาม Independent Review"
