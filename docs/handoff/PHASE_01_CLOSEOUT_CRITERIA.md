# PHASE 01 CLOSEOUT CRITERIA (Structural Modelling Phase)

Phase 1 ปิดได้เมื่อทุกข้อเป็น ✔ และ independent review ผ่าน + Founder อนุมัติ (ไม่ใช่ Claude Code ตัดสินเอง)

| # | เกณฑ์ | สถานะ 2026-12-13 |
|---|---|---|
| 1 | PR #11 (01.8a), PR #12 (01.9) ผ่าน re-review และ merge | ⏳ HOLD MERGE |
| 2 | Foundation audit (branch นี้) ผ่าน re-review | ⏳ READY FOR RE-REVIEW |
| 3 | Unit contract TS↔Python + hand values + fixture integrity | ✔ TESTED |
| 4 | Keyboard/dialog safety มี regression ที่ตรวจจับได้จริง (mutation) | ✔ TESTED |
| 5 | Story level labels D-14 | ✔ TESTED |
| 6 | Result validity key (ส่วนที่ schema มี) | ✔ TESTED |
| 7 | Schema v9 (D-19) อนุมัติและ implement พร้อม migration | ⏳ PROPOSED |
| 8 | Supports / releases / connectivity statuses (01.10) | ⏳ PROPOSED |
| 9 | Inclined surfaces, roof sheets, walls (01.11) · stairs (01.12) | ⏳ PROPOSED |
| 10 | Foundation workflow Mode A → B transition (01.13) | ⏳ PROPOSED |
| 11 | Preliminary sizing (UNASSIGNED, section group, match/replace) | ⏳ PROPOSED |
| 12 | Check Model + readiness levels (01.15) | ⏳ PROPOSED |
| 13 | Acceptance models A–D ครบ workflow (WHOLE_BUILDING_ACCEPTANCE_PLAN) | ⏳ ส่วนประกอบมีใน e2e · ยังไม่ครบทั้งหลัง |
| 14 | Standards registry ที่วิศวกรตรวจทานแล้ว (F-DOC-01..06) | ⏳ รอเอกสาร |
| 15 | Full regression จาก clean checkout ของ commit ที่ส่ง ตรงกับ GitHub | ✔ ทุกรอบส่งตรวจ (ดู TEST_REPORT) |

**ไม่อยู่ใน Phase 1:** load engine (Package 02), solver, design, drawings, Home Designer, hiring, marketplace, payment
