# DATA_SCHEMA — Project file `.cvp.json` (schema v8)


> **Unit contract (2026-12-13 · ไม่แก้ schema):** ตารางหน่วย TS และ Python ต้องเท่ากันทุกบิต ตรวจโดย `samples/unit-contract.json` · `Material.density` คือ **mass density (kg/m³)** ไม่ใช่ unit weight — แปลงเป็นแรงด้วย `unitWeightFromDensity(ρ, g)` ที่ต้องระบุ gravity ของการวิเคราะห์ · dimension ใหม่ (unitWeight, subgradeModulus, stiffness, ΔT ฯลฯ) ยังไม่มีใน `settings.units` (ดู ENGINEERING_UNIT_AUDIT)

- ข้อกำหนดหลักอยู่ที่ `web/src/core/model/schema.ts` (zod) และมี mirror ที่ `engine/civilverse_engine/schema.py` (Pydantic)
- ตัวอย่างไฟล์จริง: [`samples/demo-project.cvp.json`](../samples/demo-project.cvp.json)
- **ตัวเลขทุกตัวในไฟล์ใช้หน่วย canonical:** mm, N, MPa, kg, rad, kg/m³
- **ขอบเขตกติกาหน่วย (AGENTS.md ข้อ 7):** ครอบคลุมการแปลงหน่วยของข้อมูลทั้งหมด (กรอก, แสดงผล, ไฟล์, ปริมาณ) ซึ่งต้องใช้ factor จาก `units.ts` / `units.py` เท่านั้น · `RENDER_SCALE = 1000` ใน `core/coords/transform.ts` ไม่ใช่การแปลงหน่วยข้อมูล แต่เป็นมาตราส่วนของฉาก 3D (1 หน่วยฉาก = 1,000 มม. เพื่อความแม่นยำของ GPU) ใช้ได้เฉพาะใน render layer (`engToRender`/`renderToEng` และขนาดวัตถุใน `render/*`) และไม่มีค่าใดที่ผ่านมาตราส่วนนี้ถูกบันทึกหรือแสดงเป็นตัวเลข (ADR-003, re-review m06)
- **จำนวนเต็ม** (เช่น `projectVersion`) ต้องไม่เกิน 2⁵³ − 1 (9,007,199,254,740,991) ทั้ง TS และ Python
- **Unknown fields:** key ที่ไม่อยู่ใน schema ถูกเก็บไว้และเขียนกลับตอนบันทึก ยกเว้น `__proto__` ซึ่งถูกลบและรายงานเป็น `<path> (ignored)` ทั้ง TS และ Python (Package 01.5 review M06)

## Derived (ไม่เก็บในไฟล์ · ไม่เปลี่ยน schema) — Master 02
- `engineeringInputKey(project)` — ทุก field เป็น engineering input ยกเว้น `meta`, `view`, `settings.units`, `grids.visible`, `stories[].visible`, `stories[].description` (ADR-033)
- Magnitude contract (TS `units.ts` = Python `units.py`): mass ≥ 0 (0 → +0), density > 0, gravity > 0 ต้องส่งเอง · การแปลงหน่วยทั่วไปรับค่าลบ

## Verification timestamp (`verifiedAt` ของ Material และ Section) — Master 02 final, review M02-C01
schema v8 เก็บเป็น string ไม่ว่าง (ไม่เปลี่ยน schema) · การนับว่า **verified** ใช้ contract นี้ทั้ง TS (`core/model/timestamp.ts`) และ Python (`civilverse_engine/timestamp.py`) · fixture ข้ามภาษา `samples/verification-contract.json`
```
YYYY-MM-DDTHH:MM:SS[.f{1,9}](Z | +HH:MM | -HH:MM)
```
| ส่วน | กฎ |
|---|---|
| ตัวอักษร | ตัวเลข ASCII เท่านั้น · `T` และ `Z` ตัวใหญ่ · ไม่มีช่องว่าง/ขึ้นบรรทัดก่อนหรือหลัง |
| วันที่ | ปี 0001–9999 · เดือน 01–12 · วันที่มีจริงในเดือนนั้น (ปีอธิกสุรทิน: หาร 4 ลงตัว ยกเว้นหาร 100 ลงตัวแต่หาร 400 ไม่ลงตัว → 1900, 2100 ไม่ใช่ · 2000 ใช่) |
| เวลา | ชั่วโมง 00–23 · นาที 00–59 · วินาที 00–59 (ไม่รับ leap second 60) · ทศนิยมวินาที 1–9 หลัก (ไม่บังคับ) |
| เขตเวลา | **บังคับ** · `Z` หรือ ±HH:MM (HH 00–23, MM 00–59) · ไม่รับ `-00:00` (RFC 3339 §4.3 = ไม่ทราบเขตเวลา) · ไม่รับ `+0700`, `+07` |
| ไม่รับ | date-only, ไม่มีเขตเวลา, ตัวคั่นช่องว่าง, basic format (`20261213T103000Z`), ปีแบบขยาย (`+02026`), ตัวเลข full-width |
- ห้ามใช้ `Date.parse()` / `datetime.fromisoformat()` ตัดสิน — `Date.parse` normalise วันที่ผิด (2025-02-30 → 2 มี.ค.) และ `fromisoformat` รับ date-only/ไม่มีเขตเวลา
- โปรแกรมเขียน timestamp ใหม่ด้วย `Date.toISOString()` → `2026-12-13T10:30:00.000Z` เสมอ (ผ่าน contract)
- **ไฟล์เดิมที่ timestamp ไม่ผ่าน:** เปิดได้ (schema ไม่เปลี่ยน) · record เก็บเดิมทุกตัวอักษร · ไม่แสดง VERIFIED · material (`sample: false`) → `error:UNVERIFIED_MATERIAL` พร้อมเหตุผล · section → `warning:SECTION_VERIFICATION_STALE` และ provenance `stale` · ไม่แก้ timestamp ให้เอง
- `verifiedAt: ""` ถูก schema ปฏิเสธตอนเปิดไฟล์ (min length 1) เหมือนเดิม

