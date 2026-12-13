# TEST_REPORT

## Package 01.10 กริดเฉพาะชั้น + Draw Grid (2026-12-13)
รันจริงบน Windows 11 ใน worktree `CIVILVERSE-PRO-01-10` (branch `feature/package-01-10-story-grids`) · pytest ใช้ `PYTHONPATH=engine` ของ worktree (ยืนยัน `civilverse_engine.__file__` อยู่ใน worktree) · e2e ใช้ `PW_PORT=5199 PW_NO_REUSE=1` (server ใหม่จาก worktree ไม่ใช้ 5173)
| คำสั่ง | ผล | ก่อนงานนี้ (`381754e`) |
|---|---|---|
| `npm test` (vitest) | ✅ **24 files · 376 / 376** | 23 · 362 |
| `npx tsc -b` | ✅ | ✅ |
| `npm run e2e` | ✅ **30 / 30** | 28 |
| `python -m pytest -q` | ✅ **801 passed** · 1 warning Starlette `httpx` | 800 |
| ไฟล์ | เพิ่ม | เหตุ |
|---|---|---|
| regression/package01_10 | +14 | hand check 1–8 ของ spec (ช่วงชั้น, ลบชั้น, generator, validation, ortho/50 mm, offset, migration) |
| e2e/grid-draw.spec | +2 | วาดด้วยเมาส์ 2 คลิก + Esc + undo · offset + เส้นเฉพาะชั้น + คำสั่งถูกปฏิเสธในชั้นอื่น + Properties |
| contract (validation) | +1 กรณี ใน fixture | `grid story ranges` — Python ได้ผลเท่ากับ TS (pytest test_contract) |
- เทสต์เดิมที่แก้: assertion เลข schema 8 → 9 (vitest 4 ไฟล์, pytest 7 ไฟล์) และ fixture ใน `perfModel.ts`/`package01_2.test.ts` เพิ่ม `storyRange: null` · ไม่มีเทสต์ถูกลบหรือ skip
- ระหว่างทาง: รอบแรก vitest ล้ม 1 (`verification-contract.json` ยังเป็น v8) → regenerate ด้วย `UPDATE_SAMPLES=1` (diff = `storyRange: null` และเลข schema เท่านั้น) · e2e รอบแรกล้มเพราะ preview ของ Draw Grid สร้าง geometry ผิดวิธี (canvas crash) → แก้เป็น `useMemo` geometry
- หมายเหตุ: ช่วงก่อนเริ่มงาน vitest รันครั้งแรกล้ม 1/362 แล้วรันซ้ำผ่าน 362/362 (flaky ตอน cold start · ไม่ได้เกิดในรอบนี้)

## Master 02 Final Patch 02 (2026-12-13)
หลักฐานทั้งหมด: `deliverables/CIVILVERSE_PRO_MASTER_02_PATCH_02_REVIEW/` (clean checkout ของ commit ที่ส่ง, mutations MUT-01..09, screenshots, GitHub CI) · จำนวนจริงอยู่ใน `00_START_HERE.md` ของ bundle
| ไฟล์ | `ee4ed73` | Patch 02 | เหตุ |
|---|---|---|---|
| regression/verificationTimestamp | 7 | 8 | + expected ระดับโครงการเขียนมือ (m01) |
| regression/projectNotices | 3 | 13 | origin ทุกแบบ, ข้อความ demo, rename, save/reopen, import, legacy, autosave, default (m02) |
| e2e/disclaimer.spec | 5 | 7 | + description มีข้อความ demo · + เปิดที่ 375 px ตั้งแต่แรก (PATCH02-OBS-01) |
| engine/test_verification_contract | 89 | 90 | + fixture == HAND_PROJECTS |
| **รวม** Vitest / Playwright / pytest | 351 / 26 / 799 | **362 / 28 / 800** | ไม่มีเทสต์ถูกลบหรือ skip |
Repro ก่อนแก้: `m01_before_fix.log` (TS 7 passed + fixture ถูกเขียนผิด · pytest 1 failed) · `m02_before_fix.log` (2 failed) · หมายเหตุ: e2e mutation ที่สั่งผ่าน Python runner เปิด browser ไม่ได้ (path ภาษาไทย) → ไม่นับ · รันใหม่จาก Git Bash

## Master 02 Final Closeout (2026-12-13)

> **CI follow-up:** GitHub CI ของ `953e08b` fail ที่ e2e 375 px บน Linux (ป้าย status 394.3 px > 375.5) แม้ผ่านบน Windows · เพิ่มเทสต์ฟอนต์กว้าง (fail บน Windows ก่อนแก้: 468 px) และแก้ CSS ให้ป้ายขึ้นบรรทัดใหม่ · หลังแก้บนเครื่อง: Vitest 351 · Playwright **26** · tsc/build ผ่าน · ผล CI ของ commit ใหม่ดูใน GitHub Actions · ตารางด้านล่างเป็นผลของ `953e08b`
รันจริง Windows 11 · log: `deliverables/master-02-final/logs/` · `clean-e3475c0/` = `git worktree` ของ `e3475c017c3a83282e4a1b9f290a06a19c70404e` (commit โค้ดสุดท้าย · หลังจากนั้นแก้เฉพาะ `docs/`) · `clean-final/` = clean checkout ของ commit ที่ส่งจริง (SHA ใน `DELIVERY.txt`) · e2e ใน clean checkout ใช้ `PW_PORT=5199 PW_NO_REUSE=1` (server เริ่มใหม่จาก worktree — มีบรรทัด `[WebServer]` ใน log)

| คำสั่ง | Clean checkout `e3475c0` | Baseline `e08b21d` |
|---|---|---|
| `npm ci` | ✅ | ✅ |
| `npm test` | ✅ **23 files · 351 / 351** | 21 · 337 |
| `npx tsc -b` | ✅ | ✅ |
| `npm run build` | ✅ | ✅ |
| `npm run e2e` | ✅ **25 / 25** · console.error 0 · console.warn = `THREE.Clock deprecated` (ไลบรารี) | 21 |
| `python -m pytest -q` | ✅ **799 passed** (import จาก worktree ยืนยันใน `06_import_path.txt`) · 1 warning Starlette `httpx` | 710 |
| รวม | **1,175** | 1,068 |
| Production smoke (`vite preview` + built-in browser) | ✅ demo: DEMONSTRATION MODEL + NOT FOR CONSTRUCTION · NOT STRUCTURALLY VERIFIED · 375 px: ป้ายและชื่ออยู่ในจอ (หลังแก้) · console error 0 | — |

Working tree (`local/`): ผลเท่ากัน (351 / 799 / 25) — รันก่อน commit `e3475c0` สำหรับ e2e; การแก้ CSS ของ `e3475c0` ถูกทดสอบใน clean checkout ข้างบนและใน `D20_small_screen_after_fix.log`

