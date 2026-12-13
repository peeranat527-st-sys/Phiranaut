# FIX RESPONSE — Master 02 Final Closeout (Independent Re-review ของ `e08b21d` โดย Codex)

> ผล re-review: **REQUEST CHANGES / HOLD MERGE** · Critical 0 · Major 2 · Minor 3 + observations · Claude Code **ไม่ได้อ้างว่าผ่าน review** · log: `deliverables/master-02-final/logs/`
> เอกสารนี้ต่อจาก FIX_RESPONSE_MASTER_02.md (ไม่ซ้ำ) · acceptance ทั้งหมด: MASTER_02_FINAL_ACCEPTANCE_MATRIX.md

## 0. สถานะเริ่มต้น
`e08b21d` = HEAD local = remote · main `094e4a6` · ไม่มี commit อื่นหลัง `e08b21d` · worktree สะอาด · schema v8
Commit รอบนี้ (แยกกลุ่ม): `ce2cb20` M02-C01 · `36e58b0` D-20 · `ed9eb0e` observations 8.1/8.2 · `e3475c0` D-20 จอเล็ก + accessibility · commit เอกสารถัดไป (SHA เต็มใน `DELIVERY.txt`)

## 1. Majors
### M02-C01 — Verification date contract mismatch — **FIXED + TESTED**
| ขั้น | ผล |
|---|---|
| Repro TS (`C01_before_fix_ts.log`) | เทสต์ใหม่ต่อพฤติกรรมเดิม (`Date.parse`): **17 กรณี** ที่ contract ต้องปฏิเสธถูกรับ (2025-02-29, 2025-02-30, 2025-04-31, 2025-06-31, 1900-02-29, 2100-02-29, 0000-01-01, 24:00:00, ไม่มีวินาที, ทศนิยม 10 หลัก, ไม่มีเขตเวลา, -00:00, +0700, z ตัวเล็ก, date-only, t ตัวเล็ก, ตัวคั่นช่องว่าง) · 2025-02-30: material/section **verified** ไม่มี issue |
| Repro Python (`C01_before_fix_python.log`) | `fromisoformat` ปฏิเสธ 2025-02-30 แต่ **รับ 7 รูปแบบนอก contract** (date-only, ไม่มีเขตเวลา, ตัวคั่นช่องว่าง, +0700, ไม่มีวินาที, -00:00, basic format) → ปัญหามีทั้งสองฝั่ง ไม่ใช่แค่ TS |
| Root cause | ไม่มี contract กลาง · แต่ละภาษาใช้ parser ของตัวเองซึ่งยืดหยุ่นต่างกัน · `Date.parse` normalise วันที่ผิด |
| Fix | `web/src/core/model/timestamp.ts` + `engine/civilverse_engine/timestamp.py` (regex ตัวเลข ASCII + ตรวจปฏิทินเอง, `fullmatch` ใน Python กัน newline ท้าย) · `materials.ts:91`, `sections.ts:210`, `validate.py _parse_iso` เรียก contract เดียว · contract บันทึกใน DATA_SCHEMA "Verification timestamp" |
| Backward compatibility | schema ไม่เปลี่ยน · ไฟล์เดิมเปิดได้ · record คง byte-for-byte · ไม่แสดง VERIFIED · material → `error:UNVERIFIED_MATERIAL` + เหตุผล · section → `warning:SECTION_VERIFICATION_STALE` / provenance `stale` |
| Regression | `verificationTimestamp.test.ts` 7 เทสต์ (53 กรณีเขียนมือ, material+section ทุกกรณี, repro 2025-02-30, snapshot mismatch, save→reopen, timestamp ที่โปรแกรมเขียน, fixture) · `test_verification_contract.py` 89 เทสต์ (ปีอธิกสุรทิน 1900/2000/2100/2400, รายการมืออิสระ 25 กรณี, 53 กรณีจาก fixture, 9 project cases เทียบ verified/sample/validation codes) · fixture `samples/verification-contract.json` (ใหม่ · เขียนเฉพาะ `UPDATE_SAMPLES=1`) |
| Mutation (`C01_mutation.log`) | (1) materials/sections กลับไปใช้ `Date.parse` → 3 fail · (2) ตัดการตรวจจำนวนวันในเดือน → 4 fail · (3) ยอม `-00:00` → 2 fail · (4) Python กลับไปใช้ `fromisoformat` → 3 fail · คืนค่า → ผ่านทั้งหมด |
| Migration safety v9 | NEXT_PACKAGE_IMPLEMENTATION_PLAN §2.2: VERIFIED ต้องผ่าน **ทุกเงื่อนไข** (standard, clause, verifiedBy, timestamp ตาม contract, snapshot, sample, ข้อมูลวิศวกรรม valid) · ห้ามใช้ snapshot อย่างเดียว · ไม่ยกระดับความน่าเชื่อถือระหว่าง migration · ยังไม่ implement v9 |