## Top level

| key | type | หมายเหตุ |
|---|---|---|
| `schema` | `"civilverse.project"` | ตัวระบุรูปแบบไฟล์ |
| `schemaVersion` | `8` | ไฟล์ v1–v7 migrate อัตโนมัติ (ตาราง Migration chain ด้านล่าง) ไฟล์รุ่นใหม่กว่า 8 จะถูกปฏิเสธ |
| `meta` | ProjectMeta | 1. Project Metadata |
| `settings` | Settings | หน่วยแสดงผล, ระบบพิกัด, merge tolerance |
| `grids` | Grids | 2. Grid |
| `stories` | Story[] | 2. Story |
| `nodes` | Node[] | 3. Node Data |
| `materials` | Material[] | 4. Material Data |
| `sections` | Section[] | 5. Section Data |
| `members` | Member[] | 6–8. Structural / Analytical / Physical (ข้อมูลชุดเดียว) |
| `footings` | Footing[] | ฐานราก (v5, Package 01.6) |
| `piles` | Pile[] | เสาเข็ม (v5, Package 01.6) |
| `slabs` | Slab[] | พื้นและช่องเปิด (v6, Package 01.7) |
| `future` | Future | schema สำรองสำหรับโมดูลอนาคต |
| `view` | ViewSettings | 9. View Settings |

ผลการตรวจสอบ (10. Validation Results) คำนวณใหม่ทุกครั้งจากโมเดล จึงไม่บันทึกลงไฟล์

## ProjectMeta
`projectId` (uuid), `name`, `number`, `description`, `client`, `location`, `engineer`, `createdAt`, `modifiedAt` (ISO 8601), `projectVersion` (เพิ่มขึ้นทุกครั้งที่ Save)

## Settings
- `units` (schema v3): หน่วยแสดงผลแยกตาม **ชนิดของค่า (quantity kind)** แต่ละชนิดเก็บ `{ unit, digits }` (`digits` เป็นจำนวนเต็ม 0–10) มีผลเฉพาะ UI ไม่มีผลกับค่าที่เก็บ

  | kind | dimension | ใช้กับ | SI (kN, m) | SI (N, mm) | MKS ไทย |
  |---|---|---|---|---|---|
  | `structureLength` | length | กริด พิกัด ระดับชั้น ความยาวและ offset ของชิ้นส่วน | m | mm | m |
  | `angle` | angle | การหมุนชิ้นส่วน | deg | deg | deg |
  | `sectionLength` | length | ขนาดหน้าตัด (b, h, d, …) และตำแหน่ง centroid | mm | mm | cm |
  | `sectionArea` | area | A | cm² | mm² | cm² |
  | `sectionModulus` | volume | Sy, Sz | cm³ | mm³ | cm³ |
  | `sectionInertia` | inertia | Iy, Iz, J | cm⁴ | mm⁴ | cm⁴ |
  | `displacement` | length | การเคลื่อนที่ (Package 02) | mm | mm | mm |
  | `force` | force | แรง | kN | N | tf |
  | `moment` | moment | โมเมนต์ | kN·m | N·mm | tf·m |
  | `lineLoad` | forcePerLength | น้ำหนักแผ่ตามความยาว (Package 02) | kN/m | N/mm | tf/m |
  | `areaLoad` | stress | น้ำหนักแผ่ต่อพื้นที่ (Package 02) | kN/m² | MPa | tf/m² |
  | `stress` | stress | กำลังวัสดุ, E | MPa | MPa | ksc |
  | `density` | density | ความหนาแน่น | kg/m³ | kg/m³ | kg/m³ |
  | `volume` | volume | ปริมาตรชิ้นส่วน | m³ | mm³ | m³ |
  | `mass` | mass | มวล | kg | kg | kg |
