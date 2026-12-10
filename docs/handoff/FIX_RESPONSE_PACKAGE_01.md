# FIX RESPONSE — Package 01 → Development Package 01.1 (Correctness & Stability)

- **ตอบ:** CIVILVERSE PRO — INDEPENDENT REVIEW DECISION (REQUEST CHANGES — HOLD MERGE)
- **Branch:** `feature/package-01-1-correctness-stability` (แตกจาก `db578b0`)
- **วันที่:** 2026-12-10
- **ผู้ทำ:** Claude Code
- **สถานะ:** รอ Independent Re-review ยังไม่ merge เข้า `main`

## หมายเหตุเรื่องขอบเขต
- Review Decision ที่ได้รับระบุ **22 findings (Critical 4 / Major 13 / Minor 5)** แต่ข้อความที่ส่งมามีเพียง **รายการแก้ไขตามลำดับความสำคัญ 17 ข้อ** ไม่มีเลข finding รายตัว
- เอกสารนี้จึงตอบตาม 17 ข้อ (R01–R17)
- ถ้า Reviewer มีรายการ 22 ข้อแบบละเอียด ขอให้ส่งมาเพื่อ map เลข finding ↔ R-number และยืนยันว่าไม่มีข้อใดตกหล่น

## สิ่งที่ไม่ได้ทำ (ตามข้อห้าม)
- ไม่พัฒนา Structural Solver เพิ่ม
- ไม่เปลี่ยนสูตรวิศวกรรมหรือค่ามาตรฐานไทย
  - หน่วย `tf/m²` ที่เพิ่มเป็นการแปลงหน่วยตามนิยาม (1 tf = 9806.65 N, standard gravity) ไม่ใช่ค่ามาตรฐาน
- ไม่ merge เข้า `main`

## วิธีทำงาน: เขียน regression test ก่อนแก้
1. เขียน `web/src/regression/package01_1.test.ts` (41 tests) ก่อนแก้โค้ด แล้วรันกับโค้ดเดิม
   - **ผลก่อนแก้: 36 failed / 5 passed** (ไฟล์ `review-handoff/baseline_before_fix.txt`)
   - การรันครั้งแรกโหลดไฟล์ทดสอบไม่ได้เลย เพราะ `fileio.ts` อ่าน `window` ตอน import ซึ่งเป็นส่วนหนึ่งของ R13
   - จึงแก้จุดนั้นจุดเดียวก่อน เพื่อให้ได้ baseline ของเทสต์ที่เหลือ
2. เขียน `engine/tests/test_regression.py` และ `engine/tests/test_contract.py` แล้วรันกับ engine เดิมของ `db578b0`
   - **ผลก่อนแก้: 40 failed / 18 passed** (ไฟล์ `review-handoff/baseline_python_before_fix.txt`)
   - ใน baseline นี้ฟังก์ชัน `unknown_fields` ยังไม่มี จึงใช้ shim ตอน import และนับเป็น fail
3. แก้โค้ด แล้วรันเทสต์ทั้งหมดซ้ำ (ผลอยู่ท้ายเอกสาร)

---

## R01 · Save Project ต้องไม่เขียนทับการแก้ไขล่าสุด — แก้แล้ว
- **สาเหตุ:** `saveProject()` เก็บ `p = stampSaved(project)` แล้ว `await` เขียนไฟล์ จากนั้น `markSaved(p)` เขียน project ทั้งก้อนทับ state ทำให้การแก้ไขระหว่างบันทึกหายและ dirty ถูกล้าง
- **วิธีแก้:**
  - `markSaved(snapshot, stamped, fileName)` เทียบ `project === snapshot`
  - ถ้ามีการแก้ไขระหว่างบันทึก จะเก็บการแก้ไข รับแค่ `projectVersion` และ `modifiedAt` และคง dirty=true พร้อมแจ้งผู้ใช้
  - กันการบันทึกซ้อนด้วย `saving` guard และ `abort()` writable เมื่อเขียนไม่สำเร็จ
- **ไฟล์:** `web/src/io/fileio.ts`, `web/src/store/store.ts`
- **Regression test:** `R01 …` 3 tests
  - test ที่ 3 stub `showSaveFilePicker` แล้วแก้โมเดลระหว่าง `write()`
  - ตรวจว่าการแก้ไขยังอยู่, dirty=true และไฟล์ที่เขียนเป็นค่าก่อนแก้
- **ผล:** ก่อนแก้ ✗ 3 (test ที่ 3 timeout 5 s) · หลังแก้ ✓ 3

