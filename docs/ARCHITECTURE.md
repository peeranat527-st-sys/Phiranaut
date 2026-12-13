# ARCHITECTURE — CIVILVERSE PRO (Package 01)

## 1. ภาพรวม

```
┌──────────────────────────── web (browser) ─────────────────────────────┐
│  UI (React)            Render (React Three Fiber / three.js)            │
│  ui/*  ──actions──►  store/store.ts (Zustand)  ◄──reads── render/*      │
│                         │  project = single source of truth             │
│                         │  apply(label, fn) → history + validation      │
│                         ▼                                                │
│  core/  (pure TypeScript, no React, no three.js)                        │
│   units/  coords/  model/{schema,project,grid,story,nodes,members,      │
│           serialize,legacyImport}  library/{materials,sections}         │
│           validation/  demo/                                             │
│  io/fileio.ts  (save/open/import/export/autosave in the browser)        │
└──────────────────────────────────────────────────────────────────────────┘
              │  same JSON file (.cvp.json, schema v1)
┌──────────── engine (Python) ────────────┐
│ civilverse_engine/schema.py  (Pydantic) │  ← mirror of core/model/schema.ts
│ validate.py · units.py · app.py (API)   │  ← Package 02+: solver (NumPy/SciPy)
└─────────────────────────────────────────┘
```

**หลักการ**

1. `core/` เป็นโค้ดวิศวกรรมล้วน ไม่รู้จัก React หรือ three.js ทดสอบด้วย Vitest ได้โดยไม่ต้องมีเบราว์เซอร์
2. ทุกฟังก์ชันใน `core/model` เป็น pure function รับ `Project` แล้วคืน `Project` ใหม่ (immutable) หรือ throw `Error` ที่มีข้อความภาษาไทย
3. UI แก้โมเดลผ่าน `store.apply(label, fn)` เท่านั้น ทำให้ทุกจุดได้รับผลพร้อมกัน ได้แก่ engineering model, geometry, Properties, Explorer, Validation และ Undo/Redo
4. Renderer อ่านโมเดลผ่าน coordinate transformation layer เท่านั้น และไม่เขียนพิกัดกลับ

## 2. Architecture Decision Records

### ADR-001 สร้างโปรเจคใหม่ด้วย stack ตามสเปก
- **บริบท:** ไม่มี repository เดิม งานเดิมคือ Artifact HTML ไฟล์เดียว ("3D Frame วิเคราะห์โครงสร้าง") มี direct-stiffness solver แบบ vanilla JS และใช้หน่วยตัน-เมตร
- **ตัดสินใจ:** ใช้ React 19 + TypeScript 7 + Vite 8 + three 0.187 / R3F 9 / drei 10 + Zustand 5 + zod 4 ตามสเปก (Founder อนุมัติ 2026-12-10) และไม่แก้ Artifact เดิม
- **ผล:** โมเดลจาก Artifact เดิมนำเข้าได้ผ่าน `File › Import` (`core/model/legacyImport.ts`) ส่วน solver จะย้ายมาเป็น Python ใน Package 02

### ADR-002 หน่วยภายใน N, mm, MPa
- เก็บเฉพาะหน่วย canonical ในโมเดล ได้แก่ length mm, force N, stress MPa, mass kg, angle rad, moment N·mm, area mm², volume mm³, density kg/m³
- factor การแปลงทั้งหมดอยู่ใน `core/units/units.ts` (ฝั่ง Python มี mirror ที่ `engine/civilverse_engine/units.py`) และห้าม hard-code ที่อื่น
- แปลงหน่วยเฉพาะตอนรับข้อมูลและแสดงผลผ่าน `ui/format.ts` (`fmt`, `toInput`, `fromInput`)
- kg/kgf และ tonne/tf อยู่คนละ dimension จึงแปลงข้ามกันไม่ได้ ทั้งระดับ type และ runtime (มี test ยืนยัน)
- g = 9.80665 m/s² (standard gravity)

### ADR-003 ระบบพิกัด
- Engineering: right-handed, X และ Y แนวราบ, Z ชี้ขึ้น, หน่วย mm
- three.js: Y-up, หน่วยเมตร
- `core/coords/transform.ts` แปลงพิกัดด้วยสูตร `render = (x, z, −y) / 1000` (det = +1 จึงคงความเป็น right-handed) มี round-trip test และ handedness test
- แกนท้องถิ่นของชิ้นส่วน:
  - แกน 1 (x) ชี้จาก start ไป end
  - ชิ้นส่วนที่ไม่ตั้งดิ่ง: แกน 3 (z) ชี้ขึ้นตามแนว global Z
  - ชิ้นส่วนแนวดิ่ง: แกน 3 = +X global
  - หมุนรอบแกน 1 ได้ด้วยค่า `rotation`
  - ขนาด b วางตามแกน 2 และ h วางตามแกน 3

### ADR-004 Physical vs Analytical
- ชิ้นส่วนมีข้อมูลชุดเดียว (`Member`) ใช้ทั้ง analytical model (เส้น node→node) และ physical model (กล่องขนาดหน้าตัดจริง หักด้วย end offset) ผูกกันด้วย Member ID
- การเชื่อมต่อทางวิศวกรรมเกิดจากการใช้ node id ร่วมกันเท่านั้น วัตถุ 3D ที่แค่สัมผัสกันจะไม่ถือว่าเชื่อมกัน

### ADR-005 Undo/Redo = immutable snapshots
- ประวัติเก็บ reference ของ `Project` ก่อนหน้า (ไม่เกิน 200 ขั้น) ด้วย structural sharing จึงใช้หน่วยความจำน้อย
- object ที่ไม่ถูกแก้คงเป็น object เดิม (identity เดิม) ทำให้ `MemberView` (React.memo) render ใหม่เฉพาะชิ้นที่แก้
- view settings (กล้อง, การแสดงผล) ไม่ถูกเก็บใน undo history

### ADR-006 กลยุทธ์ rendering (โน้ตบุ๊ก RAM 16 GB)
- geometry ของกล่องและทรงกระบอกใช้ร่วมกันทุกชิ้นส่วน แต่ละชิ้นปรับแค่ scale และ quaternion
- จุดต่อใช้ `InstancedMesh` ตัวเดียว
- การ pick ใช้ raycast เอง (`PickLayer`) และ throttle hover ด้วย requestAnimationFrame
- ข้อจำกัด: 1 ชิ้นส่วนเท่ากับ 1 draw call ซึ่งเพียงพอระดับหลายพันชิ้น ถ้าโมเดลใหญ่กว่านี้ควรเปลี่ยนเป็น instancing ตามหน้าตัด (งาน Package 03)

### ADR-007 ไฟล์โปรเจค
- รูปแบบ JSON `.cvp.json` มี `schema: "civilverse.project"` และ `schemaVersion: 1` ตรวจด้วย zod (web) และ Pydantic (engine)
- ไฟล์จาก schema รุ่นใหม่กว่าจะถูกปฏิเสธพร้อมข้อความ (ไม่ downgrade แบบเงียบ) และมี migration chain รองรับรุ่นถัดไป
- บันทึกผ่าน File System Access API ถ้าเบราว์เซอร์รองรับ (Chrome/Edge) ถ้าไม่รองรับจะดาวน์โหลดไฟล์แทน
- Auto Save เก็บใน `localStorage` ทุก 30 วินาทีและก่อนปิดหน้า เมื่อเปิดโปรแกรมใหม่จะถามว่าจะกู้คืนหรือไม่

### ADR-008 Engine ใน Package 01
- มีเฉพาะ schema mirror, การตรวจสอบโมเดล, model summary และ unit conversion API
- **ยังไม่มี solver** และไม่มี endpoint ใดคืนผลวิเคราะห์
- web ยังไม่เรียก engine (ทำงาน offline ได้) การเชื่อมต่อเป็นงานใน Package 02

