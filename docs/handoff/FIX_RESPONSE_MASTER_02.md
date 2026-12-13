# FIX RESPONSE — Master Prompt 02 (Independent Review ของ Foundation Audit `5bca91a`)

> รอบถัดไป: [FIX_RESPONSE_MASTER_02_FINAL.md](FIX_RESPONSE_MASTER_02_FINAL.md) (re-review ของ `e08b21d`) · ข้อความเรื่อง 51637.pdf ด้านล่างถูกแทนด้วยสถานะ NOT APPLICABLE ใน register

> ผู้ตรวจอิสระ: **REQUEST CHANGES / HOLD MERGE** · เอกสารนี้ตอบทุกข้อ · Claude Code **ไม่ได้อ้างว่าผ่าน review** · log ทั้งหมด: `deliverables/foundation-audit-02/logs/`
> สถานะใช้คำ: IMPLEMENTED / TESTED / PARTIAL / PROPOSED / PENDING / REQUIRES FOUNDER APPROVAL

## Part 0 — ตรวจสถานะ (2026-12-13, `git fetch` + GitHub API ผ่าน curl)
main `094e4a6` · PR #11 `7ee79bb` · PR #12 `de789f9` · audit `5bca91a` · schema v8 — ตรงตามที่ผู้ตรวจระบุ · ไม่มี branch 01.10+ บน GitHub

## Majors
### F2-M01 — ข้อกำหนดกฎหมายข้อ 12/13/14/17 ไม่ครบ — **PROPOSED (spec) · ตรวจกับต้นฉบับแล้ว**
- **ต้นเหตุ:** register รอบก่อนสรุปย่อจนตกเงื่อนไข (เฉพาะส่วนที่รับน้ำหนักสูงกว่า, ห้ามลดซ้ำ, รายการอาคารห้ามลด, การแยกโครงสร้างหลัก/ผนังภายนอก, ช่วงความสูง, +15%)
- **แก้:** อ่านกฎกระทรวง 2566 ใหม่จากไฟล์ราชกิจจาฯ (SHA-256 `488f6315…04c9` ตรงกับ Codex) · `THAI_ENGINEERING_STANDARDS_REGISTER.md` เขียนข้อ 12–17 ใหม่ตามถ้อยคำพร้อมหน้าอ้างอิง (ตารางข้อ 13 ครบ 7 แถว, ข้อ 14(1) รายการเต็ม + 14(2) >500, ข้อ 16 ทั้ง 4 อัตรา, ข้อ 17 สามวรรค, h > 40 ม. = ใช้ตารางไม่ได้)
- `LOAD_SYSTEM_AND_LOAD_PATH_SPEC.md` §3: `LegalValue` (D-03), กฎ LL-01..07, IM-01, WL-01..05 และ acceptance A1–A7 (A1 higher actual load เฉพาะพื้นที่, A2 ลดได้, A3/A3b ห้ามลด, A4 ห้ามลดซ้ำ, A5 ขอบ 10.00/10.01/20.00/20.01/40.00/40.01 ม. + A5b ความชะลูด, A6 ผนังภายนอกห้ามใช้ตาราง, A7 0.8 × 1.15 = 0.92 kN/m²)
- **Amendments:** ไม่พบฉบับแก้ไขที่ยืนยันได้ · พบไฟล์ราชกิจจาฯ 51637.pdf (เล่ม 141 ตอน 74 ก) ที่ฟอนต์อ่านไม่ได้ — อ่านได้เพียงหัวกระดาษ **สถานะ: NOT VERIFIED** · ประกาศรัฐมนตรีเรื่องแรงลม/น้ำหนักบรรทุกจร ยังไม่ได้ตรวจ (F-DOC)
- การตีความที่ยังไม่แน่ใจตั้งเป็นคำถาม: D-03b (นับชั้น), D-15 (ห้องประชุมในอาคารสำนักงาน), D-16 (อาคารสาธารณะ/พื้นที่)
- ไม่มีค่าใดถูกใส่ในโค้ด (ไม่มี load engine ตามคำสั่ง)

### F2-M02 — LP-01/LP-02 ให้ false positive — **PROPOSED (spec)**
- **ต้นเหตุ:** กฎเดิม "ปลายคานต้องมีที่รองรับ / พื้นต้องมีคานรอบ" ตัดสิน cantilever, flat slab, slab on wall/grade ว่าผิด
- **แก้:** LOAD spec §5 — สถานะ 6 แบบ (Valid connectivity / Intentional free end / Missing connection / Unsupported modelling method / Potential instability / Requires solver verification) · กฎ LP-01..09 · รองรับ 12 ระบบที่ผู้ตรวจระบุ · **connectivity ไม่ใช้พิสูจน์เสถียรภาพ** (LP-09) · acceptance 1–10 (≥ 7 ที่ขอ) · SUPPORT spec §0 อ้างกลับ · `unsupportedEdges` ของ backup ห้ามใช้เป็น Error (NEXT_PACKAGE §4)

### F2-M03 — Dependency tracking — **IMPLEMENTED + TESTED (ส่วนที่ schema มี) · PROPOSED (ส่วนที่เหลือ)**
- **แก้:** `web/src/core/model/dependency.ts` `engineeringInputKey()` — stable JSON ของทุก field ยกเว้นรายการ display-only ที่มีเหตุผล (`meta`, `view`, `settings.units`, visibility, description) · conservative: field ใหม่นับเป็น input อัตโนมัติ
- **Acceptance:** `resultValidity.test.ts` 6 เทสต์ — Fixed→Pinned = OUTDATED ✔ · mm→m (ทุก preset) = valid ✔ · 12 input แยกกันทำให้ OUTDATED ✔
- **Mutation** (`M03_mutation.log`): นับ units เป็น input → 1 fail · ไม่นับ `future` → 2 fail · คืนค่า → 6 pass
- รายการ input ครบตาม Founder + ที่อยู่ในข้อมูล: `SELF_WEIGHT_AND_DEPENDENCY_SPEC.md` §3 (เอกสารหลัก)

