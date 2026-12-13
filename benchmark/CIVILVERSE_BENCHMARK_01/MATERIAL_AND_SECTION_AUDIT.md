# MATERIAL AND SECTION AUDIT — CVP-BM-001 (Part 07)

แหล่งข้อมูล: schema v8 (`web/src/core/model/schema.ts`), `core/units/units.ts`, Material/Section dialog และ `schedules/materials.csv`, `schedules/sections.csv`

## 1. หน่วยและการแปลง
หน่วยภายในคือ N, mm, MPa ตาม AGENTS.md ข้อ 7 — factor อยู่ที่ `core/units/units.ts` (g = 9.80665)

| หน่วย | รองรับในการแสดงผล | หมายเหตุ |
|---|---|---|
| mm, cm, m / mm², cm², m² / m³ | ใช่ | BM-14: 4.000 m ↔ 4000.0 mm, 0.3200 m³ ↔ 320 000 000 mm³ ถูกต้อง |
| kg (mass) | ใช่ | มวลเหล็ก "Mass (steel)" เป็น kg (mass) ไม่ใช่ kgf |
| kg/m, kg/m², kg/m³ | ใช่ (massPerLength, massPerArea, density) | แยกจากแรง |
| N, kN, kgf, tf | ใช่ (force) | kgf = 9.80665 N, tf = 9806.65 N — แยกจาก kg/tonne |
| MPa, ksc | ใช่ (stress) | ksc = 0.0980665 MPa |
| N/mm, kN/m | ใช่ (forcePerLength) | |
| kN/m², kN/m³ | ใช่ (stress/areaLoad, unitWeight) | |

การแยก Mass / Force / Mass density / Unit weight: **แยกเป็น dimension ต่างกัน — PASS** (ตรวจจากตาราง UNIT_TABLE; ไม่มี load ใน v8 จึงยังทดสอบ unit weight กับข้อมูลจริงไม่ได้)

## 2. คอนกรีต
| ข้อมูล | v8 | ในโมเดล |
|---|---|---|
| Grade | ไม่มี field แยก (ใช้ชื่อ) | "fc′ 240 ksc cylinder" ในชื่อ |
| fc′ | มี | 23.536 MPa |
| Cylinder / Cube strength | **MISSING** (ไม่มี field ระบุชนิดตัวอย่าง) | ระบุในชื่อเท่านั้น |
| E | มี | 22 801 MPa (SAMPLE) |
| Poisson | มี | 0.2 |
| Mass density | มี | 2400 kg/m³ |
| Unit weight | ไม่มี field (ต้องคำนวณ ρ·g) | — |
| Thermal expansion | มี | 1 × 10⁻⁵ /°C |
| Material standard / source | `source` (ข้อความ) | "SAMPLE DATA …" |
| Verification status | `sample` + `verification` record | sample = true, verification = null → UNVERIFIED |

## 3. เหล็กเสริม
| ข้อมูล | v8 |
|---|---|
| RB / DB / SR24 / SD40 / SD50 | สร้างได้เป็น material `rebar` (grade อิสระ); สร้าง SR24, SD40 แล้ว; SD50 สร้างได้แต่ไม่ได้สร้าง |
| fy, fu, E | มี |
| Diameter, cross-sectional area, mass per length | **NOT IMPLEMENTED** (ไม่มีวัตถุเหล็กเสริม) |
| Applicable standard | `source` ข้อความ — UNVERIFIED |

## 4. เหล็กรูปพรรณ
| Shape | v8 | ใช้ในโมเดล |
|---|---|---|
| SHS / RHS / CHS / lipped channel / channel / angle / H / I | มีใน SECTION_SHAPES | SHS, RHS, lipped channel |
| Fy, Fu, E, Poisson, density | มี (material steel) | SS400 SAMPLE |
| G | **NOT IMPLEMENTED** (ไม่เก็บ; คำนวณจาก E, ν ได้แต่โปรแกรมไม่แสดง) | |
| Area | มีเฉพาะใช้ภายในสำหรับปริมาณ/มวล (ไม่แสดงใน Properties) | ตรวจทางอ้อมผ่านมวล (HC-6…HC-9) |
| Ix, Iy, Ixy, J, section modulus, radius of gyration | **NOT IMPLEMENTED** | — |
| Mass per length | ไม่แสดงตรง ๆ (แสดงมวลต่อชิ้น) | |
| Local axis | มี (rotation, แสดง local axes ของชิ้นที่เลือก) | |
| Centroid / shear centre / cardinal point | cardinal point มี (8 สำหรับคาน RC, 10 สำหรับหลังคา); shear centre NOT IMPLEMENTED | |

## 5. หน้าตัดในโมเดล
| ID | ชื่อ | sample | source | ใช้ | หมายเหตุ |
|---|---|---|---|---|---|
| SEC-001…005 | C1, C2, B1, B2, B3 (RC rect) | **false** | "" (ว่าง) | 16/26/92/18/0 | Section dialog ตั้ง sample=false ให้หน้าตัดที่ผู้ใช้กรอกเอง — ค่าเป็น **Preliminary benchmark assumption** ไม่ใช่ verified (verification = null) |
| SEC-006…009 | RHS-100×50×2.3 / 3.2, C-100×50×20×2.3, SHS-75×75×3.2 | true | "SAMPLE — ขนาดที่ใช้ทั่วไปในตลาด ยังไม่ได้ตรวจกับ มอก. 1227 / 1228 / 107" | 240/53/218/5 | |
| SEC-010 | RB12 round bar | true | roof generator sample | 12 | ใช้ material SS400 (ไม่ใช่ rebar) |

**ข้อสังเกต:** ไม่มีการเปลี่ยนค่า sample → verified ใดในชุดนี้ ไม่มีการเพิ่มค่ากฎหมายลงในโปรแกรม