### ADR-009 การบันทึกไฟล์ต้องไม่ทับการแก้ไขล่าสุด (Package 01.1 · R01)
- `saveProject()` จำ object `Project` ที่ถูก serialize (snapshot) ไว้ แล้วเรียก `markSaved(snapshot, stamped, name)`
- ถ้าระหว่างเขียนไฟล์มีการแก้ไขเพิ่ม (`project !== snapshot`) store จะ**เก็บการแก้ไขนั้นไว้** รับเฉพาะ `projectVersion` และ `modifiedAt` จากไฟล์ที่บันทึก และคงสถานะ *ยังไม่ได้บันทึก*
- บันทึกได้ครั้งละ 1 งาน (`saving` guard)
- **แทนที่:** `markSaved(p, fileName)` เดิมที่เขียน project ทั้งก้อนทับ state ปัจจุบัน ซึ่งเป็นสาเหตุของ R01

### ADR-010 Undo/Redo เก็บเฉพาะเนื้อหาวิศวกรรม (R09 · แก้ ADR-005)
- undo/redo คืนค่าโมเดลจาก snapshot แต่**คง view settings ปัจจุบัน** และคง `projectVersion` และ `modifiedAt` ของการบันทึกครั้งล่าสุด
- หลัง undo/redo, apply และ load ระบบจะตัด selection, hover และ pending node ที่ชี้ไปยัง object ที่ไม่มีแล้ว และรีเซ็ต `activeStoryId` ที่ไม่มีแล้วเป็น `null`
- สถานะ dirty คำนวณจาก identity ของเนื้อหา (`contentKey`: settings, grids, stories, nodes, materials, sections, members, future, meta ยกเว้นตราประทับการบันทึก) เทียบกับสถานะที่บันทึกล่าสุด ถ้า undo กลับถึงสถานะที่บันทึกไว้ dirty จะเป็น false

### ADR-011 Member integrity หลังย้าย node (R04, R05, R11 · `core/model/integrity.ts`)
- ทุกคำสั่งที่ย้ายจุดต่อ (`updateNode`, `updateStory` เมื่อย้ายองค์อาคาร, `updateGridLine` แบบ move-objects และ `mergeDuplicateNodes`) เรียก `reconcileMembers(before, after, nodeIds)` ซึ่ง
  1. สลับปลายเสาให้ start อยู่ล่างเสมอ (สลับ end offset ไปด้วย)
  2. อัปเดต story reference ของชิ้นส่วนตาม node
  3. ปฏิเสธการแก้ไขถ้า end offset รวมยาวกว่าชิ้นส่วนใหม่
  4. ปรับเฉพาะค่า `rotation` เพื่อให้แกน 3 ของชิ้นส่วนชี้ทิศเดิม ป้องกันหน้าตัดพลิก 90° เมื่อเสาเอียงเล็กน้อยหรือคานกลายเป็นแนวดิ่ง **ไม่มีการเปลี่ยนสูตรวิศวกรรม** กฎ local axis ใน ADR-003 ยังเหมือนเดิม
- การย้ายกริดหรือระดับชั้นที่ทำให้ node ซ้อนกับ node อื่นจะถูกปฏิเสธ

### ADR-012 Legacy import แปลงหน่วย ไม่คำนวณใหม่ (R02)
- E และ G ของโปรแกรมเดิม (t/m²) แปลงด้วยหน่วย `tf/m²` = 9.80665/1000 MPa ซึ่งเพิ่มใน `units.ts` และ `units.py`
- ν = E/(2G) − 1 และความหนาแน่น = γ × 1000 kg/m³ (1 tf คือน้ำหนักของมวล 1 tonne ภายใต้ standard gravity)
- หน้าตัดที่มี E, G หรือ γ ของตัวเองจะได้วัสดุแยก ทุกวัสดุยังเป็น `sample: true`
- **Axis mapping:** โปรแกรมเดิมวาง h ตามแกน y_L ส่วน CIVILVERSE วาง h ตามแกน 3 จึงตั้ง `rotation` ให้แกน 3 ขนานกับ y_L เดิม
  - ผลคือ rotation = 0 สำหรับทุกชิ้น ยกเว้นชิ้นที่ 0.999 < |x_z| < 0.999999
  - ชิ้นที่โปรแกรมเดิมถือเป็นแนวดิ่ง (|x_z| > 0.999) จะนำเข้าเป็นเสา
- **แทนที่:** การนำเข้าเดิมที่สร้างวัสดุ `sampleConcrete` ใหม่จาก fc และทิ้งค่า E, G และ γ

### ADR-013 สัญญา TS ↔ Python (R08, R14)
- Pydantic ใช้ strict types ระดับ field (สตริงไม่ใช่ตัวเลข, 1 ไม่ใช่ boolean) ตรวจหน่วยแสดงผลตอน parse และกำหนด type ของ `future` เหมือน zod
- field ที่ schema ไม่รู้จัก**ถูกเก็บไว้ทั้งสองฝั่ง** (TS: `parseProjectWithReport`, Python: `extra="allow"` + `unknown_fields()`) และรายงาน path ให้ผู้ใช้เห็น
- `samples/schema-contract.json` และ `samples/validation-contract.json` สร้างจากฝั่ง TS (`contract.test.ts`) แล้ว pytest ตรวจว่า Python ให้ผลเดียวกันทุกกรณี
- Validator ของ Python เป็น port เต็มของ `validate.ts` และ `summary()` ไม่ raise กับข้อมูลที่ผ่าน schema แล้ว (แก้ HTTP 500, R07)
- **ไม่ bump schemaVersion** เพราะไม่มี field เพิ่ม ลบ หรือเปลี่ยนความหมาย ที่เปลี่ยนมีเพียงค่าที่รับได้ ได้แก่หน่วย `tf/m²` และ unknown fields ที่เก็บไว้ **รอ Founder ยืนยัน**

### ADR-014 ไม่สร้าง geometry สมมติ (R15)
- `render/memberSpec.ts` ตัดสินว่าชิ้นส่วนจะวาดแบบ `solid`, `outline` (หน้าตัดเหล็กที่ยัง Pending ใช้ขนาดภายนอกจริง) หรือ `invalid`
- ชิ้นที่ข้อมูลผิดจะวาดเป็นเส้นประสีแดงตามแนวแกนเท่านั้น
- **แทนที่:** fallback ขนาด 100×100 mm และ `Math.max(phys, 1)` เดิม

### ADR-015 Schema v2 และ migration (Package 01.2 · Founder อนุมัติ)
- `SCHEMA_VERSION = 2` ทั้ง `schema.ts` และ `schema.py`
- `migrate()` ใน `serialize.ts` และ `migrate()` ใน `schema.py` เป็นลำดับขั้นเดียวกัน
  - แต่ละขั้น**เพิ่ม**เฉพาะสิ่งที่รุ่นถัดไปต้องมี
  - ไม่เปลี่ยนหรือลบค่าเดิม และ unknown fields ยังอยู่ครบ
- การอ่านไฟล์ (`parseProjectWithReport`, `load_project_with_report`) ทำตามลำดับนี้:
  1. ปฏิเสธไฟล์รุ่นที่ใหม่กว่า
  2. migrate
  3. ตรวจ strict
  4. รายงาน `migratedFrom`
- วัสดุ v1 ที่ `sample=false` ยังคงสถานะเดิม แต่ validation จะรายงาน `UNVERIFIED_MATERIAL` จนกว่าจะเพิ่มบันทึกการตรวจสอบ (migration ไม่สร้างหลักฐานแทนผู้ใช้)
- **แทนที่:** ADR-013 ข้อ "ไม่ bump schemaVersion"

### ADR-016 Member metadata และ traceability (M04, M05)
- `Member.metadata` เป็น record อิสระ
  - การ import จากระบบเดิมเก็บ `metadata.legacy`
  - การ copy เก็บ `metadata.copiedFrom` และไม่คัดลอก `legacy`
