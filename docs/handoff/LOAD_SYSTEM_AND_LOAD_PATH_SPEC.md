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

## 3. Area load, occupancy และข้อ 11–17 (แก้ตาม review F2-M01 · อ้าง THAI_ENGINEERING_STANDARDS_REGISTER SRC-TH-LAW-002)
```ts
LegalValue { sourceId: 'SRC-TH-LAW-002', clause: 'ข้อ 11', page: 13, originalValue: 200, originalUnit: 'กิโลกรัมต่อตารางเมตร',
  interpretation: { as: 'kgf/m²', reason, status: 'PENDING_ENGINEER' | 'CONFIRMED' }, conversion: 'kgf = 9.80665 N', canonical: number /* MPa */ }
Occupancy { id, legal: LegalValue, group, use, part, noReductionClause14: bool /* ข้อ 14(1) */ }
AreaLoad { id, caseId, target: { slabId } | { storyRegion }, occupancyId | null, value /* MPa */,
  source: 'legal-minimum' | 'higher-actual' /* ข้อ 12 */ | 'user', reason: string | null }
LiveLoadReduction { method: 'none' /* ค่าเริ่มต้น */ | 'clause13-storeys' | 'clause13-para2' /* ตามประกาศ — UNVERIFIED */ }
```
| รหัส | กฎ (Check Model) | ระดับ |
|---|---|---|
| LL-01 | ค่าที่ป้อน < ค่าขั้นต่ำ ข้อ 11 ของ occupancy ที่กำหนด (เฉพาะค่าที่ VERIFIED และใช้บังคับกับกรณีนั้น) | **Error** พร้อมแหล่งอ้างอิง ค่าขั้นต่ำ และค่าที่ป้อน · บันทึก draft ได้ · ห้ามรายงานว่าผ่านข้อกำหนด (D-09) |
| LL-02 | ข้อ 12: พื้นที่ที่ผู้ใช้ระบุเครื่องจักร อุปกรณ์ หรือน้ำหนักบรรทุกจรอื่นที่ **มากกว่า** ค่าข้อ 11 → ใช้ค่าที่มากกว่า **เฉพาะพื้นที่นั้น** (region) ไม่ขยายทั้งพื้น/ชั้น | Info แสดงขอบเขต |
| LL-03 | ข้อ 13: ลดได้เฉพาะแรงที่ **ถ่ายลง** ฐานราก/เสา/กำแพง · ห้ามลดแรงที่ใช้ออกแบบพื้นและคานที่รับพื้นนั้นโดยตรง | Error ถ้าตั้งค่าผิดที่ |
| LL-04 | ข้อ 14(1): occupancy ในรายการห้ามลด → อัตราลด = 0 สำหรับพื้นส่วนนั้น | Error ถ้าลด |
| LL-05 | ข้อ 14(2): ค่า LL ของส่วนนั้น **> 500** (หน่วยต้นฉบับ) → ห้ามลด · = 500 ไม่เข้าข่าย (2) | Error ถ้าลด |
| LL-06 | ข้อ 13 วรรคสาม: element ที่ลดตามวรรคสองแล้ว ห้ามลดตามจำนวนชั้นซ้ำ (ทั้งสองวิธีบน element เดียว = ลดซ้อน) | Error |
| LL-07 | วิธีนับชั้นไม่ชัด (ชั้นลอย หลังคาหลายระดับ) → ไม่ลดอัตโนมัติ ต้องให้วิศวกรกำหนด (D-03b) | Warning |
| IM-01 | ข้อ 16: ตัวคูณแรงกระแทก **ไม่ต่ำกว่า** +100/+20/+50/+33% ตามประเภทที่ผู้ใช้ระบุ · ค่าที่น้อยกว่า → Error | Error |
| WL-01 | ข้อ 17 วรรคสอง: ตารางแรงลมใช้ได้เฉพาะ **โครงสร้างหลัก** และเมื่อ (ก) สี่เหลี่ยม/คล้ายสี่เหลี่ยม (ข) H ≤ 40 ม. (ค) H ≤ 3 × ความกว้างน้อยสุด ครบทั้งสามข้อ · ไม่ครบ → ต้องใช้วิธีตามวรรคหนึ่ง | Error ถ้าใช้ตารางนอกเงื่อนไข |
| WL-02 | ช่วงความสูงของ "ส่วนของอาคาร": h ≤ 10 → แถว (1) · 10 < h ≤ 20 → (2) · 20 < h ≤ 40 → (3) | — |
| WL-03 | อาคารสาธารณะพื้นที่ ≥ 1,000 ม.² ที่เข้าเงื่อนไขวรรคสอง → ×1.15 · นิยามและวิธีวัดพื้นที่ยัง PENDING (D-16) → ผู้ใช้ต้องยืนยันว่าเป็นอาคารสาธารณะ ไม่ตัดสินอัตโนมัติ | Warning ถ้าไม่ระบุ |
| WL-04 | ข้อ 17 วรรคสาม: **ผนังภายนอก/cladding** ห้ามใช้ตารางที่ 1/2 โดยอัตโนมัติ · ต้องมีค่าจากวิธีตามประกาศ (UNVERIFIED) หรือผู้ใช้กรอกพร้อมแหล่งอ้างอิง | Error ถ้าดึงค่าจากตาราง |
| WL-05 | ประเภทสภาพภูมิประเทศ (เมือง/ชานเมือง หรือ โล่ง/ชายฝั่ง) ต้องเลือกโดยผู้ใช้ใน Project Wizard ไม่เดา | Error ถ้าไม่ระบุแต่ใช้ตาราง |

