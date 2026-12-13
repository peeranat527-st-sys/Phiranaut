# FIX RESPONSE — Independent Engineering Review (GPT) ของ PR #11 และ PR #12

- วันที่: 2026-12-12 · ผู้แก้: Claude Code · ผู้อนุมัติ schema v8: Founder (2026-12-12)
- Branch: PR #11 `feature/package-01-8a-steel-sections` → `main` · PR #12 `feature/package-01-9-roofs-views` → base PR #11
- SHA ที่ถูกตรวจ: PR #11 `bc29ff0` · PR #12 `703944e`
- **สถานะ: HOLD MERGE** — ยังไม่ผ่าน Independent Re-review · ไม่ได้ merge เข้า main · ไม่ได้ force push
- ลำดับ: แก้ PR #11 ก่อน (`42cf27f`, `7ee79bb`) → merge เข้า branch ของ PR #12 (`9ce39ba`, `4bcd20b`) → แก้ PR #12 (`c679ff4`, `49deb68`, `0bd084b`, `5112d4f`)
- หลักฐาน before/after: `deliverables/pr11-12-closeout/logs/` (ไม่ได้ commit · อยู่ใน ZIP ส่งมอบ)

## สรุป

| ID | ระดับ | สถานะ | Commit |
|---|---|---|---|
| M-01 มวลเหล็ก underflow/overflow | Major | FIXED · VERIFIED (เทสต์อัตโนมัติ) | `42cf27f` |
| M-02 แบ่งคานแล้ว member load / engineering ref ค้าง | Major | FIXED (ปฏิเสธ all-or-nothing · remap เป็นงาน Package 02) | `49deb68` |
| M-03 RangeError ใน 2D views (30,000 ชิ้น) | Major | FIXED · VERIFIED | `c679ff4` |
| M-04 ข้อมูล extension หายเมื่อแบ่งคาน | Major | FIXED (ปฏิเสธพร้อม path) | `49deb68` |
| M-05 ใช้หน้าตัดตัวอย่างซ้ำด้วยชื่ออย่างเดียว | Major | FIXED · VERIFIED | `0bd084b` |
| M-06 sample/source/verification ของหน้าตัดไม่ถูกบันทึก | Major | FIXED (schema v8 Founder อนุมัติ) | `42cf27f`, `0bd084b` |
| m-01 DATA_SCHEMA รุ่นไม่ตรงกัน | Minor | FIXED | `42cf27f` |
| m-02 เทสต์เวลา flaky | Minor | FIXED | `42cf27f`, `7ee79bb` |
| m-03 ถ้อยคำระยะแปใน TEST_REPORT | Minor | FIXED | `5112d4f` |

---

## M-01 — มวลเหล็กที่แทนค่าไม่ได้ (PR #11 และ #12)
- **Root cause:** `steelWeight += A·L/1e9·density` ไม่ตรวจผล ความหนาแน่นบวกที่เล็กมากทำให้ underflow เป็น 0 และค่าใหญ่มากเป็น Infinity โดยไม่มี error
- **Reproduction:** วัสดุเหล็ก density = 5e-324 กับคานเหล็ก 1 ชิ้น (`web/src/regression/_repro/m01.test.ts`)
- **Before:** `{"status":"provisional","steelWeight":0,"errorCount":0,"excludedMembers":[]}`
- **Implementation:** `steelMass()` (`web/src/core/model/mass.ts`) และ `steel_mass()` (Python) คืน NaN เมื่อไม่ใช่จำนวนจำกัด หรือผลคูณบวกต่ำกว่า 2⁻¹⁰²² · validation `STEEL_MASS_OUT_OF_RANGE` (error ต่อชิ้น) / `STEEL_MASS_TOTAL_OUT_OF_RANGE` (error รวม) · UI แสดง "มวล (kg)" และ "คำนวณไม่ได้ — ดู Validation"
- **Files:** `mass.ts`, `quantities.ts`, `modeling.ts`, `validate.ts`, `validate.py`, `Properties.tsx`, `Dialogs.tsx`
- **Tests:** `package01_8a.test.ts` (ปกติ, density ≤ 0, underflow, overflow ต่อชิ้น, overflow ผลรวม 120 × 1e308 / 100 ชิ้นผ่าน) · contract 3 เคส · `test_regression_018a.py`
- **After:** `{"status":"blocked","steelWeight":null,"errorCount":1}`
- **Limitations:** ไม่ได้กำหนด density ต่ำสุดทางวิศวกรรม (ไม่มีแหล่งอ้างอิง) · ชื่อ field `steelWeight` คงไว้เพื่อความเข้ากันได้ แต่ค่าเป็นมวล kg

