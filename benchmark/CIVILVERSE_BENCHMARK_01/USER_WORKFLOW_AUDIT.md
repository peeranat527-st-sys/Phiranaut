# USER WORKFLOW AUDIT — CVP-BM-001 (Part 16)

## เวลาและจำนวนขั้นตอน (วัดจริง)
**เป็นเวลาของ Automation ไม่ใช่เวลาผู้ใช้จริง ยังไม่มีการวัดเวลาผู้ใช้จริง: NOT MEASURED** (ต้องให้ Founder ทดลองใน UAT)

| Stage | งาน | เวลา automation (s) | UI actions ของ automation |
|---|---|---|---|
| 01 | Project, units, grid, story, material, section | 11.5 | 120 |
| 02 | GF: ตอม่อ, คานคอดิน, พื้น | 27.8 | 168 |
| 03 | 2F: เสา, คาน, คานรอง, พื้น, opening | 53.1 | 181 |
| 04 | คานชานพัก | 4.3 | 14 |
| 05 | เสา/คานหลังคา + หลังคา 2 ระบบ | 42.9 | 96 |
| 06 | validation / export | 5.4 | 5 |
| **รวม** | | **145.0** | **586** |

นิยาม "UI action" คือการคลิก/กรอก/กดปุ่มหนึ่งครั้งที่สคริปต์ทำ (`logs/build-summary.json`) ส่วนใหญ่ใช้ command line `column`/`beam` ซึ่งเร็วกว่าการคลิกวาด ถ้าวาดด้วยเมาส์ จำนวนคลิกจะต่างออกไป: NOT MEASURED

## Workflow (Part 16)
| ขั้นตอน | ประเมิน | หลักฐาน |
|---|---|---|
| New Project | ใช้ได้ 1 dialog → Grid dialog เปิดต่ออัตโนมัติ (ดี) แต่โปรเจกต์ใหม่ไม่มี material/section/story เลย ต้องสร้างเองทั้งหมด | build stage 01 |
| ตั้งหน่วย | preset 3 แบบ ชัดเจน | `dialog-units.png` |
| Grid | กรอก spacing "4, 4" ได้ + label เอง; grid รองใส่พิกัดลบได้ | `dialog-grid.png` |
| Story | ใช้ได้; **หลังสร้าง Active Story = ไม่มี** ต้องคลิกตั้งเอง (UX-02) | |
| Node | ไม่ได้ใช้เครื่องมือ node โดยตรง | — |
| วาดเสา | `column B 2` สร้างจากชั้นล่างถึง Active Story — เร็ว แต่ node ไม่มี grid ref (BUG-09) | |
| วาดคาน | `beam A 1 B 1` / พิกัด — เร็ว; ปลายที่ตกกลางคานไม่แบ่งคาน (FG-04) | |
| วาดพื้น | dialog polygon (พิมพ์พิกัด) รองรับรูป L ได้ | |
| ช่องเปิด | ใช้ได้; ห้ามแตะขอบพื้น (ต้องใช้ boundary แทน) | |
| บันได | **ไม่มี** | FG-01 |
| หลังคา | Steel Roof generator ทรงพลังมาก (528 ชิ้นใน 2 dialog) แต่แก้ทีหลังไม่ได้ | FG-06, BUG-01/03/04 |
| Support | **ไม่มี** | FG-03 |
| กำหนด / เปลี่ยนหน้าตัด | combobox Column/Beam ก่อนวาด + Properties; เลือกทั้งโครงการ → เปลี่ยนพร้อมกันได้ (BM-01/02/09) | |
| เลือกหลายชิ้น / แก้หลายชิ้น | Shift/Ctrl + "ทั้งโครงการ / ชั้นนี้" ดีมาก | |

## เครื่องมือ
| เครื่องมือ | มี? | หมายเหตุ |
|---|---|---|
| Grid snap / endpoint / object snap | มี (จากโหมดวาดคลิก) — **ไม่ได้ทดสอบโดย automation** (ใช้ command line) | NOT TESTED |
| Midpoint / intersection / perpendicular snap | NOT TESTED / ไม่พบใน UI | ต้องตรวจใน UAT |
| Orthogonal / continuous drawing | NOT TESTED | |
| Coordinate input | มี (command line, Node/Column/Beam by Coordinates) | |
| Relative coordinate / temporary dimension | ไม่พบ | FG-12 |
| Automatic node creation | มี (merge tolerance 1 mm) | |
| Select similar / multiple selection / property assignment | มี | |
| Copy / Move / Copy to Stories | มี | BM-06, BM-11 |
| Rotate / Mirror / Array / Divide / Join / Trim / Extend / Offset / Match properties | **ไม่มี** | FG-04, FG-10 |
| Story management | มี (ตั้ง Active, visible) | |
| Layer management / isolate / hide selection | ไม่มี (มีเฉพาะ visibility ตามประเภท + filter ชั้น) | FG-11 |
| Undo / Redo | มี ถูกต้อง (BM-12) | |
| Keyboard shortcuts | Ctrl+N/O/S/Z/Y, Del, Esc, F (fit) | |
| 2D / 3D synchronisation | Plan/Elevation 2D แสดงข้าง 3D | elevation ตาม grid แสดงเฉพาะ member ในระนาบ grid — หลังคาปั้นหยาไม่ปรากฏ (`Front-Elevation.png`) |

## หน้าจอ
- Ribbon / Menu / Explorer / Properties / Command line / Status bar: ใช้ได้ ไม่มีปุ่มล้นที่ 1600×1000
- Validation panel: ชัดเจน กรองตามระดับได้
- Label: ซ่อนอัตโนมัติเมื่อ member ที่แสดงเกิน 400 ชิ้น พร้อมข้อความอธิบาย (ต้องกรองชั้น)
- Support symbol: ไม่มี (ไม่มี support)
- Message log เก็บแค่ 200 รายการล่าสุด (UX-03)

## ปัญหาที่พบ
| ปัญหา | ระดับ |
|---|---|
| เปิดโปรแกรมใน browser ใหม่ ระบบโหลด Demonstration Model ก่อนเสมอ และเมื่อ reload จะถามกู้ autosave ทุกครั้ง — ผู้ใช้อาจสับสนว่ากำลังดูโมเดลใด | UX-01 |
| ไม่มีมุมมองด้านหลัง (Rear) แบบ preset ต้องหมุนด้วยเมาส์ (`3D-Rear.png`) | UX-04 |
| ลบเสาที่มีคานต่อโดยไม่ยืนยัน | BUG-06 |
| คานฝากดูต่อกันในภาพ แต่จริง ๆ ไม่ต่อ ผู้ใช้เข้าใจผิดได้ (มี warning และ Usage "Unsupported" ช่วยบอก) | FG-04 |
| ไม่พบการกรอกตัวเลขผิดหน่วยในชุดทดสอบ (ช่องแสดงหน่วยกำกับทุกช่อง) | — |
| Console error: 0 | — |
