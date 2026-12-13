# INDEPENDENT REVIEW REQUEST — Engineering Foundation Audit (2026-12-13)

> **รอบปัจจุบัน:** [INDEPENDENT_REVIEW_REQUEST_MASTER_02.md](INDEPENDENT_REVIEW_REQUEST_MASTER_02.md) · เอกสารนี้คือคำขอรอบ `5bca91a` (ผลรอบนั้น: REQUEST CHANGES)

> Claude Code ไม่ได้อ้างว่าผ่าน independent review · ขอให้ผู้ตรวจอิสระตรวจตามรายการนี้ · **HOLD MERGE**

## 1. ขอบเขต
- Branch `feature/engineering-foundation-audit` · base `de789f930e3fcce561fa34458c36e2800fa6231d` (PR #12 ซึ่งรวม PR #11 ถึง `7ee79bb`)
- เสนอ base ของ PR = `feature/package-01-9-roofs-views` (ให้ diff เห็นเฉพาะงานรอบนี้)
- ไม่แก้ schema (ยัง v8) · ไม่แตะ main · ไม่มี solver / design / load
- ไฟล์ส่งมอบ: `deliverables/foundation-audit/` (source ZIP, git diff, `git apply --check` log, SHA256SUMS.txt, logs/)

## 2. Fix response
### F-01 (Major) — shortcut ทำงานกับโมเดลขณะเปิด dialog
- **Repro ก่อนแก้:** เลือกคาน → เปิด Section dialog → คลิกหัว dialog → Delete → คานหายจากโมเดลที่ถูก dialog บังอยู่ (e2e: `Expected: 87, Received: 86`)
- **Root cause:** `App.tsx` keydown handler ที่ `window` กรองเฉพาะ input/textarea/select ไม่รู้ว่ามี dialog เปิดอยู่ · `.modal-back` (styles.css:127) บังเมาส์แต่ไม่บังคีย์บอร์ด
- **Fix:** `web/src/App.tsx:26-28` คืนทันทีเมื่อ `useApp.getState().dialog !== null` หลังจัดการ Escape (Escape ยังปิด dialog ได้)
- **Regression:** `web/e2e/foundation-audit.spec.ts` (Delete, Ctrl+Z, F ขณะเปิด dialog → จำนวนไม่เปลี่ยน · ปิดแล้ว Delete → ลบได้) · ผ่านทั้ง dev (Playwright) และ production build (logs/07_production_smoke.log)
- **ผลข้างเคียงที่ต้องตรวจ:** Ctrl+S ระหว่างเปิด dialog ไม่บันทึกแล้ว (ตั้งใจ — dialog ยังไม่ commit ค่า)

### F-02 (Minor) — factor หน่วยนอกไฟล์หน่วย
- **Repro:** `grep -rn "/ 1000\|/1000" web/src --include=*.ts*` พบใน `core/model/trusses.ts` (ข้อความเตือนระยะแป) และ `render/Viewport.tsx` (ป้ายระดับชั้น) นอกจาก render scale ใน `core/coords/transform.ts`
- **Root cause:** เขียนแปลง mm→m ตรง ๆ ขัด AGENTS.md ข้อ 7
- **Fix:** ใช้ `formatQuantity('length', …, 'm', 2)` และ `fromCanonical('length', mm, 'm')` (ห่อ try/catch แสดง "—" ถ้าค่าเกินช่วง ไม่ให้ render ล่ม)
- **Regression:** `package01_5.test.ts:245` ("Floor 2 +3.00") ผ่านเหมือนเดิม — ข้อความไม่เปลี่ยน

### F-03 — ไม่มีเทสต์ยืนยันตารางหน่วยข้ามภาษา
- เพิ่ม `web/src/regression/unitContract.test.ts` → `samples/unit-contract.json` → `engine/tests/test_unit_contract.py` (428 เคส เทียบ `==`)

## 3. จุดที่ขอให้ตรวจเป็นพิเศษ
1. ตัวคูณหน่วยใหม่ทั้งหมด (`web/src/core/units/units.ts:39-52`, `engine/civilverse_engine/units.py`) — โดยเฉพาะ kgf/cm³ = G/1000 N/mm³, tf·m/rad = G×1e6 N·mm/rad, kN/m (stiffness) = 1 N/mm
2. ทิศของ factor: 1 หน่วย = factor × canonical (เหมือนตารางเดิม)
3. `THAI_ENGINEERING_STANDARDS_REGISTER.md` ตาราง L, ข้อ 6–8, ข้อ 13, ข้อ 17 เทียบกับราชกิจจาฯ เล่ม 140 ตอนที่ 54 ก (ไฟล์ SHA-256 ขึ้นต้น `488f6315e12d1ca1`) — ข้อความดึงจาก PDF อาจมีตัวสะกดเพี้ยน
4. สถานะ VERIFIED-OFFICIAL / IDENTIFIED / UNVERIFIED ถูกต้องหรือไม่ — ไม่มีค่าใดถูกนำเข้าโปรแกรม
5. สเปก SUPPORT_AND_CONNECTIVITY_SPEC (กฎ CN-01..05, โดยเฉพาะข้อสมมติ R-PIN ยึดบิด) และ LOAD_SYSTEM_AND_LOAD_PATH_SPEC ตัวอย่างตรวจมือ §7
6. ลำดับ roadmap และเลข package (MASTER_DEVELOPMENT_ROADMAP)

## 4. ผลทดสอบ (รันจริง · TEST_REPORT.md)
npm ci ✅ · vitest 327/327 ✅ · tsc ✅ · build ✅ · Playwright 20/20 ✅ · pytest 661 ✅ · production smoke ✅

## 5. Known limitations / ไม่ได้ทำ
- มอก. 24 เปิดไฟล์ทางการไม่ได้ (TLS) · ประกาศ มท. ตามกฎกระทรวง 2566 ยังไม่ได้อ่าน · มาตรฐาน วสท./มยผ. ยังไม่ได้อ่านเนื้อหา
- O-01: keydown handler throw ถ้า event ถูก dispatch บน `window` โดยตรง (ไม่เกิดจากการกดคีย์จริง)
- Display kinds ใหม่, verification 5 ระดับ, supports, loads — ต้อง schema change รอ Founder (FOUNDER_DECISION_REQUIRED)
