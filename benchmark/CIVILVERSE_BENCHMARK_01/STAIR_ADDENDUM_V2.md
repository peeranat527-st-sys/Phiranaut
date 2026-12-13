# STAIR ADDENDUM — CVP-BM-001 v2 (Stage 04B)

**BENCHMARK MODEL · PRELIMINARY · NOT STRUCTURALLY VERIFIED · NOT FOR CONSTRUCTION**

Founder ขอให้ใส่โครงสร้างบันไดเข้าไปในโมเดล (หลังส่งชุดรีวิว v1 แล้ว) จึงทำเป็นเวอร์ชันใหม่โดยไม่แก้ v1:

| | v1 (ชุดรีวิวเดิม) | v2 (เพิ่มบันได) |
|---|---|---|
| ไฟล์ | `model/CVP-BM-001.cvp.json` (ไม่เปลี่ยน) | `model/CVP-BM-001_v2_stair.cvp.json` |
| วิธีสร้าง v2 | — | เปิด v1 ด้วย File › Open แล้วเพิ่มผ่าน UI (`automation/stage-04b-stair.mjs`) |
| Node / Member / Slab / Section | 367 / 680 / 17 / 10 | 371 / 683 / 18 / 11 |
| Validation | E0 W7 I5 | E0 W8 I5 |

ID ของวัตถุเดิมทั้งหมดไม่เปลี่ยน รายงานอื่นในชุดนี้ยังอ้าง v1

## วิธีแทนบันได (เนื่องจาก v8 ไม่มี stair object และไม่มี inclined slab)
| วัตถุ | สร้างด้วย | รายละเอียด |
|---|---|---|
| Section **ST1 RC stair waist strip 1000x150** | Assign › Section (rect b 1000, h 150, คอนกรีต SAMPLE) | ความกว้างช่วงบันได × ความหนาท้องบันได (ST1 ตาม Part 09) |
| B-591 ขั้นบันไดช่วง 1 | Column/Beam by Coordinates | (0.5, 5.0, 0.00) → (0.5, 7.0, 1.60) — 9 ลูกตั้ง, ยาว 2.561 m, ชัน 38.7° |
| B-592 แถบชานพัก | Column/Beam by Coordinates | (0.5, 7.0, 1.60) → (1.7, 7.0, 1.60) — ใช้ node ร่วมกับปลายขั้นบันไดทั้งสองช่วง |
| B-593 ขั้นบันไดช่วง 2 | Column/Beam by Coordinates | (1.7, 7.0, 1.60) → (1.7, 5.0, 3.20) |
| SL-018 พื้นชานพัก | Model › Slab (GROUND-FLOOR, offset +1600 mm, 150 mm) | X 0–2.2 × Y 7–8, top +1.600 |

- **นี่คือ analytical-equivalent representation (คานเอียงแทนท้องบันได)** ไม่ใช่วัตถุบันได ไม่มีลูกตั้ง/ลูกนอนในโมเดล และไม่ใช่การใช้พื้นแนวราบแทนแผ่นบันได
- ชานพักเป็นพื้นแนวราบซึ่งตรงกับลักษณะจริงของชานพัก
- FG-01 (stair / inclined slab object) ยังเป็น Feature gap

## ผลตรวจ
| ตรวจ | ผล |
|---|---|
| ความยาว B-591 | โปรแกรม 2.561 m = √(2.0² + 1.6²) = 2.5612 → **PASS** |
| ปริมาตร B-591 | โปรแกรม 0.3842 m³ = 1.0 · 0.15 · 2.5612 = 0.38419 → **PASS** |
| SL-018 | net 2.20 m², concrete 0.3300 m³ = 2.2 · 0.15 → **PASS** |
| Connectivity ภายในบันได | B-591, B-592, B-593 ใช้ node ร่วมกัน → VALID_CONNECTIVITY |
| บันได → โครงหลัก | **ไม่ต่อ** (กลุ่มแยกที่ 6, DISCONNECTED_GROUPS "6 กลุ่ม, นอกกลุ่มหลัก 8 ชิ้น") |
| ปลายบน B-593 (1.7, 5.0, 3.20) | อยู่บนคาน B-046 ที่ 1.70 m แต่ไม่มี node ร่วม (T-junction) → MISSING_CONNECTION — ต้องแบ่ง B-046 (ไม่มีคำสั่ง split: FG-04 / BUG-05) และ B-046 เองก็ลอยอยู่ |
| ปลายล่าง B-591 (0.5, 5.0, 0.00) | ไม่มีคานรับ (วางบนพื้น GF SL-003 ที่ −0.05 โดยไม่มี analytical link) → MISSING_CONNECTION; ข้อเสนอ: คานรับตีนบันไดบน GF หรือ footing ซึ่งก็ต้องใช้ split เช่นกัน |
| ชานพัก | SL-018 อยู่ชิดคาน B-050 (y = 8) แต่ slab ไม่ใช่ analytical element; validation เตือน SLAB_EDGE_UNSUPPORTED (ขอบ 2 ด้าน) ถูกต้อง |
| Structural Usage ของโปรแกรม | B-591 = "Unsupported (ไม่มีจุดรองรับ)" สอดคล้องกับผลตรวจ |

## ความเสี่ยงการนับซ้ำ
- แถบชานพัก B-592 (0.18 m³) ซ้อนกับพื้นชานพัก SL-018 (0.33 m³) → ปริมาณ gross ของชานพักนับซ้ำ 0.18 m³
- ถ้าจะใช้ปริมาณต้องเลือกนับอย่างใดอย่างหนึ่ง

## Load path บันได (v2)
| ขั้น | สถานะ |
|---|---|
| ท้องบันได → ขั้นบันได (คานเอียง ST1) | UNSUPPORTED_MODELLING_METHOD (เป็นตัวแทนเชิงเท่า ไม่ใช่ plate/slab) |
| ขั้นบันได → ชานพัก | VALID_CONNECTIVITY |
| ชานพัก → คาน B-050 | MISSING_CONNECTION |
| ขั้นบันได → คานชั้น 2 / ตีนบันได GF | MISSING_CONNECTION |

## ไฟล์ที่เกี่ยวข้อง
- **โมเดล:** `model/CVP-BM-001_v2_stair.cvp.json`
- **ผลตรวจอิสระ:** `logs/v2-stair/` (independent-audit.json + CSV)
- **ผลจากโปรแกรม:**
  - `logs/stage-04b-stair-result.txt`
  - `logs/validation-v2-stair.txt`
- **ภาพหน้าจอ:**
  - `screenshots/Stair-3D-GF-filter.png`
  - `screenshots/Stair-Side-GF-filter.png`
  - `screenshots/stage-04b-stair-iso.png`
