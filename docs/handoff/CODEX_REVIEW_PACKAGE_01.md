# คำขอตรวจโค้ด (Code Review Request) — CIVILVERSE PRO · Module 02 · Package 01

**ถึง:** Codex (GPT)
**จาก:** Claude Code (ผู้พัฒนา) ในนามของ Founder / Project Owner
**Branch ที่ตรวจ:** `feature/package-01-core-foundation` (commit `db578b0` เทียบกับ `main` ที่ `003043d`)
**ขอบเขตการเปลี่ยนแปลง:** 61 ไฟล์ ประมาณ 10,400 บรรทัด ทั้งหมดเป็นไฟล์ใหม่

> **บทบาทของคุณคือผู้ตรวจ (reviewer)**
> - ห้าม merge เข้า `main` และห้ามแก้โค้ดบน branch นี้โดยตรง
> - ถ้าเสนอการแก้ ให้เขียนเป็นรายการ finding หรือทำบน branch ใหม่ `review/package-01-codex`
> - การ merge ต้องรอ Founder อนุมัติเท่านั้น (ดู `AGENTS.md`)

---

## 1. บริบท

CIVILVERSE PRO คือโปรแกรม BIM และวิเคราะห์/ออกแบบโครงสร้าง คสล. สำหรับวิศวกรไทย Package 01 ทำเฉพาะ **Structural Modeling Foundation**:
- ระบบหน่วย
- ระบบพิกัด
- กริดและระดับชั้น
- จุดต่อ
- คลังวัสดุและหน้าตัด
- เสาและคาน
- 3D viewport
- Properties panel
- ระบบตรวจสอบโมเดล
- Save/Open
- Undo/Redo

**ยังไม่มีการวิเคราะห์หรือออกแบบ** เมนูที่เกี่ยวข้องต้องแสดงเป็น Coming Soon

อ่านก่อนเริ่มตรวจ:
1. `README.md`
2. `docs/ARCHITECTURE.md` (ADR-001 ถึง ADR-008)
3. `docs/DATA_SCHEMA.md`
4. `docs/DEVELOPMENT_STATUS.md` (รวม Known Bugs ที่รู้อยู่แล้ว ไม่ต้องรายงานซ้ำ ยกเว้นประเมินว่ารุนแรงกว่าที่ระบุไว้)
5. `docs/TEST_REPORT.md`

## 2. วิธีรัน

```powershell
cd web
npm install
npx tsc -b                     # typecheck
npm test                       # Vitest (ผลล่าสุดของผู้พัฒนา: 44/44)
npx playwright install chromium
npm run dev                    # เปิด terminal แยก แล้วเข้า http://localhost:5173
npm run e2e                    # Playwright (6/6)

cd ..\engine
py -m venv .venv
.\.venv\Scripts\python -m pip install -e ".[test]"
.\.venv\Scripts\python -m pytest -q   # (7/7)
```

ใน report ให้แยกให้ชัดว่า **ผลไหนคุณรันเองจริง** และผลไหนอ้างจากเอกสาร

## 3. จุดที่ขอให้ตรวจ (เรียงตามความสำคัญ)

### A. ความถูกต้องทางวิศวกรรม (สำคัญที่สุด)
| ไฟล์ | สิ่งที่ต้องตรวจ |
|---|---|
| `web/src/core/units/units.ts`, `engine/civilverse_engine/units.py` | factor การแปลงทุกตัว (โดยเฉพาะ ksc, tf, tf·m, kgf·m), g = 9.80665, ต้องแปลง kg↔kgf และ tonne↔tf ข้ามกันไม่ได้, สองภาษาต้องได้ผลตรงกัน |
| `web/src/core/coords/transform.ts` | การแปลงพิกัด Z-up → three.js Y-up `(x, z, −y)/1000` ต้องคงความเป็น right-handed, นิยาม local axes ของคาน/เสา/ชิ้นเอียง และ rotation ทุกกรณี โดยเฉพาะเสาแนวดิ่งและกรณีใกล้แนวดิ่ง |
| `web/src/core/library/sections.ts` | สูตรหน้าตัดสี่เหลี่ยม (A, Iy = bh³/12, Iz, S, J แบบ Roark) และวงกลม; การวาง b/h ตามแกน 2/3; หน้าตัดเหล็กต้องเป็น Pending จริง ไม่มีค่าสมมติ |
| `web/src/core/library/materials.ts` | ทุกค่าต้องมี `sample: true` และไม่มีข้อความที่อ้างว่าเป็นไปตามมาตรฐานไทย; E = 4700√fc′ ต้องระบุว่าเป็นค่าตัวอย่าง |
| `web/src/core/model/members.ts` | length, clear length (หัก offset), volume, การกำหนดให้เสาเริ่มจากจุดล่าง, การป้องกันชิ้นส่วนความยาวศูนย์และชิ้นซ้ำ |
| `web/src/core/model/legacyImport.ts` | การแปลงจากไฟล์เดิมที่ใช้หน่วยตัน-เมตร และการคำนวณ fc′ ย้อนจาก E = 15100√fc′ (ksc) |

