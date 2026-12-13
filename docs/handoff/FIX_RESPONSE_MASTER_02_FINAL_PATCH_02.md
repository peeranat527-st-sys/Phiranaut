# FIX RESPONSE — Master 02 Final Patch 02 (Independent Re-review ของ `ee4ed73` โดย Codex)

> ผล re-review: **REQUEST CHANGES / HOLD MERGE** · Critical 0 · Major 0 · Minor 2 · Claude Code **ไม่ได้อ้างว่าผ่าน review** และไม่ self-approve
> Branch `feature/engineering-foundation-audit` · ฐาน `ee4ed73de967090071f8483febcc8c31fab754f3` · main `094e4a6` (ไม่เปลี่ยน) · schema **v8** (ไม่เปลี่ยน)
> หลักฐาน: `deliverables/CIVILVERSE_PRO_MASTER_02_PATCH_02_REVIEW/` (logs, mutations, screenshots) · acceptance: PATCH_02_ACCEPTANCE_MATRIX.md
> ไฟล์แนบของ Codex (REVIEW.md, demoProbe.test.ts, extra.log) ไม่ได้มากับข้อความ — reproduction ใช้ขั้นตอนและโค้ดที่ Codex เขียนไว้ใน prompt ตามตัวอักษร

## 0. ก่อนเริ่ม (Part 8)
`git status` สะอาด · worktree เดียว (โฟลเดอร์หลัก, branch นี้) · remote = `ee4ed73` (ไม่มีงานใหม่ของผู้อื่น) · ไม่มี dev server ของ CIVILVERSE ทำงานอยู่ → ทำงานต่อบน branch เดิม · mutation ทำใน **worktree แยก** (`git worktree add --detach … 8a58355`) ไม่ใช่ source ที่ส่งมอบ

## 1. M02-FINAL-m01 — Independent Project Expected Results
| หัวข้อ | รายละเอียด |
|---|---|
| Finding ID / Severity | M02-FINAL-m01 · MINOR — CONFIRMED BY REPRODUCTION |
| Affected Files | `web/src/regression/verificationTimestamp.test.ts` · `engine/tests/test_verification_contract.py` · `samples/verification-contract.json` (เนื้อหาไม่เปลี่ยน) |
| Reproduction Before Fix | `logs/m01_before_fix.log`: mutation ของ Codex (codes ของ 1900-02-29 = `[]`) + `UPDATE_SAMPLES=1` → Vitest **7 passed** และ fixture ถูกเขียนเป็น `"codes": []` · pytest **1 failed, 88 passed** — ตรงกับผลของ Codex |
| Root Cause | `projects[].outcome` ใน fixture มาจาก `outcome(verifiedProject(t))` = ผลของ implementation ที่กำลังทดสอบ · TS เทียบ fixture กับผลที่ตัวเองเพิ่งเขียน จึงไม่มีทาง fail · มีเพียง Python ที่ตรวจข้ามภาษา |
| Engineering Impact | ไม่กระทบตัวตรวจวันที่จริง (contract ถูกต้อง) · กระทบความน่าเชื่อถือของข้อมูลอ้างอิง: bug ในอนาคตที่ทำให้ material/section ถูกนับ verified ผิด อาจถูก "บันทึกเป็นค่าถูก" ได้ในฝั่ง TS |
| Implementation | TS: ตาราง `PROJECT_CASES` 9 กรณี ระบุ `expected` ทุก field ด้วยมือ (materialVerified, sectionVerified, sectionProvenance, materialSample, sectionSample, codes; รวม snapshot mismatch) · `outcome()` ใช้หาค่า **actual** เท่านั้น · fixture เก็บค่า **expected ที่เขียนมือ** · เมื่อ `UPDATE_SAMPLES=1` ตรวจ actual = expected ทุกกรณี (และ timestamp cases) **ก่อน** เขียน — ไม่ตรง = fail และไม่เขียน · Python: `HAND_PROJECTS` เขียนมือแยก · ตรวจ fixture = HAND และ actual (Python) = HAND · ตรวจ provenance ตามนิยามฝั่ง TS |
| Regression Test | TS ใหม่ "every whole-project case gives the hand-written expected result" (+1 · รวม 8) · Python ใหม่ `test_fixture_project_cases_match_the_hand_written_expectations` (+1 · รวม 90) · ไม่มี assertion ถูกลด |
| Mutation Test | MUT-08 (worktree แยก): actual codes ของ 1900 = `[]` + `UPDATE_SAMPLES=1` → TS **2 failed** ("UPDATE_SAMPLES refused …") · fixture SHA-256 **ไม่เปลี่ยน** · pytest 90 passed บน fixture เดิม · เพิ่มเติม (`logs/m01_mutation_after_fix.log`): แก้ fixture ด้วยมือ → TS 1 failed + Python 1 failed · Python validate ผิดเฉพาะ 1900 → Python 1 failed · MUT-01/02/03 ยังตรวจพบ |
| Result After Fix | Normal run ไม่เปลี่ยน fixture (`git diff samples/` ว่าง) · fixture เดิมไม่ต้อง regenerate เพราะค่าที่เขียนมือตรงกับค่าเดิมทุกกรณี |
| Remaining Risk | ผู้พัฒนาที่แก้ `PROJECT_CASES` **และ** `HAND_PROJECTS` พร้อมกันให้ผิดยังทำได้ — ป้องกันด้วย code review และกฎ "ห้ามแก้ expected ให้ตรง implementation โดยไม่มีหลักฐาน" |
| Status | **CLOSED** — Codex APPROVE (INDEPENDENT_REVIEW_RESULT_PATCH_02.md) |

