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

## 4. จุดต่อขยายสำหรับโมดูลอนาคต

- `Project.future` มีโครงข้อมูลรอไว้แล้ว ได้แก่ loadCases, loadCombinations, nodalLoads, memberLoads, boundaryConditions, endReleases, analysisResults, designResults, reinforcement, quantities, drawingRefs
- `Node.restraintId` และ `Member.releaseId` อ้างไปยัง `future.boundaryConditions` และ `future.endReleases`
- เมนูของโมดูลอนาคตลงทะเบียนไว้ใน `ui/actions.ts` แล้วโดยตั้ง `comingSoon: true`