- `Material.verification` คือหลักฐานการตรวจสอบ เก็บมาตรฐาน, ข้อ, ผู้ตรวจ, เวลา และ snapshot ของค่า
  - วัสดุจะนับว่า "ตรวจสอบแล้ว" เมื่อ snapshot ตรงกับค่าปัจจุบันทุกตัว (`verificationProblem`)
  - โปรแกรมไม่ได้ตรวจเนื้อหามาตรฐานเอง

### ADR-017 Integrity gate และ Merge Preview บังคับ (C01–C03)
- `store.apply` ตรวจด้วย `assertMemberIntegrity` เฉพาะชิ้นที่การแก้ไขนั้นกระทบ (`geometryChangedMembers`) แล้วจึง commit
  - ถ้าไม่ผ่าน จะไม่บันทึก และแสดงเหตุผลทุกข้อ
  - การตรวจเฉพาะชิ้นที่ถูกกระทบทำให้โมเดลเก่าที่มี warning อยู่แล้วยังแก้ส่วนอื่นได้
- Copy/Move รายงานผลผ่าน `CopyReport` และจุดต่อที่มีข้อมูลจะไม่ถูกลบเงียบ ๆ
- Merge ทำได้ผ่าน `previewMerge` แล้วตามด้วย `mergeDuplicateNodes(p, tol, resolution)` เท่านั้น
  - ถ้ามีข้อขัดแย้งที่ยังไม่ได้เลือก จะ throw และไม่แก้ข้อมูลใด
  - UI ต้องผ่านหน้าต่าง `MergePreviewDialog` เสมอ
- **แทนที่:** merge 01.1 ที่เก็บชิ้นแรกอัตโนมัติแล้วแค่เตือน `typeConflicts`

### ADR-018 Session ของเอกสารและ viewDirty (C04, M06)
- store มี `sessionId` ใหม่ทุกครั้งที่ load หรือสร้างโปรเจคใหม่
- งานไฟล์ (save) จับ session ไว้ตอนเริ่ม
  - `markSaved` จะไม่แตะโปรเจคของ session อื่น
  - file handle ผูกกับ session
- `viewDirty` แยกจาก `dirty` ตามที่ Founder อนุมัติ
  - การเปลี่ยนมุมมองไม่ทำให้งานกลายเป็น "ยังไม่บันทึก"
  - Save เก็บมุมมองลงไฟล์ด้วย
  - undo/redo ไม่ย้อนมุมมอง

### ADR-019 Instanced member rendering (m02)
- `render/memberBatches.ts` (pure function) แบ่งชิ้นส่วนเป็น batch
  - ชิ้นในสถานะปกติวาดด้วย InstancedMesh ต่อ geometry และเส้นขอบรวมเป็น LineSegments ชุดเดียว
  - ชิ้นที่ถูกเลือก, hover, invalid หรือ pending วาดแยกทีละชิ้น
- การเลือกด้วยเมาส์ใช้ `instanceId` (`userData.kind = 'member-instances'`)
- **แทนที่:** "หนึ่ง component ต่อชิ้น" ของ Package 01 สำหรับชิ้นในสถานะปกติ (`MemberView` ยังใช้กับชิ้นที่วาดแยก)

### ADR-020 หน่วยแสดงผลแยกตามชนิดของค่า (Package 01.3 · schema v3)
- **บริบท:**
  - เดิมเลือกหน่วยได้ 1 หน่วยต่อ dimension ระยะอาคารกับขนาดหน้าตัดจึงต้องใช้หน่วยเดียวกัน
  - ผลคือบั๊กใน Section Library: ค่า 300 ถูกอ่านเป็น 300 ม.
  - โปรแกรมโครงสร้างทั่วไป (เช่น ETABS) แยกหน่วยตามชนิดของค่า และตั้งจำนวนทศนิยมแยกได้
- **การตัดสินใจ:**
  - เพิ่ม `QUANTITY_KINDS` (kind → dimension) ใน `units.ts` และ mirror ใน `units.py`
  - UI เรียก `fmt / toInput / fromInput / du` ด้วย **kind** แทน dimension
  - `settings.units` เก็บ `{ unit, digits }` ต่อ kind
  - preset 3 ชุดเดิมยังอยู่ และขยายให้ครบทุก kind
  - Status Bar มีปุ่ม Units ที่แสดงชื่อ preset หรือคำว่า Custom
- **คงไว้จาก ADR-002:**
  - หน่วยภายใน N, mm, MPa
  - factor อยู่ที่ `units.ts` / `units.py` ที่เดียว
  - ตัวอ่านตัวเลขแบบเข้มงวด
  - ตรวจ overflow / underflow
- **แทนที่:** ตาราง `DIGITS` ที่ฝังในโค้ด `ui/format.ts` และหน่วย ×10⁶ mm⁴ ที่ฝังใน Properties
- **ผลกระทบ:** schema v3 พร้อม migration v2 → v3 ที่ให้ผลตรงกันทั้ง TS และ Python (ตรวจด้วย contract test)

### ADR-021 Workflow การโมเดลตามแนวทาง Revit Structure (Package 01.4 · ไม่แก้ schema)
- **บริบท:** ศึกษาคู่มือ Revit Structure ([REVIT_STUDY.md](REVIT_STUDY.md)) พบ workflow ที่ช่วยโมเดลอาคารหลายชั้นได้เร็ว และยังไม่มีในโปรแกรมของเรา
- **การตัดสินใจ:**
  - รวมไว้ใน `core/model/modeling.ts` เป็นฟังก์ชันบริสุทธิ์ที่มีเทสต์ครบ และไม่เก็บข้อมูลใหม่ในไฟล์
  - **Structural Usage** คำนวณจากการเชื่อมต่อทุกครั้ง ยังไม่เก็บเป็นค่าในไฟล์
    - Revit ให้ผู้ใช้ override ได้ แต่ต้องแก้ schema จึงรอ Founder
    - คานที่ต่อกันเป็นแนวตรง (ทำมุมไม่เกิน 5°) ถือเป็นคานแนวเดียวกัน
    - คานที่มาตัดที่จุดซึ่งแนวคานยังต่อไป ถือว่าวางบนแนวนี้ ไม่ใช่จุดรองรับของแนวนี้
  - **Copy to Stories** เรียก `copyMembers()` เดิมทีละชั้น จึงใช้กติกา snap, duplicate และ integrity เดิมทั้งหมด
    - ระดับอ้างอิงคือชั้นที่จุดต่อล่างสุดของชิ้นส่วนที่เลือกอยู่
    - ปฏิเสธชั้นปลายทางที่จะทำให้จุดต่อไม่อยู่บนระดับชั้น
  - **Member Schedule** ใช้ `memberLength` และ `memberVolume` เดิม
    - ค่า NaN แสดงเป็น Pending ไม่แสดงเป็น 0
    - ไม่ใช่ BOQ เพราะยังไม่หักส่วนที่ซ้อนกันที่จุดต่อ
- **แทนที่:** ไม่มี (เพิ่มอย่างเดียว) เปลี่ยนเฉพาะ `download()` ใน `io/fileio.ts` ให้ export และรับ MIME type ได้ ค่าเริ่มต้นเหมือนเดิม

