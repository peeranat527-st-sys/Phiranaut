# FOUNDER DECISION REQUIRED — Engineering Foundation Audit (2026-12-13)

> **Founder ตอบ D-01..D-14 แล้วใน Master Prompt 02** — ทะเบียนปัจจุบัน: [FOUNDER_DECISIONS_MASTER_02.md](FOUNDER_DECISIONS_MASTER_02.md) (เอกสารนี้เก็บเป็นประวัติคำถาม)

> Claude Code ไม่ได้ตัดสินเรื่องเหล่านี้เอง · งานที่ไม่ต้องตัดสินทำต่อไปแล้ว

## Decisions
| ID | เรื่อง | ทางเลือก | ข้อเสนอของ Claude Code |
|---|---|---|---|
| D-01 | Merge PR #11, #12 และ branch นี้ | หลัง independent re-review | รอ re-review · branch นี้ base บน PR #12 |
| D-02 | อนุมัติ Roadmap Phase A–H และเลข 01.10–01.15 | อนุมัติ / แก้ลำดับ | ตาม MASTER_DEVELOPMENT_ROADMAP |
| D-03 | ตีความ "กิโลกรัมต่อตารางเมตร" ในกฎกระทรวง ข้อ 11 เป็น kgf/m² (แรง) | kgf/m² (g = 9.80665) / อื่น | kgf/m² และแสดงหน่วยต้นฉบับคู่กัน |
| D-04 | Project Wizard เก็บ occupancy, จังหวัด, ภูมิประเทศ, standards edition ใน project settings | schema v9 | อนุมัติใน 01.15 (หรือเร็วกว่า) |
| D-05 | เพิ่ม display kinds (unitWeight, subgrade, stiffness, …) ใน Units dialog | schema bump | รวมกับ v9 ครั้งเดียว |
| D-06 | Verification 5 ระดับแทน boolean `sample` | schema bump + migration | อนุมัติใน 01.14 |
| D-07 | การแปลงกำลังคอนกรีต cube ↔ cylinder | ห้ามแปลง / ใช้ตัวคูณที่มีเอกสาร | ห้ามแปลงจนกว่าจะมีเอกสาร |
| D-08 | ADR analytical model 3 ชั้น + supports/releases schema | อนุมัติ / แก้ | อนุมัติก่อนเริ่ม 01.10 |
| D-09 | LL ต่ำกว่าขั้นต่ำกฎหมาย | Error (บล็อก) / Warning | Error สำหรับ occupancy ที่ระบุ · Warning ถ้าผู้ใช้ override พร้อมเหตุผล |
| D-10 | วิเคราะห์ด้วยวัสดุ SAMPLE ได้หรือไม่ | ได้ + ลายน้ำ / ไม่ได้ | ได้พร้อมลายน้ำ "SAMPLE" |
| D-11 | R-PIN ยึดบิดทั้งสองปลาย (assumption ปัจจุบัน) | คงไว้ + แสดง / เปลี่ยนเป็นปลายเดียว | คงไว้และแสดงใน Check Model เป็น Info |
| D-12 | งานใน `backup/local-01-5-to-01-11` | port เข้า 01.11/01.12 / ทิ้ง | port (ห้ามลบ branch จนกว่า Founder สั่ง) |
| D-13 | วิธีวิเคราะห์ (ASD vs strength) เป็นค่าโครงการ | — | เก็บเป็นข้อมูลโครงการ ไม่ hard-code (กฎกระทรวง ข้อ 5 อนุญาตหลายวิธี) |
| D-14 | ป้ายระดับชั้นแสดงเป็นเมตรเสมอ (UX-05) | ตามหน่วยแสดงผล / คงเดิม | ตามหน่วยแสดงผล ใน 01.15 |

## เอกสารที่ต้องจัดหา (F-DOC)
| ID | เอกสาร | ใช้กับ |
|---|---|---|
| F-DOC-01 | ประกาศกระทรวงมหาดไทยตามกฎกระทรวง 2566 (ราชกิจจาฯ ประมาณ 30 ส.ค. 2567 ตามแหล่งรอง) | unit weight, วิธีออกแบบ, ข้อ 9/19 |
| F-DOC-02 | มอก. 24 ฉบับเต็ม + มอก. 1228 + มอก. 107 ฉบับที่มีผล | rebar SD, เหล็กขึ้นรูปเย็น, ท่อ |
| F-DOC-03 | รายการมาตรฐาน วสท. ฉบับปัจจุบัน | design (Phase H) |
| F-DOC-04 | มยผ. 1311-50, มยผ. 1301/1302-61 | แรงลม, แผ่นดินไหว |
| F-DOC-05 | ความเห็นกฎหมาย: วันมีผลบังคับของกฎกระทรวง 2566 และการแก้ไขภายหลัง | standards edition |
| F-DOC-06 | วิศวกรผู้ตรวจทานตัวเลขในทะเบียน (ตาราง L, φ, combination) เทียบต้นฉบับ | เปลี่ยน VERIFIED-OFFICIAL เป็น VERIFIED ในโปรแกรม |