## R02 · Legacy Material Properties และ Axis Mapping — แก้แล้ว
- **สาเหตุ:**
  - `importLegacyModel` สร้างวัสดุใหม่จาก fc (E = 4700√fc) ทำให้ E, G และ γ ของไฟล์เดิมหาย และ section ที่มี E ของตัวเองไม่ได้วัสดุแยก
  - rotation = 0 เสมอ ทำให้ทิศ h ผิดกับชิ้นที่ 0.999 < |x_z| < 0.999999
  - เกณฑ์เสาไม่ตรงกับโปรแกรมเดิม
- **วิธีแก้** (ADR-012):
  - **การแปลงวัสดุ:**
    - E แปลงจาก t/m² ด้วยหน่วยใหม่ `tf/m²`
    - ν = E/(2G) − 1 (ถ้าอยู่นอกช่วง [0, 0.5) ใช้ 0.2 และแจ้ง)
    - ρ = γ × 1000
    - fc′ คำนวณย้อนจาก E = 15100√fc′ (ksc) เพื่อแสดงผลเท่านั้น
    - section ที่มี E, G หรือ γ ของตัวเองได้วัสดุแยก ทุกวัสดุยังเป็น `sample: true`
  - **Axis mapping:**
    - ตั้ง rotation ให้แกน 3 ใหม่ขนานกับ y_L เดิม (ทิศของ h) แล้วตรวจซ้ำในโค้ดว่า |z·y_L| ≥ 0.999999
    - ใช้เกณฑ์เสา |x_z| > 0.999 ตามโปรแกรมเดิม
    - `report.axisMapping` อธิบายการ map และ `report.notes` แจ้งค่าที่ต้องใช้ค่าตัวอย่าง
  - **ข้อมูลที่ข้ามไป:**
    - end release, selfWeight, จุดรองรับ, น้ำหนัก และพื้น ถูกรายงานว่าข้าม
    - จุดรองรับเก็บใน `node.metadata.legacySupport`
- **ไฟล์:** `web/src/core/model/legacyImport.ts`, `web/src/core/units/units.ts`, `engine/civilverse_engine/units.py`, `web/src/io/fileio.ts`
- **Regression test:** `R02 …` 3 tests
  - ใช้ E = 2339371, G = 974738 และ section STIFF ที่มี E = 3e6
  - ครอบคลุมชิ้นเกือบดิ่ง (x 0.1 m ต่อ z 3 m) และเสาที่กำหนดจากบนลงล่าง
- **ผล:** ก่อนแก้ ✗ 3 · หลังแก้ ✓ 3

## R03 · Duplicate Members ฝั่ง Python — แก้แล้ว
- **สาเหตุ:** validator ของ Python ไม่มี `DUPLICATE_MEMBER`
- **วิธีแก้:** port validator ทั้งชุด (ดู R08) ให้ตรวจ `DUPLICATE_MEMBER` ด้วยคู่ node ที่ไม่สนทิศและไม่สนประเภทชิ้นส่วน เหมือน TS
- **ไฟล์:** `engine/civilverse_engine/validate.py`
- **Regression test:**
  - `test_r03_duplicate_member_reported`: สำเนาเดียวกัน 1 ชิ้น และคานกลับทิศบนคู่ node เดียวกัน 1 ชิ้น ต้องได้ 2 issues
  - contract cases ที่เกี่ยวข้อง
- **ผล:** ก่อนแก้ ✗ · หลังแก้ ✓

## R04 · Invalid / Negative Offset — แก้แล้ว
- **สาเหตุ:**
  - validation ไม่ตรวจ offset ติดลบ
  - การย้าย node อาจทำให้ชิ้นส่วนสั้นกว่า offset โดยไม่มีการตรวจ
- **วิธีแก้:**
  - `INVALID_OFFSET` ตรวจทั้งค่าติดลบหรือไม่ finite และผลรวม ≥ ความยาว ทั้ง TS และ Python
  - `updateMembers` ตรวจ finite
  - `reconcileMembers` ปฏิเสธการย้าย node, ระดับชั้น หรือกริด ที่ทำให้ offset ยาวเกินชิ้นส่วน
- **ไฟล์:** `validate.ts`, `members.ts`, `integrity.ts` (ใหม่), `validate.py`
- **Regression test:** `R04 …` 2 tests, `test_r04_negative_offset`
- **ผล:** ก่อนแก้ ✗ · หลังแก้ ✓