### ADR-022 แยก Physical line กับ Analytical line ของคาน (Package 01.5 · schema v4)
- **บริบท:** ค้างจาก 01.4 สามข้อ (Usage override, Level offset, Cardinal point) และเฟส 1 ต่อไปต้องโมเดลเสาเข็ม ฐานราก และหลังคาลาด Founder อนุมัติ schema v4 เมื่อ 2026-12-11
- **การตัดสินใจ:**
  - Beam เพิ่ม `usageOverride`, `levelOffsets {start, end}` และ `cardinalPoint` (1–11)
  - **Analytical line** ยังวิ่งจากจุดต่อถึงจุดต่อเสมอ ไม่มีการย้ายจุดต่อ
  - **Physical line** = analytical + level offset (แนวดิ่ง) + cardinal shift (ตามแกน local y/z) คำนวณใน `core/model/physical.ts` ที่เดียว ทั้งภาพ 3D และปริมาณใช้ฟังก์ชันนี้
  - ความยาวและปริมาตรใช้ physical line (คานที่ยกปลายข้างเดียวจะยาวขึ้นตามความลาด) ทั้ง TS และ Python
  - ไฟล์เก่า migrate เป็น cardinal 10 (centroid) เพื่อให้ภาพเหมือนเดิม คานใหม่ใช้ 8 (หลังคานเสมอระดับชั้น) ตามแนวปฏิบัติของ ETABS/SAP2000
  - ผลต่างระหว่างสองเส้นจะกลายเป็น rigid link ในโมเดลวิเคราะห์ของ Package 02
  - `beamUsage()` คืนค่า override ถ้ามี ส่วน `derivedBeamUsage()` คืนค่าจากการเชื่อมต่อเสมอ
  - Copy to Stories รับจุดต่อที่ไม่อยู่บนระดับชั้นได้แล้ว (ใช้ชั้นที่อยู่ต่ำกว่าหรือเท่ากับจุดล่างสุดเป็นชั้นอ้างอิง) และปฏิเสธเฉพาะจุดต่อที่อยู่บนระดับชั้นแล้วจะไปตกที่ที่ไม่มีชั้น เตรียมไว้สำหรับเสาเข็มและหลังคาลาด
- **แทนที่:** ข้อจำกัด "จุดต่อของชิ้นส่วนที่คัดลอกต้องอยู่บนระดับชั้น" ใน `copyReference()` / `copyToStories()` (ADR-021)

### ADR-023 ป้าย 3D เป็น sprite ใน WebGL แทน drei `<Html>` (Package 01.5)
- **บริบท:** Known Bug 1 (React 19 StrictMode: "synchronously unmount a root") และ 01.3 ต้องแก้ป้ายลอยทับ modal ด้วย CSS
- **การตัดสินใจ:** `render/labels.tsx`
  - `ScreenLabel` ขนาดคงที่เป็นพิกเซล สำหรับป้ายชั้น ชื่อชิ้นส่วน และตัวเลขแกน
  - `WorldLabel` ขนาดคงที่เป็นมิลลิเมตร สำหรับวงกลมกริด ขนาด = 0.7 × ระยะกริดที่แคบที่สุด (100–1200 mm) จึงไม่ซ้อนกัน (Known Bug 4)
  - ไม่รับการคลิก (raycast ปิด) และวาดทับโมเดล (ไม่ทดสอบ depth) เหมือนป้ายเดิม
- **แทนที่:** drei `<Html>` ทุกจุดใน `Viewport.tsx` และ class CSS `.grid-bubble`, `.story-tag`, `.member-label`
- **ผลข้างเคียง:** e2e ที่เคยตรวจว่าป้าย DOM อยู่ใต้ modal เปลี่ยนเป็นตรวจว่าไม่มีป้าย DOM เลย

### ADR-024 แยก chunk ของ three.js (Package 01.5)
- **การตัดสินใจ:** `vite.config.ts` แยก `three`, `r3f` (react-three และ dependency) และ `Viewport` ออกจากกัน โดยไม่ดึง dependency ร่วมเข้า group (`includeDependenciesRecursively: false`) หน้าแรกจึงไม่ preload 3D
- three.js เป็น ES module ก้อนเดียว (~742 kB) แยกต่อไม่ได้ จึงตั้ง `chunkSizeWarningLimit: 760`

### ADR-025 ฐานรากและเสาเข็ม พร้อมตำแหน่งตามแบบและตำแหน่งจริง (Package 01.6 · schema v5)
- **บริบท:** Founder ให้ปิดเฟส 1 ตั้งแต่เข็มถึงหลังคา และให้รองรับตำแหน่งเข็มจริงหลังก่อสร้าง เพื่อนำไปวิเคราะห์และออกแบบฐานรากเข็มเยื้องศูนย์
- **การตัดสินใจ:**
  - เพิ่ม collection ระดับบนสุด `footings` (pile cap, spread footing) และ `piles` (เข็มตอกสี่เหลี่ยม, เข็มเจาะ) แยกจาก `members` เพราะมีข้อมูลและกติกาต่างกัน และไม่ใช่ชิ้นส่วนเส้นที่มีจุดต่อสองปลาย
  - เข็มเป็นแนวดิ่ง เก็บ `design {x, y}` และ `asBuilt {x, y, surveyedAt, note} | null` แยกกัน ตำแหน่งที่โมเดลใช้ (`pilePlan`) = as-built ถ้ามี ไม่อย่างนั้นใช้ design ทั้งภาพ ระยะห่าง/ระยะขอบ และค่าเยื้องศูนย์
  - บันทึกตำแหน่งจริงได้ทั้งแบบพิกัดที่สำรวจ และแบบค่าเยื้อง (dx, dy) จากตำแหน่งตามแบบ ทีละต้นใน Properties หรือวางรายการผลสำรวจ (`parseAsBuiltList`) เพื่อให้เข็มในโมเดลย้ายไปตรงกับข้อมูลค่าเยื้องศูนย์
  - ย้าย/หมุนฐานรากแล้ว ตำแหน่งตามแบบของเข็มย้ายตาม แต่ตำแหน่งจริงไม่ย้าย เพราะเป็นข้อเท็จจริงจากการสำรวจ
  - ค่าเยื้องศูนย์ = ศูนย์ถ่วงกลุ่มเข็ม (เข็มเท่ากันทุกต้น) ลบตำแหน่งเสา เป็นเรขาคณิตเท่านั้น ไม่ใช่แรงในเข็ม ซึ่งเป็นงานของ Package 02
  - ค่าระยะห่างขั้นต่ำ 3×ขนาดเข็ม, ระยะขอบ 1×ขนาด, ค่ายอมให้ของการเยื้อง 75 มม. และหัวเข็มฝัง 75 มม. เป็น **ค่าตัวอย่าง** (`FOUNDATION_RULES.sample = true`) ใช้เตือนเท่านั้น จนกว่า Founder จะยืนยันกับมาตรฐาน
  - คานคอดินใช้คาน (`beam`) บนชั้นฐานที่มีอยู่แล้ว ไม่สร้างชนิดใหม่
- **การแปลงเป็นโมเดลวิเคราะห์ (กำหนดไว้ก่อน Package 02):** เข็มแต่ละต้นเป็นจุดรองรับหรือสปริงที่ตำแหน่ง `pilePlan` ใต้ฐานราก ส่วนฐานรากเป็น rigid block เชื่อมโคนเสากับหัวเข็ม
- **แทนที่:** action `foundation` ที่เคยเป็น Coming Soon

