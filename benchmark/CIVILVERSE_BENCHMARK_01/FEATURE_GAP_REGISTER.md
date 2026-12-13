# FEATURE GAP REGISTER — CVP-BM-001 (Part 18)

รายการในเอกสารนี้คือความสามารถที่**ยังไม่ได้พัฒนา** ไม่ใช่ bug (ดู `BUG_REGISTER.md` สำหรับ bug)
ระดับที่ใช้: MAJOR = สร้างโมเดลส่วนสำคัญไม่ได้หรือขาดข้อมูลจำเป็น · UX = ความสะดวก · FUTURE = นอกขอบเขตปัจจุบัน

| ID | ระดับ | Feature ที่ขาด | ผลกระทบใน Benchmark | หลักฐาน |
|---|---|---|---|---|
| FG-01 | MAJOR | บันได / พื้นเอียง (stair object, inclined slab) | v1: สร้างได้แค่คานชานพัก; v2: ใช้คานเอียง ST1 แทนท้องบันได (ไม่มีลูกตั้ง/ลูกนอน, ต่อโครงไม่ได้) — STAIR_ADDENDUM_V2 | MODEL_ASSUMPTIONS C, A-301 |
| FG-02 | MAJOR | ผนัง (wall object, line load ของผนัง) | ไม่มี wall load path; BM-19 ทำไม่ได้ | Model › Wall = Coming Soon |
| FG-03 | MAJOR | กำหนด support/restraint และแก้ end release | ไม่มีจุดรองรับ; BM-15/16 ทำไม่ได้ | Properties "(Package 02)" |
| FG-04 | MAJOR | Divide/Split/Join member และเชื่อมคานฝากอัตโนมัติ | คานรอง/ชานพัก 5 ตัวลอย; BM-17 ทำไม่ได้ (เชื่อมกับ BUG-05) | MODEL_CONNECTIVITY_AUDIT §4 |
| FG-05 | MAJOR | Loads (DL/LL/wind/seismic), load combination | PROPOSED_LOAD_SCHEDULE อยู่นอกโปรแกรม | Assign › Loads = Coming Soon |
| FG-06 | MAJOR | แก้พารามิเตอร์หลังคาที่สร้างแล้ว (pitch, overhang, spacing) / regenerate / ลบเป็นกลุ่ม | BM-08 ทำไม่ได้ | BM-08 error "มีชิ้นส่วน C-043 อยู่ที่ตำแหน่งดั้งแล้ว" |
| FG-07 | MAJOR | Section properties (Ix, Iy, J, S, r, G) และการแสดงพื้นที่หน้าตัด | ENGINEERING DATA COMPLETE = FAIL | MATERIAL_AND_SECTION_AUDIT |
| FG-08 | FUTURE | Solver, self weight, design, drawings, quantity takeoff/BOQ | ANALYSIS/DESIGN = NOT IMPLEMENTED | เมนู Coming Soon |
| FG-09 | UX | Move แบบยืด member ที่ต่ออยู่ (stretch) | BM-06 เสาหลุดจากคาน | BM-06 |
| FG-10 | UX | Rotate / Mirror / Array / Trim / Extend / Offset / Match properties | ทำงานซ้ำด้วย command หลายบรรทัด | USER_WORKFLOW_AUDIT |
| FG-11 | UX | Layer, isolate selection, hide selection | ดูเฉพาะบางส่วนได้แค่ตามประเภท/ชั้น | |
| FG-12 | UX | Relative coordinate / temporary dimension | ต้องคำนวณพิกัดเอง | |
| FG-13 | FUTURE | Footing → support condition / reaction link; กำลังเข็ม | BM-21 สร้าง footing ได้แต่ไม่มีผลต่อโครงบน | BM-21 |
| FG-14 | FUTURE | field cube/cylinder ของคอนกรีต, วัตถุเหล็กเสริม (ขนาด, พื้นที่, มวล/ม.) | MATERIAL audit = MISSING | |
| FG-15 | FUTURE | วัตถุระดับดิน (reference ground) | ระดับ −0.45 บันทึกนอกโปรแกรม | S-02 |
| FG-16 | FUTURE | Floor diaphragm / slab-to-beam load distribution | Floor load path = UNSUPPORTED | LOAD_PATH_AUDIT |
| UX-01 | UX | เปิดครั้งแรกโหลด Demo และถามกู้ autosave ทุกครั้งที่ reload (= BUG-10) | | |
| UX-02 | UX | หลังสร้าง story แล้ว Active Story = ไม่มี | ต้องคลิกตั้งเองก่อนวาด | build stage 01–02 |
| UX-03 | UX | Message log เก็บแค่ 200 รายการ | ข้อความช่วงต้นของ stage ยาวหายไป | |
| UX-04 | UX | ไม่มี preset มุมมองด้านหลัง/ด้านขวา | `3D-Rear.png` ต้องหมุนด้วยเมาส์ | |
| UX-05 | UX | Elevation 2D แสดงเฉพาะ member ในระนาบ grid (ไม่มี projection ทั้งอาคาร) | หลังคาไม่ปรากฏใน `Front-Elevation.png` | |