## 2. M02-FINAL-m02 — Explicit Demo Project Identity
| หัวข้อ | รายละเอียด |
|---|---|
| Finding ID / Severity | M02-FINAL-m02 · MINOR — CONFIRMED BY REPRODUCTION |
| Affected Files | `web/src/core/model/disclaimer.ts` · `web/src/core/demo/demoModel.ts` · `web/src/store/store.ts` · `web/src/io/fileio.ts` · `web/src/App.tsx` · `web/src/ui/actions.ts` · `web/src/ui/Chrome.tsx` · `web/src/regression/projectNotices.test.ts` · `web/e2e/disclaimer.spec.ts` · `docs/ARCHITECTURE.md` (ADR-036) · `docs/handoff/FOUNDER_DECISIONS_MASTER_02.md` (D-20 note, D-26) · `docs/handoff/MODEL_READINESS_LEVELS.md` |
| Reproduction Before Fix | `logs/m02_before_fix.log`: โครงการผู้ใช้ที่ description มี `DEMO_NOTICE` → `demo: true` ทั้งตอนสร้างและหลัง save → reopen · แก้ description ของโครงการผู้ใช้เป็น `DEMO_NOTICE` → `demo: true` (2 failed) |
| Root Cause | `isDemoProject()` ใช้ข้อความ description ที่ผู้ใช้แก้ได้เป็นหลักฐานตัวตน · schema v8 ไม่มี field สำหรับตัวตน/ที่มาของโครงการ |
| Engineering Impact | ป้าย DEMONSTRATION MODEL ผิดบนงานจริง (ผู้ใช้อาจคิดว่าเป็นเพียงตัวอย่าง) · **ไม่กระทบ** NOT FOR CONSTRUCTION · NOT STRUCTURALLY VERIFIED ซึ่งแสดงทุกโครงการอยู่แล้ว |
| Implementation (v8, ไม่แก้ schema) | store `origin: 'builtin-demo' \| 'new' \| 'opened' \| 'imported'` = session state ตั้งโดยเส้นทางที่โหลดโครงการ: เริ่มโปรแกรม / Open Demonstration Model → builtin-demo · New Project → new · Open / autosave ของไฟล์ → opened · Import → imported · `load()` ไม่ระบุ origin → **opened** (ไม่มีทางกลายเป็น demo โดยไม่ตั้งใจ) · `projectNotices(origin)` · ลบ `isDemoProject()` · `DEMO_NOTICE` เหลือเป็นข้อความอ่านใน description · autosave เก็บ origin (localStorage ไม่ใช่ไฟล์ project); ค่าไม่มี/ไม่รู้จัก → opened · ไม่เดาจากชื่อโครงการ ชื่อไฟล์ หรือข้อความใด |
| Regression Test | `projectNotices.test.ts` 3 → 13: ทุก origin มี status ครบ · demo ตอนเริ่ม/คำสั่ง · ผู้ใช้ + DEMO_NOTICE (repro ของ Codex) · แก้ description · เปลี่ยนชื่อโครงการ/ชื่อไฟล์/ลบ description · Save/Save As · save → reopen · เปิด `demo-project.cvp.json` และ legacy v1 (มีข้อความ demo แต่ไม่ใช่หลักฐาน) · Import · autosave · load ไม่ระบุ origin · ไฟล์ไม่มี field ใหม่ · e2e ใหม่ "a user project whose description contains the demo text shows no demo flag" |
| Mutation Test | MUT-09: คืนการระบุ demo จาก description (title bar + การเปิดไฟล์) → Vitest 4 failed + e2e 1 failed (relevant) · `logs/m02_mutation.log`: load default = builtin-demo → 1 failed (เดิมรอด → เพิ่มเทสต์ default) · demo ทุก origin ยกเว้น new → 5 failed · autosave ไม่มี origin = demo → 1 failed |
| Result After Fix | ป้าย demo ไม่ขึ้นกับข้อความใด ๆ · status 2 ข้อแสดงทุกโครงการ (ทดสอบทุก origin + การเปลี่ยนชื่อ/description) |
| Remaining Risk / ข้อจำกัด v8 | **ไฟล์ที่บันทึกจาก demo แล้วเปิดใหม่ = opened → ไม่มีป้าย DEMONSTRATION MODEL** (status 2 ข้อยังอยู่ และ description ของ demo ยังมีข้อความเตือน) · ไม่มีคำสั่ง Copy Project แยก (Save As / Import = การคัดลอกตามความสามารถปัจจุบัน) · Legacy 3D Frame import = imported |
| Status | **FIXED IN v8 (no text-based identity)** · **Persisted identity across Save → Open: DEFERRED PENDING FOUNDER APPROVAL (D-26, PATCH_02_FOUNDER_DECISION_REQUIRED.md)** · **CLOSED สำหรับ v8** — Codex APPROVE (INDEPENDENT_REVIEW_RESULT_PATCH_02.md) |

