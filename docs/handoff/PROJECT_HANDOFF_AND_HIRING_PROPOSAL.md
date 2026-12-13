# PROJECT HANDOFF AND HIRING PROPOSAL (Master 02 Part 10 · Group C · ARCHITECTURE PROPOSAL ONLY)

> ต้องมี backend, ระบบบัญชีผู้ใช้ และการชำระเงิน ซึ่งโปรแกรมวันนี้ไม่มี (เป็น web app ในเครื่อง + engine) · Marketplace / payment อยู่นอกขอบเขตรอบนี้ทั้งหมด

## 1. บริการ
ขอใบเสนอราคา · สถาปนิก · ออกแบบโครงสร้าง · งานระบบ · เขียนแบบ · ถอดปริมาณ · ครบวงจร

## 2. Workflow
1 ลูกค้าสร้างโครงการ → 2 ตรวจโมเดล → 3 เลือกบริการ → 4 ดูขอบเขตและใบเสนอราคา → 5 **ยืนยันความยินยอมและรายการข้อมูลที่จะส่ง** → 6 สร้าง **submitted revision ที่แก้ไม่ได้ (immutable, hash)** → 7 แจ้งผู้รับงาน → 8 ผู้รับงานตรวจ → 9 รับงาน หรือขอข้อมูลเพิ่ม → 10 สร้าง engineering workspace ที่ **ผูก** (ไม่ใช่สำเนาที่ลูกค้าแก้ได้)

## 3. ข้อมูลที่ส่ง (เลือกได้ทีละรายการ · data minimization)
project id, revision ที่ลูกค้าอนุมัติ, architectural model, drawings, grid, stories, levels, room boundaries, occupancy, wall geometry, openings, material specs, roof geometry, equipment, site information, attachments

## 4. ข้อกำหนด
| ด้าน | ข้อกำหนด |
|---|---|
| สิทธิ์ | role-based: customer, architect, engineer, drafter, QS, admin · สิทธิ์ต่อ workspace |
| ความยินยอม | ลูกค้าเลือกผู้รับและข้อมูลเอง · เพิกถอนได้ (ผลต่อ revision ที่ส่งแล้วต้องระบุ) |
| ความเป็นเจ้าของ | ลูกค้าเป็นเจ้าของ architectural model · engineering model เป็นของผู้ให้บริการตามสัญญา |
| Audit | ทุกการส่ง เปิดอ่าน แก้ไข อนุมัติ บันทึกพร้อมผู้กระทำและเวลา |
| Revision | ลูกค้าแก้แบบหลังส่ง = revision ใหม่ ต้องส่งใหม่ · วิศวกรเห็น diff (ARCHITECTURE_STRUCTURE_MAPPING §4) |
| ข้อมูลส่วนบุคคล | ตาม พ.ร.บ.คุ้มครองข้อมูลส่วนบุคคล (ต้องให้นักกฎหมายตรวจ) · เก็บเท่าที่จำเป็น |
| การรับรองวิชาชีพ | สถานะ professional review / approval แยกจากสถานะระบบ · ไม่แสดงว่ารับรองถ้ายังไม่ลงนาม |
| ส่งซ้ำ | idempotency key ต่อ revision + บริการ |

## 5. ห้าม
ส่งข้อมูลลูกค้าให้บุคคลอื่นโดยไม่ได้รับอนุญาต · ให้ลูกค้าแก้ engineering model ของวิศวกรโดยตรงหลังส่งมอบ