**จำนวนต่อไฟล์ (Vitest):**
| ไฟล์ | `e08b21d` | รอบนี้ | เหตุ |
|---|---|---|---|
| 19 ไฟล์เดิมที่ไม่เปลี่ยน | 327 | 327 | |
| regression/resultValidity | 6 | 7 | + assignment support/release ที่อ้าง id จริง (obs 8.1) |
| regression/storyLevelLabel | 4 | 7 | + ปัดครึ่ง, ทุกค่า mm −100…+100 ม., ค่าที่เก็บไม่เปลี่ยน (obs 8.2) · assertion เดิมที่ยอม 2 ค่าถูกแทนด้วยค่าเดียว |
| regression/verificationTimestamp | — | 7 | ใหม่ (M02-C01) |
| regression/projectNotices | — | 3 | ใหม่ (D-20) |
| **รวม** | **337** (327 + 6 + 4) | **351** (327 + 7 + 7 + 7 + 3) | ไม่มีเทสต์ถูกลบ/skip |
e2e: `disclaimer.spec.ts` ใหม่ 4 · `modeling.spec.ts` ตรวจป้ายใน title bar เพิ่ม (จำนวนเท่าเดิม) · pytest: `test_verification_contract.py` ใหม่ 89

**Repro → fix → mutation (logs):** C01 (`C01_before_fix_ts.log` 4 fail / 17 กรณีผิด · `C01_before_fix_python.log` 7 รูปแบบผิด · `C01_mutation.log` 4 mutation ถูกจับ) · obs 8.1 (`O81_mutation.log`) · obs 8.2 (`O82_rounding_before_fix.log` 2 fail → `O82_rounding_after_fix.log` 50 pass) · D-20 จอเล็ก (`D20_small_screen_before_fix.log` → `D20_small_screen_after_fix.log`) · fixture ใหม่สร้างโดยตั้งใจ (`C01_fixture_generate.log`)

## Master Prompt 02 — แก้ตาม Independent Review (2026-12-13)
รันจริงบน Windows 11 · log: `deliverables/foundation-audit-02/logs/` (`local/` = working tree, `clean-658cbcf/` = `git worktree` ของ commit `658cbcf91e33662d5d13f8af7b8af22abeed826e` ซึ่งเป็น commit โค้ดสุดท้าย · commit หลังจากนั้นแก้เฉพาะ `docs/` · clean checkout ของ commit ที่ส่งจริงอยู่ใน `clean-final/`)

| คำสั่ง | Working tree | Clean checkout `658cbcf` |
|---|---|---|
| `cd web; npm ci` | — | ✅ exit 0 |
| `cd web; npm test` | ✅ 21 files · 337 / 337 | ✅ 21 files · 337 / 337 |
| `cd web; npx tsc -b` | ✅ exit 0 | ✅ exit 0 |
| `cd web; npm run build` | ✅ | ✅ |
| `cd web; npm run e2e` | ✅ 21 / 21 | ✅ 21 / 21 · console.error 0 · console.warn 22 = `THREE.Clock deprecated` (ไลบรารี) |
| `cd engine; python -m pytest -q` | ✅ 710 passed | ✅ 710 passed (import จาก worktree ยืนยันด้วย `civilverse_engine.__file__`) · 1 warning Starlette `httpx` (ไลบรารี) |
| Production smoke (`vite preview` + built-in browser) | ✅ ป้าย "Roof +9.00 m / Floor 3 +6.00 m / Floor 2 +3.00 m / Base ±0.00 m" · แถบ "DEMONSTRATION MODEL — NOT FOR CONSTRUCTION · NOT STRUCTURALLY VERIFIED" · console error 0 | — |

**F2-O01 — สาเหตุจำนวนไม่ตรง:** รอบ `5bca91a` รายงาน 21 files / 327 แต่ GitHub (clean) ได้ 19 / 325 เพราะ `web/src/regression/_repro/m01.test.ts`, `m06.test.ts` (1 เทสต์ต่อไฟล์) ถูก exclude จาก git แต่ Vitest รัน · ย้ายออกแล้ว · 21 files รอบนี้ = 19 เดิม + `resultValidity` + `storyLevelLabel` (ตรวจด้วย `find web/src -name "*.test.ts*"` ใน clean checkout = 21)

**จำนวนต่อไฟล์ (Vitest):**
| ไฟล์ | `5bca91a` (clean) | รอบนี้ | หมายเหตุ |
|---|---|---|---|
| core/coords/transform | 7 | 7 | |
| core/demo/sample | 1 | 1 | |
| core/model/model | 25 | 25 | |
| core/units/units | 13 | 13 | |
| regression/contract | 2 | 2 | |
| regression/package01_1 … 01_9c (12 ไฟล์) | 270 | 270 | 41+31+6+12+43+30+23+25+13+15+22+9 |
| regression/unitContract | 3 | 5 | เพิ่ม hand values, physics, normal round trip (O03/O04) |
| regression/resultValidity | — | 6 | ใหม่ (M03) |
| regression/storyLevelLabel | — | 4 | ใหม่ (D-14) |
| store/store | 4 | 4 | |
| **รวม** | **325** | **337** | ไม่มีเทสต์ถูกลบ/skip · ไม่มี assertion ลดลง |

e2e: 20 → 21 (`foundation-audit.spec.ts` 1 → 2) · `modeling.spec.ts` ข้อความ demo ที่ตรวจยาวขึ้น (เข้มขึ้น) · pytest 661 → 710 (`test_unit_contract.py` เพิ่ม hand / normal / physics / sign)

**Repro → fix → mutation:** O02 (`O02_before_fix.log` fail `t.closest is not a function` → `O02_mutation_guard_removed.log` fail เมื่อลบ guard → `O02_after_fix.log` 2 passed) · O03 (`O03_python_before_fix.log` -9.81 / -2.3544e-05 / 0.0 → error) · O04 (`O03_O04_before_fix.log`, `O04_fixture_integrity.log` 5 สถานการณ์, `O04_fixture_git_diff.txt` +246 / 0 เปลี่ยน) · M03 (`M03_mutation.log` 2 mutation ถูกจับ)

## Engineering Foundation Audit (2026-12-13)
Windows 11 รันจริงบน branch `feature/engineering-foundation-audit` (ฐาน `de789f9`) · log: `deliverables/foundation-audit/logs/`

| คำสั่ง | ผล |
|---|---|
| `cd web; npm ci` | ✅ exit 0 |
| `cd web; npm test` | ✅ 21 files · 327 / 327 (รวม unit contract 3 เทสต์ใหม่) |
| `cd web; npx tsc -b` | ✅ exit 0 |
| `cd web; npm run build` | ✅ |
| `cd web; npm run e2e` | ✅ 20 / 20 (รวม `foundation-audit.spec.ts` ใหม่) · console.error 0 · console.warn 22 = `THREE.Clock deprecated` (ไลบรารี three) |
| `cd engine; .\.venv\Scripts\python -m pytest -q` | ✅ 661 passed (รวม `test_unit_contract.py` 428) · 1 warning: Starlette `httpx` deprecation (ไลบรารี) |
| Production smoke (`vite preview`, built-in browser) | ✅ โหลดได้ · F-01 ในตัว build จริง: เปิด dialog กด Delete/Ctrl+Z/F → 87 → 87, ปิดแล้ว Delete → 86, undo → 87 |

- F-01 reproduction: ก่อนแก้ e2e fail `Expected: 87, Received: 86` · หลังแก้ผ่าน
- F-02: เทสต์เดิม `package01_5.test.ts:245` (ป้าย "Floor 2 +3.00") ผ่านทั้งก่อนและหลัง = การแสดงผลไม่เปลี่ยน
- Observation O-01: handler keydown เรียก `e.target.closest` จะ throw ถ้ามี event ถูก dispatch บน `window` โดยตรง (พบจากสคริปต์ทดสอบของผู้ตรวจเท่านั้น ผู้ใช้กดคีย์จริงไม่เกิด) · ไม่แก้รอบนี้