## R05 · Local Axes ต่อเนื่องเมื่อแก้พิกัด — แก้แล้ว
- **สาเหตุ:** กฎ local axis เปลี่ยนจากกรณี "ดิ่ง" เป็น "ไม่ดิ่ง" เมื่อเสาเอียงเล็กน้อย ทำให้หน้าตัดพลิก 90° (b และ h สลับทิศ) โดยผู้ใช้ไม่ได้สั่ง
- **วิธีแก้:**
  - `rotationPreservingZ()` ปรับเฉพาะ `rotation` ให้แกน 3 ใหม่ใกล้แกน 3 เดิมที่สุด (projection บนระนาบตั้งฉากกับแกนชิ้นส่วน)
  - ถ้าต่างไม่เกิน 1e-9 rad จะคงค่าเดิม
  - **ไม่เปลี่ยนกฎ local axis** (ADR-011)
- **ไฟล์:** `web/src/core/model/integrity.ts`, `nodes.ts`, `story.ts`, `grid.ts`
- **Regression test:** `R05 …` 2 tests (เสา 300×600 ขยับยอด +10 mm: |z·z₀| > 0.9999; คานยกปลาย: rotation ≈ 0)
- **ผล:** ก่อนแก้ ✗ 1 / ✓ 1 · หลังแก้ ✓ 2

## R06 · เปลี่ยน Sample Flag ต้องยืนยันมาตรฐาน — แก้แล้ว
- **สาเหตุ:** ใน Properties ถ้าแก้ Source แล้ว `sample` เปลี่ยนเป็น false ทันที ทำให้วัสดุดูเหมือนตรวจตามมาตรฐานแล้ว และ core ไม่มีการป้องกัน
- **วิธีแก้:**
  - `updateMaterial(p, id, patch, { confirmStandard })`:
    - ต้องยืนยันและมีเอกสารอ้างอิงจริงจึงตั้ง `sample: false` ได้ (ไม่ว่างและไม่ใช่ข้อความ SAMPLE)
    - ถ้าแก้ค่าวิศวกรรมของวัสดุที่ยืนยันแล้ว วัสดุจะกลับเป็น sample
    - การแก้ source อย่างเดียวไม่เปลี่ยน flag
  - `addMaterial` บังคับกฎเดียวกัน
  - **UI:** มีปุ่ม "ยืนยันว่าตรวจกับมาตรฐานแล้ว…" ที่ถามชื่อเอกสารและให้ยืนยันอีกครั้ง
  - validation `UNVERIFIED_MATERIAL_SOURCE` เตือนวัสดุที่ไม่ใช่ sample แต่ไม่มีเอกสารอ้างอิง
- **ไฟล์:** `materials.ts`, `Properties.tsx`, `validate.ts`, `validate.py`
- **Regression test:** `R06 …` 5 tests
- **ผล:** ก่อนแก้ ✗ 4 / ✓ 1 (source-only) · หลังแก้ ✓ 5

## R07 · Invalid Section ทำให้เกิด HTTP 500 — แก้แล้ว
- **สาเหตุ:** `summary()` เรียก `section_area()` โดยไม่ป้องกัน ทำให้ dims ที่ขาด key เกิด `KeyError` และ HTTP 500
- **วิธีแก้:**
  - `section_status()` เป็น mirror ของ `computeSectionProps` (ok, invalid หรือ pending)
  - `summary()` ไม่ raise และนับ `membersExcludedFromVolume`
  - ขนาดติดลบหรือศูนย์แจ้งเป็น `INVALID_SECTION_DIMENSION`
- **ไฟล์:** `engine/civilverse_engine/validate.py`, `app.py`
- **Regression test:**
  - `test_r07_invalid_section_is_422_or_issue_never_500` 5 กรณี ใช้ `raise_server_exceptions=False`
  - `test_r07_summary_never_raises_on_bad_refs`
- **ผล:** ก่อนแก้ ✗ 6 · หลังแก้ ✓ 6

## R08 · Schema และ Validation Contract TS/Python ต้องตรงกัน — แก้แล้ว
- **สาเหตุ:**
  - Pydantic ใช้ lax types และรับ `"1000"`, `true` หรือ `1`
  - `future` เป็น dict ไม่มี type
  - หน่วยไม่ถูกตรวจตอน parse
  - validator ของ Python เป็นเพียง subset
