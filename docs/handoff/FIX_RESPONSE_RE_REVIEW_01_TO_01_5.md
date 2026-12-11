# FIX RESPONSE — Re-review ของ Package 01 ถึง 01.5

ตอบรายงาน [RE_REVIEW_01_TO_01_5.md](RE_REVIEW_01_TO_01_5.md) (Codex, PR #5, ตรวจที่ `a931b60`)
Branch: `feature/package-01-5-re-review-fixes` แตกจาก `feature/package-01-5-closeout` · Claude Code · 2026-12-11

## สถานะทีละข้อที่ยังเปิด

| รหัส | ผล | สิ่งที่แก้ | Regression |
|---|---|---|---|
| **C01** | ✅ แก้แล้ว | `physicalEndsFinite()` (TS) / `_physical_ends_finite()` (Python) ตรวจว่า z + level offset ของทั้งสองปลายเป็นตัวเลข ใช้ใน validation (`NON_FINITE_GEOMETRY`), integrity, reconcile, `memberQuantityStatus`, Python summary และ `physicalLine` ของ renderer · เคส z = 1e308 + offset 1e308 → error, integrity ปฏิเสธ, ภาพ invalid, ปริมาณ blocked | `package01_5.test.ts` "re-review C01" · `test_rr_c01_physical_end_coordinates_overflow` · contract `physical end coordinates out of range` · เคสคานสั้น/ยาวเดิมยังผ่าน |
| **C02** | ✅ แก้แล้ว | `memberDifferences` เทียบ **การจัดวางจริง**: สร้าง centroid line ของทั้งสองคานด้วย `physicalLine` (local axes + rotation + cardinal + level offset) ในพิกัดเดียวกัน เทียบปลายตามทิศของคานอ้างอิง → `placement` · ทิศหน้าตัด: รูปทรงสมมาตรสองแกนเทียบ local z แบบขนาน, Channel/Angle เทียบแกนแบบมีเครื่องหมาย (y กลับเมื่อสลับปลาย) | cardinal 8 rotation 0/π (centroid z −250/+250) → conflict, merge ต้องเลือก · คู่เหมือนกัน, คู่สลับปลาย, cardinal 2 + π (วางที่เดียวกับ 8 + 0) และ 4↔6 สลับปลาย → ไม่ conflict |
| **M03** | ✅ แก้แล้ว | หน้าต่าง Copy to Stories มีตัวเลือก **ชั้นอ้างอิง (ต้นทาง)**: อัตโนมัติ (owner story) หรือเลือกชั้นเอง ส่งต่อไปที่ `copyToStories(..., fromStoryId)` | unit test ชั้นอ้างอิง L1 → L2 (+3000) · e2e เลือกชั้นอ้างอิงในหน้าต่าง |
| **M04** | ✅ แก้แล้ว | ชุด grounded คำนวณ **โดยไม่นับคานที่กำลังจำแนก** (`groundedWithout`, cache ต่อคาน และคำนวณเมื่อเจอคานตัดเท่านั้น) | A–B–C restraint Uz ที่ A: AB = cantilever (เดิม secondary), BC = cantilever · ตาราง 4,080 ชิ้นยังใช้ 79 ms (เดิม 96 ms) |
| **m02** | ✅ แก้แล้ว | `physicalVector()` = ผลต่างพิกัด `[xb−xa, yb−ya, (zb−za)+(end−start)]` ใช้ร่วมกันทั้งความยาว, แกน local (`memberLocalAxes([0,0,0], dir)`) และจุดกึ่งกลางของภาพ | z = 1e16 offset 0/+1: แกน x ของภาพไม่เป็นแนวราบ และความยาวภาพ = clear length ของปริมาณ |
| **m06** | ✅ แก้แล้ว | DATA_SCHEMA: ข้อความ "มากกว่า 3 ถูกปฏิเสธ" กำกับว่าเป็นสถานะตอนออก v3 · ระบุขอบเขตกติกาหน่วย: ครอบคลุมข้อมูลที่กรอก/แสดง/บันทึก/ปริมาณ, `RENDER_SCALE` เป็นมาตราส่วนฉาก 3D ใช้ได้เฉพาะ render layer (คอมเมนต์ใน `transform.ts` เช่นกัน) | — (เอกสาร) |

**ตามคอมเมนต์ Codex ใน PR #6 (P2):** การเทียบตำแหน่งเดิมใช้ค่าคลาดเคลื่อนตามขนาดพิกัดสัมบูรณ์ ที่ z = 1e12 จึงยอมให้ต่างได้ 1,000 มม. แก้เป็นเทียบ **ระยะเยื้องของ centroid line จากจุดต่อ** (`PhysicalLine.endOffsets` = level offset + cardinal shift) ด้วยค่าคลาดเคลื่อน 1e-6 มม. + 1e-12 × ขนาดของ offset เอง ไม่ขึ้นกับตำแหน่งโมเดล · regression: cardinal 8 กับ 2 ที่ z = 0 และ 1e12 เป็น conflict ทั้งคู่ และคู่เหมือนกันที่ z = 1e12 ยังรวมได้

ข้อที่รายงานว่าผ่านแล้ว (M01, M02, M05, M06, m01, m03, m04, m05) ไม่ได้แก้เพิ่ม และเทสต์เดิมยังผ่าน

## ข้อจำกัดที่ทราบ
- `groundedWithout` เป็น BFS ต่อคานที่มีคานตัด โมเดลที่มีคานรองจำนวนมาก (หลายพันชิ้น) อาจช้าลง ถ้าพบในงานจริงให้เปลี่ยนเป็นการหา bridge ของกราฟครั้งเดียว
- e2e วาดคานยังตรวจจำนวนชิ้นส่วนที่เพิ่ม ไม่ได้ตรวจพิกัดปลายทั้งสอง (m04 ผ่านแล้วตามรายงาน)

## ผลทดสอบจริง (Linux container, Node 22, Python 3.13)
| คำสั่ง | ผล |
|---|---|
| `cd web; npx tsc -b` | ✅ exit 0 |
| `cd web; npx vitest run` | ✅ 183 / 183 (รวมเทสต์ตามคอมเมนต์ PR #6) |
| `cd web; npm run build` | ✅ ไม่มีคำเตือน |
| `cd web; npx playwright test` | ✅ 12 / 12 สองรอบติดกัน (เพิ่มเทสต์ชั้นอ้างอิง) |
| `cd engine; python -m pytest -q` | ✅ 136 / 136 |