## Package 01.9 — แก้ตาม Codex review ของ PR #12 (2026-12-11)
| ข้อ | การแก้ |
|---|---|
| P2 แบ่งคานเดิมในช่วง end offset | `splitBeamsAt()` ปฏิเสธทั้งคำสั่ง (all or nothing) เมื่อท่อนใดเหลือ clear length ≤ 0 · offset ที่สั้นกว่าจุดแบ่งยังคงอยู่บนท่อนนอก |
| P2 แปลน Roof ไม่แสดงจันทัน/อกไก่/แป | ชิ้นส่วนที่ไม่มี `storyId` ใช้ `ownerStory()` (ชั้นที่สูงสุดที่อยู่ไม่สูงกว่าปลายล่าง) เหมือนตัวกรอง Active Story ของภาพ 3D |
| P2 บังคับหน้าตัดตะเฆ่/ดั้งที่ไม่ได้ใช้ | `generateRafterRoof()` ตรวจหน้าตัดเฉพาะบทบาทที่มีอยู่ในหลังคาที่จะสร้าง |

- เพิ่มเทสต์ 3 ข้อใน `package01_9b.test.ts` (ตรวจแล้วว่าทั้ง 3 ข้อ fail เมื่อถอดการแก้ออก)
- Windows 11 รันจริง: tsc ✅ · vitest 297/297 (รอบแรกเทสต์จับเวลา `package01_2` id generation ช้ากว่าเกณฑ์ 1 ครั้ง รันซ้ำผ่าน) · build ✅ · Playwright 19/19 · pytest 204/204