## Observations
### F2-O01 — จำนวนเทสต์ Vitest ไม่ตรง GitHub — **FIXED**
- **Repro:** ในเครื่อง 21 files / 327 · clean checkout จาก GitHub 19 / 325
- **Root cause:** `web/src/regression/_repro/m01.test.ts`, `m06.test.ts` (repro ของ review PR #11) อยู่ใน working tree แต่ถูก exclude ด้วย `.git/info/exclude` → ไม่ถูก commit แต่ Vitest (`include: src/**/*.test.ts`) เก็บไปรัน
- **Fix:** ย้ายออกจาก `web/src` (สำเนาเดิมอยู่ `deliverables/pr11-12-closeout/repro/`) · ไฟล์ untracked จึงไม่มี diff ใน git · ป้องกันซ้ำ: ทุกรอบส่งตรวจรัน clean checkout (`git worktree`) ของ commit ที่ส่ง และเทียบรายชื่อไฟล์ทีละไฟล์ (TEST_REPORT)

### F2-O02 — เทสต์ shortcut ระหว่าง dialog อ่อน — **FIXED + TESTED**
- **Repro ก่อนแก้** (`O02_before_fix.log`): เทสต์ใหม่ที่ dispatch keydown บน `window`/`document` → pageerror `t.closest is not a function`
- **Root cause:** `App.tsx` สมมติว่า `e.target` เป็น HTMLElement เสมอ
- **Fix:** `App.tsx` ใช้ `t instanceof Element && t.closest(...)` · คง guard F-01
- **เทสต์ใหม่** `e2e/foundation-audit.spec.ts`: สร้าง history จริง (Delete 2 คาน + Ctrl+Z → past > 0, future > 0) → เปิด Section dialog → Delete, Ctrl+Z, Ctrl+Y, Ctrl+Shift+Z, f, F → **ทั้งโปรเจกต์ JSON, ความยาว past/future, camera counter, จำนวน member ไม่เปลี่ยน** · ปิด dialog → F เพิ่ม camera counter, Ctrl+Y/Ctrl+Z/Delete ทำงาน
- **Mutation** (`O02_mutation_guard_removed.log`): ลบ guard F-01 → test 1 fail ที่ "after Delete with the dialog open" · **After** (`O02_after_fix.log`): 2 passed

### F2-O03 — มวล/ความหนาแน่นติดลบ — **FIXED + TESTED**
- **Repro** (`O03_python_before_fix.log`): `weight_from_mass(-1, 9.81)` = -9.81 · density -2400 → -2.3544e-05 · density 0 → 0.0
- **Policy:** มวล < 0 → error (ทิศของแรงไม่ใช่ส่วนของมวล) · มวล = 0 → +0 (รวม -0) · density ≤ 0 → error (schema บังคับ > 0) · **`convert()` ทั่วไปยังรับค่าลบ** (พิกัด, ΔT, แรงอัด)
- TS `units.ts` + Python `units.py` เหมือนกัน · contract `physics` cases ทั้งสองภาษา

### F2-O04 — ความน่าเชื่อถือของ contract test — **FIXED + TESTED**
- **Repro** (`O03_O04_before_fix.log`): เทสต์เดิมสร้าง fixture ใหม่เมื่อไม่มีไฟล์ (ผ่านเสมอ) และไม่มีค่าคำนวณมือ
- **Fix:** เขียนไฟล์เฉพาะ `UPDATE_SAMPLES === '1'` · ไฟล์หาย → fail · ค่าธรรมดา `[1, 123.456, -0.001, 2400]` ต้องแปลงและ round-trip ได้ทุก unit (ห้าม 'error') · ค่ามือ ~38 ตัว (kgf 9.80665, ksc 0.0980665, tf·m/rad 9.80665e6, deg π/180 …) แยกอิสระใน TS และ Python + เทสต์ว่าสองรายการตรงกัน
- **Integrity** (`O04_fixture_integrity.log`): ปกติ ✔ · ลบไฟล์ → fail ไม่สร้างใหม่ · `UPDATE_SAMPLES=0` → fail ไม่เขียน · แก้ค่า 1 ตัว → fail · คืนไฟล์ → ✔
- **Fixture เปลี่ยนโดยแจ้ง:** `samples/unit-contract.json` +246 บรรทัด (เพิ่ม `hand`, `physics`, `normal`) ค่าเดิม **0 บรรทัดเปลี่ยน** (`O04_fixture_git_diff.txt`)

## Founder decisions ที่ทำในโค้ดรอบนี้
- **D-14** ป้ายระดับชั้น `formatStoryLevel()` "-1.50 m / ±0.00 m / +3.20 m" — `storyLevelLabel.test.ts` 4 เทสต์ (รวมทุก unit preset ได้ป้ายเมตรเหมือนกัน) · เทสต์เดิม `package01_5.test.ts:245` ใช้สตริงคงที่วัดความกว้างกล่องป้ายเท่านั้น จึงไม่ต้องแก้ (ไม่มีเทสต์ใดถูกแก้หรือลด assertion)
- **Part 13** ป้าย demo เพิ่ม "NOT STRUCTURALLY VERIFIED" (`DEMO_STATUS`) · `DEMO_NOTICE` เดิมยังเป็นตัวตรวจจับไฟล์ demo เก่า
- ทะเบียนการตัดสินใจทั้งหมด: FOUNDER_DECISIONS_MASTER_02.md