- `coordinateSystem`: `"global-rh-z-up"`
- `mergeTolerance`: mm (ค่าเริ่มต้น 1) ใช้ทั้ง snap จุดต่อ, ตรวจจุดซ้ำ และตรวจระดับชั้นหรือกริดซ้ำ

## Grids
`{ x: GridLine[], y: GridLine[], visible }` โดย GridLine = `{ id: "GX-01", label: "A", coord: 0, storyRange: null }`
- `x` คือเส้นที่มีค่า X คงที่ (ชื่อ A, B, C… โดยข้าม I และ O)
- `y` คือเส้นที่มีค่า Y คงที่ (ชื่อ 1, 2, 3…)
- **`storyRange`** (schema v9 · Package 01.10 story grids · ADR-037): `null` = ใช้ทุกชั้น · `{ from: "ST-02", to: "ST-03" }` = ใช้เฉพาะชั้นที่ระดับอยู่ระหว่างสองชั้นนี้ (รวมปลาย ± mergeTolerance, ตัดสินด้วย **ระดับ** ไม่ใช่ลำดับ id → ชั้นที่แทรกภายหลังในช่วงถูกนับด้วย, from/to สลับกันได้) · อ้างชั้นที่ไม่มี → ถือว่าใช้ทุกชั้น + warning `INVALID_GRID_STORY_RANGE` · ลบชั้นปลายช่วง → ช่วงหดเข้าหาชั้นที่ยังอยู่ในช่วง ถ้าไม่เหลือชั้นในช่วงเลย → `null`
- เส้นที่ไม่ได้ใช้ในชั้นหนึ่ง: ไม่แสดง ไม่ snap ไม่ถูกใช้โดยคำสั่ง/generator ในชั้นนั้น · จุดต่อที่ยังอ้างเส้นนั้น → warning `GRID_REF_OUTSIDE_STORY_RANGE`
- Migration v8 → v9: ทุกเส้นได้ `storyRange: null` (พฤติกรรมเหมือน v8 ทุกประการ)

## Story
`{ id: "ST-01", name, elevation (mm), visible, description }` ไม่เก็บความสูงชั้น เพราะคำนวณจากระยะถึงชั้นถัดไป

## Node
```json
{ "id": "N-001", "x": 0, "y": 0, "z": 3000, "storyId": "ST-02",
  "grid": { "x": "GX-01", "y": "GY-01" }, "restraintId": null, "metadata": {} }
```
Connected Members ไม่ได้เก็บไว้ในไฟล์ แต่คำนวณจาก members (ดูที่ Properties panel)

## Material (discriminated by `kind`)
| kind | fields |
|---|---|
| `concrete` | `fc`, `E` (MPa), `poisson`, `density` (kg/m³), `thermal` (1/°C) |
| `rebar` | `grade`, `fy`, `fu`, `E`, `density` |
| `steel` | `grade`, `fy`, `fu`, `E`, `poisson`, `density` |

ทุกชนิดมี `id`, `name`, `source` (เอกสารอ้างอิง), `sample` (true = ข้อมูลตัวอย่าง ยังไม่ได้ตรวจกับมาตรฐาน) และ `verification` (v2)

**`verification` (v2)** มีค่าเป็น `null` หรือ object ดังนี้

```json
{ "standard": "<ชื่อเอกสาร, ≥ 3 ตัวอักษร>", "clause": "<ข้อ/ตาราง>", "verifiedBy": "<ผู้ตรวจ>",
  "verifiedAt": "2026-12-10T00:00:00.000Z", "values": { "fc": 24, "E": 23025, "...": "..." }, "note": "" }
```

- `values` คือ snapshot ของค่าที่ตรวจแล้ว
  - concrete: fc, E, poisson, density, thermal
  - rebar: grade, fy, fu, E, density
  - steel: grade, fy, fu, E, poisson, density
- วัสดุที่ `sample: false` ต้องมี record ที่ใช้ได้ และค่าใน record ต้องตรงกับค่าปัจจุบันทุกตัว ถ้าไม่ตรงจะเกิด error `UNVERIFIED_MATERIAL`

## Section
`{ id, name, shape, dims, materialId, source, sample, verification }` ค่า dims เป็น mm (`source`, `sample`, `verification` เพิ่มใน v8)

**ที่มาและการตรวจสอบของหน้าตัด (schema v8 · independent review M-06 · Founder อนุมัติ 2026-12-12)**

| field | ชนิด | ความหมาย |
|---|---|---|
| `source` | string | ที่มาของขนาด (`''` = ผู้ใช้ป้อนเอง/ไม่ทราบ) เช่น ข้อความ SAMPLE ของตารางเหล็กตัวอย่าง |
| `sample` | boolean | `true` = ข้อมูลตัวอย่าง (ตารางเหล็กตัวอย่าง, ปุ่มหน้าตัดตัวอย่างของตัวสร้างหลังคา, โมเดลตัวอย่าง) ยังไม่ได้ตรวจกับมาตรฐาน |
| `verification` | object \| null | `{ standard, clause, verifiedBy, verifiedAt, snapshot: { shape, dims, materialId }, note }` สร้างได้ผ่าน `verifySection()` เท่านั้น |