### ADR-026 พื้นและช่องเปิด (Package 01.7 · schema v6)
- **บริบท:** ปิดเฟส 1 ต่อจากฐานราก: Founder เลือกทำพื้น 3 ชนิด (วางบนดิน, หล่อในที่บนคาน, สำเร็จรูป + topping), สร้างได้ทั้งคลิกช่องกริดและวาดรูปหลายเหลี่ยม (ใช้คลิกช่องเป็นหลัก) และทำช่องเปิดใน 01.7
- **การตัดสินใจ:**
  - เพิ่ม collection ระดับบนสุด `slabs` แยกจาก `members` เพราะพื้นเป็นแผ่น (polygon) ไม่ใช่ชิ้นส่วนเส้น
  - พื้นเก็บ `storyId` + `levelOffset` (ไม่ใช่ระดับสัมบูรณ์) หลังพื้น = ระดับชั้น + levelOffset เพื่อให้พื้นเลื่อนตามเมื่อแก้ระดับชั้น เหมือนจุดต่อของชั้นนั้น · ลบชั้นแบบ cascade ลบพื้นด้วย · Duplicate Story คัดลอกพื้นและช่องเปิด (รหัสใหม่)
  - ขอบพื้นเป็นรูปหลายเหลี่ยมธรรมดา (ไม่ตัดกันเอง) เก็บทวนเข็มนาฬิกา · ช่องเปิดเก็บซ้อนอยู่ในพื้น (`openings`) ต้องอยู่ภายในพื้นทั้งหมดแบบ strict (ไม่แตะขอบ) และไม่ซ้อนกัน ช่องชิดขอบให้แก้รูปพื้นแทน
  - พื้นสำเร็จรูป: `thickness` = ความหนาแผ่นพื้น, `topping` = คอนกรีตทับหน้า, `spanAngle` = ทิศทางพาด · คอนกรีตหล่อในที่ของพื้นสำเร็จรูป = topping เท่านั้น และรายงานพื้นที่แผ่นพื้นแยก
  - ช่องกริด (bay) = ช่องระหว่างเส้นกริดติดกัน · "มีคานรองรับ" = ขอบนั้นถูกคานของชั้นเดียวกัน (เส้นวิเคราะห์ระหว่างจุดต่อ) ทับต่อเนื่องภายใน merge tolerance (`edgeCovered`) · ขอบแผ่นพื้นสำเร็จรูปที่ "รับแผ่น" = ขอบที่ตั้งฉากกับทิศทางพาด (|cos| ≤ 0.1)
  - การซ้อนของพื้นใช้ ear clipping + separating axis ต่อสามเหลี่ยม แตะกันที่ขอบหรือมุมไม่นับว่าซ้อน · พื้นที่วางอยู่ในช่องเปิดของอีกแผ่น (เช่นชานพัก) ไม่นับว่าซ้อน · ต้องซ้อนทั้งในแปลนและช่วงความหนาจึงเป็น `SLAB_OVERLAP`
  - ความหนาขั้นต่ำ (หล่อในที่/บนดิน 100 มม., แผ่นพื้น 50 มม., topping 50 มม.) และความหนาเริ่มต้นเป็น **ค่าตัวอย่าง** (`SLAB_RULES.sample = true`)
  - ฟังก์ชันเรขาคณิตชุดเดียวกันพอร์ตไป `engine/civilverse_engine/slabs.py` ลำดับการคำนวณและ tolerance เดียวกัน (`GEOM_EPS_MM`) ตรวจด้วย validation contract
- **ข้อจำกัดที่ยอมรับ:** ปริมาตรพื้นคิดจากขอบที่วาด (ปกติคือแนวกริด) ยังไม่หักส่วนที่ซ้อนกับคาน/เสา (ทำใน BOQ ภายหลัง) · ยังไม่ตรวจพื้นชนฐานราก · หน่วยพื้นที่แผ่นแสดงเป็น m² เสมอ (ยังไม่มี quantity kind พื้นที่แปลน) · Copy to Stories ยังไม่คัดลอกพื้น
- **การแปลงเป็นโมเดลวิเคราะห์ (กำหนดไว้ก่อน Package 02):** พื้นเป็น load area ที่กระจายน้ำหนักลงคานตามขอบที่รองรับ (สองทาง/ทางเดียว; พื้นสำเร็จรูปลงขอบที่รับแผ่น) ยังไม่ทำ shell element
- **แทนที่:** action `slab` ที่เคยเป็น Coming Soon

### ADR-027 คุณสมบัติหน้าตัดเหล็กและปริมาณเหล็กเป็นน้ำหนัก (Package 01.8a · schema v7)
- **บริบท:** Founder ให้ทำหน้าตัดเหล็กทั้งรีดร้อนและรีดเย็น พร้อมตารางขนาดมาตรฐาน ก่อนทำโครงหลังคา (01.8b) ซึ่งใช้เหล็กเป็นหลัก
- **การตัดสินใจ:**
  - คำนวณคุณสมบัติจากขนาดเสมอ ไม่เก็บในไฟล์ (เหมือนเดิม) · หน้าตัดเปิดคิดเป็นชุดแผ่นสี่เหลี่ยม (`plates`) ไม่รวม fillet/รัศมีมุม/ปีกเรียว · หน้าตัดกล่องคิดมุมฉาก · J หน้าตัดเปิด Σ a·c³/3, หน้าตัดปิด Bredt — ค่าจึงต่างจากตารางผู้ผลิตเล็กน้อย และบอกไว้ใน UI
  - เพิ่มรูปหน้าตัด `lippedChannel` (ตัวซีรีดเย็น) → schema v7 (migration ไม่เปลี่ยนข้อมูล)
  - Cardinal point ใช้ centroid จริง (shift = centroid − จุด) ทำให้ channel/angle/ตัวซีวางถูกที่ · shear center ของหน้าตัดไม่สมมาตรยังไม่คำนวณ → cardinal 11 ยัง Pending
  - เหล็กแสดงเป็นกรอบนอก (outline) ในภาพ 3D ไม่วาดเป็นก้อนตัน · ภาพรูปหน้าตัดจริงยังไม่ทำ
  - ปริมาณแยกตามวัสดุของชิ้นส่วน: คอนกรีต → ปริมาตร (`grossVolume`), เหล็ก → น้ำหนัก (`steelWeight` = A × ความยาวสุทธิ × density) · ชิ้นส่วนที่วัสดุเป็น rebar ไม่นับ
  - ตารางขนาด (`steelTable.ts`) เก็บเฉพาะชื่อและขนาด เป็น **ค่าตัวอย่าง** จนกว่า Founder ตรวจกับ มอก. 1227 / 1228 / 107
- **แทนที่:** สถานะ Pending ของหน้าตัดเหล็ก (Package 01) และ CARDINAL_POINT_PENDING ของ cardinal 10

### ADR-028 โครงหลังคาเหล็กจากคานเดิม + end release (Package 01.9 · ไม่แก้ schema)
- **บริบท:** ผู้ใช้ต้องการโครงหลังคาเหล็กรูปพรรณ ทั้งแบบโครงถักและแบบเหล็กกล่อง + แปตัวซี ศึกษาแนวคิดจาก Revit/Robot ([ROOF_FRAMING_STUDY.md](ROOF_FRAMING_STUDY.md))
- **การตัดสินใจ:**
  - ทุกชิ้นเป็น beam (ดั้งเป็น column) มี `metadata.trussRole` (โครงถัก) หรือ `metadata.framingRole` (โครงจันทัน) ไม่เพิ่มชนิดวัตถุ จึงไม่แก้ schema
  - `trussLayout()` / `rafterRoofLayout()` / `roofGeometry()` เป็นฟังก์ชันบริสุทธิ์ ตัวสร้างจะตัดทุกเส้นที่จุดตัดกับเส้นโครงอื่น จุดต่อเดิม และคานเดิม จึงต่อกันเป็นโมเดลวิเคราะห์เดียว
  - เพิ่ม `splitBeamsAt()` แบ่งคานเดิมที่จุดรองรับ (กระจาย `levelOffsets` และ end offset ไม่แบ่งคานที่มี release)
  - end release ใช้ `future.endReleases` เดิม ลำดับ DOF `ux, uy, uz, rx, ry, rz`, `true` = ปล่อย · `R-PIN` = ปล่อย ry, rz สองปลาย
  - ชิ้นส่วนโครงหลังคาใช้ `cardinalPoint: 10` แทนค่าเริ่มต้น 8 ของคาน เพราะจุดต่อคือแนวศูนย์กลางของโครง
  - ผืนหลังคาไม่สร้างเป็น Slab เพราะ Slab ของ 01.7 เป็นรูปหลายเหลี่ยมราบ (งานแผ่นพื้นลาดเอียงที่ทำในเครื่องไม่ได้นำมา)
