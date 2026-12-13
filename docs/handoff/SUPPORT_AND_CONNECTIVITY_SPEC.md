# SUPPORT AND CONNECTIVITY SPEC (สเปก · Package 01.10 · ยังไม่พัฒนา)

> ต้องการ ADR + schema change (D-08) · ไม่มี solver ในรอบนี้ · สเปกนี้กำหนดข้อมูลและการตรวจ ไม่ใช่การวิเคราะห์

## 0. R-PIN — พฤติกรรมปัจจุบัน (Founder D-11: คงไว้ระหว่างตรวจสอบ)
`PIN_RELEASE` (`web/src/core/model/trusses.ts:168`) ปล่อย **My และ Mz ทั้งสองปลาย** · **T (Rx) ยังต่อเนื่อง ส่ง torsion ได้** · N, Vy, Vz ต่อเนื่อง → **ไม่เท่ากับ axial-only truss element** · ห้ามเปลี่ยน R-PIN ทั้งโมเดลแบบเหมารวม · 01.10 ให้วิศวกรกำหนด release ต่อชิ้นตามรายละเอียดรอยต่อจริง และ Check Model แสดงสมมติฐานนี้ (CN-02 Info)
connectivity graph (§4) ตรวจได้เพียงการเชื่อมต่อ ไม่รับรองความเสถียร (ดูสถานะผลตรวจใน LOAD_SYSTEM_AND_LOAD_PATH_SPEC §5)

## 1. DOF convention (ตามที่ R-PIN ใช้อยู่ `core/model/trusses.ts:168`)
ลำดับ 6 DOF: `[ux, uy, uz, rx, ry, rz]` · สำหรับ release ใช้แกนท้องถิ่นของ member: `[N, Vy, Vz, T, My, Mz]` → index 4,5 = My, Mz

## 2. Support (node restraint)
```ts
Support { id, name, fixed: [bool×6] /* global ux..rz */, springs: (number|null)[6] /* translationalStiffness N/mm, rotationalStiffness N·mm/rad */, source: 'user' | 'footing' | 'pile', sourceId: string|null }
```
Preset: FIXED (ทุก DOF), PINNED (ux,uy,uz), ROLLER-Z (uz), FREE · ค่า spring ใช้หน่วยใหม่ใน `units.ts` (translationalStiffness / rotationalStiffness)
- Support จากฐานราก/เข็ม: **เสนอ** ค่าเริ่มต้น PINNED หรือ FIXED ให้ผู้ใช้ยืนยัน · **ห้ามสร้างอัตโนมัติแบบเงียบ** · เก็บ `source: 'footing'` เพื่อแสดงที่มา

## 3. End release
```ts
Release { id, name, start: [bool×6], end: [bool×6], partialFixity?: { start: (number|null)[6], end: (number|null)[6] } }
```
กฎตรวจ (Check Model):
| รหัส | เงื่อนไข | ระดับ |
|---|---|---|
| CN-01 | release T ทั้งสองปลาย → กลไกบิด | Error |
| CN-02 | release ทุกโมเมนต์ทั้งสองปลาย และไม่มีอะไรยึดบิด → ต้องคงยึดบิดอย่างน้อยหนึ่งปลาย (R-PIN ปัจจุบันยึดบิดทั้งสองปลาย = ถูกต้อง แต่เป็น assumption ต้องแสดง) | Info + RV |
| CN-03 | node ที่ทุก member ที่ต่อเข้า release rotation รอบแกนเดียวกัน และไม่มี support ยึด → DOF หมุนของ node ไม่มีความแข็ง (singular) — ไม่ใช่กลไกของโครงสร้างเสมอไป แต่ solver ต้องตัด DOF นั้นออกอย่างชัดแจ้ง | Warning (01.10) · วิธีจัดการตัดสินใน Package 02 |
| CN-04 | release แรงตามแนวแกน N | ไม่อนุญาตใน 01.10 (ต้อง Founder) |
| CN-05 | **R-PIN ไม่ใช่ axial-only member** · โครงถักที่ release โมเมนต์ยังรับแรงเฉือนและบิดได้ — ห้ามรายงานเป็น truss element | ข้อความในรายงาน |

## 4. Connectivity graph
- สร้างกราฟ node–member (รวม slab edge support ภายหลัง)
- ตรวจ: องค์อาคารลอย (component ที่ไม่มี support) → Error · member ที่ปลายไม่ตรง node ภายใน `mergeTolerance` (`schema.ts:63`) → Warning พร้อม preview merge (`nodes.ts:255`) · เสา/คานซ้อนกัน → Error
- ตรวจเสถียรภาพเชิงจำนวน (DOF count) เป็นตัวกรองเบื้องต้น ไม่ใช่การพิสูจน์ — การพิสูจน์ต้องใช้ solver (Package 02+)

## 5. ตัวอย่างตรวจมือ (ต้องแปลงเป็นเทสต์ก่อนเขียนโค้ด)
1. เสาเดี่ยว FIXED ที่ฐาน → component 1 มี support → ผ่าน
2. คานช่วงเดียวบนเสา 2 ต้น release My,Mz ทั้งสองปลาย, ยึดบิด → ผ่าน (CN-02 Info)
3. คานเดียวกันแต่ release T ทั้งสองปลาย → CN-01 Error
4. โครงหลังคาที่วางบนคานแต่ไม่มี node ร่วม (ห่าง 5 mm, tol 1 mm) → Warning ไม่ต่อ
5. โครงที่ไม่มี support ใดเลย → Error ทั้ง component

## 6. Acceptance
ทุกกฎมีเทสต์ TS + Python (parity) · ไม่เปลี่ยนโมเดลอัตโนมัติ · ทุกการแก้ผ่าน preview + undo
