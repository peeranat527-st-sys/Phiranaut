# MODEL MODIFICATION TESTS — BM-01…BM-21 (Part 15)

## วิธีทดสอบ
ทุกกรณีเริ่มจาก `model/CVP-BM-001.cvp.json` ที่เปิดใหม่ทุกครั้งผ่าน File › Open (ต้นฉบับไม่ถูกเขียนทับ) จากนั้นแก้ผ่าน UI แล้ว export ผลเป็น `model/bm/BM-xx.cvp.json`

แหล่งข้อมูลที่ใช้:
- สคริปต์: `automation/modification-tests.mjs` และ `bm21-foundation.mjs`
- ผลการทดสอบ: `logs/modification-results.json`
- ผล validation ของแต่ละไฟล์: `logs/bm-validation-readout.json`
- ผลกระทบทางเรขาคณิต: ตรวจจากไฟล์ผลลัพธ์ด้วย Python

เวลา automation รวม BM-01…20 = 171.2 s (ไม่ใช่เวลาผู้ใช้จริง)

| BM | การแก้ไข (ทาง UI) | ผลที่เห็น | อัปเดตอัตโนมัติ | ต้องทำด้วยมือ / ไม่รองรับ | Validation W | ผล |
|---|---|---|---|---|---|---|
| 01 | เสา C1 → C2: เลือก C-031 → "ทั้งโครงการ" (Select All Instances 16 ชิ้น) → Section C2 | C1 16→0, C2 26→42 | ปริมาตร/schedule | — | 7 | PASS |
| 02 | คาน B1 → B3 250×500 (92 ชิ้น) | B1 92→0, B3 0→92 | ปริมาตร | ring beam ที่ generator แบ่งก็เปลี่ยนตาม (ตั้งใจ) | 7 | PASS |
| 03 | พื้น SL-001 120 → 150 mm (Properties) | Concrete 1.92→2.40 m³, ไฟล์ thickness 150 | ปริมาตร | ระดับคานไม่เปลี่ยน (ถูก: SSL คงที่) | 7 | PASS |
| 04 | SECOND-FLOOR 3.20 → 3.50 m | ย้าย 31 node + 8 พื้น; Story height ROOF = 2.900 | node ของ story, พื้น | **หลังคาโรงจอด (node ไม่มี story) ไม่ย้าย**: เสาดั้ง C-045 เริ่ม 3.50 แต่ปลายค้าง 4.17, จันทันปลายต่ำต่อหัวเสาที่ย้ายไป 3.50 → ลาดไม่เท่าเดิม, T-junction 10→12 — **ไม่มีการเตือน** | 7 | **FAIL → BUG-03** |
| 05 | Grid B 4.00 → 4.50 m (Grid dialog) | "ย้ายจุดต่อ 33 จุดตามกริด" รวม node หลังคาที่ x = 4 | node ทุกระดับที่ x = 4.0 (รวม ridge/ดั้งหลังคา) | **พื้นไม่ย้ายตาม** (12 × SLAB_EDGE_UNSUPPORTED เตือนถูก) — **หลังคาปั้นหยาบิดเบี้ยว**: อกไก่ย้ายไป x 4.5 ตะเฆ่ทำมุม 31.6°/110.6° แทน 45° — **ไม่มีการเตือนสำหรับหลังคา** | 19 | **FAIL → BUG-04** |
| 06 | ย้ายเสา C-021 (B/2 GF→2F) ΔX +0.30 (Edit › Move) | สร้าง node ใหม่ 2 จุด เสาหลุดจากคาน | — | คานไม่ตามเสา (ไม่มี move-with-connectivity) — เตือน DISCONNECTED_MEMBER C-021 ถูกต้อง | 8 | PASS (พฤติกรรม Move) / UX gap FG-09 |
| 07 | เพิ่มช่องเปิด 0.6×0.6 ใน SL-001 | OP-002, net 16.00→15.64, concrete 1.8768 | net area, ปริมาตร | — | 7 | PASS |
| 08 | เปลี่ยน pitch หลังคา 25° → 30° | Properties ไม่มี field pitch; สร้างใหม่ทับถูกปฏิเสธ "มีชิ้นส่วน C-043 อยู่ที่ตำแหน่งดั้งแล้ว" | — | **NOT SUPPORTED** (ต้องลบหลังคา 400+ ชิ้นแล้วสร้างใหม่) | 7 | NOT SUPPORTED → FG-06 |
| 09 | แป C-100 → RHS-100×50×2.3 (218 ชิ้น) | C 218→0, RHS2.3 240→458 | มวล | — | 7 | PASS |
| 10 | คัดลอก material คอนกรีต (Copy) → กำหนดให้ C-016 | MAT-005 "(สำเนา)" sample=true; C-016 ใช้ MAT-005 แต่ section SEC-002 ยังอ้าง MAT-001 | — | **ไม่เตือนว่า member material ≠ section material** | 7 | PASS (ทำได้) / BUG-07 |
| 11 | Copy to Stories: B-049 (2F) → ROOF-SUPPORT | B-591 ใหม่ 1 ชิ้น + 2 node | — | สำเนาลอย (ต้นฉบับลอยอยู่แล้ว) เตือนถูกต้อง | 8 | PASS |
| 12 | ลบ C-021 → Undo → Redo | Columns 47→46→47→46 | ครบ | — | 7 | PASS |
| 13 | Save (export) → reload หน้า → Open ไฟล์ที่ save | title / จำนวนวัตถุตรง; `BM-13.cvp.json` = ต้นฉบับ | — | — | 7 | PASS |
| 14 | Display units SI(kN,m) → SI(N,mm) | 4.000 m → 4000.0 mm; 0.3200 m³ → 320 000 000 mm³ | ทุกช่อง | — | 7 | PASS |
| 15 | เปลี่ยน support | Node Properties "Restraint none (Package 02)" | — | **NOT SUPPORTED** | 7 | NOT SUPPORTED → FG-03 |
| 16 | เปลี่ยน release | Member "End release none/R-PIN (Package 02)" read-only | — | **NOT SUPPORTED** | 7 | NOT SUPPORTED → FG-03 |
| 17 | แบ่งคาน B-032 แล้วตรวจจุดต่อ | ไม่มีคำสั่ง split/divide ในเมนูหรือ Properties | — | **NOT SUPPORTED** | 7 | NOT SUPPORTED → FG-04 |
| 18 | พื้นห้องน้ำ SL-016 level offset −100 → −150 | Top of slab 3.050 m | ระดับพื้น | คานรอบห้องน้ำไม่ลดตาม (ถูก: คานแยกวัตถุ) | 7 | PASS |
| 19 | ย้ายผนัง | ไม่มีวัตถุผนัง (Model › Wall = Coming Soon) | — | **NOT SUPPORTED** | 7 | NOT SUPPORTED → FG-02 |
| 20 | ลบเสา C-021 ที่มีคานต่อ | ลบทันที **ไม่มีการยืนยัน/เตือน**; คานคงอยู่ (ยังต่อเนื่องผ่าน node) | — | ไม่บอกผลกระทบต่อการรองรับคาน | 7 | PASS (ทำงาน) / BUG-06 |
| 21 (เพิ่ม) | Model › Foundation, ค่า default SAMPLE (pile cap, เข็มตอก 220, 12 m, 4 ต้น) ที่โคนเสาทั้งหมด | 15 ฐานราก 1.1×1.1×0.6 m, 60 เข็ม, หลังฐาน −1.00 | — | ไม่สร้าง restraint ให้โครงบน; ไม่มีกำลังเข็ม | 7 | PASS (geometry) — ค่า SAMPLE ไม่ใช่การออกแบบ |

## สรุป
- PASS 13 กรณี (01, 02, 03, 06, 07, 09, 10, 11, 12, 13, 14, 18, 20)
- FAIL 2 กรณี (04, 05): **แก้แล้วข้อมูลผิดเงียบ ๆ** ในหลังคาที่ generator สร้าง
- NOT SUPPORTED 5 กรณี (08, 15, 16, 17, 19)
- BM-21: ใช้งานได้ในระดับ geometry

**อะไรเสี่ยงทำให้ผลวิเคราะห์เก่าไม่ถูกต้อง (เมื่อมี solver):**
- BM-04 และ BM-05: เรขาคณิตหลังคาเปลี่ยนโดยไม่เตือน
- BM-01, 02, 03, 09: section หรือความหนาเปลี่ยน ทำให้ผลวิเคราะห์ใดที่มีอยู่ต้องถูก invalidate
- v8 ยังไม่มีผลวิเคราะห์ให้ invalidate
