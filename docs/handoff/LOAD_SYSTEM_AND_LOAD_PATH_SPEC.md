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
| LL-07 | วิธีนับชั้นไม่ชัด (split level, ชั้นลอย, หลังคาหลายระดับ, ระดับไม่สม่ำเสมอ) → ไม่ลดอัตโนมัติ · วิศวกรกำหนดวิธีนับพร้อมเหตุผลและแหล่งอ้างอิง (D-03b APPROVED WITH CONDITIONS) | Warning |
| LL-08 | **Load provenance** (re-review m02-01): ทุกส่วนของ LL ที่ถ่ายผ่าน slab → beam → column → foundation เก็บ `{ sourceAreaLoadId, occupancyId, reductions: [{ method, factor, appliedAtElementId }] }` · element ปลายทางที่พบว่าส่วนนั้น **ลดแล้ว** ต้องไม่ลดซ้ำ แม้ id ต่างกัน · การลดใช้กับ "แรงที่ถ่ายลง" ครั้งเดียวต่อ load share | Error ถ้าลดซ้ำ |
| LL-09 | อาคารหลาย occupancy (D-15 APPROVED): ข้อจำกัดข้อ 14 ตรวจ **รายส่วน** (ส่วนห้องสมุด/ห้องประชุม/คลังของในอาคารสำนักงาน ไม่ลดเฉพาะ load share จากส่วนนั้น) · ถ้าการตีความไม่ชัด → ไม่ลดอัตโนมัติ จนวิศวกรตรวจ | Warning |
| IM-01 | ข้อ 16: ตัวคูณแรงกระแทก **ไม่ต่ำกว่า** +100/+20/+50/+33% ตามประเภทที่ผู้ใช้ระบุ · ค่าที่น้อยกว่า → Error | Error |
| WL-01 | ข้อ 17 วรรคสอง: ตารางแรงลมใช้ได้เฉพาะ **โครงสร้างหลัก** และเมื่อ (ก) สี่เหลี่ยม/คล้ายสี่เหลี่ยม (ข) **H** ≤ 40 ม. (ค) **H** ≤ 3 × ความกว้างน้อยสุด ครบทั้งสามข้อ · **H = ความสูงรวมของอาคาร** (ใช้ตรวจเงื่อนไขเท่านั้น) · จุดอ้างอิงการวัด H ยัง PENDING (D-16) · ไม่ครบ → ต้องใช้วิธีตามวรรคหนึ่ง | Error ถ้าใช้ตารางนอกเงื่อนไข |
| WL-02 | **h = ความสูงของส่วนอาคารที่กำลังพิจารณา** (ใช้เลือกแถวเท่านั้น): h ≤ 10 → แถว (1) · 10 < h ≤ 20 → (2) · 20 < h ≤ 40 → (3) · อาคารหนึ่งหลังจึงมีหลายแถวตามความสูง — **ห้ามใช้ค่าแถวบนสุดกับทั้งอาคารโดยไม่มีเหตุผล** (ผู้ใช้เลือก envelope ได้ แต่ต้องบันทึกเหตุผล) | — |
| WL-03 | อาคารสาธารณะพื้นที่ **ตั้งแต่** 1,000 ม.² ที่เข้าเงื่อนไขวรรคสอง → ×1.15 ทุกแถว (h) · D-16 APPROVED WITH LEGAL VERIFICATION: เก็บ building category, public building classification, applicable floor area, area calculation basis, official legal reference, engineer confirmation · **ห้ามใช้พื้นที่รวมอย่างเดียวสรุปว่าเป็นอาคารสาธารณะ** · ข้อมูลไม่ครบ → **PENDING** พร้อมรายการที่ขาด | PENDING / Warning |
| WL-04 | ข้อ 17 วรรคสาม: **ผนังภายนอก/cladding** ห้ามใช้ตารางที่ 1/2 โดยอัตโนมัติ · ต้องมีค่าจากวิธีตามประกาศ (UNVERIFIED) หรือผู้ใช้กรอกพร้อมแหล่งอ้างอิง | Error ถ้าดึงค่าจากตาราง |
| WL-05 | ประเภทสภาพภูมิประเทศ (เมือง/ชานเมือง หรือ โล่ง/ชายฝั่ง) ต้องเลือกโดยผู้ใช้ใน Project Wizard ไม่เดา | Error ถ้าไม่ระบุแต่ใช้ตาราง |

