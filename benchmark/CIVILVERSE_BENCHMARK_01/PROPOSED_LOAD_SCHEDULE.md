# PROPOSED LOAD SCHEDULE — CVP-BM-001 (Part 13)

**PROPOSAL ONLY — ไม่ได้ป้อนเข้าโปรแกรม (Loads = Coming Soon) — ไม่มีผลรวมโหลด — ไม่ใช่ข้อมูลออกแบบ**

กติกา: ค่าที่ไม่มีเอกสารอ้างอิงที่ตรวจแล้ว = **PENDING** (ไม่ใส่ 0); หน่วยต้นฉบับ kg/m² แปลงเป็นหน่วยภายในด้วย g = 9.80665 m/s² (STANDARD_GRAVITY ใน `core/units/units.ts`): 1 kgf/m² = 9.80665 × 10⁻⁶ N/mm²

แหล่งค่า LL: brief Master 03A Part 08 อ้าง **กฎกระทรวงกำหนดการออกแบบโครงสร้างอาคาร … พ.ศ. 2566 ข้อ 11** (ratchakitcha 140A054N…, SHA-256 488f6315…) — สถานะ **Research Reference**: Claude Code **ไม่ได้ตรวจตัวเอกสารซ้ำในรอบ Benchmark นี้** จึงเป็น UNVERIFIED จนกว่าจะตรวจข้อความ ฉบับแก้ไข และสถานะบังคับใช้

## A. Structural self weight (โปรแกรมยังคำนวณ self weight ไม่ได้)
| Load ID | Category | Source object | Receiving | Magnitude | Unit | Source / status |
|---|---|---|---|---|---|---|
| SW-01 | เสา RC | C-001…C-042 | ตัวเอง | PENDING (ปริมาตรมีแล้ว: QUANTITY_VERIFICATION; ρ ของคอนกรีตเป็น SAMPLE 2400) | kN | REQUIRES verified density/unit weight |
| SW-02 | คาน RC | B1/B2 | ตัวเอง | PENDING | kN/m | เช่นเดียวกัน |
| SW-03 | พื้น RC | SL-001…017 | คาน (ยังไม่มีการกระจาย) | PENDING | kN/m² | เช่นเดียวกัน |
| SW-04 | บันได | — (ไม่มีวัตถุ) | — | PENDING | — | ไม่มีโมเดล |
| SW-05 | โครงหลังคาเหล็ก | 528 member | ตัวเอง | PENDING (มวล 2163 kg จากหน้าตัด SAMPLE) | kN | section SAMPLE |

## B. Architectural dead load — ทั้งหมด PENDING (ไม่มีแหล่งอ้างอิงที่ตรวจแล้วใน repository)
| Load ID | รายการ | Receiving object (เสนอ) | Magnitude | Status |
|---|---|---|---|---|
| DL-01 | ผนังก่ออิฐ (W1/W2/W3) | คานใต้ผนังตาม A-101/A-102 | PENDING | ไม่มี wall object, ไม่มีค่าอ้างอิง |
| DL-02 | ปูนฉาบ | ผนัง | PENDING | — |
| DL-03 | กระเบื้องปูพื้น | พื้นทุกแผ่น | PENDING | — |
| DL-04 | วัสดุปรับระดับ (screed 50 mm GF) | SL-001…006 | PENDING | ความหนามาจากสมมติฐาน B3; ไม่มี unit weight ที่ตรวจแล้ว |
| DL-05 | ฝ้าเพดาน | พื้นชั้น 2 / ring beam | PENDING | — |
| DL-06 | กระเบื้องหลังคา | แป | PENDING | — |
| DL-07 | ฉนวนกันความร้อน | แป/จันทัน | PENDING | — |
| DL-08 | วัสดุตกแต่ง | — | PENDING | — |
| DL-09 | ราวกันตกระเบียง | B-044/B-045 | PENDING | — |
| DL-10 | ประตู/หน้าต่าง | รวมในผนัง | PENDING | — |

## C. Permanent equipment — ทั้งหมด PENDING
| Load ID | รายการ | Receiving | Magnitude | Status |
|---|---|---|---|---|
| EQ-01 | เครื่องปรับอากาศ (CDU) | ไม่กำหนดตำแหน่ง | PENDING | ไม่ได้กำหนดใน brief |
| EQ-02 | งานไฟฟ้า | — | PENDING | — |
| EQ-03 | งานประปา | — | PENDING | — |
| EQ-04 | ถังเก็บน้ำ | ไม่ได้กำหนด | PENDING / NOT APPLICABLE จนกว่าจะกำหนด | — |