## Package 01.9 — โครงหลังคาเหล็ก และมุมมอง 2D (2026-12-11)
Windows 11, Node (local), Python venv · รันจริงบน branch `feature/package-01-9-roofs-views`
## Package 01.9 — แก้ตาม Independent Review (GPT) ของ PR #12 (2026-12-13)
Windows 11 รันจริงบน branch `feature/package-01-9-roofs-views` (รวม PR #11 ถึง `7ee79bb`) · log: `deliverables/pr11-12-closeout/logs/PR12_*.log`

| คำสั่ง | ผล |
|---|---|
| `cd web; npm ci` | ✅ found 0 vulnerabilities |
| `cd web; npm test` | ✅ exit 0 · 326 / 326 ในเครื่อง = 322 เทสต์ที่ commit + 4 เทสต์ reproduction/investigation ใน `_repro/` (ไม่ได้ commit) |
| `cd web; npx tsc -b` | ✅ exit 0 |
| `cd web; npm run build` | ✅ |
| `cd web; npm run e2e` | ✅ 19 / 19 |
| `cd engine; .\.venv\Scripts\python -m pytest -q` | ✅ 233 / 233 |
| Browser console (dev server, built-in browser) | ✅ ไม่มี error / warning · Section Library มี Provenance · สร้างหลังคาได้ · หลังคาถูกปฏิเสธเมื่อมี member load |

- `package01_9_review.test.ts` 13 tests: ก่อนแก้ fail 11 (M-02 ×3, M-04 ×1, M-05/M-06 ×6, M-03 30,000 ชิ้น `RangeError`) · หลังแก้ผ่าน 13
- benchmark 4,080 ชิ้น fail 1 ครั้งระหว่างรันเต็มชุด → เปลี่ยนเป็น median 3 รอบ (`7ee79bb` บน PR #11) แล้วรันเต็มชุดผ่าน 2 ครั้งติดกัน

## Package 01.8a — แก้ตาม Independent Review (GPT) ของ PR #11 · schema v8 (2026-12-12)
Windows 11 รันจริงบน branch `feature/package-01-8a-steel-sections` · รายละเอียดแต่ละข้อ: [FIX_RESPONSE_PR_11_12.md](handoff/FIX_RESPONSE_PR_11_12.md)

| คำสั่ง | ผล |
|---|---|
| `cd web; npx tsc -b` | ✅ exit 0 |
| `cd web; npx vitest run` | ✅ 292 / 292 (เพิ่ม `package01_9a` 15, `package01_9b` 19, `package01_9c` 9 ข้อ + contract 3 เคส) |
| `cd web; npm run build` | ✅ |
| `cd web; npm run e2e` | ✅ 19 / 19 (เพิ่ม 4: มุมมอง 2D, โครงถัก, หลังคาจั่วเหล็กกล่อง, ปั้นหยารูปตัว L) |
| `cd engine; .\.venv\Scripts\python -m pytest -q` | ✅ 204 / 204 (contract TS↔Python รวมเคสโครงหลังคา และ release) |

**ตัวอย่างตรวจมือ**
- โครงถักทุกชนิด (ไม่มี heel/ชายคา) m = 2j − 3 · Pratt 8 ม. 30° 4 ช่อง: 13 ชิ้น 8 จุดต่อ สูง 4000·tan30° = 2309.4 มม.
- จำนวนช่องอัตโนมัติ: 8000/(1200·cos30°) = 7.70 → 8 (Warren 16) · โมเดลตัวอย่าง 5 ชุด @ 3.000 ม. 10 ช่อง คานแนว x = 0 แบ่งเป็น 10 ท่อนยาวรวม 10 ม.
- หลังคาจั่ว 12 × 10 ม. 30°: สูง 2886.75 มม. · จันทัน 11 ตำแหน่ง @ 1.2 ม. = 110 ท่อน · แป: ระยะสูงสุดที่ยอมให้ 1,200 มม. ตามแนวลาด = 1,200·cos30° = 1,039.23 มม. แนวราบ · ระยะที่ใช้จริง 5,000/5 = 1,000 มม. แนวราบ = 1,000/cos30° = 1,154.70 มม. ตามแนวลาด (≤ 1,200) 80 ท่อน (แก้ถ้อยคำตาม review m-03) · คานชายคาเดิม 24 ท่อน · ดั้ง 4
- ปั้นหยา 30°: อกไก่ 2000 มม. · ตะเฆ่ 45° ในผัง ชัน atan(tan30°/√2) = 22.21° · ปลายแปทุกเส้นบนตะเฆ่
- ตัว L: ตะเฆ่รางผ่านมุมใน (4000, 5000) ที่ระดับชายคา ชันเท่าตะเฆ่สัน
- แกน local z ของแปตั้งฉากกับผืนหลังคา (dot = 1)
- แปลน 2D: เสา 400 × 400 = 160,000 มม² · คาน A1–B1 4000 × 250 · พื้น 4 × 5 ม. ช่องเปิด 1 × 2 ม. · ฐานราก 1.5 × 1.8 ม. 12 ฐานเฉพาะชั้นล่างสุด
- ทุกกรณี: ไม่มี error, ไม่มี DISCONNECTED_GROUPS, ไม่มี SECTION_PROPS_PENDING
| `cd web; npx vitest run` | ✅ 265 / 265 (รวมเทสต์ reproduction 2 ไฟล์ใน `_repro/` ที่ไม่ได้ commit) |
| `cd web; npm run build` | ✅ |
| `cd web; npm run e2e` | ✅ 15 / 15 |
| `cd engine; .\.venv\Scripts\python -m pytest -q` | ✅ 230 / 230 |

- M-01 ก่อนแก้ (density 5e-324): `{"status":"provisional","steelWeight":0,"errorCount":0}` · หลังแก้: `{"status":"blocked","steelWeight":null,"errorCount":1}`
- M-06 ก่อนแก้: section หลัง Save/Reopen มีเพียง `id, name, shape, dims, materialId` · หลังแก้: v8 มี `source, sample, verification`
- m-02: เทสต์ complexity ใหม่ fail เมื่อจำลอง nextIds แบบ O(n²) (mutation check)
- contract TS↔Python: ไฟล์ v1–v7 ทุกรุ่น migrate เป็น v8 ได้ผลเหมือนกัน + เคสมวลเหล็ก 3 เคส + เคสการตรวจสอบหน้าตัด 5 เคส

## Package 01.8a — แก้ตาม Codex review ของ PR #11 (2026-12-11)
- ข้อ P2: Merge Duplicate Nodes ไม่เห็นความขัดแย้งของคานตัวซี (`lippedChannel`) ที่หันคนละด้าน → `nodes.ts` ใช้ชุดรูปหน้าตัดไม่สมมาตรชุดเดียวกับ `physical.ts` (`ASYMMETRIC_SHAPES`)
- เพิ่มเทสต์ 2 ข้อใน `package01_8a.test.ts` (ตรวจแล้วว่าเทสต์ fail เมื่อถอดการแก้ออก)
- Windows 11 รันจริง: tsc ✅ · vitest 251/251 · build ✅ · Playwright 15/15 · pytest 201/201

## Package 01.8a — หน้าตัดเหล็ก (2026-12-11)
Linux container, Node 22, Python 3.13

| คำสั่ง | ผล |
|---|---|
| `cd web; npx tsc -b` | ✅ exit 0 |
| `cd web; npx vitest run` | ✅ 249 / 249 (เพิ่ม `package01_8a.test.ts` 13 ข้อ + contract 4 เคสเหล็ก) |
| `cd web; npm run build` | ✅ ไม่มีคำเตือน |
| `cd web; npx playwright test` | ✅ 15 / 15 สองรอบติดกัน (เพิ่ม e2e เลือกหน้าตัดจากตาราง + น้ำหนักคาน) |
| `cd engine; python -m pytest -q` | ✅ 201 / 201 (เพิ่ม `test_regression_018a.py` 2 ข้อ; contract รวมน้ำหนักเหล็ก) |

ค่าตรวจมือ: H-200×100×5.5×8 A = 2,612 มม², Iy = 17,609,322.7 มม⁴, Iz = 1,335,884.4 มม⁴, J = 44,337.7 มม⁴ · RHS-100×50×3.2 A = 919.04 มม² · CHS-Ø89.1×3.2 A = 863.56 มม² · L-75×75×6 A = 864 มม², cy = 20.969 มม. · C-100×50×20×3.2 A = 727.04 มม² · คาน H ยาว 6 ม. = 123.03 กก. — เทียบตารางผู้ผลิต (มี fillet) ต่างไม่เกิน ~5 % ยกเว้น Iz ของรางน้ำรีดร้อน (ปีกเรียว ไม่ได้รวม)

## Package 01.7 — แก้ตาม Codex review ของ PR #10 (2026-12-11)
ดู [FIX_RESPONSE_PACKAGE_01_7.md](handoff/FIX_RESPONSE_PACKAGE_01_7.md) · tsc ✅ · vitest 236/236 · build ✅ · Playwright 14/14 (สองรอบ) · pytest 195/195

## Package 01.7 — พื้นและช่องเปิด (2026-12-11)
Linux container, Node 22, Python 3.13 · ผล CI ดูที่ PR ของ Package 01.7

| คำสั่ง | ผล |
|---|---|
| `cd web; npx tsc -b` | ✅ exit 0 |
| `cd web; npx vitest run` | ✅ 231 / 231 (เพิ่ม `package01_7.test.ts` 18 ข้อ + contract 15 เคสพื้น) |
| `cd web; npm run build` | ✅ ไม่มีคำเตือน |
| `cd web; npx playwright test` | ✅ 14 / 14 สองรอบติดกัน (เพิ่ม e2e พื้น: คลิกช่องกริด, วางรูปตัว L, ช่องบันได, คลิกพื้นในภาพ 3D) |
| `cd engine; python -m pytest -q` | ✅ 193 / 193 (เพิ่ม `test_regression_017.py` 4 ข้อ; contract TS↔Python รวมเคสพื้นและปริมาณพื้น) |

ค่าตรวจมือ (โมเดลตัวอย่าง 12 × 10 ม.): พื้นบนดิน 120 × 0.10 = 12.0 ม³ · ชั้น 2 (120 − 1.2 × 2.4) × 0.12 = 14.0544 ม³ · ชั้น 3 120 × 0.12 = 14.4 ม³ · หลังคาแผ่นพื้น 120 ม², topping 120 × 0.05 = 6.0 ม³ · รวมคอนกรีตหล่อในที่ 46.4544 ม³ — โปรแกรมได้ 46.4544 ม³ และ 120 ม² ทั้ง TS และ Python

## Package 01.6 — แก้รอบ 2 ตามรายงานตรวจซ้ำ PR #9 (2026-12-11)
N01, N02 + P2 หมายเหตุมีตัวเลข · tsc ✅ · vitest 213/213 · build ✅ · Playwright 13/13 (สองรอบ) · pytest 175/175 · ดู FIX_RESPONSE_PACKAGE_01_6.md

## Package 01.6 — แก้ตาม Codex review ของ PR #7 (2026-12-11)
ดู [FIX_RESPONSE_PACKAGE_01_6.md](handoff/FIX_RESPONSE_PACKAGE_01_6.md) · tsc ✅ · vitest 203/203 · build ✅ · Playwright 13/13 (สองรอบ) · pytest 170/170

## Package 01.6 — ฐานรากและเสาเข็ม (2026-12-11)
Linux container, Node 22, Python 3.13 · ผล CI ดูที่ PR ของ Package 01.6

| คำสั่ง | ผล |
|---|---|
| `cd web; npx tsc -b` | ✅ exit 0 |
| `cd web; npx vitest run` | ✅ 195 / 195 (เพิ่ม `package01_6.test.ts` 12 ข้อ) |
| `cd web; npm run build` | ✅ ไม่มีคำเตือน |
| `cd web; npx playwright test` | ✅ 13 / 13 สองรอบติดกัน (เพิ่มเทสต์สร้างฐานรากและวางผลสำรวจเข็ม) |
| `cd engine; python -m pytest -q` | ✅ 163 / 163 (เพิ่ม `test_regression_016.py` 5 ข้อ และ contract case ฐานราก 16 + schema 6) |

**ค่าตรวจมือที่เป็นเทสต์:**
- ฐานรากเข็ม 4 ต้น เข็มตอก 220 มม. ระยะห่าง 660 ระยะขอบ 220 → 1,100 × 1,100 × 600 = 0.726 m³ · เข็ม 0.22² × 12 = 0.5808 m³ · หัวเข็ม 0 − 600 + 75 = −525 มม.
- โมเดลตัวอย่าง: ฐานราก 12 × 0.726 = 8.712 m³, เข็ม 48 × 0.5808 = 27.8784 m³ (TS และ Python)
- ผลสำรวจ (+60, −40) และ (+120, 0) ใน 2 จาก 4 ต้น → ex 45, ey −10, e = √(45² + 10²) = 46.10 มม.
- เข็มเจาะ Ø600 × 20 ม. → π × 0.3² × 20 = 5.655 m³

## Package 01.5 — แก้ตาม Re-review (2026-12-11)

ตอบ PR #5 ดู [FIX_RESPONSE_RE_REVIEW_01_TO_01_5.md](handoff/FIX_RESPONSE_RE_REVIEW_01_TO_01_5.md) · Linux container, Node 22, Python 3.13

| คำสั่ง | ผล |
|---|---|
| `cd web; npx tsc -b` | ✅ exit 0 |
| `cd web; npx vitest run` | ✅ 182 / 182 (เพิ่ม 8: C01 พิกัดล้น, C02 rotation 0/π และคู่ที่วางเท่ากัน, M03, M04, m02) |
| `cd web; npm run build` | ✅ ไม่มีคำเตือน |
| `cd web; npx playwright test` | ✅ 12 / 12 สองรอบติดกัน |
| `cd engine; python -m pytest -q` | ✅ 136 / 136 (เพิ่ม 1 + contract case ใหม่) |

## Package 01.5 — แก้ตาม Independent Review (2026-12-11)

ตอบรายงาน Codex (2 Critical, 6 Major, 6 Minor) ดู [FIX_RESPONSE_INDEPENDENT_REVIEW_01_TO_01_5.md](handoff/FIX_RESPONSE_INDEPENDENT_REVIEW_01_TO_01_5.md)
เครื่อง: Linux container, Node 22, Python 3.13 · ผล CI บน GitHub Actions ดูที่ PR #3

| คำสั่ง | ผล |
|---|---|
| `cd web; npx tsc -b` | ✅ exit 0 |
| `cd web; npx vitest run` | ✅ 174 / 174 (เดิม 157 · เพิ่มเทสต์ C01, C02, M01–M06, m01, m03 และ contract 6 เคส) |
| `cd web; npm run build` | ✅ ไม่มีคำเตือน |
| `cd engine; python -m pytest -q` | ✅ 134 / 134 (เดิม 122 · เพิ่ม 6 ฟังก์ชันใน `test_regression_015.py` และ contract case ที่สร้างจาก TS) |
| `cd web; npx playwright test` | ✅ 11 / 11 สองรอบติดกัน (หลังแก้ m04 ให้รอ scene และคลิกจากตำแหน่งจริง) |

**ค่าตรวจมือที่เป็นเทสต์:** คาน 250 × 500 ช่วง 4,000 ยกปลาย 3,000 → physical 5,000 · end offset 4,500 → เหลือ 500 → 0.0625 m³ (TS และ Python) · ลดปลาย 2,500 จากแนวดิ่ง 3,000 → physical 500 < offset 1,000 → `INVALID_OFFSET` และยอดรวม blocked

## Package 01.5 — ผลรันจริงในเครื่อง (2026-12-11)

เครื่อง: Linux (cloud container), Node 22.23.5, Python 3.13.18, Chromium 1243 (Playwright ที่ติดตั้งไว้ในเครื่อง)
⚠ CI ใช้ Node 26 และ Python 3.15 ผลบน GitHub Actions ต้องรอ run ของ branch นี้

| คำสั่ง | ผล |
|---|---|
| `cd web; npx tsc -b` | ✅ exit 0 |
| `cd web; npx vitest run` | ✅ 157 / 157 (11 ไฟล์) เดิม 138 · เพิ่ม `package01_5.test.ts` 18 ข้อ และเทสต์ copy-to-stories ใหม่ 1 ข้อ |
| `cd web; npm run build` | ✅ ไม่มีคำเตือน · three 742.5 kB, r3f 187.3 kB, Viewport 28.6 kB, index 487.9 kB |
| `cd engine; python -m pytest -q` | ✅ 122 / 122 · เดิม 113 · เพิ่ม `test_regression_015.py` 9 ข้อ |
| `cd web; npx playwright test` | ⚠ 10 / 11 |

**GitHub Actions (PR #3, 2026-12-11):** commit `2befd6f` e2e ไม่ผ่าน 1 ข้อ (`select a member…` หมดเวลา) สาเหตุคือแถว Structural Usage ใหม่อยู่เหนือ Section ใน Properties ทำให้ `.properties select` ตัวแรกไม่ใช่ Section จึงเป็น regression ของ 01.5 จริง แก้ใน `e45daa7` (ย้ายแถวคานไว้ใต้ Offset) แล้ว CI ผ่านทั้ง `web` (tsc · vitest · build · e2e 11/11) และ `engine`

**Playwright ในเครื่อง (ก่อนแก้):** ข้อที่ไม่ผ่านคือ `select a member in the 3D viewport and edit its section` คลิกกลางภาพแล้วไม่โดนชิ้นส่วน
- รันเทสต์เดียวกันบน `main` (`834cdec`) ที่ยังไม่แก้ ในเครื่องเดียวกัน ก็ไม่ผ่านเหมือนกัน (ลองทั้ง chrome-headless-shell และ Chromium เต็ม + SwiftShader) การคลิกใน container นี้ไม่เสถียร จึงบังผล regression ด้านบนไว้ ใช้ผลจาก GitHub Actions เป็นหลัก
- บน GitHub Actions run 48595636067 ข้อนี้ผ่าน ต้องยืนยันอีกครั้งใน run ของ branch นี้
- ใช้ config ชั่วคราวที่ชี้ไปยัง Chromium ในเครื่อง (ไม่ได้ commit) เพราะ `@playwright/test` ในโปรเจคต้องการ browser รุ่นที่ไม่มีในเครื่อง

**เทสต์ใหม่ที่ตรวจมือได้ (`package01_5.test.ts`, `test_regression_015.py`):**
- คาน 250 × 500 cardinal 8 → centroid ต่ำกว่าเส้นจุดต่อ 250 mm, cardinal 1 → (+125, +250) local y/z
- ปลายคานยก 3000 mm บนช่วง 4000 mm → ยาว 5000 mm ปริมาตร 0.625 m³ (เดิม 0.5) ทั้ง TS และ Python
- migration v3 → v4 คงภาพเดิม (cardinal 10) และคงฟิลด์ที่ schema ไม่รู้จัก, round trip v4 ไม่สูญข้อมูล
- override ของ Structural Usage ชนะค่าที่จำแนกเอง, ล้าง override แล้วกลับเป็นค่าอัตโนมัติ
- คานที่ระดับ +1500 (ไม่อยู่บนชั้น) คัดลอกไป L1 ได้ที่ +4500
- `describeSection` ในหน่วย mm / cm / m, ขนาดวงกลมกริดเล็กกว่าระยะกริดเสมอ, `Viewport.tsx` ไม่มี `<Html>`
- e2e: แก้ Cardinal point และ Structural Usage ผ่าน Properties, undo 3 ขั้น, เปิดป้ายแล้วไม่มี error "synchronously unmount" และไม่มีป้าย DOM

**ปริมาณโมเดลตัวอย่างไม่เปลี่ยน:** เสา 36 ต้น 17.28 m³, คาน 28.5 m³ (cardinal point เลื่อนขนานจึงไม่เปลี่ยนปริมาตร)

## CI — GitHub Actions (Issue #1, branch `feature/ci-github-actions`)

ไฟล์ `.github/workflows/ci.yml` รันทุกครั้งที่ push และเปิด Pull Request หรือสั่งรันเองได้ (workflow_dispatch) แบ่งเป็น 2 job ที่รันคู่กัน:

| Job | สภาพแวดล้อม | ขั้นตอน |
|---|---|---|
| `web` | ubuntu-latest, Node 26 | `npm ci` → `npx tsc -b` → `npx vitest run` → `npx vite build` → `npx playwright install --with-deps chromium` → `npm run e2e` (step `id: e2e`) ถ้าขั้น e2e ล้มเหลวจะแนบ `web/test-results/` เป็น artifact เก็บไว้ 7 วัน |
| `engine` | ubuntu-latest, Python 3.15 | `pip install -e ".[test]"` → `python -m pytest -q` |

### ผลบน GitHub Actions

**Run [48595636067](https://github.com/peeranat527-st-sys/Phiranaut/actions/runs/48595636067)**
- event `push`, commit `f01bc83`
- รันวันที่ 2026-12-10 เวลา 16:40–16:41 UTC
- ผลรวม: ✅ success

| Job / ขั้น | ผลของขั้น (Claude ตรวจผ่าน GitHub API) | ผลในล็อก (Codex ตรวจจาก log) |
|---|---|---|
| web › Install dependencies (`npm ci`) | ✅ success | ผ่าน |
| web › Typecheck (`tsc -b`) | ✅ success | ผ่าน |
| web › Unit + regression tests (`vitest run`) | ✅ success | 138 / 138 |
| web › Production build (`vite build`) | ✅ success | ผ่าน |
| web › Install Playwright browser | ✅ success | — |
| web › End-to-end tests (`npm run e2e`) | ✅ success | 10 / 10 |
| web › Upload Playwright results on failure | ⏭ skipped (เพราะไม่มีขั้นใดล้มเหลว) | — |
| engine › Install engine with test extras | ✅ success | — |
| engine › Tests (`pytest -q`) | ✅ success | 113 / 113 |

- Claude อ่าน log ของ Actions ได้ไม่ครบ เพราะ API คืน 403 เมื่อไม่ได้ล็อกอิน จำนวนเทสต์ในคอลัมน์ขวาจึงมาจากการตรวจ log ของ Codex
- Run นี้ใช้ ci.yml รุ่นแรก การแก้เงื่อนไขอัปโหลด artifact (`id: e2e`) จะถูกตรวจใน run ของ commit ถัดไป

### ผลรันในเครื่อง

**ผลรันในเครื่องบน branch นี้ (commit ฐาน `834cdec`, 2026-12-10)** ใช้คำสั่งเดียวกับ workflow:

| คำสั่ง | ผล |
|---|---|
| `cd web; npx tsc -b` | ✅ exit 0 |
| `cd web; npx vitest run` | ✅ 138 / 138 (10 ไฟล์) |
| `cd web; npx vite build` | ✅ (ยังมีคำเตือน chunk ใหญ่เหมือนเดิม) |
| `cd web; npm run e2e` | ✅ 10 / 10 |
| `cd engine; python -m pytest -q` | ✅ 113 / 113 |

- รัน e2e ในเครื่องที่พอร์ต 5199 เพราะพอร์ต 5173 มี dev server ของงานอื่นเปิดอยู่ บน CI ใช้ `playwright.config.ts` ตามเดิม
- ในเครื่องไม่ได้รัน `npm ci` แต่ใช้ `node_modules` ที่มีอยู่แล้ว ส่วน `npm ci` ผ่านบน GitHub Actions ตามตารางด้านบน
- workflow ไม่ได้แก้ไฟล์ใน `web/src`, `engine/civilverse_engine` หรือ `samples/`

---

## Development Package 01.4 — Revit-style Modeling Workflows (รันจริง 2026-12-10)

| ชุดทดสอบ | คำสั่ง | ผล |
|---|---|---|
| TypeScript typecheck | `cd web; npx tsc -b` | ✅ exit 0 |
| Vitest (ทั้งหมด) | `cd web; npx vitest run` | ✅ 138 / 138 |
| — regression 01.4 | `npx vitest run src/regression/package01_4.test.ts` | ✅ 11 / 11 |
| Playwright e2e | `cd web; npm run e2e` | ✅ 10 / 10 (เพิ่ม 1: Revit-style workflows) |
| Production build | `cd web; npx vite build` | ✅ |
| Pytest (ทั้งหมด) | `cd engine; .\.venv\Scripts\python -m pytest -q` | ✅ 113 / 113 (ไม่มีการเปลี่ยนแปลงฝั่ง engine) |

**ตัวอย่างตรวจมือใน `package01_4.test.ts`** (โมเดลตัวอย่าง: เสา 400×400 สูง 3 m, คาน 250×500, ช่วงคาน 4 m และ 5 m)
- ปริมาตรเสา 0.4 × 0.4 × 3 = 0.48 m³ ต่อต้น รวม 36 ต้น = 17.28 m³ ✅
- ความยาวคานต่อชั้น 9 × 4 + 8 × 5 = 76 m รวม 3 ชั้น = 228 m ✅
- ปริมาตรคาน 0.25 × 0.5 × 228 = 28.5 m³ ✅
- e2e คัดลอกคาน 17 ชิ้นไปทุกชั้น
  - ชั้น Base ได้คานใหม่ 17 ชิ้น ชั้นที่มีคานอยู่แล้วถูกข้าม
  - Schedule แสดงคาน 68 ชิ้น ความยาว 304 m (= 228 + 76) ปริมาตร 38 m³ ✅

**Structural Usage:**
- คานในโมเดลตัวอย่างทั้ง 51 ชิ้นเป็น Girder
- คานหลักที่ถูกแบ่งกลางช่วงยังเป็น Girder ส่วนคานที่มาวางบนคานหลักเป็น Secondary
- ปลายอิสระหนึ่งข้างเป็น Cantilever ไม่มีจุดรองรับเลยเป็น Unsupported
- จุดรองรับ (restraint) นับเป็นจุดรองรับหลัก

**Copy to Stories:**
- ชิ้นส่วนที่มีอยู่แล้วถูกข้ามและรายงาน
- เสาที่จะเกินชั้นบนสุดถูกปฏิเสธ
- ชั้นต้นทางถูกปฏิเสธ
- เลือกชิ้นส่วนที่จุดต่อล่างสุดไม่อยู่บนระดับชั้น จะเกิด error

---

## Development Package 01.3 — Units by Quantity Kind (รันจริง 2026-12-10)

| ชุดทดสอบ | คำสั่ง | ผล |
|---|---|---|
| TypeScript typecheck | `cd web; npx tsc -b` | ✅ exit 0 |
| Vitest (ทั้งหมด) | `cd web; npx vitest run` | ✅ 127 / 127 (9 ไฟล์) |
| — regression 01.3 | `npx vitest run src/regression/package01_3.test.ts` | ✅ 6 / 6 |
| Playwright e2e | `cd web; npm run e2e` | ✅ 9 / 9 (เพิ่ม 1: Units dialog + Section Library) |
| Production build | `cd web; npx vite build` | ✅ (ยังมีคำเตือน chunk ใหญ่เหมือนเดิม) |
| Pytest (ทั้งหมด) | `cd engine; .\.venv\Scripts\python -m pytest -q` | ✅ 113 / 113 |
| — regression 01.3 | `python -m pytest tests/test_regression_013.py` | ✅ 11 / 11 |
| — TS ↔ Python contract | `python -m pytest tests/test_contract.py` | ✅ 64 / 64 (schema 47 กรณี + validation 17 กรณี) |

- **บั๊กที่แก้และมี regression test:** ใน Section Library ขนาดหน้าตัดถูกอ่านด้วยหน่วยความยาวของอาคาร เมื่อใช้ชุดหน่วยเริ่มต้น (m) ค่าเริ่มต้น `300 × 600` จึงกลายเป็น 300 ม. × 600 ม. (`package01_3.test.ts` › BUG และ e2e › units per quantity kind)
- **ป้ายภาพ 3D ทับหน้าต่าง (ปัญหาเดิม แก้แล้ว):**
  - สาเหตุ: drei `<Html>` ตั้ง z-index สูงถึงประมาณ 16.7 ล้าน จึงอยู่เหนือ modal (z 50)
  - แก้: ตั้ง `.viewport { isolation: isolate }` ให้ป้ายอยู่ภายในพื้นที่ภาพ 3D เท่านั้น
  - e2e ตรวจว่าไม่มีป้ายใดอยู่บนสุดขณะเปิดหน้าต่าง: ก่อนแก้ 13 ป้าย ❌ หลังแก้ 0 ✅
- **contract:** ไฟล์ v2 ที่ถูก migrate บันทึกผล `settings.units` ไว้ใน `schema-contract.json` และ Python ต้องได้ผลเหมือนกันทุก key
- **ยังไม่ได้ทดสอบ:**
  - ไม่ได้ทดสอบเปิดไฟล์ v2 ที่ผู้ใช้บันทึกไว้จริงนอกจากไฟล์ใน `samples/`

---

## Development Package 01.2 — Engineering Integrity (รันจริง 2026-12-10)

ทุกบรรทัดในตารางนี้รันจริงบนเครื่องพัฒนา Windows 11 ด้วย Node / Python 3.15 venv และเก็บ log ไว้ใน `review-handoff/p012_after_*.txt`

| ชุดทดสอบ | คำสั่ง | ผล |
|---|---|---|
| TypeScript typecheck | `cd web; npx tsc -b` | ✅ exit 0 |
| Vitest (ทั้งหมด) | `cd web; npx vitest run` | ✅ 115 / 115 (8 ไฟล์) |
| — regression 01.2 | `npx vitest run src/regression/package01_2.test.ts` | ✅ 28 / 28 (ก่อนแก้ 1 / 28) |
| Playwright e2e | `cd web; npm run e2e` | ✅ 8 / 8 (เพิ่ม 2: merge preview, material verification) |
| Production build | `cd web; npm run build` | ✅ |
| Pytest (ทั้งหมด) | `cd engine; .\.venv\Scripts\python -m pytest -q` | ✅ 88 / 88 |
| — regression 01.2 | `python -m pytest tests/test_regression_012.py` | ✅ 12 / 12 (ก่อนแก้ 1 / 12) |
| — TS ↔ Python contract | `python -m pytest tests/test_contract.py` | ✅ 51 / 51 (schema 34 กรณี + validation 17 กรณี รวมผลปริมาณ) |

### ก่อนแก้กับหลังแก้
- **ก่อนแก้:** รันเทสต์ชุดใหม่กับโค้ด 611ef71 (ไฟล์ที่ยังไม่มีใช้ stub `export {}`)
  - Web: 27 failed / 1 passed → `review-handoff/p012_baseline_web_before_fix.txt`
  - Python: 11 failed / 1 passed → `review-handoff/p012_baseline_python_before_fix.txt`
- **หลังแก้:** Web 28 / 28 และ Python 12 / 12 → `p012_after_web_regression.txt`, `p012_after_python_regression.txt`

### ตัวเลขประสิทธิภาพที่วัดจริง
- **m01 (Vitest, Node):**
  - `nextIds` 100,000 id เดิม + 1,000 id ใหม่: 10,399 ms → **55 ms**
  - สร้างโมเดล 4,080 ชิ้น: 1,445 ms → **130 ms**
- **m02 (browser pane, GPU จริง, 658×674 px, DPR 1.25, โหมด solid):**
  - 1,960 ชิ้น: **114.7 FPS**, 20 draw calls
  - 4,896 ชิ้น: **144 FPS** (ชนเพดานรีเฟรชของจอ), 23 draw calls
  - ไม่ได้วัด FPS ของโค้ดก่อนแก้

### การตรวจผลคำนวณแบบอิสระ
- ปริมาตรรวม (M01):
  - คำนวณซ้ำฝั่ง Python ด้วยสูตรที่เขียนแยก (`summary()` และสูตรใน `test_engine.py`) แล้วเทียบกับ `projectQuantities()` ฝั่ง TS ทุกกรณีใน validation contract (rel. tol 1e-12)
  - โมเดลตัวอย่างได้ 45.78 m³ ตรงกันทั้งสองฝั่ง (เป็นปริมาณของโมเดลที่ยังไม่ได้ตรวจสอบ ไม่ใช่ BOQ)
- คุณสมบัติหน้าตัด (M03): ฝั่ง Python คำนวณค่า A, I, S, J ครบชุดเพื่อตัดสินว่าค่าใดเกินช่วงตัวเลข และได้ผลตรงกับ TS

### เทสต์เดิมที่ต้องแก้ (เปลี่ยนพฤติกรรมตามที่ผู้ตรวจกำหนด)
ดูตารางใน [handoff/FIX_RESPONSE_PACKAGE_01_2.md](handoff/FIX_RESPONSE_PACKAGE_01_2.md) หัวข้อ "Behaviour changes"

### ยังไม่ได้ทดสอบ
- FPS บนเครื่องหรือ GPU อื่น
- FPS ของโค้ดก่อนแก้
- ข้อความ error "synchronously unmount a root" ใน DEV console ยังไม่ได้ตรวจหาสาเหตุ

---

## Development Package 01.1 — Correctness & Stability (รันจริง 2026-12-10)

| ชุดทดสอบ | คำสั่ง | ผล |
|---|---|---|
| TypeScript typecheck | `cd web; npx tsc -b` | ✅ exit 0 |
| Vitest | `cd web; npx vitest run` | ✅ 87 / 87 (7 ไฟล์) |
| Playwright (Chromium) | `cd web; npx playwright test` | ✅ 6 / 6 |
| Pytest | `cd engine; .\.venv\Scripts\python -m pytest -q` | ✅ 65 / 65 |
| Production build | `cd web; npm run build` | ✅ สำเร็จ (คำเตือน chunk 959 kB) |

- **Regression tests เขียนก่อนแก้โค้ด**
  - `web/src/regression/package01_1.test.ts` 41 tests: รันกับโค้ดเดิม **36 failed / 5 passed** หลังแก้ ✓ 41
  - `engine/tests/test_regression.py` + `test_contract.py` 58 tests: รันกับ engine ของ `db578b0` **40 failed / 18 passed** หลังแก้ ✓ 58
- **Contract TS ↔ Python**
  - `web/src/regression/contract.test.ts` สร้าง `samples/schema-contract.json` (27 กรณี) และ `samples/validation-contract.json` (13 กรณี)
  - pytest ยืนยันว่า Python ให้ผลเหมือน TS ทุกกรณี
- **Performance (R17):** โมเดล 4,080 ชิ้น ใช้เวลาสร้าง 1,413 ms, validate 27 ms และ merge 30 ms
- รายละเอียดราย finding อยู่ใน [handoff/FIX_RESPONSE_PACKAGE_01.md](handoff/FIX_RESPONSE_PACKAGE_01.md)
- **ยังไม่ได้ทดสอบอัตโนมัติ:**
  - การแสดงเส้นประสีแดงของชิ้นส่วน invalid ในเบราว์เซอร์ (ทดสอบแค่ระดับ `memberRenderSpec`)
  - ปุ่มยืนยันมาตรฐานวัสดุ (`window.prompt`/`confirm`)
  - FPS ของโมเดลใหญ่

---

# Development Package 01

วันที่รัน: 2026-12-10 · เครื่อง: Windows 11, Node 26.13.0, Python 3.15.0
รายงานนี้เป็นผลจากการรันจริงทั้งหมด

## สรุป

| ชุดทดสอบ | คำสั่ง | ผล |
|---|---|---|
| TypeScript typecheck | `cd web; npx tsc -b` | ✅ ไม่มี error |
| Unit + integration (Vitest 5.1.2) | `cd web; npm test` | ✅ 44 / 44 ผ่าน (5 ไฟล์) |
| UI end-to-end (Playwright 1.65.2, Chromium) | `cd web; npm run e2e` | ✅ 6 / 6 ผ่าน |
| Engine (Pytest 9.2.0) | `cd engine; .venv\Scripts\python -m pytest -q` | ✅ 7 / 7 ผ่าน |
| Production build | `cd web; npx vite build` | ✅ build สำเร็จ (มีคำเตือน chunk 957 kB — ดู Known Bugs) |

## รายละเอียดตามหัวข้อที่สเปกกำหนด

| หัวข้อ | ทดสอบที่ | ครอบคลุม |
|---|---|---|
| Project Creation | `model.test.ts › project creation` | ค่าเริ่มต้น, metadata, schemaVersion, รูปแบบ ID |
| Project Serialization | `model.test.ts › serialization`, `sample.test.ts`, `test_engine.py` | round-trip ไม่สูญข้อมูล (TS และ Python), ปฏิเสธ JSON เสีย / schema ผิด / ไฟล์รุ่นใหม่กว่า |
| Unit Conversion | `units.test.ts`, `test_units_*` | ทุก dimension, round-trip ทุกหน่วย, แยก kg↔kgf และ tonne↔tf (ทั้ง type-level และ runtime), ksc, tf·m |
| Coordinate Transformation | `transform.test.ts` | eng↔render round-trip, handedness, local axes ของคาน/เสา/ชิ้นเอียง + rotation |
| Grid Generation | `model.test.ts › grid` | spacing → coords, label A.. / 1.., กริดซ้ำ, rename, impact + move/detach, delete |
| Story Generation | `model.test.ts › stories` | ความสูงชั้น, ระดับ/ชื่อซ้ำ, ป้องกันการลบ/ย้าย, cascade, duplicate |
| Node Creation | `model.test.ts › nodes` | snap ใน tolerance, merge duplicates + ลบชิ้นส่วนยาวศูนย์, ป้องกันลบจุดที่มีชิ้นส่วน, ย้ายทับจุดอื่น |
| Material Validation | `model.test.ts › materials and sections` | ค่าผิด, ป้องกันลบวัสดุที่ใช้อยู่ |
| Section Properties | เดียวกัน | A, Iy, Iz, Sy ของสี่เหลี่ยม; J จัตุรัส ≈ 0.1406a⁴; วงกลม J = 2I; ขนาดผิด; H-section = pending |
| Column / Beam Generation | `model.test.ts › columns and beams` | จำนวนในโมเดลตัวอย่าง, ความยาว, ปริมาตร, ห้ามยาวศูนย์/ซ้ำ, สร้างจากจุดตัดกริด, copy/move/delete |
| Object Selection | `store.test.ts`, e2e `select a member…`, `validation result…` | เลือกเดี่ยว/หลายชิ้น, คลิกใน viewport จริง, คลิก validation แล้วเลือกองค์อาคาร |
| Property Editing | `store.test.ts`, e2e | เปลี่ยน section ผ่าน Properties panel, ค่าผิดไม่เปลี่ยนโมเดล, object อื่นคง identity |
| Undo/Redo | `store.test.ts`, e2e (Ctrl+Z) | undo/redo คืน object เดิมทุกประการ |
| Save and Reopen | `serialization`, `sample.test.ts`, `test_sample_file_parses_and_round_trips` | serialize → parse ได้โมเดลเท่าเดิม (deep equal) ทั้ง TS และ Python |
| Validation | `model.test.ts › validation`, `test_validation_detects_errors` | duplicate id/node/member, zero length, missing ref, invalid section, unknown units, disconnected |
| Modeling tool ใน 3D | e2e `modelling tool…` | คลิกบน work plane 2 ครั้ง → เกิดคาน 1 ชิ้น |
| Command input | e2e `command line…` | node / beam ซ้ำ (ถูกปฏิเสธ) / column หลังเปลี่ยน Active Story |
| Coming Soon | e2e `coming-soon menus…` | Run Analysis ถูก disable และมีป้าย Coming Soon |

## Acceptance Criteria

| # | เกณฑ์ | ผล | หลักฐาน |
|---|---|---|---|
| 1 | เปิดโปรแกรมได้โดยไม่มี Critical Error | ✅ | e2e test 1 (มี console warning จาก drei `<Html>` — ดู Known Bugs) |
| 2 | สร้าง Project ใหม่ได้ | ✅ | unit test; UI ผ่าน File › New (ตรวจด้วยมือ) |
| 3 | สร้าง Grid และ Story ตามค่าที่กำหนดได้ | ✅ | unit tests |
| 4 | สร้าง Node ตามพิกัดจริง | ✅ | unit + e2e command `node 2 2.5` |
| 5 | สร้างเสาและคานเชื่อมระหว่าง Node | ✅ | unit + e2e |
| 6 | แสดงหน้าตัดและความยาวตามข้อมูลจริง | ✅ | Properties panel แสดง 250 × 500 mm, 4.000 m (screenshot) |
| 7 | หมุน ซูม เลือกองค์อาคาร | ✅ | e2e selection; หมุน/ซูมตรวจด้วยมือใน Browser pane |
| 8 | แก้ Property แล้วโมเดลเปลี่ยนตาม | ✅ | e2e section change |
| 9 | Save และ Open โดยข้อมูลไม่สูญหาย | ✅ (ระดับข้อมูล) | round-trip tests · ⚠ ยังไม่ได้ทดสอบ dialog บันทึกไฟล์ของเบราว์เซอร์แบบอัตโนมัติ |
| 10 | โมเดลตัวอย่าง 48 / 36 / 51 | ✅ | unit + e2e + pytest |
| 11 | ตรวจจับข้อมูลผิดพลาดได้ | ✅ | validation tests |
| 12 | รายงานผลตามจริง | ✅ | เอกสารนี้ |

## สิ่งที่ยังไม่ได้ทดสอบอัตโนมัติ
- กล่องบันทึกและเปิดไฟล์ของระบบ (File System Access API) และการดาวน์โหลดไฟล์
- การกู้คืน Auto Save หลังปิดเบราว์เซอร์
- Grid impact dialog (`window.confirm`) ผ่าน UI ทดสอบแล้วแค่ระดับ core
- ประสิทธิภาพกับโมเดลขนาดใหญ่ (> 5,000 ชิ้นส่วน)

![Package 01 screenshot](screenshots/package01-demo.png)