- สถานะที่แสดง (`sectionProvenance`): **Verified** (มีบันทึกที่ใช้ได้และ snapshot ตรงกับข้อมูลปัจจุบันทุกค่า, `sample: false`) · **Sample** · **Unverified** (ผู้ใช้ป้อนเอง/ไฟล์เก่า ไม่มีบันทึก) · **Verification out of date** (มีบันทึกแต่ไม่ตรง/ไม่ครบ → `SECTION_VERIFICATION_STALE` warning)
- แก้ `shape`, ค่าใดใน `dims` หรือ `materialId` ผ่าน `updateSection()` → `verification` ถูกยกเลิก (null) อัตโนมัติ · แก้ชื่อหรือ source ไม่ยกเลิก · `sample` ไม่เปลี่ยนเมื่อแก้ขนาด
- หน้าตัดตัวอย่างทั้งหมดรายงานรวมเป็น `SAMPLE_SECTION` (info) · ไม่มีการตั้งเป็น Verified อัตโนมัติในขั้นใด
- Copy / Undo / Redo / Save-Reopen / Import คงค่าทั้งสาม field · field ที่ไม่รู้จักใน section และใน `verification` ถูกเก็บไว้ (unknown field policy เดิม)
- migration v7 → v8: section ที่ไม่มี field เหล่านี้ได้ `source: ''`, `sample: false`, `verification: null` (= Unverified) ค่าที่มีอยู่แล้วไม่ถูกแก้

| shape | dims | properties |
|---|---|---|
| `rect` | `b` (แกน 2), `h` (แกน 3) | คำนวณ: A, centroid, Iy = bh³/12, Iz = hb³/12, Sy, Sz, J (Roark approx.) |
| `circle` | `d` | คำนวณ: A, I = πd⁴/64, J = πd⁴/32 |
| `H`, `I`, `channel` | `h`, `b`, `tw`, `tf` | คำนวณ (01.8a): แผ่นปีก + เอว ไม่รวม fillet และปีกเรียว · channel เอวอยู่ด้าน −y |
| `angle` | `h`, `b`, `t` | คำนวณ: ขาตั้ง (h) ด้าน −y, ขานอน (b) ด้าน −z · Iy/Iz รอบแกนเรขาคณิต (ไม่ใช่แกนหลัก) |
| `lippedChannel` (v7) | `h`, `b`, `c`, `t` | คำนวณ: ตัวซีรีดเย็น เอว + ปีก + ขอบพับ (c) มุมฉาก |
| `RHS` | `h`, `b`, `t` | คำนวณ: มุมฉาก (ไม่รวมรัศมีมุม) · J แบบ Bredt |
| `SHS` | `b`, `t` | คำนวณ: เหมือน RHS โดย h = b |
| `CHS` | `d`, `t` | คำนวณ: ค่าแม่นตรง · J = 2I |

- J ของหน้าตัดเปิด = Σ a·c³/3 (thin-walled) · centroid (cy, cz) วัดจากขอบ −y / −z ของกรอบหน้าตัด
- สัดส่วนที่เป็นไปไม่ได้ (เช่น tw ≥ b, 2·tf ≥ h, c ≤ t) → `INVALID_SECTION_DIMENSION` · รูปหน้าตัดเหล็กที่วัสดุไม่ใช่เหล็ก → `SECTION_MATERIAL_MISMATCH` (warning)
- Cardinal point 1–9 วัดจากกรอบหน้าตัดและใช้ centroid จริง · 11 (shear center) ของ channel / angle / lippedChannel ยัง Pending (`CARDINAL_POINT_PENDING`, วางที่ centroid)
- ปริมาณ: ชิ้นส่วนวัสดุเหล็ก = **มวล (kg)** = พื้นที่ × ความยาวสุทธิ × mass density (ไม่ใช่น้ำหนักซึ่งเป็นแรง N = มวล × g ใช้ใน Package 02) แยกจากปริมาตรคอนกรีต · ชื่อ field `steelWeight` / `steelWeight_kg` คงไว้เพื่อความเข้ากันได้ แต่ค่าคือมวล kg
- มวลที่แทนค่าไม่ได้ (overflow, NaN หรือ ผลคูณบวกที่ underflow เป็น 0/subnormal) → `STEEL_MASS_OUT_OF_RANGE` (error ต่อชิ้น) · ผลรวมทั้งโมเดลเกินช่วง → `STEEL_MASS_TOTAL_OUT_OF_RANGE` (error) · ปริมาณถูก block ไม่แสดง 0 (review M-01) · ไม่ได้กำหนด density ต่ำสุดทางวิศวกรรมเอง schema บังคับเพียง density > 0
- ตารางขนาดเหล็กใน `steelTable.ts` เป็นค่าตัวอย่าง หน้าตัดที่เพิ่มจากตารางโดยไม่แก้ขนาดได้ `sample: true` และ `source` = ข้อความ SAMPLE ของตาราง
- migration v6 → v7: ไม่เปลี่ยนข้อมูล (เพิ่มค่า `lippedChannel` ที่อนุญาตเท่านั้น)

