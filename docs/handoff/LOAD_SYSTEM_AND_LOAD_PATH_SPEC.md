# LOAD SYSTEM AND LOAD PATH SPEC (สเปก · Package 02 และ 01.15 · ยังไม่พัฒนา)

> ต่อยอดจาก `CONTINUOUS_LOAD_PATH_PROPOSAL.md` (ไม่ซ้ำ) · ค่ากฎหมายทั้งหมดอ้าง `THAI_ENGINEERING_STANDARDS_REGISTER.md`
> ห้ามสร้างผลวิเคราะห์ · ห้ามใช้ค่าที่ยังไม่ VERIFIED เป็นค่าเริ่มต้นแบบเงียบ

## 1. Load case และชนิด (ตามสัญลักษณ์กฎกระทรวง 2566 ข้อ 3)
| ชนิด | สัญลักษณ์ | ตัวอย่าง |
|---|---|---|
| dead | นค. | self weight, superimposed dead (finishing, ฝ้า, ผนัง) |
| live | นจ. | ตาม occupancy (ข้อ 11) |
| wind | รล. | ข้อ 17 |
| seismic | รผ. | SRC-TH-LAW-003/004 |
| earth / liquid / temperature etc. | รด. / รข. / รท. | — |
`LoadCase { id, name, kind, selfWeight: bool, gravity: number /* analysis gravity m/s², ค่าเริ่มต้นให้ผู้ใช้ยืนยัน */ }`

## 2. Load combinations
- สร้างจากตาราง combination ที่อ้าง `sourceId + clause` (ข้อ 6 ASD, ข้อ 7 strength) — เก็บเป็นข้อมูล ไม่ hard-code
- โครงการเลือกวิธี (ASD / strength) และฉบับกฎหมาย · เปลี่ยนต้อง preview + confirm
- combination ที่ผู้ใช้สร้างเอง category `user`

## 3. Area load และ occupancy
```ts
Occupancy { id, sourceId: 'SRC-TH-LAW-002', clause: 'ข้อ 11', group, use, part, value: number /* canonical MPa */, sourceValue: 200, sourceUnit: 'kgf/m²', reducible: bool /* ข้อ 13–14 */ }
AreaLoad { id, caseId, target: { slabId } | { storyRegion }, occupancyId | null, value /* MPa */ }
```
- **Check Model LL-01:** ค่าน้อยกว่าขั้นต่ำของ occupancy → Error หรือ Warning (D-09)
- LL-02: ลดน้ำหนักบรรทุกจรตามข้อ 13 ใช้กับเสา/ฐานราก/ผนังรับน้ำหนักเท่านั้น และห้ามลดตามข้อ 14
- ข้อ 16 แรงกระแทก → ตัวคูณบน load ของอุปกรณ์ (ผู้ใช้ระบุประเภท)

## 4. Wall load และ self weight
- ผนังเป็น building item (01.11+) ที่มีวัสดุ ความหนา ความสูง → line load บนคาน/พื้น = ความหนา × ความสูงสุทธิ (หักช่องเปิด) × unit weight ของวัสดุ
- unit weight ต้องมาจาก library ที่มี sourceId (ประกาศกระทรวงตามข้อ 9 ยัง UNVERIFIED → ปัจจุบันให้ผู้ใช้กรอกและเป็น UNVERIFIED)
- self weight = A × ρ × g (analysis gravity) ผ่าน `unitWeightFromDensity` · ไม่ใช้ STANDARD_GRAVITY แบบเงียบ

## 5. Continuous load path (ต้องมีก่อนเปิดวิเคราะห์ · Package 01.15)
ลำดับ: แผ่นหลังคา → แป → จันทัน/โครงถัก → คานรับ → เสา → ฐานราก → เข็ม → support
| รหัส | ตรวจ | ระดับ |
|---|---|---|
| LP-01 | area load บนพื้นที่ไม่มีขอบรองรับ (slab edge ไม่ตรงคาน/ผนัง) | Error |
| LP-02 | member ที่ปลายไม่ถึง element รองรับ (ใช้กราฟจาก SUPPORT_AND_CONNECTIVITY_SPEC §4) | Error |
| LP-03 | เสาที่ไม่มีฐานรากหรือ support ใต้ | Error |
| LP-04 | ฐานรากที่ไม่มีเสาบน (ไม่รับอะไร) | Warning |
| LP-05 | การกระจาย one-way / two-way ของพื้น — ต้องมีสูตรอ้างอิงก่อน (ยัง PROPOSAL) | Pending |
| LP-06 | member load บนคานที่ถูกแบ่ง (M-02) ต้อง remap ตามตำแหน่งจริง ไม่ทิ้งเงียบ | Error ถ้า remap ไม่ได้ |

## 6. Dependency tracking / result validity
- ทุกผลลัพธ์ (อนาคต) เก็บ hash ของ input ที่ใช้: geometry, sections, materials (snapshot), loads, standards edition
- แก้ input → ผลลัพธ์ที่เกี่ยวข้องเป็น `OUTDATED` (ไม่ลบ) · แสดงเหตุผล "เปลี่ยน section B-12"
- เปลี่ยน standard edition → ทุกผล OUTDATED + preview รายการค่าที่เปลี่ยน

## 7. ตัวอย่างตรวจมือ
1. พื้นบ้านพักอาศัย ห้องนอน: ข้อ 11 กลุ่ม 6 = 200 kgf/m² → 200 × 9.80665 / 1e6 = 0.001961 MPa (= 1.961 kN/m²)
2. combination ข้อ 7: 1.4นค.+1.7นจ. กับ นค. = 3.0 kN/m², นจ. = 1.961 kN/m² → 4.2 + 3.334 = 7.534 kN/m²
3. LL reduction: เสาชั้นที่ 3 นับจากหลังคา (ไม่ใช่ห้องสมุด ฯลฯ) → ลด 10% ของ LL พื้นชั้นนั้น (ข้อ 13)
4. ผนังก่อหนา 100 มม. สูง 2.8 ม. unit weight ที่ผู้ใช้กรอก 18 kN/m³ (UNVERIFIED) → 0.1 × 2.8 × 18 = 5.04 kN/m (ต้องแสดงสถานะ UNVERIFIED บนผล)
