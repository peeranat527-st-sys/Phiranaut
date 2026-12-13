# PROJECT INFORMATION — CVP-BM-001

**BENCHMARK MODEL · PRELIMINARY MEMBER SIZES · NOT STRUCTURALLY VERIFIED · NOT FOR CONSTRUCTION**

## 1. ข้อมูลโครงการ (ตามที่กรอกใน New Project dialog)
| Field | ค่าในโปรแกรม |
|---|---|
| Name | CIVILVERSE PRO BENCHMARK PROJECT 01 — TWO-STOREY RESIDENTIAL HOUSE |
| Number | CVP-BM-001 |
| Description | BENCHMARK MODEL · PRELIMINARY MEMBER SIZES · NOT STRUCTURALLY VERIFIED · NOT FOR CONSTRUCTION. Benchmark assumptions only (Master Prompt 03A); sizes are not designed; materials are sample data. |
| Client | — (benchmark, no client) |
| Location | Thailand (hypothetical housing-estate lot) |
| Engineer | — (not engineer-verified) |
| Status field | v8 ไม่มี field "status" แยก → ใส่ข้อความสถานะไว้ใน Description (ตามที่ brief อนุญาต) |
| Display units | preset SI (kN, m, MPa); หน่วยภายใน N, mm, MPa (ไม่เปลี่ยน) |
| Merge tolerance | 1 mm (ค่า default) |

## 2. Grid (Model › Grid)
| แกน | Label | พิกัด (m) | ชนิด | เหตุผล |
|---|---|---|---|---|
| X | A / B / C | 0 / 4.00 / 8.00 | หลัก | ตาม brief |
| X | S | 2.20 | รอง | ขอบช่องบันได (กว้าง 2 × 1.0 m + 0.2) |
| X | P | 5.60 | รอง | ขอบโรงจอดรถ / ระเบียง (โรงจอด 2 คัน กว้าง 5.6 m) |
| Y | 1 / 2 / 3 / 4 | 0 / 4.00 / 8.00 / 12.00 | หลัก | ตาม brief |
| Y | CP | −5.50 | รอง | ขอบหน้าโรงจอดรถ (ความลึกจอด 5.5 m) |
| Y | BL | −1.50 | รอง | ปลายระเบียงยื่น 1.5 m / ชานหน้าบ้าน |
| Y | ST | 5.00 | รอง | ขอบช่องเปิดบันไดชั้น 2 |
| Y | WB | 10.50 | รอง | ผนังห้องน้ำ / ห้องเก็บของ |
| Y | LD | 14.00 | รอง | ลานซักล้างหลังบ้าน |

## 3. Story / Level (Model › Story)
| Story | Elevation (m) | ความหมาย |
|---|---|---|
| BASE-SUPPORT | −1.000 | ระดับหลังฐานราก (สมมติ) = โคนตอม่อ = ระดับจุดรองรับ Mode A |
| GROUND-FLOOR | 0.000 | GF FFL ±0.00 (SSL พื้นโครงสร้าง −0.05 ผ่าน slab level offset) |
| SECOND-FLOOR | 3.200 | 2F FFL = SSL +3.20 |
| ROOF-SUPPORT | 6.400 | หลังคานรับหลังคา (ring beam) |
| (ไม่มี story) | Ridge +8.265 | จากเรขาคณิต 6.40 + 4.00·tan 25° (สร้างโดย roof generator) |
| (ไม่ได้สร้าง) | Reference ground −0.45 | ไม่มีวัตถุ "ระดับดิน" ใน v8 บันทึกใน `architectural-reference/S-02_LEVEL_SCHEDULE.csv` |

ระดับที่แยกกัน: FFL (story), SSL (story + slab level offset), beam top (= story line, cardinal point default ของโปรแกรม), support level (BASE-SUPPORT −1.00), ring beam top (+6.40), eave +6.027, ridge +8.265 — ดู `S-02_LEVEL_SCHEDULE.csv`

## 4. ขนาดหน้าตัดเบื้องต้น (Part 09 — สมมติฐานเพื่อทดสอบ workflow ไม่ใช่ผลออกแบบ)
| Mark | ขนาด | ใช้ที่ | จำนวน member |
|---|---|---|---|
| C1 | RC 250×250 | เสาโรงจอดรถ (GF, 2F), เสาชั้น 2 → หลังคา | 16 |
| C2 | RC 300×300 | ตอม่อ BASE→GF, เสา GF→2F (หลัก + P1) | 26 |
| B1 | RC 200×400 | คานคอดิน, คานโรงจอด, คานระเบียง, คานรอง, ring beam หลังคา | 92 (รวมชิ้นที่ roof generator แบ่ง) |
| B2 | RC 200×450 | คานชั้น 2 บน grid หลัก | 18 |
| B3 | RC 250×500 | สร้างไว้ใน library แต่ **ไม่ได้ใช้** (ไม่มีช่วงที่ต้องการ) — ใช้ใน BM-02 | 0 |
| S1/S2/S3 | พื้น 120 mm | พื้นทั่วไป / ห้องน้ำ (drop −100) / ระเบียง (drop −100) | 14 |
| SOG | พื้นบนดิน 100 mm | โรงจอดรถ, ชานหน้าบ้าน, ลานซักล้าง (สมมติ ไม่อยู่ใน Part 09) | 3 |
| ST1 | บันได waist 150 mm | **สร้างไม่ได้** (ไม่มี stair/inclined slab ใน v8) | 0 |
| Roof | RHS-100×50×2.3 / ×3.2, C-100×50×20×2.3, SHS-75×75×3.2, RB12 | หน้าตัดตัวอย่างของ roof generator (SAMPLE) | 528 |

## 5. จำนวนวัตถุของโมเดลหลัก (นับจากไฟล์โดย independent script = ตัวเลข status bar ของโปรแกรม)
| วัตถุ | จำนวน |
|---|---|
| Grid | 5 X + 9 Y |
| Story | 4 |
| Node | 367 (มี grid reference 188, ไม่มี story 256 = node ที่ roof generator สร้าง) |
| Column | 47 (RC 42 + เสาดั้งเหล็ก 5) |
| Beam | 633 (RC 110 + เหล็กหลังคา 523) |
| Slab / Opening | 17 / 1 |
| Material / Section | 4 / 10 |
| Member ที่มี end release | 235 (R-PIN: แป 218, ค้ำยัน 12, เสาดั้ง 5 — ทั้งหมดจาก roof generator) |
| Node ที่มี restraint (support) | 0 — ไม่มี UI กำหนด support ใน v8 |
| Footing / Pile | 0 (Mode A; ทดลองเครื่องมือ Foundation ในสำเนา BM-21) |
| Validation (โปรแกรม) | error 0 · warning 7 · info 5 |