**Acceptance cases:** ย้ายไปรวมที่ MASTER_02_FINAL_ACCEPTANCE_MATRIX.md §A (A1–A7 เดิม + กรณีขอบเขตที่ re-review m02-01 ขอเพิ่ม) · ต้องเขียนเป็นเทสต์ก่อน implement ใน Package 02

## 4. Wall load และ self weight
- ผนังเป็น building item (01.11+) ที่มีวัสดุ ความหนา ความสูง → line load บนคาน/พื้น = ความหนา × ความสูงสุทธิ (หักช่องเปิด) × unit weight ของวัสดุ
- unit weight ต้องมาจาก library ที่มี sourceId (ประกาศกระทรวงตามข้อ 9 ยัง UNVERIFIED → ปัจจุบันให้ผู้ใช้กรอกและเป็น UNVERIFIED)
- self weight = A × ρ × g (analysis gravity) ผ่าน `unitWeightFromDensity` · ไม่ใช้ STANDARD_GRAVITY แบบเงียบ

## 5. Connectivity และ load path checks (แก้ตาม review F2-M02 และ re-review M02-C02)
> เอกสารหลักของ **กฎ** connectivity · ความหมายข้อมูล support/release อยู่ใน SUPPORT_AND_CONNECTIVITY_SPEC · **Acceptance matrix ทั้งหมด** อยู่ใน MASTER_02_FINAL_ACCEPTANCE_MATRIX.md §B–§C (ไม่ซ้ำที่นี่)

**หลักการ (ไม่เปลี่ยน):** connectivity graph ตรวจได้เพียง "อะไรต่อกับอะไร และต่อกับ boundary ที่ active หรือไม่" — **ห้ามใช้รับรองว่าโครงสร้าง stable หรือรับแรงได้** · ห้ามใช้จำนวน node / จำนวน support / การนับ DOF เป็นหลักฐานความมั่นคง · global stability และ mechanism ตรวจได้ด้วย solver เท่านั้น (Package 03) · ไม่บังคับให้ member รองรับสองปลาย ไม่บังคับให้ขอบพื้นทุกด้านตรงคาน · เส้นทางแรงจบที่ analytical support ได้ใน Mode A

### 5.1 แยกข้อเท็จจริงของ support (M02-C02 §4.1)
| ข้อเท็จจริง | นิยาม (คำนวณจากข้อมูล ไม่ใช่จาก id) |
|---|---|
| SUPPORT_OBJECT | มี Support record ผูกกับ node |
| ACTIVE_RESTRAINT | `fixed[i] === true` อย่างน้อยหนึ่ง DOF |
| ACTIVE_SPRING | `springs[i]` เป็นตัวเลข > 0 อย่างน้อยหนึ่ง DOF (0 หรือ null = ไม่มี) |
| ACTIVE_BOUNDARY | ACTIVE_RESTRAINT หรือ ACTIVE_SPRING · **FREE (ทุก DOF free ไม่มี spring) = SUPPORT_OBJECT แต่ไม่ใช่ ACTIVE_BOUNDARY** |
| RESTRAINED_DIRECTIONS | รายการ DOF ที่ active (เช่น ROLLER-Z = uz เท่านั้น) — ใช้รายงาน ไม่ใช้สรุปความมั่นคง |
| REACHES_ACTIVE_BOUNDARY | component มีทางถึง node ที่มี ACTIVE_BOUNDARY (หรือ boundary ของ Mode B/C ตาม §5.2) |
| STABILITY_VERIFIED | **ไม่มีใน Phase 1** — ต้องมาจาก solver · Check Model แสดง REQUIRES_SOLVER_VERIFICATION เสมอ |
- component ที่ถึง ACTIVE_BOUNDARY ได้เพียงหนึ่งจุด หรือ active เพียงบางทิศ (เช่น roller ทุกจุด) = **VALID_CONNECTIVITY + REQUIRES_SOLVER_VERIFICATION** และ **POTENTIAL_INSTABILITY (Warning)** เมื่อทุก ACTIVE_BOUNDARY ของ component รวมกันไม่ยึด ux, uy, uz ครบทั้งสามทิศ หรือมีเพียง node เดียวที่ไม่ยึดการหมุน — เป็นตัวกรองเบื้องต้น ไม่ใช่การพิสูจน์ทั้งสองทาง

