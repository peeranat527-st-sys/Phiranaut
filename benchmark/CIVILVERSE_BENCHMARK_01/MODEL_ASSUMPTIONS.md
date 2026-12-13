# MODEL ASSUMPTIONS — CVP-BM-001

**BENCHMARK MODEL · PRELIMINARY MEMBER SIZES · NOT STRUCTURALLY VERIFIED · NOT FOR CONSTRUCTION**

ทุกข้อในเอกสารนี้เป็นสมมติฐานของ Benchmark เพื่อทดสอบซอฟต์แวร์ ไม่ใช่การตัดสินใจทางวิศวกรรม

## A. วิธีสร้างโมเดล
| # | สมมติฐาน / วิธี |
|---|---|
| A1 | ใช้ UI จริงเท่านั้น ได้แก่ เมนู, dialog (New Project, Grid, Story, Material, Section, Slab, Opening, Column/Beam by Coordinates, Steel Roof), Properties และ Command Line (`column`, `beam`, `select`) ทั้งหมดขับด้วย Playwright (`automation/build-model.mjs`) |
| A2 | ไม่แก้ JSON ไม่เรียก store หรือ internal API และไม่มี Diagnostic Model ในชุดนี้ |
| A3 | ใช้ทาง download / `<input type=file>` ของโปรแกรม โดยลบ `showSaveFilePicker`/`showOpenFilePicker` ใน browser ของ automation เพื่อเลี่ยง dialog ของระบบปฏิบัติการ ทางนี้เป็นทางเดียวกับที่ browser ที่ไม่มี File System Access API ใช้ |
| A4 | export หลังแต่ละ Stage 01–06 เป็น `model/stage-0N.cvp.json` และไฟล์หลักคือ `model/CVP-BM-001.cvp.json` |
| A5 | build รอบแรกสร้างคานโรงจอด P CP→P 1 ซ้อนทับคานระเบียง P 1→P BL (B-042/B-043 ซ้อนกันช่วง y −1.5…0) และ**โปรแกรมไม่เตือน** จึงแก้สคริปต์ให้คานหยุดที่ BL แล้ว build ใหม่ ไฟล์รอบแรกเก็บเป็นหลักฐานที่ `logs/first-build-with-overlap-B042-B043.cvp.json` (BUG-02) |

## B. เรขาคณิตและระดับ
| # | สมมติฐาน |
|---|---|
| B1 | ระบบพิกัด: X ตามแนวกว้าง 8 m, Y ตามแนวลึก 12 m, Z ชี้ขึ้น ด้านหน้า (ถนน) คือ −Y |
| B2 | ระดับหลังฐานราก −1.00 เป็นค่าสมมติ ตั้งเป็น story BASE-SUPPORT เพื่อให้มีตอม่อ C2 ยาว 1.00 m และมี node สำหรับจุดรองรับ Mode A |
| B3 | คานทุกตัววางที่ story line (beam top = SSL ของ story) พื้น GF ใช้ level offset −50 mm (SSL −0.05) พื้นห้องน้ำชั้น 2 และระเบียงใช้ −100 mm |
| B4 | พื้นบนดิน (SOG) หนา 100 mm ได้แก่ โรงจอดรถ −0.15, ชาน −0.10, ลานซักล้าง −0.10 พื้นเหล่านี้อยู่บน story GROUND-FLOOR จึงเกิด warning SLAB_ON_GROUND_ABOVE_BASE 3 รายการ เพราะ BASE-SUPPORT อยู่ต่ำกว่า |
| B5 | พื้น GF เป็นพื้นหล่อในที่ (castInPlace) วางบนคานคอดิน ไม่ใช่ SOG — สมมติตามบ้านจัดสรรที่ใช้พื้นวางบนคาน |
| B6 | ช่องบันไดชั้น 2 อยู่ที่ X 0–2.2 × Y 5–8 โดยพื้น SL-012 เป็นรูป L รอบช่อง ใช้ boundary แทน opening เพราะ dialog ไม่ยอมให้ opening แตะขอบพื้น |
| B7 | ช่องท่อ (shaft) 0.4 × 0.6 m ที่ (7.5, 7.5) ใน SL-013 เป็น opening จริงของโปรแกรม |
| B8 | หลังคาปั้นหยาสร้างด้วย Steel Roof generator ที่ story ROOF-SUPPORT, grid A–C × 1–4, pitch 25°, overhang 0.80 m, ระยะจันทัน/แป 1.0 m, วัสดุ SS400 (SAMPLE) |
| B9 | หลังคาโรงจอดสร้างด้วย Steel Roof generator แบบเพิง (shed) ที่ story SECOND-FLOOR, grid A–P × CP–1, 10°, overhang 0.30 m, axis x |
| B10 | **ความไม่สอดคล้องทางสถาปัตย์ของโมเดลนี้เอง (ไม่ใช่ bug ของโปรแกรม):** overhang 0.30 m ของหลังคาโรงจอดยื่นถึง x = 5.90 ซึ่งล้ำเข้าเขตระเบียงชั้น 2 (x 5.6–8.0) และปลายสูงของหลังคาเพิง (+4.17) อยู่ระดับหน้าต่างชั้น 2 บน grid 1 ต้องให้สถาปนิกทบทวนก่อนใช้เป็นแบบ |
| B11 | หลังคาโรงจอดใช้เสาดั้ง C-045/C-046/C-047 ที่ roof generator สร้างเอง โดย C-045/C-046 ไปซ้อนกับเสา C-031/C-032 (BUG-01) |