## M-02 — แบ่งคานที่มี member load / engineering reference (PR #12)
- **Root cause:** `splitBeamsAt()` สร้างท่อนใหม่โดยไม่ตรวจ `future.memberLoads` และข้อมูลอื่นที่อ้าง id คาน load เดิมจึงชี้ไปที่ท่อนแรกเท่านั้น (ครึ่งหนึ่งของความยาวเดิม)
- **Reproduction:** คาน 6 ม. B-1 มี ML-1 แบ่งที่ 3,000 มม. (`package01_9_review.test.ts` › M-02)
- **Before:** แบ่งสำเร็จ ไม่มี error · ML-1 ยังชี้ B-1 ที่สั้นลงเหลือ 3 ม.
- **Implementation:** `splitBlockers()` ใน `trusses.ts` ตรวจก่อนแก้ข้อมูลใด ๆ: `future.memberLoads`, ค่าที่เท่ากับ id คานใน `future.*` ที่ไม่รู้จัก/`drawingRefs`/`reinforcement`, field ระดับ project ที่ไม่รู้จัก และ field ที่ไม่รู้จักของชิ้นส่วนอื่น · error ระบุ id คานและทุก path · ตัวสร้างโครงถักและจันทันจึงปฏิเสธทั้งชุด · `apply()` ของ store ไม่เปลี่ยน project และ Undo
- **Tests:** 3 tests (load, drawingRefs / reinforcement / extension field, ตัวสร้างทั้งสอง + store)
- **After:** `คาน B-1 แบ่งอัตโนมัติไม่ได้ … member load ML-1 (future.memberLoads) — ยังไม่มีระบบ remap (Package 02)`
- **Limitations:** ยังแบ่ง load ไม่ได้ — **หมายเหตุสำหรับ Package 02:** การ remap ต้องรักษาแรงลัพธ์และโมเมนต์ (uniform: ค่าเดิมทั้งสองท่อน · point load: ไปท่อนที่มีจุด · trapezoid: interpolate ที่จุดแบ่ง) และต้องผ่านการอนุมัติสเปกก่อน · การตรวจอ้างอิงแบบ "ค่า string เท่ากับ id" อาจให้ false positive (ปฏิเสธเกินจำเป็น) แต่ไม่ให้ false negative ในข้อมูลที่ scan

## M-03 — `Math.min(...array)` ใน 2D views (PR #12)
- **Root cause:** spread array ขนาดใหญ่เป็นอาร์กิวเมนต์ของฟังก์ชันเกิน call stack
- **Reproduction:** 30,000 คาน / 30,001 จุดต่อบนชั้นเดียว → `planView`
- **Before:** `RangeError: Maximum call stack size exceeded`
- **Implementation:** `finiteRange()` / `bbox2()` ใน `web/src/core/coords/extent.ts` (loop เดียว ข้ามค่าไม่จำกัด) ใช้แทนใน `views2d.ts` (box, grid, elevation), `Viewport.tsx` (stories view), `modeling.ts` (copy to story), `Dialogs.tsx` (slab picker, preview โครงถัก/จันทัน) · กล่องที่กว้าง 0 ได้ขนาด 1 ม.
- **Search:** ค้น `Math.(min|max)(...` ทั้ง `src` — ที่เหลือ (`foundations.ts`, `nodes.ts`, `slabs.ts`, `rafters.ts`, `validate.ts`, `SlabsView.tsx`) มีขนาดจำกัดโดยโครงสร้าง (เสาเข็มต่อฐาน, 3 พิกัด, จุดของแผ่นพื้นเดียว, ส่วนหลังคา) ไม่ได้แก้
- **Tests:** 30,000 ชิ้น plan + elevation · โมเดลว่าง / จุดเดียว
- **After:** ผ่าน กล่องเป็นค่าจำกัด · `View2DPanel.tsx` ใช้ `view.box` ที่คำนวณแล้ว (ไม่มี spread)

## M-04 — ข้อมูล extension หายเมื่อแบ่งคาน (PR #12)
- **Root cause:** `offsets` / `levelOffsets` ของท่อนใหม่สร้างจาก `{start, end}` เท่านั้น field ที่ไม่รู้จัก (เก็บไว้ตาม unknown-field policy) จึงหาย
- **Reproduction:** `offsets.endDetail`, `levelOffsets.surveyId`, `vendorTag` ผ่าน Save → Reopen แล้วแบ่ง
- **Before:** แบ่งสำเร็จ `endDetail` หายจากทั้งสองท่อน
- **Implementation:** `splitBlockers()` ปฏิเสธพร้อม path (`offsets.endDetail` ฯลฯ) เพราะไม่รู้ว่าข้อมูลเป็นของปลายใด · field ที่รู้จัก: ค่าปลายไปอยู่ท่อนที่ปลายนั้น, rotation/cardinalPoint/metadata อยู่ทั้งสองท่อน (`metadata` ได้ `splitFrom`)
- **Tests:** 2 tests (ปฏิเสธพร้อม path + ตัวสร้างจันทัน · ค่าที่รู้จักแบ่งถูกต้อง)
- **Limitations:** ไม่มีกฎแบ่ง extension field อัตโนมัติ ผู้ใช้ต้องจัดการเองก่อนสร้างหลังคา