- **วิธีแก้** (ADR-013):
  - Pydantic ใช้ strict types ระดับ field
  - field จำนวนเต็มรับ `2.0` ได้เหมือน zod
  - ตรวจหน่วยตอน parse
  - กำหนด type ของ `future` ครบ (F[6], dof[6] และอื่น ๆ)
  - port validator เต็มชุด ให้รหัส ระดับ และจำนวน issue เท่ากับ TS
  - สร้าง contract file จาก TS แล้วให้ pytest ตรวจ
- **ไฟล์:** `engine/civilverse_engine/schema.py`, `validate.py`, `web/src/regression/contract.test.ts`, `samples/schema-contract.json`, `samples/validation-contract.json`, `engine/tests/test_contract.py`
- **Regression test:**
  - 27 schema cases และ 13 validation cases
  - `test_r08_strict_types` 7 กรณี และ `test_r08_integer_valued_float_accepted_for_int`
- **ผล:** ก่อนแก้ ✗ 36 จาก 48 · หลังแก้ ✓ ทั้งหมด

## R09 · Undo/Redo, Selection, View Settings — แก้แล้ว
- **สาเหตุ:**
  - undo คืนค่าทั้ง project รวม view และตราประทับการบันทึก
  - dirty เป็น true เสมอ
  - selection และ hover ไม่ถูกตัด
  - pendingNode ค้างเมื่อ node ถูกลบ
  - activeStoryId อาจชี้ไปยังชั้นที่ไม่มีแล้ว
- **วิธีแก้:** ADR-010 (`consistent()`, `contentKey()`, `step()`)
- **ไฟล์:** `web/src/store/store.ts`
- **Regression test:** `R09 …` 6 tests
- **ผล:** ก่อนแก้ ✗ 6 · หลังแก้ ✓ 6
  - test เดิม `store.test.ts` ยังผ่าน (undo คืน object เดิมเมื่อ view และ save stamp ไม่เปลี่ยน)

## R10 · Merge Duplicate Nodes — แก้แล้ว
- **สาเหตุ:**
  - ตรวจคู่ชิ้นส่วนซ้ำแยกตามประเภท (ไม่สอดคล้องกับ validation) จึงเหลือ `DUPLICATE_MEMBER` หลัง merge
  - restraint และ metadata ของ node ที่ถูกลบหายไป
  - story reference ค้าง
  - การจับกลุ่มแบบ chain ทำให้บางคู่ยังซ้อนกัน
- **วิธีแก้:**
  - ตรวจคู่ชิ้นส่วนซ้ำโดยไม่สนประเภท และรายงาน `typeConflicts` ให้ผู้ใช้ตรวจ
  - node ที่ถูกเก็บรับ `restraintId` และ `metadata` จาก node ที่ถูกลบ (ค่าของตัวเองมีลำดับก่อน)
  - node ใหม่ผูกกับ node ที่เก็บไว้ซึ่งอยู่ใกล้ที่สุดภายใน tolerance
  - เรียก `reconcileMembers`
- **ไฟล์:** `web/src/core/model/nodes.ts`, `web/src/ui/actions.ts`
- **Regression test:** `R10 …` 3 tests (รวม random clusters)
- **ผล:** ก่อนแก้ ✗ 2 / ✓ 1 · หลังแก้ ✓ 3

## R11 · Story Reference และทิศเสาหลังย้าย Node — แก้แล้ว
- **สาเหตุ:** `updateNode` และ `updateStory` ย้าย z แต่ไม่อัปเดต story ref ของชิ้นส่วน และไม่กลับทิศเสา
- **วิธีแก้:**
  - `reconcileMembers` (ADR-011)
  - validation ใหม่ `MEMBER_STORY_MISMATCH`, `COLUMN_REVERSED` และ `INVALID_STORY_REF` ของชิ้นส่วน
- **ไฟล์:** `integrity.ts`, `nodes.ts`, `story.ts`, `grid.ts`, `validate.ts`, `validate.py`
- **Regression test:** `R11 …` 3 tests
- **ผล:** ก่อนแก้ ✗ 3 · หลังแก้ ✓ 3

## R12 · Numeric Input Validation — แก้แล้ว
- **สาเหตุ:** `Number('')` ได้ 0, `Number('0x10')` ได้ 16 และ `Number('1,0')` หลังตัด comma ได้ 10
- **วิธีแก้:**
  - `parseNumber()` ใช้ regex เข้มงวด รับ +/−, ทศนิยม, `.5`, `1e3` และหลักพัน `12,000.5`
  - `parseQuantity` และ `fromInput` ใช้ฟังก์ชันนี้
  - UI ใช้กับ Poisson (0 ≤ ν < 0.5), thermal, merge tolerance (0 < tol ≤ 1000) และจำนวนชุด copy (จำนวนเต็ม 1–50)
  - `toInput` แสดงช่องว่างแทน "NaN" เมื่อมีหลายค่า