### M02-C02 — Connectivity และ model readiness — **SPEC FIXED** (ยังไม่มีโค้ด support/connectivity ตามคำสั่ง)
| ข้อ | แก้ที่ | สรุป |
|---|---|---|
| 4.1 FREE support | LOAD spec §5.1 · SUPPORT spec §2 | แยก SUPPORT_OBJECT / ACTIVE_RESTRAINT / ACTIVE_SPRING / ACTIVE_BOUNDARY / RESTRAINED_DIRECTIONS / REACHES_ACTIVE_BOUNDARY / STABILITY_VERIFIED · FREE ไม่ใช่ active · active จุดเดียวไม่ใช่หลักฐาน stable · global stability ตรวจด้วย solver |
| 4.2 Foundation | LOAD spec §5.2 · FOUNDATION_MODELLING_WORKFLOW §3 | Mode A/B/C แยกปลายทาง load path · Mode C: footing object ≠ รองรับ ต้องมี active soil/pile boundary, ทิศ spring, ข้อมูลดิน, ไม่ double restraint |
| 4.3 Slab–column | LOAD spec §5.3 | ห้าม point-in-polygon XY อย่างเดียว: ขอบนอก + ช่องเปิด + ระดับ + node ร่วม/constraint + เจตนา + offset · Phase 1 slab ไม่มี analytical mesh → UNSUPPORTED_MODELLING_METHOD ไม่ใช่ VALID |
| 4.4 Free end | LOAD spec §5.4 | 7 ประเภท · ตัวอย่าง tol 1 มม. ห่าง 2 มม. → POSSIBLE_MISSING_CONNECTION + ระยะ + preview · ไม่ขยาย tolerance · ไม่ auto merge · intent + เหตุผลเก็บใน `endIntent` (v9) |
| 4.5 Release | LOAD spec §5.5 · SUPPORT spec CN-01 | **ยกเลิก CN-01 = Error เสมอ** → POTENTIAL_INSTABILITY (Warning) สำหรับ frame element · truss/axial-only ไม่เข้าข่าย · tension-only = UNSUPPORTED · inactive DOF ≠ mechanism · mechanism จริงตัดสินโดย solver · R-PIN ไม่เปลี่ยน |
| 4.6 Readiness gate | MODEL_READINESS_LEVELS §1–2 | เงื่อนไขแต่ละระดับ · MISSING/INVALID/UNSUPPORTED/PENDING ที่จำเป็นสำหรับ workflow → ไม่ READY · ห้ามใช้จำนวน node/support |
| Acceptance matrix | MASTER_02_FINAL_ACCEPTANCE_MATRIX §B (30 กรณี), §C (10 กรณี) | expected status รายกรณี · เทสต์ที่ทำได้วันนี้: support/release assignment ใน `resultValidity.test.ts` (ส่วนที่ระบบรองรับจริง) |

## 2. Minors
| ID | แก้ที่ | สรุป | สถานะ |
|---|---|---|---|
| m02-01 Legal acceptance | LOAD spec LL-07..09, WL-01..03 · Matrix §A | A4 provenance ข้ามสมาชิก (slab → beam → column → foundation) · A5 แยก **H** (เงื่อนไข) กับ **h** (เลือกแถว) + ขอบ 10.00/10.01/20.00/20.01/40.00/40.01 · A7 0.60 × 1.15 = 0.69 และ 0.80 × 1.15 = 0.92 แยกตามความสูง · พื้นที่ 999.99/1,000.00/1,000.01 · LL = 500 / > 500 / ข้อ 14(1) / หลาย occupancy | SPEC (Package 02) |
| m02-02 v9 migration plan | NEXT_PACKAGE_IMPLEMENTATION_PLAN §2.1–2.6 · Matrix §E | custom units (`matchPreset` = null) fallback เฉพาะ kinds ใหม่, ไม่บังคับ SI, extension ชื่อชน · material **และ** section verification ตาม strict contract · supports/releases mapping (ความหมาย boolean ยึด ≠ ปล่อย, duplicate, missing ref, FREE, unknown fields, ไม่สร้าง boundary เอง) · แยกประเภท fixture + manifest · matrix v1→v9 | SPEC |
| m02-03 Documentation | MODEL_READINESS_LEVELS §3 · FOUNDER_DECISIONS D-20 · TEST_REPORT | ข้อความเดิม "ต้องเพิ่มข้อความที่สาม" ลบแล้ว · ระบุข้อความจริงของ title bar, demo, command log · แยก demo กับโครงการผู้ใช้ | FIXED |

