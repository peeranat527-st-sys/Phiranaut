# ANALYTICAL MODEL ARCHITECTURE — ข้อเสนอ (ยังไม่พัฒนา)

> ข้อเสนอสำหรับ Founder / ChatGPT ทบทวน · ไม่มีโค้ดในรอบนี้ · ไม่เริ่ม Package 02 · ไม่มี solver

## ปัญหา
ปัจจุบันไฟล์ `.cvp.json` เก็บ **physical model** (ชิ้นส่วนตามที่ก่อสร้าง: เสา คาน พื้น ฐานราก โครงหลังคา) พร้อม offsets, cardinal point, level offsets · `future.*` มีโครงข้อมูล load และ release แต่ยังไม่มีการแยกชัดว่า solver จะเห็นอะไร
ผลของการไม่แยก: การแบ่งคานเพื่อโครงหลังคา (M-02, M-04) ต้องแก้ physical model โดยตรง ทำให้ข้อมูลที่อ้างชิ้นส่วนเสี่ยงหาย

## ข้อเสนอ: 3 ชั้น
| ชั้น | ใครแก้ | เก็บในไฟล์ | เนื้อหา |
|---|---|---|---|
| **Physical model** | ผู้ใช้ | ใช่ (ปัจจุบัน) | ชิ้นส่วนจริง, หน้าตัด, วัสดุ, provenance |
| **Load model** | ผู้ใช้ | ใช่ (`future.load*` → ย้ายเป็น `loads`) | load cases/combinations, load อ้าง **physical member + ตำแหน่งสัมพัทธ์ 0..1** |
| **Analytical model** | สร้างอัตโนมัติ (derived) | ไม่ (cache ได้) | node/element สำหรับ solver: แบ่ง element ที่จุดตัด, rigid link จาก offsets, release, support |

### หลักการ
1. Analytical model สร้างจาก physical + load model ทุกครั้ง (pure function, deterministic) → ไม่มีข้อมูลขัดกัน
2. การแบ่ง element เพื่อวิเคราะห์ทำในชั้น analytical จึงไม่ต้องแบ่ง physical member — แก้ปัญหา M-02 / M-04 ที่ราก
3. load อ้างตำแหน่งสัมพัทธ์บน physical member → mapping ไป element รักษาแรงลัพธ์และโมเมนต์ (ตรวจได้ด้วยเทสต์ conservation)
4. ทุก element มี `sourceMemberId` และช่วง `[s0, s1]` เพื่อ map ผลกลับ physical member
5. Python engine เป็นผู้สร้าง analytical model หลัก (TS แสดงผล) · contract test เทียบสองภาษาเหมือน schema

### คำถามที่ต้องให้ Founder ตัดสิน
- ตัวสร้างหลังคาควรเลิกแบ่งคานชายคาเดิมหรือไม่ (เปลี่ยนเป็นจุดต่อ analytical) — กระทบ ADR-028 ต้องมี ADR ใหม่
- พื้น: load area กระจายลงคาน (ADR เดิม) หรือ shell element ในอนาคต
- rigid offsets: ใช้ rigid link หรือ end-offset ใน element stiffness

## ความเสี่ยง
- เปลี่ยน schema (`future` → `loads`) ต้อง bump version + migration + Founder อนุมัติ
- ต้องมีตัวอย่างตรวจมือ (คานช่วงเดียว, โครงข้อแข็ง 2 ช่วง, โครงถัก) ก่อนเขียน solver ตาม AGENTS.md
