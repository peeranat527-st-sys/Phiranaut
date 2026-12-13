# FINAL INDEPENDENT RE-REVIEW REQUEST — Master 02 Final Closeout (2026-12-13)

> Claude Code **ไม่ได้อ้างว่าผ่าน review** · **HOLD MERGE** · ไม่เปิด PR ใหม่ · แทน INDEPENDENT_REVIEW_REQUEST_MASTER_02.md สำหรับรอบนี้

## 1. ขอบเขต
- Branch `feature/engineering-foundation-audit` · ฐานรอบก่อน `e08b21dbcff1747a6b8b6ccc50ad6dd042abfa23` · ฐานรวม `de789f930e3fcce561fa34458c36e2800fa6231d`
- commit ที่ส่งตรวจ: SHA เต็มใน `deliverables/master-02-final/DELIVERY.txt`
- schema ยัง **v8** · ไม่มี migration ใหม่ · ไม่มี solver / design / load engine · main, PR #11, PR #12, backup branch, AGENTS.md ไม่ถูกแตะ

## 2. รายการตรวจ
| # | Finding | ไฟล์หลัก | หลักฐาน |
|---|---|---|---|
| 1 | M02-C01 timestamp contract | `web/src/core/model/timestamp.ts`, `engine/civilverse_engine/timestamp.py`, `web/src/core/library/materials.ts`, `web/src/core/library/sections.ts`, `engine/civilverse_engine/validate.py`, `web/src/regression/verificationTimestamp.test.ts`, `engine/tests/test_verification_contract.py`, `samples/verification-contract.json`, `docs/DATA_SCHEMA.md` | `C01_before_fix_ts.log`, `C01_before_fix_python.log`, `C01_mutation.log`, `C01_fixture_generate.log` |
| 2 | M02-C02 connectivity/readiness spec | `docs/handoff/LOAD_SYSTEM_AND_LOAD_PATH_SPEC.md` §5, `SUPPORT_AND_CONNECTIVITY_SPEC.md`, `MODEL_READINESS_LEVELS.md`, `FOUNDATION_MODELLING_WORKFLOW.md` §3 | Matrix §B, §C |
| 3 | m02-01 legal acceptance | LOAD spec §3 (LL-07..09, WL-01..03), Matrix §A, register (H/h) | — |
| 4 | m02-02 v9 migration plan | `NEXT_PACKAGE_IMPLEMENTATION_PLAN.md` §2, Matrix §E | — |
| 5 | m02-03 documentation | `MODEL_READINESS_LEVELS.md` §3, `FOUNDER_DECISIONS_MASTER_02.md` | — |
| 6 | Obs 8.1 | `web/src/regression/resultValidity.test.ts`, NEXT_PACKAGE §2.6 | `O81_mutation.log` |
| 7 | Obs 8.2 rounding | `web/src/core/model/story.ts`, `web/src/regression/storyLevelLabel.test.ts` | `O82_rounding_before_fix.log`, `O82_rounding_after_fix.log` |
| 8 | Obs 8.3 51637.pdf | `THAI_ENGINEERING_STANDARDS_REGISTER.md` (Amendments) | — |
| 9 | D-20 notices | `web/src/core/model/disclaimer.ts`, `web/src/ui/Chrome.tsx`, `web/src/styles.css`, `web/src/regression/projectNotices.test.ts`, `web/e2e/disclaimer.spec.ts`, `web/e2e/modeling.spec.ts` | `D20_small_screen_before_fix.log`, `D20_small_screen_after_fix.log` |
| 10 | Founder decisions D-03b, D-15..D-20 + คำถามเปิด D-21..D-25 | `FOUNDER_DECISIONS_MASTER_02.md` | — |
| 11 | Package 01.10 readiness | `PACKAGE_01_10_APPROVAL_REQUEST.md`, NEXT_PACKAGE §1 | — |
| 12 | Test infra (port แยก / ไม่ reuse) | `web/playwright.config.ts` | `logs/clean-final/` |

## 3. Mutation ที่ขอให้ทำซ้ำ (นอกจาก 4 ข้อเดิม)
1. `materials.ts` / `sections.ts`: แทน `verificationTimestampProblem(v.verifiedAt)` ด้วย `Date.parse` เดิม → `verificationTimestamp.test.ts` ต้อง fail
2. `timestamp.ts`: เปลี่ยน `daysInMonth(y, mo)` เป็น 31 → ต้อง fail
3. `validate.py _parse_iso` กลับไปใช้ `datetime.fromisoformat` → `test_verification_contract.py` ต้อง fail
4. `dependency.ts`: ตัด `restraintId` / `releaseId` ออกจาก key → `resultValidity.test.ts` ต้อง fail
5. `story.ts`: กลับไปใช้ `toFixed(2)` → `storyLevelLabel.test.ts` ต้อง fail
6. `styles.css`: ลบ `grid-template-columns: minmax(0, 1fr)` ของ `.app` → `disclaimer.spec.ts` ที่ 375 px ต้อง fail
7. `styles.css`: ใส่ `white-space: nowrap` กลับให้ `.status-flag` → เทสต์ 375 px ฟอนต์กว้างต้อง fail

## 4. ข้อจำกัดที่ทราบ
- M02-C02, m02-01, m02-02 เป็น spec + acceptance matrix · โค้ดตรวจ connectivity/legal/migration ยังไม่มี (ห้าม implement รอบนี้)
- 51637.pdf: สถานะ NOT APPLICABLE มาจากผลตรวจของ Codex (Claude Code ถอดข้อความเองไม่ได้) · ฉบับแก้ไขและประกาศลูกบท NOT VERIFIED
- ป้าย Draft / Preliminary / Outdated / Engineer Verified ยังไม่แสดง (ไม่มีข้อมูลใน v8)
- ทั้งแอปยังเป็น layout สำหรับ desktop: ที่ 375 px title bar/ป้ายอยู่ในจอแล้ว แต่ panel อื่น (Project Explorer, Properties) ยังกว้างกว่าจอ — ไม่อยู่ในขอบเขต D-20