- **ผลต่อฟังก์ชันเดิม:** `validateProject` (TS/Python) เพิ่ม `INVALID_RELEASE_REF` และยกเว้น `VERTICAL_BEAM` เมื่อมี `metadata.trussRole` ไม่มีฟังก์ชันใดถูกแทนที่

### ADR-029 มุมมอง 2D จาก spec เดียวกับ 3D (Package 01.9c · ไม่แก้ schema)
- `render/views2d.ts` ฉายกล่องของชิ้นส่วนจาก `memberRenderSpec` (ตัวเดียวกับภาพ 3D รวม cardinal point และ level offset) แล้วใช้ convex hull เป็นรูปตัด จึงตรงกับ 3D เสมอ
- แปลนแสดงพื้นของชั้น (ช่องเปิดเป็นรู) และฐานรากบนชั้นล่างสุด · สถานะการเปิดมุมมอง 2D เป็น UI state ไม่บันทึกลงไฟล์
### ADR-030 ที่มาและการตรวจสอบของหน้าตัด (schema v8) และมวลเหล็กที่แทนค่าได้ (independent review M-01, M-06 · Founder อนุมัติ v8 2026-12-12)
> เลข ADR-028 / ADR-029 ใช้ใน PR #12 (Package 01.9) จึงใช้ ADR-030 ที่นี่เพื่อไม่ให้ชนกัน
- **บริบท M-06:** ตารางเหล็กแสดงคำว่า SAMPLE ใน UI แต่หน้าตัดที่สร้างไม่ได้เก็บสถานะนั้น บันทึกแล้วเปิดใหม่จึงแยกข้อมูลตัวอย่างออกจากข้อมูลจริงไม่ได้ (ขัด AGENTS.md ข้อ 6)
- **การตัดสินใจ M-06:**
  - Section มี `source`, `sample`, `verification` แบบเดียวกับ Material แต่บันทึกการตรวจเก็บ **snapshot** ของ `shape`, `dims`, `materialId` (ไม่ใช่ชื่อ)
  - สถานะ 4 แบบ: Verified / Sample / Unverified / Verification out of date · หน้าตัดที่ผู้ใช้ป้อนเอง = Unverified (แยกจาก Sample) · ไม่ถือว่า Unverified เป็น error เพราะหน้าตัดที่วิศวกรกำหนดเองเป็นข้อมูลออกแบบ ไม่ใช่ค่าจากมาตรฐาน
  - `verification` สร้างผ่าน `verifySection()` เท่านั้น · `updateSection()` ที่เปลี่ยน shape/dims/material ยกเลิก verification อัตโนมัติ · validation เตือน `SECTION_VERIFICATION_STALE` เมื่อบันทึกในไฟล์ไม่ตรงข้อมูลปัจจุบัน
  - migration v7→v8 ไม่ตั้ง Verified ให้ข้อมูลเก่าในทุกกรณี (source '', sample false, verification null)
- **บริบท M-01:** ความหนาแน่นบวกที่เล็กมาก (5e-324) ทำให้มวลเหล็ก underflow เป็น 0 โดยไม่มี error
- **การตัดสินใจ M-01:** `steelMass()` (TS) / `steel_mass()` (Python) คืน NaN เมื่อผลไม่ใช่จำนวนจำกัด หรือผลคูณบวกต่ำกว่า double ปกติที่เล็กที่สุด (2⁻¹⁰²²) · validation รายงาน `STEEL_MASS_OUT_OF_RANGE` / `STEEL_MASS_TOTAL_OUT_OF_RANGE` (error) ปริมาณจึงถูก block · ไม่ได้ตั้ง density ต่ำสุดทางวิศวกรรมเอง · UI เรียกค่าเป็น "มวล (kg)" เพราะน้ำหนัก (N) = มวล × g เป็นงาน Package 02 · ชื่อ field `steelWeight` คงไว้
- **ผลต่อฟังก์ชันเดิม:** `addSection` รับ provenance (default ผู้ใช้ป้อนเอง) และปฏิเสธ verification ที่ส่งมาตรง ๆ · `updateSection` ยกเลิก verification เมื่อข้อมูลสาระสำคัญเปลี่ยน · ไม่มีฟังก์ชันถูกลบ

### ADR-031 การแบ่งคานอัตโนมัติปฏิเสธเมื่อมีข้อมูลที่จัดสรรไม่ได้ และหน้าตัดตัวอย่างหลังคาใช้ซ้ำเฉพาะเมื่อตรงทุกค่า (independent review M-02, M-04, M-05 · Package 01.9)
- **บริบท:** `splitBeamsAt()` (ADR-028) แบ่งคานโดยไม่ดู `future.memberLoads`, การอ้างอิงอื่น และ field ที่ไม่รู้จัก · `ensureSample*Sections` หา section ด้วยชื่อ
- **การตัดสินใจ:**
  - `splitBlockers()` ตรวจก่อนแก้ข้อมูล: member load, ค่าที่เท่ากับ id คานในข้อมูลวิศวกรรม/field ที่ไม่รู้จัก, extension field ของคานและใน offsets/levelOffsets → ปฏิเสธทั้งคำสั่ง (all-or-nothing) พร้อมรายการ path · ไม่ remap load (ยังไม่มีสเปกที่อนุมัติ — Package 02 ต้องรักษาแรงลัพธ์และโมเมนต์ ดู ANALYTICAL_MODEL_ARCHITECTURE_PROPOSAL)
  - `ensureSampleSections()` ใช้ซ้ำเมื่อ shape, dims ทุกค่า, material, sample, source ตรงกันและไม่มี verification · ไม่ตรง → เพิ่มใหม่ชื่อไม่ซ้ำ · หน้าตัดใหม่ `sample: true` (schema v8)
- **ผลต่อฟังก์ชันเดิม:** ตัวสร้างหลังคาที่เคยสำเร็จบนโมเดลที่มี member load บนคานชายคา จะถูกปฏิเสธพร้อมเหตุผล · ไม่มีฟังก์ชันถูกลบ (`ensureSampleRoofSections` / `ensureSampleRafterSections` คง signature เดิม)

### ADR-032 ขยายตารางหน่วยแบบไม่แก้ schema, unit contract ข้ามภาษา และ dialog เป็นเจ้าของคีย์บอร์ด (Engineering Foundation Audit · 2026-12-13)
- **บริบท:** Founder directive Part 3 ต้องการหน่วย unit weight, subgrade modulus, spring, mass/length, mass/area, mass moment of inertia, ΔT, thermal expansion และการแยกมวลกับน้ำหนัก · ตาราง TS/Python ดูแลด้วยมือโดยไม่มีเทสต์ข้ามภาษา · พบ F-01 (shortcut ทำงานกับโมเดลหลัง dialog) และ F-02 (`/1000` นอกไฟล์หน่วย)
- **การตัดสินใจ:**
  - เพิ่มเป็น **dimension** ใน `UNIT_TABLE` (TS) และ `UNIT_TABLE` ใน `units.py` เท่านั้น ไม่เพิ่ม `QUANTITY_KINDS` เพราะ `settings.units` ถูก schema บังคับครบทุก kind → ไม่ bump schema (display kinds ใหม่รอ D-05)
  - unitWeight แยกจาก subgradeModulus และ translationalStiffness แยกจาก forcePerLength แม้มิติเท่ากัน เพื่อกันการใช้ผิดความหมาย
  - `weightFromMass(kg, g)` / `unitWeightFromDensity(ρ, g)` บังคับส่ง gravity — STANDARD_GRAVITY ใช้นิยาม kgf/tf เท่านั้น ไม่ใช่ค่าแรงโน้มถ่วงของการวิเคราะห์
  - อุณหภูมิรองรับเฉพาะ ΔT (ตารางเป็นตัวคูณล้วน ไม่มี offset)
  - `samples/unit-contract.json` สร้างจาก TS (`UPDATE_SAMPLES=1`) และ Python ต้องได้ค่าเท่ากันทุกบิต
  - keydown handler ใน `App.tsx` คืนทันทีเมื่อ `dialog !== null` (หลังจัดการ Escape)