- **ไฟล์:** `units.ts`, `ui/format.ts`, `ui/Properties.tsx`, `ui/Dialogs.tsx`
- **Regression test:** `R12 …` 2 tests
- **ผล:** ก่อนแก้ ✗ 2 · หลังแก้ ✓ 2

## R13 · File I/O และ Autosave Error Handling — แก้แล้ว
- **สาเหตุ:**
  - เปิดไฟล์ไม่สำเร็จแล้ว import ตั้ง dirty=true ทั้งที่ไม่ได้โหลด
  - handle ของไฟล์ถูกล้างก่อนโหลดสำเร็จ
  - autosave error ถูกกลืนเงียบ
  - ไม่จำกัดขนาดไฟล์
  - `window` ถูกอ่านตอน import
  - กู้ autosave ไม่สำเร็จก็ยังตั้ง dirty
- **วิธีแก้:**
  - `loadFromText` และ `importFromText` คืน boolean และไม่แตะ state เมื่อล้มเหลว
  - Save หลัง Open เขียนกลับไฟล์เดิม
  - `MAX_FILE_BYTES` = 50 MB พร้อม `checkFileSize`
  - `writeAutosave()` คืนค่าว่าสำเร็จหรือไม่ และเตือนครั้งเดียวต่อช่วงที่ล้มเหลว
  - `readAutosave` ตรวจรูปแบบข้อมูล
  - App ไม่ลบ autosave ที่กู้ไม่สำเร็จ
- **ไฟล์:** `web/src/io/fileio.ts`, `web/src/App.tsx`
- **Regression test:** `R13 …` 4 tests
- **ผล:** ก่อนแก้ ✗ 4 · หลังแก้ ✓ 4

## R14 · Unknown Fields ต้องไม่หายเงียบ — แก้แล้ว
- **สาเหตุ:** zod ตัด key ที่ไม่รู้จักทิ้ง และ Pydantic `extra="forbid"` ปฏิเสธทั้งไฟล์
- **วิธีแก้:**
  - **TS:** `parseProjectWithReport()` เดิน raw คู่กับผล parse แล้วคืน key ที่ไม่รู้จักกลับเข้า object (ข้าม `__proto__`, `constructor` และ `prototype`) และรายงาน path
  - การแก้ไขผ่าน object spread จะเก็บ key เหล่านี้ไว้ และ Save เขียนกลับตามเดิม
  - **Python:** `extra="allow"` + `unknown_fields()` และ API คืน `unknownFields`
- **ไฟล์:** `serialize.ts`, `fileio.ts`, `schema.py`, `app.py`
- **Regression test:** `R14 …` 1 test, `test_r14_unknown_fields_round_trip` และ contract case "unknown fields at several levels"
- **ผล:** ก่อนแก้ ✗ · หลังแก้ ✓

## R15 · ไม่ใช้ Geometry สมมติกับข้อมูลผิด — แก้แล้ว
- **สาเหตุ:** `MemberView` ใช้ขนาด 100×100 เมื่อไม่พบ section และ `Math.max(phys, 1)` และ `(w || 1)` ทำให้ชิ้นที่ข้อมูลผิดดูปกติ
- **วิธีแก้:**
  - `render/memberSpec.ts` เป็น pure function มีผล solid, outline หรือ invalid
  - Viewport วาดชิ้น invalid เป็นเส้นประสีแดงเท่านั้น
  - หน้าตัดเหล็กที่ยัง pending วาดเป็นกรอบขนาดภายนอกจริง
- **ไฟล์:** `web/src/render/memberSpec.ts` (ใหม่), `web/src/render/Viewport.tsx`
- **Regression test:** `R15 …` 3 tests
- **ผล:** ก่อนแก้ ✗ 3 · หลังแก้ ✓ 3
- ⚠ ยังไม่ได้ตรวจด้วยตาใน browser ว่าเส้นประสีแดงแสดงถูกต้อง