## D. Live load (ค่าจาก brief — UNVERIFIED)
| Load ID | พื้นที่ | Receiving slab | Original (kg/m²) | Internal (N/mm²) | Clause | Applicability | Status |
|---|---|---|---|---|---|---|---|
| LL-01 | ห้องต่าง ๆ บ้านพักอาศัย | SL-001…006, 010…015 | 200 | 1.961 × 10⁻³ | กฎกระทรวง 2566 ข้อ 11 | บ้านพักอาศัย | UNVERIFIED |
| LL-02 | ห้องน้ำ | SL-016 (2F), GF ใน SL-006 | 200 (ใช้กลุ่ม "ห้องต่าง ๆ") | 1.961 × 10⁻³ | ข้อ 11 | ต้องยืนยันว่าห้องน้ำอยู่ในกลุ่มนี้ | UNVERIFIED |
| LL-03 | บันได | (ไม่มีวัตถุ) | 200 | 1.961 × 10⁻³ | ข้อ 11 ("ระเบียงและบันได") | บ้านพักอาศัย | UNVERIFIED — ไม่มีที่รับ |
| LL-04 | ระเบียง | SL-017 | 200 | 1.961 × 10⁻³ | ข้อ 11 | บ้านพักอาศัย | UNVERIFIED |
| LL-05 | โรงจอดรถ (รถยนต์นั่ง ≤ 7 คน) | SL-007 (SOG) | 300 | 2.942 × 10⁻³ | ข้อ 11 | SOG ถ่ายลงดินโดยตรง ต้องทบทวนว่าจำเป็นต่อโครงหรือไม่ | UNVERIFIED |
| LL-06 | หลังคา | หลังคาปั้นหยา + โรงจอด (ผ่านแป) | 50 | 4.903 × 10⁻⁴ | ข้อ 11 | หลังคาเหล็ก | UNVERIFIED |
| LL-07 | ดาดฟ้า | — | 200 | — | ข้อ 11 | **NOT APPLICABLE** (ไม่มีดาดฟ้า) | — |
| LL-08 | กันสาดคอนกรีต | — | 100 | — | ข้อ 11 | NOT APPLICABLE (ไม่มีกันสาด) | — |
| LL-09 | บันไดหนีไฟ | — | 400 | — | ข้อ 11 | NOT APPLICABLE (บ้านเดี่ยว 2 ชั้น) | — |

## E. Environmental load — ทั้งหมด PENDING
| Load ID | รายการ | Status |
|---|---|---|
| EN-01 | Wind | PENDING — ต้องใช้มาตรฐานแรงลม (ยังไม่ได้รวบรวม/ตรวจ) |
| EN-02 | Earthquake | PENDING — กฎกระทรวงแผ่นดินไหว 2564 และประกาศ มท. 2564 เป็น Research Reference; ยังไม่ได้ตรวจว่าบ้านหลังนี้อยู่ในบังคับหรือไม่ (ขึ้นกับพื้นที่) |
| EN-03 | Rain / น้ำขัง | PENDING — หลังคาลาด 25°/10° ความเสี่ยงน้ำขังต่ำ ต้องทบทวน |

## ความเสี่ยงนับน้ำหนักซ้ำ
1. **เหล็กเสริม + คอนกรีต**: ρ 2400 ของ "RC" อาจรวมเหล็กเสริมแล้ว — ห้ามบวกมวลเหล็กเสริมซ้ำ (material SD40/SR24 อยู่ใน library แต่ไม่ได้ผูกกับ member)
2. **ปริมาตรซ้อนที่จุดต่อ** เสา–คาน–พื้น: ปริมาณของโปรแกรมและ independent เป็น GROSS (ไม่หักส่วนซ้อน) — ห้ามใช้เป็น self weight ตรง ๆ
3. **BUG-01**: เสาดั้ง C-045/C-046 ซ้อนในเสา C-031/C-032 → มวลเหล็กนับเพิ่มซ้อนกับเสา RC
4. Screed GF 50 mm อยู่ในระยะ level offset — ถ้ารวมเป็น DL-04 แล้วห้ามรวมในความหนาพื้น