- **ผลต่อฟังก์ชันเดิม:** ไม่มีฟังก์ชันถูกลบหรือเปลี่ยน signature · ป้ายระดับชั้นแสดงเหมือนเดิม · shortcut ไม่ทำงานระหว่างเปิด dialog (ตั้งใจ)

### ADR-033 Result validity key, นโยบายขนาดทางกายภาพ และป้ายระดับชั้นเป็นเมตร (Master 02 · 2026-12-13)
- **บริบท:** ผู้ตรวจอิสระ F2-M03 (ผลเก่าต้อง OUTDATED เมื่อ input เปลี่ยน แต่ไม่ใช่เมื่อเปลี่ยนการแสดงผล), F2-O03 (มวล/ความหนาแน่นติดลบผ่านได้), Founder D-14 (ป้ายระดับชั้นเป็นเมตร)
- **การตัดสินใจ:**
  - `engineeringInputKey(p)` (`core/model/dependency.ts`) = stable JSON (เรียง key) ของ project ยกเว้น `DISPLAY_ONLY` ที่ระบุเหตุผลทีละรายการ · **conservative:** field ใหม่นับเป็น input อัตโนมัติ — ผลเสียคือรันซ้ำเกิน ไม่ใช่ถือผลเก่าว่าถูก · คำนวณตอนอ่าน ไม่เก็บในไฟล์ → ไม่แก้ schema
  - `weightFromMass`: มวล < 0 → UnitError, มวล 0 (รวม -0) → +0 · `unitWeightFromDensity`: ρ ≤ 0 → UnitError · `convert()` ทั่วไปยังรับค่าลบ (พิกัด ΔT แรงอัด) · TS และ Python เหมือนกัน ตรวจผ่าน `samples/unit-contract.json`
  - fixture contract เขียนเฉพาะ `UPDATE_SAMPLES=1` · ไฟล์หายต้อง fail
  - `formatStoryLevel(mm)` (`core/model/story.ts`) แปลงผ่าน `fromCanonical` (AGENTS.md ข้อ 7) แสดง "+3.20 m", "±0.00 m", "-1.50 m" ไม่ขึ้นกับ unit preset · แทน `levelTag` ใน Viewport
  - keydown handler ตรวจ `e.target instanceof Element` ก่อนเรียก `closest`
- **ผลต่อฟังก์ชันเดิม:** `levelTag` (private ใน Viewport) ถูกแทนด้วย `formatStoryLevel` — ป้ายเปลี่ยนจาก "+3.00" เป็น "+3.00 m" ตามคำสั่ง Founder · `weightFromMass`/`unitWeightFromDensity` ปฏิเสธค่าที่เดิมคืนผลติดลบ (ยังไม่มีผู้เรียกในโปรแกรม) · ป้าย demo เพิ่ม "NOT STRUCTURALLY VERIFIED" (`DEMO_STATUS`), การตรวจจับ demo ยังใช้ `DEMO_NOTICE` เดิม

### ADR-035 Strict verification timestamp, ป้ายสถานะทุกโครงการ และนโยบายปัดเศษป้ายระดับชั้น (Master 02 final closeout · 2026-12-13)
- **บริบท:** re-review M02-C01: TS ใช้ `Date.parse()` ซึ่ง normalise วันที่ผิดปฏิทิน (2025-02-30) → material/section ถูกนับ verified ขณะที่ Python ปฏิเสธ · Python `fromisoformat()` เองก็รับ date-only และไม่มีเขตเวลา · Founder D-20: ทุกโครงการต้องแสดง NOT STRUCTURALLY VERIFIED · observation 8.2: `toFixed()` ปัดครึ่งไม่สม่ำเสมอ (15 มม. → 0.01, 25 มม. → 0.03)
- **การตัดสินใจ:**
  - contract เดียว `verificationTimestampProblem()` (TS) / `verification_timestamp_problem()` (Python) เขียนด้วย regex + ตรวจปฏิทินเอง ไม่พึ่ง parser ของภาษา · materials และ sections เรียกฟังก์ชันเดียวกัน · fixture ข้ามภาษาที่ expected เขียนด้วยมือ (DATA_SCHEMA "Verification timestamp")
  - ไม่แก้ schema: ไฟล์ที่ timestamp ไม่ผ่านยังเปิดได้ record คงเดิม สถานะเป็น stale/unverified (ระบบเดิม)
  - (ส่วนการตรวจ demo จาก `DEMO_NOTICE` ถูกแทนด้วย session origin ใน ADR-036) `projectNotices()` (`core/model/disclaimer.ts`) แทน `DEMO_STATUS` เดิม: ทุกโครงการ = NOT FOR CONSTRUCTION · NOT STRUCTURALLY VERIFIED · demo เพิ่ม DEMONSTRATION MODEL (ตรวจด้วย `DEMO_NOTICE` เดิม) · title bar ใช้ `flex-wrap` ให้ป้ายขึ้นบรรทัดใหม่แทนการทับ · `.app` กำหนด `grid-template-columns: minmax(0, 1fr)` (เดิม column อัตโนมัติขยายตามแถวที่กว้างที่สุด ทำให้ title bar ล้นจอ 375 px) · ป้าย status มี `aria-label` เป็นข้อความจริง
  - `formatStoryLevel()` แปลงเป็น cm ผ่าน `fromCanonical` (หารด้วย 10 → ค่า mm จำนวนเต็มแปลงได้แม่นยำ) แล้ว `Math.round` ค่าสัมบูรณ์ = ปัดครึ่งออกจากศูนย์ · เขียนตัวเลขด้วยการแยกหลักจำนวนเต็ม (ไม่ใช่การแปลงหน่วย)
  - Playwright: `PW_PORT` และ `PW_NO_REUSE=1` สำหรับรันหลาย worktree พร้อมกัน · dev server ใช้ `--strictPort`
- **ผลต่อฟังก์ชันเดิม:** `DEMO_STATUS` (เพิ่มในรอบ Master 02 แรก ใช้ที่ Chrome.tsx ที่เดียว) ถูกลบ แทนด้วย `projectNotices` · `_parse_iso` (Python) คงชื่อเดิมแต่ใช้ contract ใหม่ · `verificationProblem` / `sectionVerificationProblem` signature เดิม · ไฟล์ที่เคย verified ด้วย timestamp นอก contract จะกลายเป็น stale (ตั้งใจ)