คุณสมบัติหน้าตัดไม่ได้เก็บในไฟล์ เพราะคำนวณจาก dims ทุกครั้งเพื่อกันข้อมูลไม่ตรงกัน

## Member (discriminated by `type`)
```json
{ "id": "C-001", "type": "column", "startNode": "N-001", "endNode": "N-013",
  "sectionId": "SEC-C400", "materialId": "MAT-C24", "rotation": 0,
  "offsets": { "start": 0, "end": 0 }, "releaseId": null, "metadata": {},
  "baseStoryId": "ST-01", "topStoryId": "ST-02" }
```
- คาน (beam) ใช้ `storyId` แทน `baseStoryId` และ `topStoryId`
- **คาน schema v4 (Package 01.5)** มีฟิลด์เพิ่ม:
  ```json
  { "usageOverride": null, "levelOffsets": { "start": 0, "end": 0 }, "cardinalPoint": 8 }
  ```
  - `usageOverride`: `"girder" | "secondary" | "cantilever" | null` (null = จำแนกจากการเชื่อมต่ออัตโนมัติ) ค่า `unsupported` เป็นผลจำแนกเท่านั้น เก็บเป็น override ไม่ได้
  - `levelOffsets`: ระยะยกหรือลดปลายคานจากจุดต่อในแนวดิ่ง (mm, บวก = ขึ้น) ไม่ย้ายจุดต่อ
  - `cardinalPoint`: จำนวนเต็ม 1–11 ตำแหน่งบนหน้าตัดที่เส้นจุดต่อผ่าน
    ```
    7 8 9   บน (+z local)
    4 5 6   กลาง          10 = centroid, 11 = shear center
    1 2 3   ล่าง (−z local)   ซ้าย = −y local, ขวา = +y local
    ```
  - migration v3 → v4: คานเดิมได้ `usageOverride: null`, `levelOffsets: {0, 0}`, `cardinalPoint: 10` (ภาพเหมือนเดิม) คานที่สร้างใหม่ได้ 8
  - ความยาวและปริมาตรของคานคิดจาก physical line (รวม level offset) ดู ADR-022
- Length, Volume และ Local Axis เป็นค่าที่คำนวณได้ จึงไม่เก็บในไฟล์
- เสาเก็บ start node เป็นจุดล่างเสมอ
- **`metadata` (v2)** เป็น record อิสระ (ข้อมูลภายในต้องเป็น JSON)
  - `metadata.legacy` มาจากการ import ระบบเดิม: `{ id, i, j, section, endpointsReversed, axisMap: { local1|local2|local3: { legacyAxis: "x"|"y"|"z", sign: 1|-1 } } }`
    - ความหมาย: แกน local n ของ CIVILVERSE = sign × แกนเดิม
  - `metadata.copiedFrom` มาจากคำสั่ง Copy

## Footing (schema v5 · Package 01.6)
```json
{ "id": "F-001", "kind": "pileCap", "name": "", "center": { "x": 0, "y": 0 }, "topZ": 0,
  "size": { "B": 1100, "L": 1100, "H": 600 }, "rotation": 0, "columnNodeId": "N-001",
  "materialId": "MAT-C24", "metadata": {} }
```
- `kind`: `pileCap` (ฐานรากบนเข็ม) | `spread` (ฐานแผ่ — ห้ามมีเข็ม)
- กล่อง B (แกน local x) × L (แกน local y) × H ศูนย์กลางที่ `center`, หลังฐานที่ `topZ`, หมุนรอบแกน Z ด้วย `rotation` (rad)
- `columnNodeId`: จุดต่อโคนเสาที่ฐานรากรับ (null ได้)

