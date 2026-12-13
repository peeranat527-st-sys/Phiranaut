# ENGINEERING UNIT AUDIT — ระบบหน่วยทั้งโปรแกรม (2026-12-13)

Branch `feature/engineering-foundation-audit` (จาก `de789f9`) · ไม่แก้ schema

## 1. Unit contract (ปัจจุบัน)
| ปริมาณ | Canonical ที่เก็บในไฟล์/คำนวณ | ไฟล์ |
|---|---|---|
| Force | N | `web/src/core/units/units.ts:24`, `engine/civilverse_engine/units.py:16` |
| Length | mm | units.ts:23 |
| Stress / area load | MPa (= N/mm²) | units.ts:27 |
| Moment | N·mm | units.ts:30 |
| Area / Volume / Inertia | mm² / mm³ / mm⁴ | units.ts:31-35 |
| Mass | kg | units.ts:28 |
| **Density** | **kg/m³ (mass density)** — ข้อยกเว้นเดียวที่ไม่ใช่ N-mm · เก็บใน `Material.density` (`schema.ts:109`) | units.ts:33 |
| Line load | N/mm (= kN/m) | units.ts:37 |
| Angle | rad | units.ts:29 |

**ข้อสรุป:** density เป็นมวลต่อปริมาตร ไม่ใช่หน่วยน้ำหนัก · มวลเหล็กคำนวณที่ `web/src/core/model/mass.ts` (volume/1e9 × density จาก `UNIT_TABLE.volume['m³']`) ถูกต้องตามมิติ · ไม่มีที่ใดนำ density ไปใช้เป็นแรง

## 2. ผลตรวจ (หลักฐาน)
| # | ประเด็น | ผล | หลักฐาน |
|---|---|---|---|
| U-1 | kg ≠ kgf, tonne ≠ tf | ✅ อยู่คนละ dimension แปลงข้ามไม่ได้ | units.ts:12-14, contract `rejected` 4 เคส |
| U-2 | Standard gravity 9.80665 | ✅ ค่าเดียว ใช้เฉพาะนิยาม kgf/tf | units.ts:17 |
| U-3 | factor อยู่ในไฟล์หน่วยเท่านั้น (AGENTS.md ข้อ 7) | ⚠ พบ 2 จุดแปลง mm→m ด้วย `/1000` ตรง ๆ → **แก้แล้ว (F-02)** · `transform.ts` `/1000` เป็น render scale ไม่ใช่หน่วยวิศวกรรม (คงไว้ ระบุใน doc comment `transform.ts:7-9`) | `trusses.ts` (ข้อความเตือนระยะแป), `Viewport.tsx` (ป้ายระดับชั้น) |
| U-4 | ตารางหน่วย TS กับ Python ตรงกัน | ⚠ **ไม่มีเทสต์ข้ามภาษาเดิม** (ดูแลด้วยมือ) → **เพิ่มแล้ว** `samples/unit-contract.json` | `web/src/regression/unitContract.test.ts`, `engine/tests/test_unit_contract.py` |
| U-5 | หน่วยที่ Part 3 ต้องการแต่ไม่มี | ⚠ ไม่มี unit weight, subgrade modulus, spring, mass/length, mass/area, mass moment of inertia, ΔT, thermal expansion → **เพิ่มเป็น dimension แล้ว** (ไม่ใช่ display kind จึงไม่แก้ schema) | units.ts:39-52 |
| U-6 | Mass → Weight | ⚠ ไม่มีฟังก์ชัน → เพิ่ม `weightFromMass(kg, g)` / `unitWeightFromDensity(ρ, g)` **บังคับส่ง gravity** เพื่อแยกค่าแรงโน้มถ่วงสำหรับการวิเคราะห์ออกจากค่าคงที่ของหน่วย | units.ts:118-131, units.py |
| U-7 | เปลี่ยน display unit แล้ว geometry ไม่เปลี่ยน | ✅ ค่าในไฟล์เป็น canonical · `toInput`/`fromInput` แปลงที่ UI เท่านั้น (`web/src/ui/format.ts`) · มีเทสต์เดิม package01_3 | — |
| U-8 | Overflow / underflow / NaN | ✅ `checkResult` ปฏิเสธ (units.ts) · contract ทดสอบ 1e±300 ทุกหน่วย | — |
| U-9 | อุณหภูมิสัมบูรณ์ (°C ↔ K มี offset) | ❌ ไม่รองรับโดยตั้งใจ (ตารางรองรับเฉพาะตัวคูณ) · มีเฉพาะ ΔT | Pending |
| U-10 | ค่าในกฎหมายเขียน "กิโลกรัมต่อตารางเมตร" | ⚠ ต้องตีความเป็น kgf/m² (แรง) · Founder ตัดสิน D-03 | THAI_ENGINEERING_STANDARDS_REGISTER §L |

