# MODEL VALIDATION REPORT — CVP-BM-001

แหล่งข้อมูล: Analyze › Validation Results ของโปรแกรม (`logs/validation-dialog.txt`, `screenshots/Validation.png`) เทียบกับ independent audit (`logs/independent-audit.json`)

## 1. ผล validation ของโปรแกรม: error 0 · warning 7 · info 5
| Code | Object | การประเมินของ Benchmark |
|---|---|---|
| DISCONNECTED_MEMBER | B-046 | **ถูกต้อง** — คานขอบช่องบันได ปลายตกกลางคาน B-032 และกลาง B-047 |
| DISCONNECTED_MEMBER | B-047 | **ถูกต้อง** — ปลายตกกลาง B-025 / B-027 |
| DISCONNECTED_MEMBER | B-050 | **ถูกต้อง** — คานชานพัก ปลายตกกลางความสูงเสา C-023 / C-024 |
| DISCONNECTED_GROUPS | 5 กลุ่ม, 5 ชิ้นนอกกลุ่มหลัก | **ถูกต้อง** — รวม B-048/B-049 (ต่อกันเองจึงไม่ขึ้นเป็น DISCONNECTED_MEMBER รายตัว) |
| SLAB_ON_GROUND_ABOVE_BASE | SL-007/008/009 | **ถูกต้องตามกฎ** แต่ในโมเดล Mode A ที่มี story ฐานอยู่ใต้ GF เตือนทุก SOG (MINOR: BUG-08) |
| SAMPLE_MATERIAL ×4, SAMPLE_SECTION ×1 (5 รายการ) | MAT-001…004, หน้าตัดหลังคา 5 | ถูกต้อง |

## 2. สิ่งที่ independent audit พบแต่ validation ไม่แจ้ง
| รายการ | จำนวน | ผล |
|---|---|---|
| ปลาย member อยู่บนช่วงของ member อื่นโดยไม่มี node ร่วม (T-junction) | 10 | 8 รายการเป็นของ member ลอย (ถูกแจ้งทางอ้อม), **2 รายการไม่ถูกแจ้งเลย**: ridge node N-289/N-294 ของหลังคาโรงจอดอยู่บนเสา C-031/C-032 → BUG-01 |
| Member ซ้อนกันตามแนวเดียว (collinear overlap) | C-045⊂C-031, C-046⊂C-032; (build รอบแรก B-042/B-043) | **ไม่แจ้ง** → BUG-02 |
| แป × ค้ำยัน ตัดกันโดยไม่มี node (ระยะ ≤ 25 mm) | 58 | ไม่แจ้ง — อาจตั้งใจ (ค้ำยันอยู่ใต้แป) ต้องให้วิศวกรตัดสิน |
| Member สั้น < 300 mm | 25 | ไม่แจ้ง — เป็นท่อน ring beam / แป ที่ roof generator แบ่งตามตำแหน่งจันทันพราง (เช่น 160 mm) เป็นเรขาคณิตที่ถูกต้อง แต่ควรมี info |
| Node ซ้ำ / ใกล้ซ้ำ (≤ 25 mm) / orphan / member ศูนย์ความยาว / pair ซ้ำ / เสากลับทิศ / อ้างอิง section-material ผิด | 0 ทุกข้อ | ตรงกับโปรแกรม |

## 3. Validation หลังการแก้ไข (BM, `logs/bm-validation-readout.json`)
| Test | Warning | ข้อสังเกต |
|---|---|---|
| BM-04 story 3.2→3.5 | 7 (เท่าเดิม) | หลังคาโรงจอดบิดเบี้ยว **โดยไม่มีการเตือน** (BUG-03) |
| BM-05 ย้าย grid B | 19 | +12 SLAB_EDGE_UNSUPPORTED (พื้นไม่ย้ายตาม grid) — หลังคาปั้นหยาบิดเบี้ยว **โดยไม่มีการเตือน** (BUG-04) |
| BM-06 ย้ายเสา | 8 | +DISCONNECTED_MEMBER C-021 (แจ้งถูกต้อง) |
| BM-10 member material ≠ section material | 7 | ไม่แจ้ง (BUG-07) |
| BM-11 Copy to Stories | 8 | +DISCONNECTED_MEMBER B-591 (แจ้งถูกต้อง) |
| BM-20 ลบเสาที่มีคานต่อ | 7 | ไม่มีการยืนยันก่อนลบ / ไม่เตือน (BUG-06) |

Console error ของ browser ตลอดการทดสอบ: **0** (`logs/browser-console-*.txt`)