## 3. PATCH02-OBS-01 — พบเองระหว่างถ่าย screenshot (ไม่ใช่ finding ของ Codex · แก้เพราะมีหลักฐาน)
| หัวข้อ | รายละเอียด |
|---|---|
| Severity (ประเมินโดย Claude Code) | MINOR · D-20 บนมือถือจริง |
| Affected Files | `web/src/styles.css` (`#root`) · `web/e2e/disclaimer.spec.ts` |
| Reproduction Before Fix | production build เปิด **ตั้งแต่แรก** ที่ 375 px (Playwright `newPage({ viewport: 375 })`): ป้าย status และ demo เริ่มที่ x = −83 · `#root.scrollLeft = 95` (scrollWidth 605) · e2e เดิมไม่จับเพราะโหลดที่ขนาดปกติแล้วค่อย `setViewportSize` · e2e ใหม่ก่อนแก้: `status left` Received −83 (`logs/d20-load-375-before-fix.log`) |
| Root Cause | `#root { overflow: hidden }` ยังเลื่อนด้วยโปรแกรมได้ · พื้นที่ทำงาน 3 คอลัมน์กว้าง ~605 px > 375 px ถูกเลื่อนไปทางขวา ทำให้ทั้งหน้ารวม title bar เลื่อนออกนอกจอ |
| Implementation | `#root { overflow: clip; }` (clip ไม่อนุญาตให้เลื่อนเลย) · ไม่แตะ CSS ที่ Codex ตรวจแล้ว (`.app` minmax, `.status-flag` wrap) |
| Regression Test | e2e "opened directly on a 375px window": name/status/demo อยู่ในจอ และไม่มี container หลักถูกเลื่อนแนวนอน · หลังแก้ 7/7 (`logs/d20-load-375-after-fix.log`) |
| Mutation Test | MUT-10: คืน `overflow: hidden` ให้ `#root` → e2e ใหม่ fail |
| Remaining Risk | พื้นที่ทำงานส่วนอื่น (Project Explorer, Properties) ยังกว้างกว่าจอ 375 px — layout ทั้งแอปยังออกแบบสำหรับ desktop (ข้อจำกัดเดิม) |
| Status | **CLOSED** — Codex APPROVE (INDEPENDENT_REVIEW_RESULT_PATCH_02.md) |

## 4. Regression protection (Part 5)
ไม่แก้: timestamp contract (`timestamp.ts`/`.py`), spec วิศวกรรม, register กฎหมาย, CSS ของ D-20, ค่ามาตรฐานใด ๆ · ไฟล์ที่แก้อยู่ในขอบเขต 2 findings + PATCH02-OBS-01 (มีหลักฐาน) + เอกสาร · MUT-01..07 ยังถูกตรวจพบ · ไม่มีเทสต์ถูกลบ/skip/ลด timeout

## 5. ข้อผิดพลาดของ Claude Code ระหว่างทำ (เปิดเผย)
- รอบแรกรัน 7 mutation เดิมใน working tree ด้วย Python runner: e2e (MUT-06/07) fail เพราะ **เปิด browser ไม่ได้** (path ภาษาไทยหายเมื่อสั่ง Playwright ผ่าน Python) ไม่ใช่เพราะเทสต์จับได้ · log นั้นไม่ถูกนับและไม่อยู่ใน bundle · รันใหม่ใน worktree แยกจาก Git Bash → DETECTED ด้วย assertion ที่เกี่ยวข้อง (ดู NOTE ใน MUT-06/07/09.log)
- clean checkout รอบแรก (`c61361f`) รันพร้อมงาน build/e2e อื่น: เทสต์ประสิทธิภาพ R17 (`package01_1.test.ts`, เกณฑ์ < 300 ms) วัดได้ 305 ms → fail จากเครื่องทำงานหนัก ไม่เกี่ยวกับการแก้ · **ไม่ลดเกณฑ์** · รัน clean checkout ของ commit สุดท้ายใหม่โดยไม่มีงานอื่นพร้อมกัน · log รอบแรกเก็บไว้ที่ `logs/clean-checkout-c61361f-under-load/`