### 5.2 ฐานรากตาม Foundation Workflow (M02-C02 §4.2 · FOUNDATION_MODELLING_WORKFLOW)
| โหมด | สิ่งที่ถือเป็นปลายทางของ load path | สิ่งที่ห้าม |
|---|---|---|
| A Superstructure only | ACTIVE_BOUNDARY ที่ node ฐานเสา · ไม่บังคับฐานราก/เข็ม | ถือ footing object เป็น support |
| B Foundation from reactions | ACTIVE_BOUNDARY เหมือน A (superstructure) · ฐานรากออกแบบจาก reaction แยก | สร้าง boundary ซ้ำที่ node เดียวกันจากฐานราก (double restraint) |
| C Integrated | ACTIVE soil spring / pile spring / boundary อื่นที่ valid **ที่ฐานรากหรือเข็ม** · footing/pile ต้องต่อกับเสาจริง (node ร่วมหรือ constraint) | ถือว่า "มี footing object" = รองรับแล้ว · spring ผิดทิศ (เช่น มีเฉพาะ kx, ky ไม่มี kz ใต้ฐาน) → POTENTIAL_INSTABILITY · ไม่มีข้อมูลดิน → **MISSING (ข้อมูล) → ไม่ READY** · Fixed + spring ที่ DOF เดียวกัน → Error double restraint |

### 5.3 พื้นกับเสา (M02-C02 §4.3)
เสา "รองรับพื้น" ก็ต่อเมื่อครบทุกข้อ (ไม่ใช้ point-in-polygon XY อย่างเดียว):
1. จุดศูนย์กลางเสา (XY) อยู่ใน **ขอบนอก** ของพื้น หรือบนขอบ (ระยะ ≤ mergeTolerance) **และไม่อยู่ในช่องเปิดใด** (openings)
2. **ระดับ:** ปลายบนของเสา (หรือ node ตลอดแนวเสาที่ทะลุ) อยู่ที่ระดับผิวพื้น = story elevation + `levelOffset` ภายใน mergeTolerance (พิจารณาความหนา: ช่วง [top − thickness, top])
3. **การเชื่อมต่อทาง analytical:** มี node ร่วม (หรือ constraint/rigid link ที่ผู้ใช้กำหนด ใน 01.10b) ระหว่างเสากับพื้น — ใน Phase 1 พื้นยังไม่มี analytical mesh → สถานะสูงสุดคือ **UNSUPPORTED_MODELLING_METHOD (slab–column connection pending)** ไม่ใช่ VALID
4. **เจตนา:** เสาที่ทะลุผ่านระดับพื้นโดยไม่มี node ร่วม = "crossing without connection" → MISSING_CONNECTION (Warning) พร้อม preview · ห้ามสร้างการต่ออัตโนมัติ
5. offset ระหว่างแกนเสากับขอบพื้น → แสดงระยะ ไม่ตีความเป็นการรองรับเอง
- พื้น `onGround` = รองรับด้วยดินตามสมมติฐาน slab on grade → VALID_CONNECTIVITY (สมมติฐานแสดงในรายงาน) · ห้ามใช้เป็น boundary ของ superstructure อื่นโดยอัตโนมัติ
- ไม่สร้างสมมติฐานการถ่ายแรง (one-way/two-way/tributary) จาก geometry (LP-09)

