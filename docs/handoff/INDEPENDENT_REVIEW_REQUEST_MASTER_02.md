# INDEPENDENT RE-REVIEW REQUEST — Master Prompt 02 (2026-12-13)

> **รอบปัจจุบัน:** [INDEPENDENT_REVIEW_REQUEST_MASTER_02_FINAL.md](INDEPENDENT_REVIEW_REQUEST_MASTER_02_FINAL.md) · ผลรอบนี้ (`e08b21d`): REQUEST CHANGES (Major 2, Minor 3)

> Claude Code **ไม่ได้อ้างว่าผ่าน independent review** · **HOLD MERGE** · ไม่เปิด PR ใหม่จนกว่าจะผ่าน re-review
> แทนที่ INDEPENDENT_REVIEW_REQUEST.md (รอบ `5bca91a`) สำหรับรอบนี้

## 1. ขอบเขต
- Branch `feature/engineering-foundation-audit` · ฐานรอบก่อน `5bca91a` (audit) · ฐานรวม `de789f9` (PR #12 ที่รวม PR #11)
- commit ของรอบนี้ (แยกตามกลุ่มงาน): O02 → O03/O04 → D-14 (+ ป้าย NOT STRUCTURALLY VERIFIED) → M03 → เอกสาร → TEST_REPORT · SHA เต็มของ commit ที่ส่งอยู่ใน `deliverables/foundation-audit-02/DELIVERY.txt`
- **schema ยัง v8** · ไม่มี migration · ไม่มี load / solver / design · ไม่แตะ main, PR #11, PR #12, backup branch, AGENTS.md

## 2. สิ่งที่ขอให้ตรวจ
| # | รายการ | ที่ตรวจ |
|---|---|---|
| 1 | การตอบ F2-M01..M03, F2-O01..O04 | FIX_RESPONSE_MASTER_02.md + logs |
| 2 | ถ้อยคำกฎกระทรวง 2566 ข้อ 12–17 เทียบต้นฉบับ (SHA-256 `488f6315e12d1ca1913f72960f76a9ef9422619ceaf784df4564351ba70704c9`) | THAI_ENGINEERING_STANDARDS_REGISTER.md · LOAD spec §3 |
| 3 | สถานะ connectivity 6 แบบไม่ false positive ใน 12 ระบบโครงสร้าง | LOAD spec §5 |
| 4 | `engineeringInputKey` — มี field ใดที่ควรเป็น input แต่ถูกจัดเป็น display-only หรือไม่ | `dependency.ts`, `resultValidity.test.ts`, SELF_WEIGHT spec §3 |
| 5 | policy มวล/ความหนาแน่น (TS = Python) และความเข้มของ contract test | `units.ts`, `units.py`, `unitContract.test.ts`, `test_unit_contract.py`, fixture diff |
| 6 | e2e shortcut + mutation | `foundation-audit.spec.ts`, O02 logs |
| 7 | ป้ายระดับชั้น D-14 | `story.ts formatStoryLevel`, `storyLevelLabel.test.ts` |
| 8 | ความครบของเอกสาร Group B (spec/ADR/plan/acceptance) และว่า Group C เป็น proposal เท่านั้น | รายการ §3 |
| 9 | จำนวนเทสต์จาก clean checkout ตรงกับที่รายงาน | TEST_REPORT + `logs/clean/` |

## 3. เอกสาร (เอกสารหลักตัวหนา · อื่นอ้างอิงกลับ)
Group A: **FIX_RESPONSE_MASTER_02**, **FOUNDER_DECISIONS_MASTER_02**, THAI_ENGINEERING_STANDARDS_REGISTER, LOAD_SYSTEM_AND_LOAD_PATH_SPEC, MASTER_DEVELOPMENT_ROADMAP, PHASE_01_CLOSEOUT_CRITERIA
Group B: **SELF_WEIGHT_AND_DEPENDENCY_SPEC**, PRELIMINARY_SIZING_WORKFLOW, FOUNDATION_MODELLING_WORKFLOW, MODEL_READINESS_LEVELS, ARCHITECTURAL_REFERENCE_SPEC, WHOLE_BUILDING_ACCEPTANCE_PLAN, NEXT_PACKAGE_IMPLEMENTATION_PLAN (schema v9 migration plan + D-12 port plan), SUPPORT_AND_CONNECTIVITY_SPEC, MODELLING_WORKFLOW_AND_UX_PLAN
Group C (proposal only): ARCHITECTURAL_BIM_PROPOSAL, HOME_DESIGNER_PROPOSAL, PROJECT_HANDOFF_AND_HIRING_PROPOSAL, ARCHITECTURE_STRUCTURE_MAPPING

## 4. ข้อจำกัดที่ทราบ (ไม่ซ่อน)
- ฉบับแก้ไขกฎกระทรวง: 51637.pdf อ่านไม่ได้ → NOT VERIFIED · ประกาศรัฐมนตรีแรงลม/LL ยังไม่ได้ตรวจ
- F2-M01/M02 เป็น spec + acceptance case ยังไม่มีโค้ดตรวจ (load engine ห้ามทำรอบนี้)
- `engineeringInputKey` ยังไม่ถูกเรียกจาก UI (ยังไม่มีผลวิเคราะห์ให้ทำเครื่องหมาย OUTDATED)
- Acceptance models A–D ยังไม่ได้สร้างเป็นไฟล์ทั้งหลัง

## 5. ไฟล์ส่งมอบ
`deliverables/foundation-audit-02/`: source ZIP, `incremental-from-5bca91a.diff`, `full-from-de789f9.diff`, `apply-check.log`, `backup-local-01-5-to-01-11.bundle`, `SHA256SUMS.txt`, `logs/` (repro, mutation, after, local regression, clean checkout)