**Acceptance cases (ต้องเขียนเป็นเทสต์ก่อน implement ใน Package 02 · ค่าตามต้นฉบับ):**
| # | กรณี | คาดหวัง |
|---|---|---|
| A1 Higher actual load | ห้องเครื่องในอาคารสำนักงาน 2×3 ม. ผู้ใช้ระบุ 750 (ต้นฉบับหน่วย) บนพื้นสำนักงาน 250 | พื้นที่ 2×3 ม. ใช้ 750 · ส่วนอื่นของพื้นยัง 250 (LL-02) |
| A2 Reduction eligibility | เสาของอาคารสำนักงาน 8 ชั้น + ดาดฟ้า · พื้นชั้นที่สามถัดจากดาดฟ้า | ลด 10% · ชั้นที่เจ็ดถัดจากดาดฟ้าและต่ำกว่า ลด 50% · ดาดฟ้า ชั้นที่หนึ่ง ชั้นที่สอง 0% |
| A3 Prohibited reduction | เสาของโรงเรียน (สถานศึกษา) 5 ชั้น | ทุกชั้น 0% (ข้อ 14(1)) · พยายามลด → LL-04 Error |
| A3b > 500 | คลังเอกสาร 600 ในอาคารสำนักงาน (ส่วนนั้น) | ส่วนนั้นไม่ลด (ข้อ 14(2)) · ส่วนที่ 500 พอดี ไม่ถูกห้ามด้วย (2) |
| A4 Double reduction | element ที่ลดตามวรรคสองแล้ว และผู้ใช้เปิดลดตามชั้น | LL-06 Error · ใช้ได้วิธีเดียว |
| A5 Wind boundaries | ตารางที่ 1 ที่ h = 10.00 / 10.01 / 20.00 / 20.01 / 40.00 / 40.01 ม. | 0.6 / 0.8 / 0.8 / 1.2 / 1.2 / ใช้ตารางไม่ได้ |
| A5b Slenderness | อาคารกว้างน้อยสุด 8 ม. สูง 25 ม. (> 3 × 8 = 24) | ตารางใช้ไม่ได้ (WL-01) |
| A6 External wall | ผนังภายนอกอาคารเดียวกับ A5 | ไม่ดึงค่าตาราง · Pending จนกว่ามีค่าตามวรรคสาม (WL-04) |
| A7 Public building | อาคารสาธารณะ 1,200 ม.² สูง 15 ม. เมือง เข้าเงื่อนไขวรรคสอง | 0.8 × 1.15 = 0.92 kN/m² (ค่าต้นฉบับ × 1.15 แปลงจาก kN/m² ไม่ใช้ค่าในวงเล็บ) · ถ้าผู้ใช้ไม่ยืนยันสถานะอาคารสาธารณะ → WL-03 Warning |