## M-05 — ใช้หน้าตัดตัวอย่างซ้ำด้วยชื่อ (PR #12)
- **Root cause:** `ensureSampleRoofSections` / `ensureSampleRafterSections` หา section ด้วย `name` อย่างเดียว
- **Reproduction:** ผู้ใช้มี `C-100×50×20×2.3` แต่ t = 4 มม.
- **Before:** ใช้ `SEC-001` ของผู้ใช้ (t = 4) เป็นแป · วัสดุต่างเกรดก็ใช้ซ้ำ
- **Implementation:** `ensureSampleSections()` ใช้ซ้ำเฉพาะเมื่อ shape, dims ทุกค่า, material, `sample: true`, source ตรงกันและไม่มี verification · ไม่ตรง → เพิ่มใหม่ชื่อ `… (sample 2)` · หน้าตัดของผู้ใช้ไม่ถูกแก้
- **Tests:** 6 tests (โครงถักและจันทัน × t ต่าง / shape-material-provenance ต่าง / Save-Reopen)
- **After:** ได้หน้าตัดใหม่ t = 2.3 · ชื่อไม่ซ้ำ

## M-06 — Provenance ของหน้าตัด (schema v8 · PR #11 และ #12)
- **Root cause:** ไม่มี field เก็บสถานะตัวอย่าง/ที่มา/การตรวจสอบของ Section
- **Before:** Save → Reopen เหลือ `id, name, shape, dims, materialId` (schemaVersion 7)
- **Implementation (เงื่อนไข Founder 11 ข้อ):**
  1. migration v1–v7 → v8 ทั้ง TS และ Python
  2. ข้อมูลเก่าไม่ถูกตั้ง Verified
  3. ตารางเหล็กตัวอย่าง, ตัวสร้างหลังคา (`0bd084b`) และโมเดลตัวอย่างได้ `sample: true`
  4. หน้าตัดผู้ใช้ = Unverified
  5. แก้ shape/dims/material ยกเลิก Verified
  6. ตรวจกับ snapshot
  7. Save-Reopen / Copy / Undo-Redo / Import / Roof Generators มีเทสต์
  8. unknown field คงอยู่ (รวมใน verification)
  9. ADR-030 + DATA_SCHEMA + samples regenerate
  10. contract v1–v7
  11. PR #12 ได้ v8 ผ่าน merge
- **After:** v8 มี `source, sample, verification` · Section Library คอลัมน์ Provenance · Properties บันทึกการตรวจสอบได้
- **Limitations:** ข้อมูลตารางเหล็กยังเป็นตัวอย่าง ไม่ได้ตรวจกับ มอก. 1227 / 107 (ต้องมีเอกสารจาก Founder)

## m-01 — DATA_SCHEMA
- **Before:** หัวเรื่อง v7, top level `5`, "รุ่นสูงสุดคือ 4" · **After:** v8 ทุกที่ + ตาราง Migration chain + ส่วน provenance และมวล

## m-02 — เทสต์เวลา
- **Root cause:** เทสต์ wall-clock เดียวตรวจทั้ง correctness และ complexity
- **Implementation:** แยก functional / complexity (นับ `has()` และการ iterate — deterministic) / benchmark median 5 รอบ (งบเดิม 150 ms) · เพิ่ม `7ee79bb`: benchmark สร้าง 4,080 ชิ้นใช้ median 3 รอบ (งบเดิม 500 ms) เพราะ fail 1 ครั้งระหว่างรันเต็มชุดบน PR #12
- **Evidence:** mutation — เปลี่ยน `nextIds` เป็น O(n²) แล้วเทสต์ complexity fail (`m-02_mutation.log`)

## m-03 — ถ้อยคำระยะแป
- **Before:** "แป 1039.2 มม. แนวราบ (1154.7 ≤ 1200 ตามแนวลาด)" ปนระยะสูงสุดกับระยะจริง
- **After:** ระยะสูงสุด 1,200 มม. ตามแนวลาด = 1,039.23 มม. แนวราบ · ใช้จริง 5,000/5 = 1,000 มม. แนวราบ = 1,154.70 มม. ตามแนวลาด