### 5.4 Free end: เจตนา vs ข้อผิดพลาด (M02-C02 §4.4)
| ประเภท | วิธีระบุ | สถานะ |
|---|---|---|
| Intentional cantilever / roof overhang | ผู้ใช้ยืนยัน → `endIntent: { end: 'start' \| 'end', intent: 'free', reason, confirmedBy, at }` (schema v9, ADR-034) | INTENTIONAL_FREE_END (Info) |
| Unfinished draft | ไม่มี intent และระดับความพร้อม = DRAFT | Info ใน DRAFT · Warning ที่ readiness gate |
| Accidental gap | ปลายห่าง node/member อื่น > mergeTolerance แต่ ≤ ระยะสงสัย (เสนอ 25 มม. หรือ 10 × tolerance ค่าที่มากกว่า · ค่าที่ใช้ต้องอยู่ใน project settings) | **POSSIBLE_MISSING_CONNECTION** (Warning) + preview + ระยะห่าง · **ห้ามขยาย mergeTolerance อัตโนมัติ · ห้าม auto merge** |
| Floating member | ทั้งสองปลายไม่ต่อ | MISSING_CONNECTION Error |
| Invalid joint | ต่อกันที่ node แต่ release ทำให้ไม่มีอะไรยึด DOF (CN-03) | Warning |
| Potential mechanism | §5.5 | Warning (POTENTIAL_INSTABILITY) |
**ตัวอย่างจาก review:** tolerance 1 มม. ปลายคานห่างจุดต่อ 2 มม. → POSSIBLE_MISSING_CONNECTION แสดง "ห่าง 2.0 มม." · **ไม่** ถือเป็น cantilever แม้อีกปลายถ่ายโมเมนต์ได้ · ไม่ merge จนกว่าผู้ใช้กด merge (preview เดิม `nodes.ts`) · ผู้ใช้เลือก "ตั้งใจเป็นปลายอิสระ" → เก็บ intent + เหตุผล แล้วจึงเป็น INTENTIONAL_FREE_END

### 5.5 Release และการจำแนกความเสถียร (M02-C02 §4.5 · แก้ความขัดแย้ง CN-01)
- **ยกเลิก CN-01 แบบ "release T ทั้งสองปลาย = Error เสมอ"** → ใช้การจำแนกตาม element formulation:
| กรณี | สถานะ |
|---|---|
| Frame element ที่ release T ทั้งสองปลาย และไม่มี member/support อื่นยึดการบิดของชิ้นนั้น | POTENTIAL_INSTABILITY (Warning) — DOF บิดของชิ้นไม่มีความแข็ง · ไม่ใช่ mechanism ของโครงสร้างเสมอไป |
| Frame element ที่ release T ปลายเดียว | VALID (Info แสดง assumption) |
| Truss / axial-only element (ประเภท element ใหม่ ต้อง ADR) | ไม่มี DOF บิด/ดัด → release T/M ไม่เกี่ยว · ไม่ใช่ Warning |
| Tension-only member | ต้องการ nonlinear solver → UNSUPPORTED_MODELLING_METHOD จนกว่า Package 03 รองรับ |
| Inactive rotational DOF ที่ node (ทุกชิ้น release รอบแกนเดียวกัน ไม่มี support ยึด, CN-03) | Warning · solver ต้องตัด DOF นั้นอย่างชัดแจ้ง (วิธีตัดสินใจใน Package 03) — ไม่ถือเป็น mechanism |
| Released internal force (N) | ไม่อนุญาตใน 01.10 (CN-04) |
| Mechanism จริง | **ตัดสินได้โดย solver เท่านั้น** (singular stiffness หลังตัด inactive DOF) |
- **Error** ใน Check Model สงวนไว้สำหรับข้อมูลที่ผิดแน่นอน (อ้างอิงหาย, DOF length ผิด, release N, double restraint) ไม่ใช่การคาดเดาเสถียรภาพ
- R-PIN ปัจจุบัน (release My, Mz ทั้งสองปลาย, T ต่อ) **ไม่เปลี่ยน** (D-11) → Info CN-02