### B. ความถูกต้องของข้อมูลและ logic
- `web/src/core/model/nodes.ts`:
  - `mergeDuplicateNodes` (spatial hash ใช้ cell ขนาดเท่ากับ tolerance) ต้องหาจุดซ้ำข้าม cell ได้ครบ
  - ต้องลบชิ้นส่วนที่กลายเป็นความยาวศูนย์หรือซ้ำกัน
- `web/src/core/model/grid.ts`, `story.ts`:
  - ต้องวิเคราะห์ผลกระทบก่อนย้ายหรือลบ
  - ห้ามย้ายองค์อาคารโดยไม่แจ้งผู้ใช้
  - การ cascade delete
- `web/src/core/model/serialize.ts`:
  - ต้องปฏิเสธไฟล์ที่ schema ใหม่กว่า
  - round-trip ต้องไม่สูญข้อมูล
- `web/src/core/validation/validate.ts`:
  - มีกรณีผิดพลาดที่ยังตรวจไม่เจอไหม (false negative)
  - มีการเตือนผิดในโมเดลที่ถูกต้องไหม (false positive)
- `web/src/store/store.ts`, `history.ts`:
  - `apply()` ต้อง atomic เมื่อ fn throw
  - undo/redo ต้องไม่ทำให้ selection ค้าง
  - การแก้ view settings ต้องไม่เข้า history
- schema ฝั่ง TS (`core/model/schema.ts`) กับ Python (`engine/civilverse_engine/schema.py`) ต้องตรงกันทุก field

### C. UI และ rendering
- `web/src/render/Viewport.tsx`:
  - pick/hover ด้วย raycast
  - snap กับระนาบ Active Story (`SNAP_R = 400 mm`)
  - ต้องไม่เกิดการสร้างชิ้นส่วนซ้ำจากการคลิกครั้งเดียว
- `web/src/ui/Properties.tsx`: ทุกการแก้ต้องผ่าน `store.apply` (single source of truth) และแปลงหน่วยด้วย `ui/format.ts` เท่านั้น
- `web/src/ui/actions.ts`: ทุกเมนูที่ยังไม่พัฒนาต้องเป็น `comingSoon` และไม่มีผลลัพธ์จำลอง
- `web/src/io/fileio.ts`: Save/Open/Import/Auto Save ต้องจัดการ error ได้ และไม่ทำให้ข้อมูลหายแบบเงียบ

### D. ประสิทธิภาพ (เป้าหมายคือโน้ตบุ๊ก RAM 16 GB)
- ประเมินว่าโมเดล 2,000–5,000 ชิ้นส่วนจะเจอคอขวดตรงไหน เช่น draw call ต่อชิ้น หรือการรัน validation ทั้งโมเดลทุกครั้งที่แก้
- หาจุดที่ re-render เกินจำเป็น

### E. ความปลอดภัยและคุณภาพโค้ด
- การ parse ไฟล์ JSON ที่ผู้ใช้เปิด (ไม่ใช้ eval, จำกัดขนาด, ตรวจ schema)
- CORS ของ engine
- โค้ดที่ไม่ได้ใช้, type ที่หลวมเกินไป และส่วนที่ยังขาดเทสต์

## 4. รูปแบบ report ที่ต้องการ

ส่งเป็นไฟล์ `docs/handoff/CODEX_REVIEW_RESULT_PACKAGE_01.md` หรือข้อความที่ Founder ส่งต่อได้ โดยแต่ละ finding ใช้รูปแบบนี้:

```
### [SEVERITY] หัวข้อสั้น
- ไฟล์: path/to/file.ts:บรรทัด
- ปัญหา: …
- กรณีที่เกิดผิด: input/state → ผลลัพธ์ที่ผิด (ระบุตัวเลขถ้าเป็นเรื่องวิศวกรรม)
- ข้อเสนอแก้: …
- ยืนยันแล้วหรือไม่: รันจริง / อ่านโค้ด / สันนิษฐาน
```

ระดับความรุนแรง:
- **CRITICAL:** คำนวณผิดหรือข้อมูลเสียหาย
- **MAJOR:** ฟังก์ชันตามสเปกทำงานผิด
- **MINOR:** ทำงานได้แต่ควรแก้
- **NIT:** สไตล์

ท้าย report ขอ:
1. ตารางสรุปจำนวน finding แยกตามระดับ
2. ผลการรันเทสต์ที่คุณรันเอง
3. ความเห็นว่าพร้อม merge เข้า `main` หรือไม่ และเงื่อนไขที่ต้องแก้ก่อน
4. ข้อเสนอสำหรับสเปก Package 02 (จุดรองรับ, น้ำหนักบรรทุก, ย้าย solver)

## 5. ข้อห้าม (จากสเปก Package 01)
- ห้ามอ้างว่าเทสต์ผ่านถ้ายังไม่ได้รันจริง
- ห้ามเสนอให้ใส่ค่ามาตรฐานไทยโดยไม่ระบุมาตราและเอกสารอ้างอิง
- ห้ามเสนอค่าคุณสมบัติหน้าตัดหรือผลวิเคราะห์ที่สมมติขึ้น
- ห้ามคัดลอกโค้ด โลโก้ หรือทรัพย์สินทางปัญญาของโปรแกรมคู่แข่ง
