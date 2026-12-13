# MODEL READINESS LEVELS (Master 02 Part 13 · PROPOSED)

| ระดับ | เกณฑ์ (ตรวจได้จริง) | Phase 1 แสดงได้ไหม |
|---|---|---|
| DRAFT | โหลด/บันทึกได้ (schema ผ่าน) | ✔ ได้วันนี้ |
| GEOMETRY COMPLETE | validation geometry ไม่มี Error (โหนดซ้ำ ชิ้นสั้น พื้นผิดรูป อ้างอิงหาย) | ✔ ได้วันนี้ (ใกล้เคียง `projectQuantities().status === 'provisional'` ซึ่งต้องไม่มี validation Error ใดเลย รวม Error ด้านวัสดุ/หน้าตัด จึงเข้มกว่าเกณฑ์ geometry อย่างเดียว) |
| ENGINEERING DATA COMPLETE | ทุก member มีหน้าตัดและวัสดุที่ไม่ Pending · หน้าตัด/วัสดุ SAMPLE ถูกระบุ | หลัง PRELIMINARY_SIZING (UNASSIGNED) |
| SUPERSTRUCTURE INPUT READY | + support ครบ (Mode A) + connectivity ไม่มี MISSING_CONNECTION Error | หลัง 01.10 |
| FOUNDATION INPUT READY | + ฐานราก/เข็มเชื่อม support/node ครบ (Mode B) | หลัง 01.13 |
| INTEGRATED MODEL INPUT READY | + soil/pile stiffness (Mode C) | อนาคต |
| ANALYSIS COMPLETED | มีผล solver ที่ `inputKey` ตรงกับโมเดลปัจจุบัน | **ห้ามแสดง** จนกว่ามี solver |
| DESIGN COMPLETED | มีผลออกแบบที่ไม่ OUTDATED | **ห้ามแสดง** จนกว่ามี design engine |
| ENGINEER VERIFIED | วิศวกรผู้มีสิทธิ์ลงนาม (บันทึกผู้ตรวจ วันที่ revision) | อนาคต |

- ระดับคำนวณตอนอ่าน (derived) ไม่เก็บในไฟล์ · แสดงพร้อมรายการที่ทำให้ยังไม่ถึงระดับถัดไป
- ทุกโมเดล demo/acceptance แสดง **DEMONSTRATION MODEL · NOT FOR CONSTRUCTION · NOT STRUCTURALLY VERIFIED** (มีแถบ "DEMONSTRATION MODEL — NOT FOR CONSTRUCTION" แล้วใน title bar ของ demo — ต้องเพิ่มข้อความที่สาม)
- วัสดุ SAMPLE (D-10): ระดับสูงสุดที่ผลศึกษาได้แสดงพร้อมลายน้ำ "SAMPLE — ไม่ใช่ข้อมูลรับรอง"