## 4. Wall load และ self weight
- ผนังเป็น building item (01.11+) ที่มีวัสดุ ความหนา ความสูง → line load บนคาน/พื้น = ความหนา × ความสูงสุทธิ (หักช่องเปิด) × unit weight ของวัสดุ
- unit weight ต้องมาจาก library ที่มี sourceId (ประกาศกระทรวงตามข้อ 9 ยัง UNVERIFIED → ปัจจุบันให้ผู้ใช้กรอกและเป็น UNVERIFIED)
- self weight = A × ρ × g (analysis gravity) ผ่าน `unitWeightFromDensity` · ไม่ใช้ STANDARD_GRAVITY แบบเงียบ

## 5. Connectivity และ load path checks (แก้ตาม review F2-M02)
**หลักการ:** connectivity graph ตรวจได้เพียงว่า "อะไรต่อกับอะไร" — **ห้ามใช้รับรองว่าโครงสร้าง stable หรือรับแรงได้** · ไม่บังคับให้ member รองรับสองปลาย ไม่บังคับให้ขอบพื้นทุกด้านตรงคาน ไม่บังคับให้เส้นทางแรงผ่านเสาเข็ม · เส้นทางแรงจบที่ analytical support ได้ (Mode A superstructure only, FOUNDATION_MODELLING_WORKFLOW)

**สถานะผลตรวจ (แทน Error/Warning แบบเดียว):**
| สถานะ | ความหมาย | ระดับ |
|---|---|---|
| VALID_CONNECTIVITY | component มีทางไปถึง support/ฐานราก/ดิน อย่างน้อยหนึ่งทาง | — |
| INTENTIONAL_FREE_END | ปลายอิสระที่ผู้ใช้ทำเครื่องหมาย (cantilever, overhang) หรือ member ที่ต่ออีกปลายแบบต่อเนื่อง | Info |
| MISSING_CONNECTION | ปลาย member ห่าง node/element อื่น ≤ ระยะสงสัย (เช่น 10 × mergeTolerance) แต่ไม่ต่อ · หรือ component ไม่มีทางถึง support | Warning / Error (component ลอย) |
| UNSUPPORTED_MODELLING_METHOD | ระบบที่โปรแกรมยังไม่มีวิธีจำลอง (เช่น พื้นวางบนผนังก่อ ก่อนมี wall item, mat foundation ก่อนมี soil spring) | Warning + Pending |
| POTENTIAL_INSTABILITY | สิ่งที่บ่งชี้กลไก เช่น ปลายอิสระที่ release โมเมนต์, release T ทั้งสองปลาย (CN-01) | Warning |
| REQUIRES_SOLVER_VERIFICATION | ทุกโมเดลที่ connectivity ผ่าน — ความเสถียรจริงพิสูจน์ได้ด้วย solver เท่านั้น | Info (แสดงเสมอ) |

| รหัส | กฎ | ผล |
|---|---|---|
| LP-01 | component (กลุ่มที่เชื่อมต่อกัน) ไม่มีทางถึง support / ฐานราก / slab on grade เลย | MISSING_CONNECTION · **Error** (Disconnected component) |
| LP-02 | ปลาย member ไม่ต่อกับอะไร: ถ้าอีกปลายต่อแบบถ่ายโมเมนต์ได้ (ไม่ release My/Mz) → INTENTIONAL_FREE_END ถ้าผู้ใช้ทำเครื่องหมาย ไม่เช่นนั้น Warning "ปลายอิสระ — cantilever?" · ถ้าทั้งสองปลายไม่ต่อ → Floating member Error | ไม่ Error สำหรับ cantilever |
| LP-03 | พื้น: ต้องมี **อย่างน้อยหนึ่ง** ทางรองรับ — ขอบบนคาน/ผนัง, **เสาภายในขอบพื้น (flat slab)**, หรือ slab on grade (`onGround`) · ขอบพื้นที่ไม่ตรงคาน **ไม่ใช่** ความผิดพลาด (cantilever slab, flat slab) | Error เฉพาะพื้นที่ไม่มีทางรองรับเลย |
| LP-04 | เสาที่ปลายล่างไม่มีฐานราก / support / element อื่น → Mode A: ต้องมี support (ผู้ใช้กำหนด ไม่สร้าง Fixed อัตโนมัติ) · ไม่บังคับฐานรากจริง | Error "ไม่มี support" ไม่ใช่ "ไม่มีฐานราก" |
| LP-05 | ฐานรากแผ่ (spread) ไม่มีเข็ม → ปกติ (รองรับด้วยดิน) · pile cap ไม่มีเข็ม → Warning | — |
| LP-06 | คานรองรับเสา (transfer beam) — เสาที่ปลายล่างอยู่บนคาน = VALID (ต่อที่ node บนคาน) · ต้องมี node ร่วม | — |
| LP-07 | คานต่อเนื่องหลายช่วง = หนึ่ง physical member หลาย analytical segments (D-08) ไม่ใช่ "ปลายไม่ถึงที่รองรับ" | — |
| LP-08 | member load บนคานที่ถูกแบ่ง ต้อง remap ตามตำแหน่งจริง (M-02 เดิม) | Error ถ้า remap ไม่ได้ |
| LP-09 | การกระจาย one-way / two-way / tributary — ยังไม่มีสูตรอ้างอิงที่อนุมัติ | Pending (ห้ามอ้างว่าแรงกระจายแล้วเพราะ geometry ต่อกัน) |