## Pile (schema v5 · Package 01.6)
```json
{ "id": "P-001", "type": "drivenSquare", "size": 220, "length": 12000, "headZ": -525,
  "design": { "x": -330, "y": -330 },
  "asBuilt": { "x": -270, "y": -370, "surveyedAt": "2026-12-11", "note": "" },
  "footingId": "F-001", "materialId": "MAT-C24", "metadata": {} }
```
- `type`: `drivenSquare` (เข็มตอกสี่เหลี่ยม, `size` = ด้าน) | `bored` (เข็มเจาะ, `size` = เส้นผ่านศูนย์กลาง)
- เข็มแนวดิ่ง หัวเข็ม (ระดับตัด) ที่ `headZ` ปลายที่ `headZ − length`
- `design` = ตำแหน่งตามแบบ, `asBuilt` = ตำแหน่งจริงจากการสำรวจ (null = ยังไม่สำรวจ) ตำแหน่งที่โมเดลใช้คือ as-built ถ้ามี
- migration v4 → v5: เพิ่ม `footings: []`, `piles: []` เท่านั้น
- validation ที่เพิ่ม: `PILE_HEAD_LEVEL`, `PILE_OUTSIDE_FOOTING`, `PILE_OVERLAP`, `PILE_FOOTING_MISSING`, `PILE_IN_SPREAD_FOOTING` (error) · `PILE_EDGE_DISTANCE`, `PILE_SPACING`, `PILE_AS_BUILT_DEVIATION`, `PILE_AS_BUILT_OUTSIDE_FOOTING`, `FOOTING_ECCENTRICITY`, `PILECAP_WITHOUT_PILES`, `FOOTING_TOP_MISMATCH` (warning) — เกณฑ์ระยะและค่ายอมให้เป็นค่าตัวอย่าง (ADR-025) · `FOOTING_COLUMN_OUTSIDE` (error) เมื่อโคนเสาอยู่นอกขอบฐานราก · `PILE_OVERLAP` ตรวจจากรูปหน้าตัดจริง (สี่เหลี่ยมตามแกนฐานราก, วงกลม)

## Slab (schema v6 · Package 01.7)
```json
{ "id": "SL-002", "kind": "castInPlace", "name": "A-B/1-2", "storyId": "ST-002", "levelOffset": 0,
  "boundary": [{ "x": 0, "y": 0 }, { "x": 4000, "y": 0 }, { "x": 4000, "y": 5000 }, { "x": 0, "y": 5000 }],
  "thickness": 120, "topping": 0, "spanAngle": 0,
  "openings": [{ "id": "OP-001", "kind": "stair", "name": "", "boundary": [ … ], "metadata": {} }],
  "materialId": "MAT-C24", "metadata": {} }
```
- `kind`: `onGround` (พื้นวางบนดิน) | `castInPlace` (พื้นหล่อในที่บนคาน) | `precast` (แผ่นพื้นสำเร็จรูป + topping)
- หลังพื้น = ระดับชั้น `storyId` + `levelOffset` (มม., + ขึ้น) · ความหนารวม = `thickness` (+ `topping` สำหรับ precast)
- `boundary`: รูปหลายเหลี่ยมธรรมดา 3–1000 จุด (มม., เก็บทวนเข็มนาฬิกา) · `openings[].boundary` ต้องอยู่ภายในพื้นทั้งหมดและไม่แตะขอบ
- `topping` ≥ 0 ใช้กับ precast เท่านั้น · `spanAngle` (rad รอบแกน Z) = ทิศทางพาดของแผ่นพื้น
- ปริมาณ: พื้นที่สุทธิ = พื้นที่ขอบ − ช่องเปิด · คอนกรีตหล่อในที่ = พื้นที่สุทธิ × thickness (precast: × topping) · พื้นที่แผ่นพื้นสำเร็จรูปรายงานแยก
- migration v5 → v6: เพิ่ม `slabs: []` และ `view.show.slabs = true` เท่านั้น
- validation ที่เพิ่ม: `SLAB_INVALID_BOUNDARY`, `SLAB_STORY_MISSING`, `OPENING_INVALID_BOUNDARY`, `OPENING_OUTSIDE_SLAB`, `OPENING_OVERLAP`, `SLAB_OVERLAP` (error) · `SLAB_EDGE_UNSUPPORTED`, `SLAB_PRECAST_BEARING`, `SLAB_ON_GROUND_ABOVE_BASE`, `SLAB_TOPPING_IGNORED`, `SLAB_THIN` (warning, เกณฑ์ความหนาเป็นค่าตัวอย่าง) · ใช้ `DUPLICATE_ID`, `INVALID_MATERIAL_REF`, `NON_FINITE_GEOMETRY` เดิม (ADR-026)

## Future (Package 02+)
`loadCases`, `loadCombinations`, `nodalLoads` (`F[6]`), `memberLoads`, `boundaryConditions` (`dof[6]`), `endReleases` (`start[6]`, `end[6]`), `analysisResults: null`, `designResults: null`, `reinforcement`, `quantities: null`, `drawingRefs`

## ViewSettings
`displayMode` (`solid | wireframe | analytical`), `projection` (`perspective | orthographic`), `show.{grid, nodes, columns, beams, stories, labels, globalAxes, localAxes}`, `activeStoryId`, `storyFilter` (`all | active`)

## รหัส ID
| prefix | object |
|---|---|
| `N-001` | node |
| `C-001` | column |
| `B-001` | beam |
| `MAT-…` | material |
| `SEC-…` | section |
| `ST-01` | story |
| `GX-01`, `GY-01` | grid line |

ID ใหม่จะได้เลขถัดจากเลขสูงสุดที่มีอยู่

