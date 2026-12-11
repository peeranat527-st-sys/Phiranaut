# CIVILVERSE PRO — ตรวจซ้ำ Package 01 ถึง 01.5

ตรวจ `feature/package-01-5-closeout` ที่ `a931b604867d8b5ee858dd67d0d2ce147d980803` เมื่อ 2026-12-11 เทียบกับเกณฑ์ปิดใน [รายงานเดิม](INDEPENDENT_REVIEW_FULL_01_TO_01_5.md) และ [คำตอบการแก้ไข](FIX_RESPONSE_INDEPENDENT_REVIEW_01_TO_01_5.md)

**ผลพิจารณา Request changes** ปิดได้ 8 ข้อ ผ่านบางส่วน 5 ข้อ และยังปิดไม่ได้ 1 ข้อ เคสคานสั้นและคานยาวของ C01 ผ่านแล้ว แต่ fixture พิกัดเกินช่วงยังทำให้ validation กับภาพขัดกัน ส่วน C02 ตรวจค่าคาน v4 ที่ต่างกันในเคสเดิมได้แล้ว แต่ยังลบคานต่างตำแหน่งโดยไม่มีข้อขัดแย้งให้เลือกเมื่อมุมหมุนต่างกัน 180°

## ผลรันจริง

Cloud Linux · Node 24.22.3 · Python 3.12.14 · Playwright Chromium 159 ใช้ `npm ci`, `npx playwright install chromium` และ `uv pip install -e '.[test]'` ใน venv ของ engine

| ตำแหน่ง | คำสั่ง | ผล |
|---|---|---|
| web | `npm test` | ผ่าน 174/174 ใน 11 ไฟล์ มีคำเตือน Three CJS deprecated |
| web | `npx tsc -b` | ผ่าน exit 0 |
| web | `npm run e2e` | ผ่าน 11/11 ในรอบที่รัน รวมสองเคสคลิก viewport ที่เคยล้ม มีคำเตือน Three.Clock deprecated |
| engine | `.venv/bin/python -m pytest -q` | ผ่าน 134/134 มีคำเตือน Starlette TestClient หนึ่งรายการ ใช้ path ของ Linux |
| web | `npm run build` | ผ่าน |

ทำซ้ำด้วย fixture คานจากการตรวจรอบแรก, probe TypeScript ชั่วคราว 7 กลุ่ม assertion, probe Python บนไฟล์เดียวกัน และ Chromium สำหรับ Properties, Schedule/CSV และ autosave คำว่า “ผ่าน” ใน probe หมายถึง assertion ตรงกับพฤติกรรมที่ระบุ ซึ่งรวม assertion ที่ยืนยันว่าบั๊กยังเกิดได้ เก็บเฉพาะรายงาน Markdown ใน PR

## Critical

### C01 — ผ่านบางส่วน · Validation และ integrity ของเส้นกายภาพ