**Acceptance tests (Package 01.10 · เขียนเทสต์ก่อนโค้ด):**
| # | โมเดล | คาดหวัง |
|---|---|---|
| 1 | Cantilever: เสาฐาน FIXED + คานยื่นปลายอิสระ (ทำเครื่องหมาย) | VALID + INTENTIONAL_FREE_END · ไม่มี Error |
| 2 | Floating beam: คานที่ไม่ต่อกับอะไรเลยทั้งสองปลาย | MISSING_CONNECTION Error |
| 3 | Flat slab: พื้นบนเสา 4 ต้นในขอบพื้น ไม่มีคาน | VALID (LP-03 ผ่าน) + REQUIRES_SOLVER_VERIFICATION |
| 4 | Slab on grade (`onGround`) ไม่มีคาน | VALID (รองรับด้วยดิน) |
| 5 | Superstructure ไม่มีฐานรากจริง แต่มี analytical support ที่ฐานเสา | VALID (Mode A) |
| 6 | Roof overhang: จันทันยื่นเลยคานชายคา 1.0 ม. | VALID · ปลายยื่น INTENTIONAL_FREE_END / Info |
| 7 | Disconnected component: โครงหลังคาลอยห่างคาน 50 มม. (tol 1 มม.) | MISSING_CONNECTION Error + ชี้จุดใกล้สุด |
| 8 | Transfer beam: เสาชั้นบนวางกลางคาน (มี node ร่วม) | VALID |
| 9 | Continuous beam 3 ช่วงบนเสา 4 ต้น | VALID |
| 10 | Mat foundation / soil spring ก่อนรองรับ | UNSUPPORTED_MODELLING_METHOD Warning |

## 6. Dependency tracking / result validity (แก้ตาม review F2-M03)
เอกสารหลัก: **SELF_WEIGHT_AND_DEPENDENCY_SPEC.md** (รายการ input ครบตาม Founder, การแยก display-only, derived self weight) · สิ่งที่ทำแล้วในโค้ด: `engineeringInputKey()` (`web/src/core/model/dependency.ts`) + `resultValidity.test.ts` (Fixed→Pinned → OUTDATED · เปลี่ยนหน่วยแสดงผล → ยัง valid)

## 7. ตัวอย่างตรวจมือ
1. พื้นบ้านพักอาศัย ห้องนอน: ข้อ 11 กลุ่ม 6 = 200 kgf/m² → 200 × 9.80665 / 1e6 = 0.001961 MPa (= 1.961 kN/m²)
2. combination ข้อ 7: 1.4นค.+1.7นจ. กับ นค. = 3.0 kN/m², นจ. = 1.961 kN/m² → 4.2 + 3.334 = 7.534 kN/m²
3. LL reduction (ข้อ 13): แรงที่ **เสา** รับจากพื้น "ชั้นที่สามถัดจากหลังคาหรือดาดฟ้า" ของอาคารสำนักงาน → ลด 10% ของ LL พื้นชั้นนั้น · พื้นและคานของชั้นนั้นเองไม่ลด · อาคารใน ข้อ 14(1) ไม่ลด
4. ผนังก่อหนา 100 มม. สูง 2.8 ม. unit weight ที่ผู้ใช้กรอก 18 kN/m³ (UNVERIFIED) → 0.1 × 2.8 × 18 = 5.04 kN/m (ต้องแสดงสถานะ UNVERIFIED บนผล)