## 3. Additional observations
| ข้อ | ผล |
|---|---|
| 8.1 Engineering input key | spec: ข้อมูลที่ใช้คำนวณ (site, province, wind/seismic zone, terrain, soil class, importance, standard edition) อยู่ใน `settings.engineering` (v9) ไม่ใช่ `meta` (NEXT_PACKAGE §2.6, SELF_WEIGHT spec §3) · **เทสต์ใหม่** support/release assignment ที่อ้าง id จริง (restraintId BC-FIX → BC-PIN, → null, เปลี่ยน dof ขณะผูก, releaseId → R-PIN, แก้ R-PIN) · mutation (`O81_mutation.log`): key ไม่นับ restraintId/releaseId → 2 fail |
| 8.2 Story level rounding | **พบ bug จริง:** `toFixed()` ปัดครึ่งไม่สม่ำเสมอ (15 มม. → +0.01, 25 มม. → +0.03, 1005 มม. → +1.00) และเทสต์เดิมยอมรับ `+0.00 m` สำหรับ 5 มม. · repro `O82_rounding_before_fix.log` (2 fail) · **fix:** ปัดครึ่งออกจากศูนย์ที่ 0.01 ม. จากค่า mm ผ่าน `fromCanonical(…, 'cm')` · เทสต์: 5 → +0.01, -5 → -0.01, 15 → +0.02, 1005 → +1.01, -4.999 → ±0.00 · **ทุกค่า mm จำนวนเต็ม −100 ม. ถึง +100 ม.** เทียบการปัดด้วยเลขจำนวนเต็ม · assertion เดิมที่ยอม 2 ค่าถูกแทนด้วยค่าเดียว (เข้มขึ้น) · ค่าที่เก็บไม่เปลี่ยน (เทสต์) · after: `O82_rounding_after_fix.log` |
| 8.3 51637.pdf | register: **NOT APPLICABLE — AGRICULTURAL REGULATION** (ผลตรวจของ Codex · Claude Code ถอดข้อความเองไม่ได้) · ฉบับแก้ไขทั้งหมดและประกาศลูกบทยัง **NOT VERIFIED** · ไม่สรุปว่าไม่มีฉบับแก้ไข |

## 4. D-20 (APPROVED FOR IMPLEMENTATION) — **IMPLEMENTED + TESTED**
- `core/model/disclaimer.ts` `projectNotices()` · title bar: demo → `DEMONSTRATION MODEL` + `NOT FOR CONSTRUCTION · NOT STRUCTURALLY VERIFIED` · โครงการผู้ใช้ → เฉพาะ status
- **พบระหว่าง smoke test (production build ที่ 375 px):** column ของ `.app` grid ขยายตามแถวที่กว้างที่สุด (609 px) ทำให้ชื่อโครงการและป้ายล้นจอ — e2e แรกไม่จับเพราะตรวจแค่การทับ · เพิ่ม assertion "อยู่ในหน้าต่าง" → fail ก่อนแก้ (`D20_small_screen_before_fix.log`: name right 596.7 > 375.5) → แก้ `grid-template-columns: minmax(0, 1fr)` → ผ่าน (`D20_small_screen_after_fix.log`)
- **พบจาก GitHub CI (run 49073449432, Linux):** ป้าย status ยังล้นจอ 375 px (ขอบขวา 394.3 px) เพราะฟอนต์บน Linux กว้างกว่า Windows และป้ายตั้ง `nowrap` · repro บนเครื่องด้วยเทสต์ใหม่ที่ขยายฟอนต์ (`CI_status_wrap_before_fix.log`: 468 px) → แก้ให้ป้ายขึ้นบรรทัดใหม่ได้ (`max-width: 100%`, `overflow-wrap: anywhere`) → ผ่าน (`CI_status_wrap_after_fix.log`)
- accessibility: ป้าย status เดิมมีชื่อที่ assistive technology อ่านเป็นข้อความ tooltip → เพิ่ม `aria-label` และเทสต์ `toHaveAccessibleName`
- เทสต์: `projectNotices.test.ts` (3) · `e2e/disclaimer.spec.ts` (5: demo/ผู้ใช้, 1440/1024/375 px, 375 px ฟอนต์กว้าง) · `e2e/modeling.spec.ts` ตรวจป้ายใน title bar เพิ่ม

## 5. Testing infrastructure (Final §11)
`playwright.config.ts`: `PW_PORT` + `PW_NO_REUSE=1` + `--strictPort` · clean checkout รันด้วย port แยก (5199) และไม่ reuse server · ตรวจว่า server มาจาก worktree ของ commit ที่ทดสอบ (log `00_commit.txt` + `06_import_path.txt`)

## 6. สิ่งที่ไม่ได้ทำ (ตามคำสั่ง)
ไม่ bump schema · ไม่เริ่ม 01.10 · ไม่มี solver / design / load engine · ไม่ merge · ไม่เปิด PR · ไม่ force push · ไม่แตะ backup branch และ AGENTS.md
