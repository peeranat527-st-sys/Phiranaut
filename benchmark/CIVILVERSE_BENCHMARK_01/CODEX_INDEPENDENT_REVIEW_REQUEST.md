# CODEX INDEPENDENT REVIEW REQUEST — Benchmark Project 01 (CVP-BM-001)

**STATUS: AWAITING CODEX INDEPENDENT REVIEW · PRELIMINARY BENCHMARK MODEL · NOT STRUCTURALLY VERIFIED · NOT FOR CONSTRUCTION · HOLD MERGE**

## ขอบเขตที่ขอให้ตรวจ
- Branch `test/benchmark-residential-01` (ฐาน 381754e) — commit นี้เพิ่มเฉพาะโฟลเดอร์ `benchmark/CIVILVERSE_BENCHMARK_01/`
- **ไม่มีการแก้ source code ของผลิตภัณฑ์, schema, สูตร หรือ sample status**
- โปรดยืนยันด้วย `git diff 381754e..HEAD --stat` ซึ่งควรแสดงเฉพาะ `benchmark/`

## คำถามที่ขอคำตัดสินอิสระ
1. **วิธีสร้าง:** โมเดลสร้างผ่าน UI จริงหรือไม่ — ตรวจ `automation/build-model.mjs`, `lib.mjs` และ log ว่าไม่มีการแก้ JSON หรือเรียก store
2. **Connectivity:** `MODEL_CONNECTIVITY_AUDIT.md` ถูกต้องไหม — รัน `python automation/independent_audit.py model/CVP-BM-001.cvp.json` ซ้ำ
3. **BUG-01 (CRITICAL-latent):** ยืนยันว่า C-045 ⊂ C-031 และ C-046 ⊂ C-032 จากไฟล์และจาก source ของ roof generator — การจัดระดับ CRITICAL เหมาะสมไหม
4. **BUG-03 / BUG-04:** ยืนยันจาก `model/bm/BM-04.cvp.json` และ `BM-05.cvp.json` ว่าเป็นพฤติกรรมที่ผิด ไม่ใช่การออกแบบที่ตั้งใจ
5. **Quantity:** รัน `python automation/compare_app_vs_independent.py` ซึ่งควรได้ผลต่าง 0/680 member และ 0/17 slab — และตรวจสูตรใน `HAND_CALCULATION_CHECK.md` (20 บรรทัด)
6. **Load schedule:** ไม่มีค่าใดถูกนำเสนอเป็นค่าที่ตรวจแล้ว — ค่า LL ระบุว่า UNVERIFIED และค่าอื่นทั้งหมดเป็น PENDING
7. **Readiness:** ไม่มีระดับใดสูงเกินจริง (ANALYSIS/DESIGN = NOT IMPLEMENTED)
8. **Bug vs Feature gap:** การแยกใน `BUG_REGISTER.md` / `FEATURE_GAP_REGISTER.md` เหมาะสมไหม
9. **Privacy:** ไม่มีชื่อผู้ใช้ Windows หรืออีเมลในชุดส่งมอบ (path ถูกแทนด้วย `C:\Users\<user>`)

10. **STAIR_ADDENDUM_V2 (เพิ่มหลังชุด v1 ตามคำขอ Founder):** การแทนบันไดด้วยคานเอียง ST1 + พื้นชานพักใน `model/CVP-BM-001_v2_stair.cvp.json` เหมาะสมเป็นตัวแทน Benchmark หรือไม่ และระบุข้อจำกัดครบหรือไม่
11. **STAIR_ADDENDUM_V3:** v3 ใช้ slab ก้อนแทนลูกตั้ง/ลูกนอน (geometry/ปริมาณเท่านั้น) — ตรวจว่าระบุการนับซ้ำ (ขั้น +0.356 m³, ชานพัก +0.33 m³) และ SLAB_EDGE_UNSUPPORTED 19 รายการถูกต้อง
12. **STAIR_ADDENDUM_V4:** ยืนยันว่าชิ้นที่แบ่งด้วยมือ (ตารางในเอกสาร) มีความยาวรวม หน้าตัด และ cardinal point เท่าของเดิม และบันไดต่อกับโครงหลักจริง (รัน `independent_audit.py` กับ v4)
13. **v5:** ยืนยันว่า `model/CVP-BM-001_v5.cvp.json` เป็นกลุ่มเดียว และ T-junction ที่เหลือ 2 จุดคือ BUG-01
14. **v6:** ยืนยันว่า `model/CVP-BM-001_v6.cvp.json` ไม่มี T-junction/member ซ้อน และการแก้ BUG-01 เป็น workaround ในโมเดลเท่านั้น (BUG-01 ของ generator ยังเปิด)

## ข้อจำกัดที่ทราบ
- เวลาเป็นของ automation ทั้งหมด ไม่มีเวลาผู้ใช้จริง
- snap tools และการวาดด้วยเมาส์ไม่ได้ทดสอบ เพราะใช้ command line และ dialog
- แบบสถาปัตย์เป็น schematic ที่สร้างโดยสคริปต์ ไม่ใช่แบบจากสถาปนิก
- ความไม่สอดคล้องระหว่างหลังคาโรงจอดกับระเบียง (MODEL_ASSUMPTIONS B10) เป็นปัญหาของโมเดล Benchmark เอง

## ผลที่ขอ
APPROVE / REQUEST CHANGES พร้อมรายการ finding (Critical / Major / Minor) — Claude Code จะไม่ self-approve