### 5.6 สถานะผลตรวจ (vocabulary เดียวทั้งระบบ)
VALID_CONNECTIVITY · INTENTIONAL_FREE_END · POSSIBLE_MISSING_CONNECTION · MISSING_CONNECTION · UNSUPPORTED_MODELLING_METHOD · POTENTIAL_INSTABILITY · REQUIRES_SOLVER_VERIFICATION (แสดงเสมอ) · ข้อมูลที่ขาด: MISSING / INVALID / UNSUPPORTED / PENDING (ใช้ใน readiness gate — MODEL_READINESS_LEVELS)

| รหัส | กฎ | ผล |
|---|---|---|
| LP-01 | component ไม่มีทางถึง ACTIVE_BOUNDARY (ตามโหมด §5.2) | MISSING_CONNECTION Error (disconnected component) · support FREE ไม่นับ |
| LP-02 | ปลาย member ไม่ต่อ → จำแนกตาม §5.4 (ไม่ตีความ cantilever เอง) | Info / Warning / Error ตามตาราง §5.4 |
| LP-03 | พื้นต้องมีทางรองรับอย่างน้อยหนึ่งทาง: ขอบบนคาน/ผนังที่ต่อจริง, เสาตาม §5.3, หรือ `onGround` · ขอบที่ไม่ตรงคานไม่ใช่ความผิด | Error เฉพาะพื้นที่ไม่มีทางรองรับเลย · พื้นที่รองรับเฉพาะด้วยเสา (flat slab) = UNSUPPORTED_MODELLING_METHOD จนมี slab analytical model |
| LP-04 | เสาที่ปลายล่างไม่มี ACTIVE_BOUNDARY / element อื่น → "ไม่มี support" (Mode A) · ไม่สร้าง Fixed อัตโนมัติ | Error |
| LP-05 | spread footing ไม่มีเข็ม = ปกติ · pile cap ไม่มีเข็ม = Warning · Mode C: footing ไม่มี soil/pile boundary = MISSING (ไม่ READY) | ตามโหมด |
| LP-06 | transfer beam: เสาบนคานต้องมี node ร่วม | VALID / POSSIBLE_MISSING_CONNECTION |
| LP-07 | คานต่อเนื่อง = physical หนึ่งชิ้นหลาย analytical segments (D-08) | — |
| LP-08 | member load บนคานที่ถูกแบ่ง remap ตามตำแหน่งจริง | Error ถ้า remap ไม่ได้ |
| LP-09 | การกระจาย one-way / two-way / tributary ยังไม่มีสูตรที่อนุมัติ | Pending |

## 6. Dependency tracking / result validity (แก้ตาม review F2-M03)
เอกสารหลัก: **SELF_WEIGHT_AND_DEPENDENCY_SPEC.md** (รายการ input ครบตาม Founder, การแยก display-only, derived self weight) · สิ่งที่ทำแล้วในโค้ด: `engineeringInputKey()` (`web/src/core/model/dependency.ts`) + `resultValidity.test.ts` (Fixed→Pinned → OUTDATED · เปลี่ยนหน่วยแสดงผล → ยัง valid)

## 7. ตัวอย่างตรวจมือ
1. พื้นบ้านพักอาศัย ห้องนอน: ข้อ 11 กลุ่ม 6 = 200 kgf/m² → 200 × 9.80665 / 1e6 = 0.001961 MPa (= 1.961 kN/m²)
2. combination ข้อ 7: 1.4นค.+1.7นจ. กับ นค. = 3.0 kN/m², นจ. = 1.961 kN/m² → 4.2 + 3.334 = 7.534 kN/m²
3. LL reduction (ข้อ 13): แรงที่ **เสา** รับจากพื้น "ชั้นที่สามถัดจากหลังคาหรือดาดฟ้า" ของอาคารสำนักงาน → ลด 10% ของ LL พื้นชั้นนั้น · พื้นและคานของชั้นนั้นเองไม่ลด · อาคารใน ข้อ 14(1) ไม่ลด
4. ผนังก่อหนา 100 มม. สูง 2.8 ม. unit weight ที่ผู้ใช้กรอก 18 kN/m³ (UNVERIFIED) → 0.1 × 2.8 × 18 = 5.04 kN/m (ต้องแสดงสถานะ UNVERIFIED บนผล)