## กติกาที่บังคับเพิ่มใน Package 01.1 (schema v1 เดิม)
- **Strict types ทั้งสองฝั่ง:**
  - สตริง `"1000"` ไม่ถือเป็นตัวเลข, `1` ไม่ถือเป็น boolean, `5` ไม่ถือเป็น id
  - field จำนวนเต็มรับ `2.0` ได้
  - หน่วยแสดงผลที่ไม่รู้จักทำให้ไฟล์ถูกปฏิเสธ
- **หน่วยใหม่:** `stress` รับ `tf/m²` (หน่วยของโปรแกรม 3D Frame เดิม = 0.00980665 MPa)
- **Unknown fields:**
  - field ที่ไม่อยู่ใน schema จะไม่ถูกทิ้ง แต่จะเก็บไว้และบันทึกกลับตามเดิม
  - โปรแกรมแจ้ง path เช่น `nodes[0].vendorTag` ให้ผู้ใช้ทราบ และ API `/api/v1/projects/validate` คืน `unknownFields`
- **ข้อกำหนดที่ตรวจโดย validation (ไม่ใช่ schema):**
  - `offsets.start` และ `offsets.end` ต้อง ≥ 0 และผลรวมต้องน้อยกว่าความยาวชิ้นส่วน (`INVALID_OFFSET`)
  - story reference ของชิ้นส่วนต้องตรงกับชั้นของ node (`MEMBER_STORY_MISMATCH`)
  - เสาต้องเก็บจุดล่างเป็น start (`COLUMN_REVERSED`)
  - วัสดุที่ `sample: false` ต้องมีเอกสารอ้างอิงใน `source` (`UNVERIFIED_MATERIAL_SOURCE`) — *v2 แทนด้วย `UNVERIFIED_MATERIAL` ดูด้านล่าง*
- **การตั้ง `sample: false`:**
  - (01.1) ทำได้ผ่าน `updateMaterial(..., { confirmStandard: true })` เท่านั้น — *v2: ใช้ `{ verification: { standard, clause, verifiedBy } }` แทน*
  - ถ้าแก้ค่าวัสดุภายหลัง วัสดุจะกลับเป็น sample
- **Legacy import:**
  - node เก็บ `metadata.legacyId` เสมอ และเก็บ `metadata.legacySupport` (array 6 ค่า) เมื่อโปรแกรมเดิมกำหนดจุดรองรับไว้
- ทั้งสองฝั่งต้องให้ผลเหมือนกันตาม [`samples/schema-contract.json`](../samples/schema-contract.json) และ [`samples/validation-contract.json`](../samples/validation-contract.json)
- Regenerate ด้วย:

  ```powershell
  $env:UPDATE_SAMPLES=1; npx vitest run contract
  ```

## Schema v2 (Package 01.2 · Founder อนุมัติ)
- **การเปลี่ยนแปลงจาก v1:**
  - `Member.metadata` (required)
  - `Material.verification` (required, nullable)
  - list ระดับบนสุด (`stories`, `nodes`, `materials`, `sections`, `members`) จำกัดไม่เกิน 200,000 รายการ (`MAX_OBJECTS`)
- **Migration v1 → v2 (อัตโนมัติตอนเปิดไฟล์):**
  - เพิ่ม `metadata: {}` และ `verification: null` เฉพาะที่ยังไม่มี
  - ไม่แก้ค่าอื่นและไม่ลบ unknown fields
  - แจ้งผู้ใช้ว่าไฟล์ถูกแปลง และไฟล์จะถูกบันทึกเป็น v2 ในครั้งถัดไป
- ไฟล์ที่ `schemaVersion` ไม่ใช่จำนวนเต็ม, น้อยกว่า 1 หรือมากกว่ารุ่นปัจจุบัน (8) จะถูกปฏิเสธ
- **ตัวอย่าง:**
  - ไฟล์ v1: `samples/legacy-v1-demo-project.cvp.json`
  - ไฟล์ v8 (ปัจจุบัน): `samples/demo-project.cvp.json`
- **กติกาที่ validation เปลี่ยนใน v2:**
  - `UNVERIFIED_MATERIAL` (error) ใช้แทน `UNVERIFIED_MATERIAL_SOURCE`
  - เพิ่ม `NON_FINITE_GEOMETRY` (error) เมื่อความยาวหรือแกน local คำนวณแล้วเกินช่วงตัวเลข
  - หน้าตัดที่คุณสมบัติใดก็ตามเกินช่วงตัวเลขถือว่าไม่ถูกต้อง (`INVALID_SECTION_DIMENSION`)
- **ข้อจำกัดของ Engine API:**
  - body ใหญ่เกิน 50 MB → 413
  - JSON ผิดรูปแบบหรือซ้อนลึกเกิน 64 ชั้น → 400
  - ผิด schema, version ไม่รองรับ หรือ list ยาวเกินกำหนด → 422
- **ผลลัพธ์ `summary`:**
  - มี `quantityStatus` (`blocked` | `provisional`) และ `errorCount`
  - ถ้า `blocked` ค่า `grossVolume_m3` จะเป็น `null`