- **เคสเดิมผ่าน:** คานมีเส้นกายภาพ 500 มม. แต่ end offset 1,000 มม. ให้ `INVALID_OFFSET` ทั้ง TS/Python, integrity ปฏิเสธและปริมาณเป็น blocked คานแนวราบ 4,000 มม. ยกปลาย 3,000 มม. และ end offset 4,500 มม. ผ่าน validation และ integrity เหลือสุทธิ 500 มม. และได้ 0.0625 ม³ ทั้งสองฝั่ง ภาพเป็น solid ยาว 500 มม. เทสต์ collapse และ overflow แบบความยาวเกินช่วงใน repo ผ่านด้วย [TS validation](../../web/src/core/validation/validate.ts#L132-L144) · [integrity](../../web/src/core/model/integrity.ts#L104-L117) · [Python validation](../../engine/civilverse_engine/validate.py#L293-L308)
- **เกณฑ์ finite physical geometry ยังไม่ผ่าน:** ทำซ้ำด้วย fixture เดิม จุดต่อ `(0,0,1e308)` และ `(4000,0,1e308)` ตั้ง level offset เท่ากัน `1e308` ทั้งสองปลาย, end offset ศูนย์, cardinal 10, หน้าตัด 250×500 มม. สูตรผลต่างให้ 4,000 มม. ทั้ง TS/Python ให้ error 0 และยอด provisional 0.5 ม³ แต่พิกัดจริง `1e308 + 1e308` เป็น Infinity ทำให้ renderer จัดสมาชิกเป็น invalid การตรวจ overflow ที่เพิ่มจับกรณีผลต่างความยาวล้น แต่กรณีพิกัดปลายล้นพร้อมกันยังผ่าน ต้องตรวจพิกัดปลายกายภาพและความยาวให้สอดคล้องก่อนเผยแพร่ปริมาณ [TS physical geometry](../../web/src/core/model/physical.ts#L21-L24) · [พิกัดปลาย](../../web/src/core/model/physical.ts#L62-L80) · [renderer](../../web/src/render/memberSpec.ts#L38-L49) · [Python physical length](../../engine/civilverse_engine/validate.py#L375-L385)

### C02 — ยังปิดไม่ได้ · Merge ต้องให้เลือกเมื่อรูปทรงคานต่างกัน

- **เคสเดิมผ่าน:** A′ ห่าง A 0.5 มม., tolerance 1 มม., สองคานไป B เดียวกัน โดยค่า level offset/cardinal/usage ต่างกัน Preview รายงานครบสามค่าและ Merge ปฏิเสธหากยังไม่ได้เลือก เทสต์เทียบการสลับปลายที่ offset และ cardinal สะท้อนซ้าย–ขวาตามทิศและให้รูปทรงเท่ากันผ่าน [ตัวเปรียบเทียบ](../../web/src/core/model/nodes.ts#L173-L210) · [regression](../../web/src/regression/package01_5.test.ts#L319-L339)
- **กรณีที่ยังสูญข้อมูล:** A(0,0,0), A′(0,0.5,0), B(4000,0,0) กำหนดสองคาน A→B และ A′→B ให้ใช้ section 250×500, cardinal 8, offset ศูนย์และ metadata เหมือนกัน ตั้ง rotation ของคานแรก 0 และคานที่สอง π เรนเดอร์กึ่งกลางคานแรกที่ Z=−250 มม. คานที่สองที่ Z≈+250 มม. Preview คืน `memberConflicts=[]` และ Merge เลือกลบคานที่สองเอง เพราะใช้ค่าสัมบูรณ์ของ dot product ของ local z ร่วมกับการเทียบเลข cardinal จึงมองแกนที่ชี้สวนกันว่าเท่ากัน เกณฑ์ปิดต้องเทียบการจัดวางในระบบพิกัดเดียวกัน รวมผลของ local axes, rotation, cardinal และปลายที่สลับ ก่อนอนุญาตให้ลบอัตโนมัติ [การเทียบแกนและ cardinal](../../web/src/core/model/nodes.ts#L180-L198) · [การเลือกสมาชิกที่เก็บ](../../web/src/core/model/nodes.ts#L272-L295)

## Major

| รหัส | ผล | หลักฐานและเงื่อนไขที่ยังเหลือ |
|---|---|---|
| M01 | ผ่าน | ทำซ้ำคาน 4,000 มม. หน้าตัด 250×500 และ end offset −100 มม. Properties/แถว Schedule แสดง Invalid ยอดในหน้าตารางถูกระงับ ไฟล์ CSV จริงมีช่อง Volume ว่าง, Quantity status = invalid และหมายเหตุ provisional เมื่อ geometry ใช้ได้ ตัวป้องกันยอดรวมใช้ผล validation จึงระงับยอดเมื่อมี duplicate error ด้วย กรณีที่ validator ยังตรวจไม่พบอยู่ใน C01 [สถานะรายชิ้น](../../web/src/core/model/members.ts#L63-L83) · [ตาราง/CSV](../../web/src/ui/Dialogs.tsx#L354-L390) |
| M02 | ผ่าน | Channel 300×100, tw=6, tf=10, cardinal 11 ให้ `CARDINAL_POINT_PENDING` และเห็น Pending จริงใน Properties ผลวาดยังเป็น outline ของกรอบพร้อมคำอธิบายตำแหน่งชั่วคราว เทสต์ Python สำหรับ Channel ผ่าน การคำนวณ shear centre จริงอยู่ในเฟสหน้าตัดเหล็ก [TS](../../web/src/core/validation/validate.ts#L121-L123) · [Python test](../../engine/tests/test_regression_015.py#L114-L119) · [Properties](../../web/src/ui/Properties.tsx#L158-L169) |
| M03 | ผ่านบางส่วน | ชั้น 0 และ 3,000 มม. คาน −500/+500 คัดลอกได้แล้วเป็น 2,500/3,500 และ undo/redo คืนจำนวนเดิมได้ คาน 0/+500 คัดลอกเป็น 3,000/3,500 และ owner ของสำเนาเป็นชั้น 3,000 ตรงกับเงื่อนไข Active Story ใน renderer แต่ `fromStoryId` ใช้ได้ที่ core เท่านั้น หน้าต่างแสดงชั้นต้นทางอัตโนมัติและให้เลือกเฉพาะปลายทาง จึงยังไม่ผ่านเงื่อนไขให้ผู้ใช้เลือกชั้นอ้างอิงเองเมื่อสมาชิกอยู่ใต้ฐาน [copy core](../../web/src/core/model/modeling.ts#L150-L184) · [dialog](../../web/src/ui/Dialogs.tsx#L310-L335) · [filter](../../web/src/render/Viewport.tsx#L419-L434) |
| M04 | ผ่านบางส่วน | วงสามเหลี่ยมเดิมที่ไม่มีเสา/จุดรองรับคืน unsupported ทั้งสามชิ้น เทสต์ reference ของ restraint และ DOF แนวดิ่งผ่าน แต่ยังย้อนเส้นทางตัวเองได้ ทำซ้ำด้วย A(0,0), B(4000,0), C(4000,3000), คาน AB และ BC, มี restraint ยึด Uz เฉพาะ A ค่า AB เป็น secondary เพราะนับ BC เป็นจุดรองรับที่ B ทั้งที่เส้นทางจาก BC ถึง restraint ต้องย้อนผ่าน AB เอง เกณฑ์ปิดต้องพิสูจน์เส้นทางรองรับของคานที่ถูกนำมานับโดยไม่นับคานที่กำลังจำแนก [grounded และ support traversal](../../web/src/core/model/modeling.ts#L54-L115) |
| M05 | ผ่าน | จำลอง Save ไป A, Save As ไป B แล้ว `write()` ล้ม, Save อีกครั้ง ผล A เขียน 2 ครั้ง, B เรียกเขียน 1 ครั้ง, picker 2 ครั้ง และชื่อปัจจุบันยัง A จุดผูก handle อยู่หลังเขียนและปิดไฟล์สำเร็จใน session เดิม [save](../../web/src/io/fileio.ts#L72-L97) |
| M06 | ผ่าน | ไฟล์เดิมที่มี `constructor:"retained"` เปิดและรายงาน key ได้ทั้ง TS/Python TS เปลี่ยน preset แล้ว serialize/reopen โดยยังมี `settings.units.vendorUnit` และ `structureLength.vendorFormat` ชุด contract สำหรับ `__proto__` ที่ละทิ้งและรายงาน `(ignored)` ผ่านทั้งสองฝั่ง [TS parse](../../web/src/core/model/serialize.ts#L46-L62) · [preset](../../web/src/core/units/units.ts#L235-L241) · [Python load](../../engine/civilverse_engine/schema.py#L475-L483) |

## Minor

| รหัส | ผล | หลักฐานและเงื่อนไขที่ยังเหลือ |
|---|---|---|
| m01 | ผ่าน | ทำซ้ำ `projectVersion=9007199254740992` ทั้งสองฝั่งปฏิเสธ และยอมรับ 9007199254740991 [Python bound](../../engine/civilverse_engine/schema.py#L55-L72) |
| m02 | ผ่านบางส่วน | ป้าย Properties แยก analytical length / physical clear length / analytical axes และ CSV ระบุ Analytical length เคสเดิม Z=10¹⁶, level offsets +1 เท่ากันทั้งคู่ ให้ 4,000 มม. ตรงกันที่ผลคำนวณ TS, Python และความยาว renderer เพราะชดเชยกัน แต่ renderer ยังสร้างปลายด้วยการบวกก่อน แล้วหาผลต่างจากพิกัดที่ถูกปัดเศษ เช่น ถ้าปลายหนึ่ง offset 0 อีกปลาย +1 มม. ที่ Z เดียวกัน renderer จะเสีย `dz=1` และใช้แกนแนวราบ ส่วนสูตรปริมาณรักษา `dz=1` ไว้ [Properties](../../web/src/ui/Properties.tsx#L103-L112) · [ผลต่างใน core](../../web/src/core/model/physical.ts#L21-L24) · [renderer](../../web/src/render/memberSpec.ts#L38-L45) |
| m03 | ผ่าน | `gridBubbleSize([0,50],[])` ได้ 35 มม. แทน 100 มม. อ่านสูตร perspective พบใช้ camera-space depth แล้ว ซึ่งให้สเกลเท่ากันสำหรับป้ายที่เยื้องแกนแต่มี depth เท่ากันตามเคสเดิม Orthographic และการปิด raycast ตรวจจาก implementation รอบนี้ยังไม่ได้วัด projected bounds ของ sprite ในเบราว์เซอร์ [สเกล, sprite และ bubble](../../web/src/render/labels.tsx#L89-L140) |
| m04 | ผ่าน | Playwright 11/11 ทั้งเคสเลือกสมาชิกและคลิกวาดคานผ่านในรอบมาตรฐาน เปลี่ยนไปใช้ตัวนับเฟรมและจุดคลิกจากการ project พิกัดโลก เทสต์เลือกคานตรวจ ID โดยตรง ส่วนเทสต์วาดคานยังตรวจยอดสมาชิกเพิ่มเป็นหลัก จึงยังไม่ครอบคลุมการยืนยันพิกัดปลายทั้งคู่ [เคสคลิก](../../web/e2e/modeling.spec.ts#L43-L91) · [DEV probe](../../web/src/render/Viewport.tsx#L558-L578) |
| m05 | ผ่าน | Chromium เปลี่ยนเฉพาะ projection ยืนยัน `dirty=false, viewDirty=true` เลื่อนนาฬิกา 31 วินาทีแล้ว localStorage มี projection ใหม่ ล้าง snapshot ชั่วคราวและส่ง beforeunload แล้วได้ projection เดิมคืนใน autosave [timer และ beforeunload](../../web/src/App.tsx#L32-L38) |
| m06 | ผ่านบางส่วน | Python summary ใช้ factor จาก `UNIT_TABLE`, legacy γ ใช้ `toCanonical` และ DATA_SCHEMA ส่วนหัวระบุ v4 แล้ว ตรวจเลขปริมาณจริงได้ 0.0625 ม³ ตามเคส C01 ยังมีข้อความว่าเวอร์ชันมากกว่า 3 ถูกปฏิเสธในหัวข้อ v3 โดยไม่มีคำกำกับว่าเป็นข้อจำกัดในอดีต ส่วน `RENDER_SCALE=1000` ยังทำการแปลง mm↔m ของ viewport นอก units ตาม ADR-003 หากตั้งใจยกเว้น scale ภาพจากกติกาข้อ 7 ให้ระบุขอบเขตนี้ให้ชัด [summary](../../engine/civilverse_engine/validate.py#L417-L421) · [legacy](../../web/src/core/model/legacyImport.ts#L101-L107) · [schema guide](../DATA_SCHEMA.md#L213-L218) · [transform](../../web/src/core/coords/transform.ts#L15-L26) |

ควรตรวจ C02 อีกครั้งด้วยคาน cardinal 8 ที่มี rotation 0/π และตรวจ C01 ด้วยไฟล์ที่พิกัดกายภาพเกินช่วงได้แม้ค่าความยาวยัง finite ก่อนรับ Package 01.5 เคสทั้งสองทำซ้ำได้แม้ชุดเทสต์มาตรฐานผ่านครบ