### ADR-036 ตัวตนของ Demonstration Model มาจาก session origin ไม่ใช่ข้อความ (Master 02 final patch 02 · review M02-FINAL-m02 · 2026-12-13)
- **บริบท:** `isDemoProject()` ตรวจ `DEMO_NOTICE` ใน `meta.description` → โครงการผู้ใช้ที่พิมพ์/คัดลอกข้อความนั้นถูกแสดง DEMONSTRATION MODEL ทั้งตอนสร้างและหลัง Save → Open (repro `m02_before_fix.log`) · description เป็นข้อความที่ผู้ใช้แก้ได้ จึงไม่ใช่หลักฐาน · schema v8 ไม่มี field สำหรับตัวตนของโครงการ และ ห้ามแก้ schema ในรอบนี้
- **การตัดสินใจ (v8):** store เก็บ `origin: ProjectOrigin` (`builtin-demo` | `new` | `opened` | `imported`) เป็น **session state** ไม่เขียนลงไฟล์ · ตั้งโดยเส้นทางที่โหลดโครงการเท่านั้น: เริ่มโปรแกรม/คำสั่ง Open Demonstration Model → `builtin-demo` · New Project → `new` · Open/กู้ autosave ของไฟล์ → `opened` · Import → `imported` · `load()` ที่ไม่ระบุ origin = `opened` (ไม่มีทางกลายเป็น demo โดยไม่ตั้งใจ) · `projectNotices(origin)` · Save/Save As ไม่เปลี่ยน origin ใน session · autosave เก็บ origin คู่กับข้อความ (localStorage ของโปรแกรม ไม่ใช่ไฟล์ project) — autosave เก่าที่ไม่มี origin หรือค่าไม่รู้จัก → `opened`
- **ผลที่ยอมรับใน v8:** ไฟล์ที่บันทึกจาก demo แล้วเปิดใหม่ = `opened` → ไม่แสดง DEMONSTRATION MODEL (แต่ NOT FOR CONSTRUCTION · NOT STRUCTURALLY VERIFIED ยังแสดงเสมอ และ description ของ demo ยังมีข้อความเตือนให้ผู้อ่านเห็น) · `samples/demo-project.cvp.json` ที่เปิดเป็นไฟล์ก็เป็น `opened` · ไม่มีคำสั่ง Copy Project แยก (Save As / Import as copy ครอบคลุมแล้ว)
- **ทางเลือกสำหรับ v9 (Founder D-26 · ยังไม่ implement):**
  - **A (แนะนำ):** `meta.provenance: { origin: 'BUILT_IN_DEMO' | 'USER_CREATED' | 'IMPORTED' | 'LEGACY' | 'UNKNOWN', demoTemplateId?, derivedFromProjectId?, importedFrom? }` เขียนโดยโปรแกรมเท่านั้น · แยกจาก lifecycle, engineering verification และ result validity · Save As ของ demo คง `BUILT_IN_DEMO` จนกว่าผู้ใช้สั่ง "Convert to my project" · migration v8→v9: **ทุกไฟล์ = `UNKNOWN`** (ไม่เดาจาก description/ชื่อ) ยกเว้น fixture ที่ `samples/manifest.json` ระบุ · `UNKNOWN` ไม่แสดงป้าย demo (ปลอดภัย: ไม่มีงานจริงถูกติดป้ายตัวอย่าง) · รายละเอียด: `docs/handoff/PATCH_02_FOUNDER_DECISION_REQUIRED.md`
  - **B:** ไม่เก็บใน file (สถานะ v8 ปัจจุบัน) — ง่ายที่สุด แต่ demo ที่บันทึกแล้วเปิดใหม่ไม่มีป้าย demo
  - **C:** เก็บ hash ของเนื้อหา demo แล้วเทียบตอนเปิด — **ไม่แนะนำ** (แก้นิดเดียวก็หลุด และยังเป็นการเดา)
  - ทุกทาง: ไฟล์ที่ผู้ใช้แก้ field นี้เองด้วย text editor เปลี่ยนได้เพียงป้าย demo ไม่กระทบ NOT FOR CONSTRUCTION · NOT STRUCTURALLY VERIFIED
- **ผลต่อฟังก์ชันเดิม:** `isDemoProject()` ถูกลบ (ใช้ที่ `projectNotices` ที่เดียว) · `projectNotices(p)` → `projectNotices(origin)` · `load()` รับ origin เป็นพารามิเตอร์ที่ 4 (ไม่บังคับ) · `readAutosave()` คืน `origin` เพิ่ม · `DEMO_NOTICE` เหลือเป็นข้อความใน description เท่านั้น

## 3. การไหลของข้อมูลเมื่อแก้ property

```
Properties <Edit> onCommit
  → store.apply('เปลี่ยนหน้าตัด B-001', p => updateMembers(p, ['B-001'], {sectionId}))
      ├─ try fn(project)  → error? message('error') และโมเดลไม่เปลี่ยน
      ├─ history.push(before)
      ├─ project = after  (เฉพาะ member B-001 เป็น object ใหม่)
      ├─ issues = validateProject(after)
      └─ selection ที่ถูกลบจะถูกตัดออก
  → React re-render: Explorer, Properties, StatusBar และ MemberView(B-001) เท่านั้นใน 3D
```

### ADR-037 ช่วงชั้นของเส้นกริด (schema v9) และเครื่องมือ Draw Grid (Package 01.10 story grids · 2026-12-13)
- **บริบท:** Founder ต้องการวาดกริด "ของแต่ละชั้น" และวาดด้วยเมาส์ได้เหมือน AutoCAD · Founder เลือก **ทาง A**: กริดยังเป็นชุดเดียวทั้งโครงการ แต่แต่ละเส้นมีช่วงชั้น (ไม่แยกชุดกริดต่อชั้น — จุดต่อ/เสาที่ต่อเนื่องหลายชั้นยังอ้างเส้นเดียวกันได้)
- **การตัดสินใจ:** `GridLine.storyRange: { from, to } | null` · ตัดสินด้วยระดับ (รวมปลาย ± mergeTolerance) ไม่ใช่ลำดับ · ทุกจุดที่เคยอ่าน `p.grids.x/y` เพื่อ "ใช้ในชั้น" เปลี่ยนไปเรียก `gridsOnStory()` / `gridAppliesTo()` / `gridAppliesAtZ()` ใน `core/model/grid.ts` ที่เดียว · ระดับที่ไม่ใช่ชั้น (null story) เห็นทุกเส้น · range ที่อ้างชั้นที่ไม่มี = ทุกชั้น + warning (ไม่ซ่อนเส้นเงียบ ๆ) · ลบชั้นปลายช่วง → `gridRangesAfterStoryDelete()` หดช่วง
- **Draw Grid:** tool `'grid'` ใน store (`gridDraft`, `gridDrawRange`) · `snapGridDrawPoint` (จุดตัด › เส้น › 50 mm) · `gridLineFromPoints` (ortho) · preview `GridDraftMark` · คำสั่ง `grid`, `offset` (`offsetGridLine` คัดลอกช่วงชั้น)
- **ผลต่อฟังก์ชันเดิม (ไม่ลบฟังก์ชันใด):** `gridIntersections`, `snapToGrid` เพิ่มพารามิเตอร์ `storyId` (ไม่บังคับ = ทุกเส้นเหมือนเดิม) · `gridRefAt` รับ `z` · `generateColumns` ข้ามคู่เส้นที่ไม่ได้ใช้ทั้งชั้นล่างและชั้นบน · `generateBeams`, `slabBays`, `planView`, dialog หลังคาเหล็กใช้ `gridsOnStory` · `ensureNodeAtGrid`/คำสั่งที่อ้างชื่อกริด throw ถ้าเส้นไม่ได้ใช้ในชั้น · `addGridLine` รับ range (ไม่บังคับ)
- **Validation (TS = Python):** `INVALID_GRID_STORY_RANGE`, `GRID_REF_OUTSIDE_STORY_RANGE` (warning) · กรณีใน `samples/validation-contract.json`
- **เลข schema:** ใช้ v9 สำหรับงานนี้ — ชนกับแผน 01.10a เดิม (PACKAGE_01_10_APPROVAL_REQUEST) และทางเลือก D-26 → ขอ Founder ตัดสิน **D-27** (`docs/handoff/FOUNDER_DECISION_D27_SCHEMA_V9.md`)

## 4. จุดต่อขยายสำหรับโมดูลอนาคต

- `Project.future` มีโครงข้อมูลรอไว้แล้ว ได้แก่ loadCases, loadCombinations, nodalLoads, memberLoads, boundaryConditions, endReleases, analysisResults, designResults, reinforcement, quantities, drawingRefs
- `Node.restraintId` และ `Member.releaseId` อ้างไปยัง `future.boundaryConditions` และ `future.endReleases`
- เมนูของโมดูลอนาคตลงทะเบียนไว้ใน `ui/actions.ts` แล้วโดยตั้ง `comingSoon: true`