## Schema v3 (Package 01.3)
- **การเปลี่ยนแปลงจาก v2:** `settings.units` เปลี่ยนจาก 1 หน่วยต่อ dimension เป็น `{ unit, digits }` ต่อ quantity kind (ตารางในหัวข้อ Settings)
- **หน่วยใหม่:**
  - dimension `inertia`: mm⁴, cm⁴, m⁴
  - dimension `forcePerLength` (canonical N/mm = kN/m): N/mm, N/m, kN/m, kgf/m, tf/m
  - `stress` เพิ่ม kN/m² (= kPa) และ kgf/m²
- **Migration v2 → v3 (อัตโนมัติตอนเปิดไฟล์):**
  - kind ที่มีอยู่แล้วใน v2 ใช้หน่วยเดิมของผู้ใช้ (`length` → `structureLength`, `area` → `sectionArea` ฯลฯ)
  - kind ใหม่ได้หน่วยที่สอดคล้องกับหน่วยเดิม เช่น force `tf` → lineLoad `tf/m`, areaLoad `tf/m²`; area `cm²` → `cm³`, `cm⁴`
  - `sectionLength` และ `displacement` เป็น `mm`
  - `digits` ใช้ค่าเริ่มต้นของแต่ละหน่วย
  - key ที่ไม่รู้จักใน `units` เก็บไว้ และหน่วย v2 ที่ไม่ถูกต้องถูกคัดลอกไปตรง ๆ ไฟล์จึงยังถูกปฏิเสธเหมือนเดิม
  - เป็นขั้น migration แรกที่เปลี่ยนรูปแบบค่าเดิม (ขั้น v1 → v2 เพิ่ม field อย่างเดียว)
- (สถานะเมื่อออก v3 — Package 01.3) ไฟล์ที่ `schemaVersion` มากกว่า 3 ถูกปฏิเสธ · **ปัจจุบัน** รุ่นสูงสุดคือ 8 ดูหัวข้อ Top level และ Migration chain

## Migration chain (ปัจจุบัน v8)
| ขั้น | Package | การเปลี่ยนแปลง |
|---|---|---|
| v1 → v2 | 01.2 | member ได้ `metadata: {}`, material ได้ `verification: null` |
| v2 → v3 | 01.3 | `settings.units` เป็น `{ unit, digits }` ต่อ quantity kind (ขั้นเดียวที่แปลงค่าเดิม) |
| v3 → v4 | 01.5 | คานได้ `usageOverride: null`, `levelOffsets: {0, 0}`, `cardinalPoint: 10` |
| v4 → v5 | 01.6 | เพิ่ม `footings: []`, `piles: []` |
| v5 → v6 | 01.7 | เพิ่ม `slabs: []`, `view.show.slabs = true` |
| v6 → v7 | 01.8a | ไม่เปลี่ยนข้อมูล (อนุญาต `lippedChannel`) |
| v7 → v8 | 01.8a review M-06 | section ได้ `source: ''`, `sample: false`, `verification: null` |

ทุกขั้นทำทั้ง `serialize.ts › migrate()` และ `schema.py › migrate()` · contract `samples/schema-contract.json` มีไฟล์ v1–v7 ทุกรุ่นที่ต้อง migrate ได้ผลเหมือนกันทั้งสองภาษา · field ที่ไม่รู้จักถูกเก็บไว้และรายงานเป็น `unknownFields`

## End releases และ metadata ของโครงหลังคา (Package 01.9 · ไม่แก้ schema)
- `future.endReleases[]`: `{ id, name, start[6], end[6] }` ลำดับ DOF `ux, uy, uz, rx, ry, rz` และ `true` = ปล่อย · `R-PIN` = `[F,F,F,F,T,T]` ทั้งสองปลาย
- `Member.releaseId` ต้องอ้างถึง release ที่มีอยู่ ไม่เช่นนั้นเป็น `INVALID_RELEASE_REF` (error)
- โครงถัก: `metadata.roofFraming: true`, `trussRole` (`top|bottom|vertical|diagonal|purlin|brace`), `truss` (`T1`…), `bay`
- โครงจันทัน: `metadata.roofFraming: true`, `framingRole` (`ridge|hip|valley|rafter|jack|tie|post|strut|purlin|brace`), `roof` (`gable|hip|shed`)
- คานที่ถูกแบ่งอัตโนมัติ: `metadata.splitFrom` = id คานเดิม

## Versioning
เมื่อแก้ schema ให้:
1. bump `SCHEMA_VERSION` ทั้งใน TypeScript และ Python
2. เพิ่ม migration ใน `serialize.ts › migrate()` และ `schema.py › migrate()` ให้ได้ผลเหมือนกัน (contract test ตรวจ)
3. regenerate sample ด้วย `UPDATE_SAMPLES=1 npx vitest run sample`
4. บันทึกใน CHANGELOG