## R16 · Unit Factor Runtime Validation — แก้แล้ว
- **สาเหตุ:** `factor()` ใช้ lookup ตรง ทำให้ `'toString'` คืนฟังก์ชัน และ NaN หรือ Infinity ผ่านได้
- **วิธีแก้:**
  - ตรวจด้วย `hasOwnProperty`
  - `assertUnitTable()` ตรวจทุก factor ว่า finite และมากกว่า 0 ตอนโหลด
  - `toCanonical` และ `fromCanonical` ปฏิเสธค่าที่ไม่ finite (`UnitError`)
  - Python ทำเหมือนกัน รวมถึงปฏิเสธ bool และ API คืน 400 แทนผล NaN
- **ไฟล์:** `units.ts`, `units.py`, `app.py`
- **Regression test:** `R16 …` 3 tests, `test_r16_units`
- **ผล:** ก่อนแก้ TS ✗ 2 / ✓ 1 (ค่า factor ในตารางถูกต้องอยู่แล้ว), Python ✗ · หลังแก้ ✓ ทั้งหมด

## R17 · Performance — ประเมินและปรับแล้ว (บางส่วน)
- **วัดจริง:** โมเดล 12×12 grid × 11 ชั้น = 1,440 เสา + 2,640 คาน (4,080 ชิ้น)
  - สร้างโมเดล 1,413 ms
  - validate 27 ms
  - merge 30 ms
  - (ผลจาก `vitest_after_fix.txt`)
- **สิ่งที่ปรับ:**
  - Viewport คำนวณ visible members ครั้งเดียวด้วย `useMemo` (เดิมสร้าง `Set` ต่อชิ้นต่อ render)
  - selection ใช้ `Set` แทน linear scan
  - จำกัด label ชิ้นส่วนไม่เกิน 400 ป้าย (เป็น DOM overlay) และแจ้งเมื่อซ่อน
  - merge ใช้ spatial hash เก็บเฉพาะ node ที่ถูกเก็บไว้
  - `reconcileMembers` ใช้ index map
  - Python duplicate node เปลี่ยนจาก matrix O(n²) เป็น spatial hash
- **ยังไม่ได้ทำ:**
  - `generateColumns` และ `generateBeams` ยังค้นหา node แบบ linear (1.4 s สำหรับ 4,080 ชิ้น ผ่านเกณฑ์ 3 s แต่ควรปรับ)
  - rendering ยังเป็น 1 draw call ต่อชิ้น (instancing เป็นงาน Package 03)
  - ยังไม่ได้วัด FPS จริงในเบราว์เซอร์
- **Regression test:** `R17 …` (ขีดจำกัด generate < 3000 ms, validate < 300 ms, merge < 300 ms)
- **ผล:** ก่อนแก้ ✓ (ผ่านเกณฑ์อยู่แล้ว) · หลังแก้ ✓

---

## ผลทดสอบหลังแก้ (รันจริง 2026-12-10)

| ชุด | คำสั่ง | ผล |
|---|---|---|
| TypeScript | `cd web; npx tsc -b` | ✅ exit 0 |
| Vitest | `cd web; npx vitest run` | ✅ **87 / 87** (7 ไฟล์ · เดิม 44 + regression 41 + contract 2) |
| Playwright | `cd web; npx playwright test` | ✅ **6 / 6** |
| Pytest | `cd engine; .\.venv\Scripts\python -m pytest -q` | ✅ **65 / 65** (เดิม 7 + regression 18 + contract 40) |
| Build | `cd web; npm run build` | ✅ สำเร็จ (คำเตือน chunk 959 kB เหมือนเดิม) |

log อยู่ใน `review-handoff/`:
- `baseline_before_fix.txt`
- `baseline_python_before_fix.txt`
- `vitest_after_fix.txt`
- `e2e_after_fix.txt`
- `pytest_after_fix.txt`

## เรื่องที่ขอให้ Reviewer หรือ Founder ตัดสิน
1. **ไม่ bump `schemaVersion`** (ADR-013) เพราะไม่มี field เปลี่ยน มีเพียงค่าที่รับได้ (`tf/m²`, unknown fields) ถ้าต้องการให้ bump เป็น v2 พร้อม migration แจ้งได้
2. **Member ยังไม่มี `metadata`** ชิ้นส่วนที่นำเข้าจาก legacy จึงไม่มี legacyId เก็บไว้ (node มี) ถ้าต้องการต้องแก้ schema
3. **merge ของชิ้นซ้ำต่างประเภท** เก็บชิ้นที่อยู่ก่อนใน list แล้วเตือน ถ้าต้องการให้ถามผู้ใช้ก่อนลบต้องเพิ่ม dialog
