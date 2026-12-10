# CHANGELOG

## [0.1.1] — 2026-12-10 — Development Package 01.1 (Correctness & Stability)
ตอบ Independent Review (REQUEST CHANGES) ตามรายละเอียดใน `docs/handoff/FIX_RESPONSE_PACKAGE_01.md`

### Fixed
- **Save และ I/O**
  - R01: Save ไม่เขียนทับการแก้ไขที่เกิดระหว่างบันทึก และบันทึกได้ครั้งละ 1 งาน
  - R13: Open/Import ที่ล้มเหลวไม่เปลี่ยนโปรเจค, จำกัดไฟล์ 50 MB และแจ้งเมื่อ Auto Save ล้มเหลว
  - R14: field ที่ schema ไม่รู้จักถูกเก็บไว้และแจ้งผู้ใช้ (TS และ Python)
- **Legacy import**
  - R02: แปลง E, G และ γ จากไฟล์ 3D Frame เดิม (ไม่คำนวณใหม่)
  - R02: map local axis ให้ h ชี้ทิศเดิม และใช้เกณฑ์เสาเดิม
- **Engine (Python)**
  - R03: ตรวจ `DUPLICATE_MEMBER`
  - R07: section ผิดไม่ทำให้เกิด HTTP 500
  - R08: schema และ validator ตรงกับ TS ตรวจด้วย contract files
- **Model core**
  - R04: ตรวจ offset ติดลบหรือยาวเกินชิ้นส่วน ทั้งใน validation และตอนย้ายจุดต่อ
  - R05: local axis ไม่พลิกเมื่อแก้พิกัด
  - R10: Merge ไม่เหลือชิ้นส่วนซ้ำ และเก็บ restraint/metadata
  - R11: ย้ายจุดต่อ ระดับชั้น หรือกริดแล้วอัปเดต story reference และทิศเสา
- **วัสดุ**
  - R06: เปลี่ยนวัสดุเป็นไม่ใช่ Sample ได้เฉพาะเมื่อยืนยันพร้อมเอกสารอ้างอิง
- **Store**
  - R09: Undo/Redo ไม่ย้อน view settings และเวอร์ชันที่บันทึก ตัด selection และ pending node ที่หายไป และคำนวณ dirty ถูกต้อง
- **Input และหน่วย**
  - R12: แปลงตัวเลขแบบเข้มงวด (ช่องว่าง, hex และ `1,0` ไม่ถูกตีความเป็นตัวเลข)
  - R16: ตรวจ unit factor และค่า NaN/Infinity ตอน runtime
- **Render และ performance**
  - R15: ไม่วาดขนาดสมมติให้ชิ้นส่วนที่ข้อมูลผิด แสดงเป็นเส้นประสีแดงแทน
  - R17: Viewport คำนวณการแสดงผลครั้งเดียวต่อการเปลี่ยนแปลง, จำกัด label 400 ป้าย และ Python ตรวจ node ซ้ำด้วย spatial hash

### Added
- หน่วย stress `tf/m²`
- validation codes ใหม่: `MEMBER_STORY_MISMATCH`, `COLUMN_REVERSED`, `UNVERIFIED_MATERIAL_SOURCE` และ `INVALID_STORY_REF` สำหรับชิ้นส่วน
- `samples/schema-contract.json` และ `samples/validation-contract.json`
- Tests: Vitest 44 → 87, Pytest 7 → 65

### Changed
- ADR-005 ถูกแทนด้วย ADR-010
- ADR ใหม่ 009–014 ใน `docs/ARCHITECTURE.md`

## [0.1.0] — 2026-12-10 — Module 02 / Development Package 01 (Core Foundation)

### Added
- โครง repository: `web/` (React 19, TypeScript 7, Vite 8, three 0.187, R3F 9, drei 10, Zustand 5, zod 4), `engine/` (FastAPI, Pydantic 2, NumPy, SciPy), `samples/`, `docs/`
- Engineering core (`web/src/core`): units, coordinate transform, project schema v1, grid, story, node, material, section, column/beam, validation, demo model, legacy import
- UI: title bar, main menu (มี Coming Soon), ribbon, project explorer, 3D viewport, properties panel, status bar, command & notification panel, dialogs
- Save / Open / Save As / Import / Export / Auto Save / unsaved-changes warning
- Undo/Redo (200 ขั้น)
- Tests: Vitest 44, Playwright 6, Pytest 7
- เอกสาร: README, ARCHITECTURE, DATA_SCHEMA, MODELING_GUIDE, TEST_REPORT, DEVELOPMENT_STATUS, AGENTS (ฉบับเสนอ)