## C. บันได (Stage 04)
- v8 **ไม่มี**วัตถุบันไดหรือพื้นเอียง จึง**ไม่ได้สร้างแผ่นบันได** และ**ไม่ใช้พื้นแนวราบแทน** ตามข้อห้ามใน brief
- สร้างเฉพาะคานรับชานพัก B-050 (B1) ที่ +1.60 แนว y = 8 จาก x 0 ถึง 4 ผ่าน Column/Beam by Coordinates ปลายคานแตะเสา C-023/C-024 ที่กลางความสูงแต่ไม่มี node ร่วม (เสาไม่ถูกแบ่ง) คานจึงลอยอยู่ (DISCONNECTED_MEMBER)
- เรขาคณิตบันไดอ้างอิง: ลูกตั้ง 18 ขั้น × 0.178 m, ลูกนอน 0.25 m, 2 flight กว้าง 1.0 m, ชานพัก X 0–2.2 × Y 7–8 (ดู `architectural-reference/A-301_SECTION_STAIR.svg`)

- **v2 (Stage 04B):** เพิ่มบันไดแบบคานเอียงเทียบเท่า ST1 1000×150 (B-591/592/593) และพื้นชานพัก SL-018 +1.60 — รายละเอียดใน `STAIR_ADDENDUM_V2.md`
- **v3 (Stage 04C):** แนวแกนถึงกึ่งกลางชานพัก y 7.5 และขั้นบันได 9+9 ก้อน (R 177.8 / G 222.2 mm, slab 178 mm) — `STAIR_ADDENDUM_V3.md`
- **v4 (Stage 04D):** บันไดต่อกับโครงหลักโดยแบ่งชิ้นส่วนด้วยมือ (Delete + วาดใหม่ผ่าน UI), แถบบันไดต่อข้ามชานพักถึงคานชานพัก — `STAIR_ADDENDUM_V4.md`

## D. คานรอง (คานฝาก)
- ปลายคานรอง B-046 (ขอบช่องบันได y = 5), B-047 (x = 2.2) และ B-048/B-049 (ผนังห้องน้ำชั้น 2) ไปตกกลางช่วงคานหลัก โปรแกรม**ไม่แบ่งคานหลักอัตโนมัติ**เมื่อสร้างคานจากพิกัด และ**ไม่มีคำสั่งแบ่งคาน (split)** ให้ผู้ใช้ จึงต่อไม่ได้ บันทึกเป็น Feature gap FG-04 และผลกระทบอยู่ใน LOAD_PATH_AUDIT
- ไม่สร้าง end release เพิ่มให้คานรอง เพราะไม่มี UI และไม่มีเหตุผลทางวิศวกรรมที่ตรวจแล้ว

## E. วัสดุ (SAMPLE ทั้งหมด — Assign › Material)
| Material | ค่าที่กรอก | ที่มาของค่า (ยังไม่ตรวจกับเอกสาร) |
|---|---|---|
| Concrete fc′ 240 ksc cylinder (SAMPLE) | fc′ 23.536 MPa (= 240 ksc × 0.0980665), E 22 801 MPa, ν 0.2, ρ 2400 | E = 4700√fc′ (รูปแบบ ACI 318 §19.2.2.1b) ใช้เป็นค่าตัวอย่างเท่านั้น ส่วน ν, ρ และ α เป็นค่า default ของ dialog |
| SD40 deformed bar (SAMPLE) | fy 392.27 (4000 ksc), fu 558.98 (5700 ksc), E 200 000 | ชื่อชั้นคุณภาพตาม มอก. 24-2559 (Research Reference) — **UNVERIFIED** |
| SR24 round bar (SAMPLE) | fy 235.36 (2400 ksc), fu 382.46 (3900 ksc), E 200 000 | มอก. 20-2559 (Research Reference) — **UNVERIFIED** |
| Structural steel SS400 (SAMPLE) | fy 245, fu 400, E 200 000, ν 0.3 | ชื่อ grade ตามตลาด/มอก. 1227 — **UNVERIFIED** |

ทุก material มี `sample: true` และ `verification: null` ห้ามนำไปใช้คำนวณจริง

## F. จุดรองรับและฐานราก (Stage 06 — Mode A)
- Superstructure สิ้นสุดที่ node โคนตอม่อ 15 จุด ที่ z = −1.00 (`schedules/supports.csv`)
- v8 **ไม่มี UI กำหนด restraint** (Properties แสดง "Restraint none (Package 02)") ไฟล์จึงไม่มี support เลย
- ข้อเสนอนอกโปรแกรม ซึ่งต้องให้วิศวกรทบทวน: PINNED (UX UY UZ) ที่ 15 node นี้ — เป็น **PROPOSAL เท่านั้น**
- เครื่องมือ Model › Foundation มีอยู่ (สร้าง pile cap หรือ spread footing ที่โคนเสา) แต่ไม่ได้ใช้ในโมเดลหลักเพราะเป็น Mode A ทดลองใช้ในสำเนา BM-21

## G. สิ่งที่ไม่ได้อยู่ในโมเดล
ผนัง (ไม่มีวัตถุ wall), น้ำหนักบรรทุกทุกชนิด (Coming Soon), เหล็กเสริม, ฝ้า/ผิวพื้น, ประตูหน้าต่าง, ระดับดิน, การวิเคราะห์ และการออกแบบ