## 3. หน่วยที่รองรับหลังรอบนี้ (ทั้ง TS และ Python)
| Dimension | หน่วย | canonical |
|---|---|---|
| length | mm, cm, m | mm |
| area / volume / inertia | mm², cm², m² / mm³, cm³, m³ / mm⁴, cm⁴, m⁴ | |
| force | N, kN, kgf, tf | N |
| stress (รวม area load) | Pa, kPa, MPa, ksc, tf/m², kN/m², kgf/m² | MPa |
| moment | N·mm, N·m, kN·m, kgf·m, tf·m | N·mm |
| mass | kg, tonne | kg |
| density (mass) | kg/m³, tonne/m³ | kg/m³ |
| **unitWeight** (ใหม่) | N/mm³, kN/m³, kgf/m³, tf/m³ | N/mm³ |
| **subgradeModulus** (ใหม่) | N/mm³, kN/m³, kgf/cm³, tf/m³ | N/mm³ |
| forcePerLength | N/mm, N/m, kN/m, kgf/m, tf/m | N/mm |
| **massPerLength** (ใหม่) | kg/mm, kg/m, tonne/m | kg/mm |
| **massPerArea** (ใหม่) | kg/mm², kg/m², tonne/m² | kg/mm² |
| **translationalStiffness** (ใหม่) | N/mm, kN/m, kN/mm, kgf/cm, tf/m | N/mm |
| **rotationalStiffness** (ใหม่) | N·mm/rad, kN·m/rad, kgf·m/rad, tf·m/rad | N·mm/rad |
| **massMomentOfInertia** (ใหม่) | kg·mm², kg·m², tonne·m² | kg·mm² |
| **temperatureChange** (ใหม่ · ΔT เท่านั้น) | °C, K | °C |
| **thermalExpansion** (ใหม่) | 1/°C, 1/K | 1/°C |
| angle | rad, deg | rad |

unitWeight กับ subgradeModulus มีมิติเดียวกัน (F/L³) แต่แยก dimension เพื่อไม่ให้ใช้ผิดความหมาย · translationalStiffness กับ forcePerLength ก็เช่นกัน

## 4. ตรวจมือ (อยู่ในเทสต์)
- 1 kgf = 9.80665 N · 24 kN/m³ = 2.4e-5 N/mm³
- ρ = 2400 kg/m³ × 9.80665 = 23,535.96 N/m³ = 2.353596e-5 N/mm³ = 2400 kgf/m³ ✔
- 1,000 kg × 9.80665 = 9,806.65 N = 1 tf ✔ · ที่ g = 9.81 ได้ 9,810 N (ไม่ใช่ 1 tf — แยกค่าแรงโน้มถ่วงการวิเคราะห์)
- 1 kgf/cm³ = 9,806.65 kN/m³ · 1 tf·m/rad = 9.80665 kN·m/rad · 7.85 kg/m = 0.00785 kg/mm

## 5. Display kinds (ยังไม่เพิ่ม)
การเพิ่ม quantity kind ใหม่ (เช่น `unitWeight` ใน Units dialog) ต้องเพิ่ม key ใน `settings.units` ซึ่ง `DisplayUnitsSchema` (`schema.ts:42`) บังคับครบทุก kind → **ต้อง bump schema + migration** → เสนอใน Package 01.10 (FOUNDER_DECISION_REQUIRED D-05)

## 6. ผลทดสอบ
- `npx vitest run src/regression/unitContract.test.ts` ✅ 3/3 (สร้าง contract 33 หน่วย × 6 ค่า)
- `pytest tests/test_unit_contract.py` ✅ 428/428 · Python ได้ค่าเท่ากัน **ทุกบิต** (เทียบด้วย `==`)
