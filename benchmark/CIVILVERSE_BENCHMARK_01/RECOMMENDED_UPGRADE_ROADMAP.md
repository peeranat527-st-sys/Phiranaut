# RECOMMENDED UPGRADE ROADMAP (จาก Benchmark 01)

**ข้อเสนอเท่านั้น** Founder เป็นผู้กำหนดลำดับและอนุมัติ ห้ามเริ่ม Package 01.10 / 02 จากเอกสารนี้

## ลำดับที่เสนอ
| ลำดับ | งาน | แก้รายการ | เหตุผล |
|---|---|---|---|
| 1 | Validation: OVERLAPPING_MEMBERS, POSSIBLE_MISSING_CONNECTION (T-junction), MEMBER_SECTION_MATERIAL_MISMATCH | BUG-02, BUG-07 | ต้นทุนต่ำ ป้องกันโมเดลผิดเงียบ ๆ ก่อนมี solver |
| 2 | แก้ Steel Roof generator ที่จุดตั้งดั้งบนเสาเดิม (แบ่งเสาแทนการสร้างเสาดั้งซ้อน) | BUG-01 | CRITICAL-latent |
| 3 | Roof group: เก็บพารามิเตอร์ของหลังคาที่สร้าง, ผูกกับ story/grid, regenerate/edit/delete เป็นกลุ่ม และเตือนเมื่อ story/grid เปลี่ยน | BUG-03, BUG-04, FG-06 | BM-04/05 FAIL |
| 4 | Split/Divide member + เชื่อมคานฝากอัตโนมัติ (มีตัวเลือก) | BUG-05, FG-04 | คานรองเป็นเรื่องปกติของบ้านทุกหลัง |
| 5 | Support/restraint + end release UI (Package 02 ตามแผนเดิม) | FG-03 | เงื่อนไขของ SUPERSTRUCTURE INPUT READY |
| 6 | Stair / inclined slab object | FG-01 | Stage 04 |
| 7 | Wall object + wall line load | FG-02 | |
| 8 | Section properties calculator + verification workflow | FG-07 | |
| 9 | Load engine (ตามที่ Founder อนุมัติแหล่งค่าและหน่วย) → solver → design | FG-05, FG-08 | ต้องผ่าน 1–8 ก่อน |
| 10 | UX: ยืนยันการลบเสา, Active Story อัตโนมัติ, preset rear/right view, ไม่โหลด Demo เมื่อมีไฟล์ล่าสุด, layer/isolate | BUG-06, UX-01…05, FG-09…12 | |

## Benchmark ระยะยาว
- เก็บ CVP-BM-001 เป็น regression fixture ทุก package ตาม Part 22:
  - รัน `build-model.mjs`
  - รัน `independent_audit.py`
  - รัน `compare_app_vs_independent.py`
- เมื่อ BUG-01/02/05 ได้รับการแก้ ผล T-junction และ overlap ใน `logs/independent-audit.json` ควรลดลงเหลือ 0 (ยกเว้นแป × ค้ำยัน ซึ่งต้องให้วิศวกรตัดสิน)
