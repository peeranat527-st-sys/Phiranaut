# MODEL CONNECTIVITY AUDIT — CVP-BM-001 (Part 11)

วิธีตรวจ: `automation/independent_audit.py` (อ่านไฟล์โมเดลโดยตรงและไม่ import โค้ดของโปรแกรม) ใช้ merge tolerance 1 mm ของโปรแกรม และใช้ระยะ "สงสัย" 25 mm ตามข้อเสนอ D-21 (ยังไม่อนุมัติ ใช้แค่เพื่อคัดรายการ) ผลดิบอยู่ที่ `logs/independent-audit.json`

## 1. Node
| ตรวจ | ผล |
|---|---|
| Duplicate / coincident (≤ 1 mm) | 0 |
| Near-duplicate (≤ 25 mm) | 0 |
| Orphan / unconnected | 0 |
| Member ที่อ้าง node ไม่มีอยู่ | 0 |
| Grid reference | 188 / 367 node — node ที่สร้างจาก command line `column`/`beam` ด้วยพิกัด และ node ที่ roof generator สร้าง ไม่มี grid ref |
| Story reference | 111 node มี story; 256 node ไม่มี story (สร้างโดย roof generator) → เป็นสาเหตุของ BUG-03 |
| พิกัด XY เดียวกันแต่ต่างระดับ | 15 ตำแหน่ง (แนวเสาต่อเนื่อง ซึ่งตั้งใจ) |
| Node ที่ถูกรวมผิดตำแหน่ง / ข้อมูลหายหลังลบ | ไม่พบ (BM-12 undo/redo คืนค่าครบ) |

## 2. Member
| ตรวจ | ผล |
|---|---|
| Zero-length | 0 |
| Short (< 300 mm) | 25 — ท่อนที่ roof generator แบ่ง เช่น ring beam 160 mm (B-051 ฯลฯ) |
| Duplicate (node คู่เดียวกัน) | 0 (คานซ้ำ A1–B1 ที่ตั้งใจสร้าง ถูกโปรแกรมปฏิเสธ: "มีชิ้นส่วน B-051 ระหว่างจุดต่อนี้อยู่แล้ว") |
| **Overlapping (ซ้อนตามแนว)** | **2: C-045 อยู่ใน C-031, C-046 อยู่ใน C-032** (z 3.20→4.17) — BUG-01 |
| เสากลับทิศ (start สูงกว่า end) | 0 |
| Section / material ไม่ถูกต้อง | 0 |
| End offset / level offset | 0 ในโมเดลหลัก (ทดสอบ offset ใน session แยกไม่บันทึก: HAND_CALCULATION HC-10) |
| Cardinal point | คาน RC = 8, เหล็กหลังคา = 10 (ค่าที่ generator/โปรแกรมกำหนด), เสา = ไม่มี |
| Local axis (rotation) | 0 สำหรับ RC; หลังคา −0.436 rad (−25°) / 0.175 rad (10°) ตาม pitch |
| End release | 235 R-PIN (แป 218, ค้ำยัน 12, เสาดั้ง 5) จาก generator; RC ไม่มี release |

## 3. Connectivity groups
- 5 กลุ่ม: กลุ่มหลัก 675 member + {B-046} + {B-047} + {B-048, B-049} + {B-050}

## 4. รายการ T-junction (ปลาย member อยู่บน member อื่นโดยไม่มี node ร่วม)
| Node | อยู่บน | ตำแหน่งจาก start | Member ที่ node | สถานะ |
|---|---|---|---|---|
| N-048 | B-032 (คาน grid A ชั้น 2) | 1000 mm | B-046 | MISSING_CONNECTION (คานฝาก) |
| N-049 | B-047 | 1000 mm | B-046 | MISSING_CONNECTION |
| N-050 / N-051 | B-025 / B-027 | 2200 mm | B-047 | MISSING_CONNECTION |
| N-052 | B-028 | 2000 mm | B-048 | MISSING_CONNECTION |
| N-054 | B-039 | 2500 mm | B-049 | MISSING_CONNECTION |
| N-055 / N-056 | C-023 / C-024 (เสา) | 1600 mm | B-050 | MISSING_CONNECTION (ชานพัก) |
| N-289 | C-031 (เสา 2F→หลังคา) | 970 mm | ridge/rafter หลังคาโรงจอด + C-045 | **MISSING_CONNECTION + OVERLAP** (BUG-01) |
| N-294 | C-032 | 970 mm | ridge + C-046 | **MISSING_CONNECTION + OVERLAP** (BUG-01) |

## 5. กรณีตาม Part 11
| กรณี | พบที่ | สถานะ |
|---|---|---|
| คานฝากเข้ากลางคานหลัก | B-046…B-049 | MISSING_CONNECTION — ไม่มีคำสั่ง split (FG-04) |
| คานตัดกันกลางช่วง | ไม่มีในคาน RC | — |
| เสาตั้งบนคาน | เสาดั้งหลังคาปั้นหยา C-043/C-044 ตั้งบนหัวเสา C-035/C-038 (node ร่วม) | VALID_CONNECTIVITY |
| เสาเยื้องศูนย์ | ไม่มี | — |
| คานต่างระดับ | B-050 (+1.60) | MISSING_CONNECTION |
| คานยื่น | B-044 (ระเบียง x = 8) + B-045 ขอบ; B-043 ต่อเนื่องกับ B-042 ถึงเสาโรงจอด | VALID_CONNECTIVITY (โปรแกรมจัด Usage: Girder/Secondary) |
| ปลายสมาชิกอิสระ | ปลายแป 16 (overhang), ปลาย ridge หลังคาเพิง 2 | INTENTIONAL_FREE_END |
| แปพาดผ่านจันทันหลายตัว | generator แบ่งแปที่ทุกจันทัน (node ร่วม, R-PIN) | VALID_CONNECTIVITY |
| ค้ำยันตัดกัน | ค้ำยัน × ค้ำยัน 6 จุด, แป × ค้ำยัน 52 จุด ไม่มี node | REQUIRES ENGINEERING DECISION (ปกติไม่ต่อ) |
| สมาชิกหลังคาตัดกันแต่ไม่มีจุดต่อจริง | 58 จุดข้างบน | ไม่ควรเชื่อมอัตโนมัติ |

## 6. ข้อเสนอ: ตำแหน่งที่ต้องมี analytical joint / ไม่ควรเชื่อม / ต้องแบ่ง
- **ต้องแบ่งและเชื่อม:** B-032 @1.0 m, B-047 @1.0 m, B-025 และ B-027 @2.2 m, B-028 @2.0 m, B-039 @2.5 m, C-023 และ C-024 @1.6 m (ชานพัก)
- **ต้องแก้ที่ generator:** เสาดั้ง C-045/C-046 ไม่ควรถูกสร้างเมื่อมีเสาอยู่แล้ว ควรแบ่ง C-031/C-032 ที่ +4.17 แล้วต่อ ridge เข้ากับเสาแทน
- **ไม่ควรเชื่อม:** ค้ำยัน RB12 กับแปที่ตัดผ่าน (ต้องให้วิศวกรยืนยัน)
- ไม่เสนอ end release เพิ่มจากการแบ่งสมาชิก
