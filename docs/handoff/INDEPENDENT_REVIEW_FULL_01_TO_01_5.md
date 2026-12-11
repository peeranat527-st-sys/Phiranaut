# CIVILVERSE PRO — Independent Review ของ Package 01 ถึง 01.5

ตรวจเมื่อ 2026-12-11 · `feature/package-01-5-closeout` · `868e867974598fc49fe4dcb20b26654e601c17e9`

**ผลพิจารณา: Request changes** พบ **2 Critical, 6 Major, 6 Minor** ควรปิด Critical ก่อนนำ core ไปใช้กับโมเดลอาคารใน Package 01.6 ข้อแรกทำให้โมเดลผิดเรขาคณิตผ่าน Validation และออกรายงานปริมาณได้ ข้อที่สองทำให้ Merge ทิ้งค่าคาน v4 โดยไม่มีการตัดสินใจจากผู้ใช้

อ่าน AGENTS, DEVELOPMENT_STATUS, ARCHITECTURE (ADR-001 ถึง ADR-024), DATA_SCHEMA และ REVIEW_REQUEST_PACKAGE_01_5 ก่อนตรวจ implementation ปัจจุบัน และใช้ FIX_RESPONSE ของ 01.1/01.2 ประกอบการทบทวน regression ตรวจทั้งเส้นทางเปิดไฟล์ แก้โมเดล คำนวณ แสดงภาพ สรุปปริมาณ และ undo/redo การทำซ้ำด้านล่างใช้ไฟล์สำเนาของ `samples/demo-project.cvp.json` หรือ fixture ชั่วคราว รายงานนี้เป็น diff เอกสารไฟล์เดียว

## ผลคำสั่งจริง

Cloud Linux, Node 24.22.3, npm 11.19.1, Python 3.12.14, Chromium 159 ของ Playwright ติดตั้งด้วย `npm ci`, `npx playwright install chromium` และ `uv pip install -e '.[test]'` ใน venv ของ engine คำสั่ง Python ใช้ path ของ Linux ตามสภาพแวดล้อม

| ตำแหน่ง | คำสั่ง | ผลจริง |
|---|---|---|
| `web` | `npm test` | ผ่าน 157/157 ทั้ง 11 ไฟล์ มีคำเตือน Three CJS deprecated |
| `web` | `npx tsc -b` | ผ่าน exit 0 |
| `web` | `npm run e2e` | รอบแรก 9 ผ่าน / 2 ล้ม รอบรันซ้ำทั้งชุด 11/11 ผ่าน ดู m04 |
| `web` | `npm run e2e -- --grep 'select a member in the 3D\|click the work plane'` | รันซ้ำสองเคสที่ล้ม ผ่าน 2/2 |
| `engine` | `.venv/bin/python -m pytest -q` | ผ่าน 122/122 มี Starlette TestClient deprecation 1 รายการ |
| `web` | `npm run build` | ผ่าน 694 modules, chunk three 742.50 kB, Viewport 28.64 kB |

รัน probe ชั่วคราวเพิ่มเติม 3 เคสบน TS และตรวจ fixture เดียวกันใน Python สำหรับ migration, ปริมาณ, merge และ Save As ผลเหล่านี้ใช้ยืนยันพฤติกรรมปัจจุบันตามรายการด้านล่าง แยกจากจำนวนเทสต์มาตรฐาน GitHub Actions ระบุ head ตรงกับ SHA ที่ตรวจ งาน web รวมขั้น E2E และงาน engine สำเร็จทั้ง run แบบ push และ pull request ตรวจสถานะรายขั้นได้จากสอง run นี้ [CI push](https://github.com/peeranat527-st-sys/Phiranaut/actions/runs/48707705774) · [CI pull request](https://github.com/peeranat527-st-sys/Phiranaut/actions/runs/48707713844)

## Critical

### C01 · Validation และ integrity ใช้ความยาวคนละเส้นกับรูปทรงและปริมาณ

- **ตำแหน่ง:** [TS validation](../../web/src/core/validation/validate.ts#L121-L138), [Python validation](../../engine/civilverse_engine/validate.py#L278-L299), [integrity และ reconcile](../../web/src/core/model/integrity.ts#L74-L83), [ตัวตรวจชิ้นส่วน](../../web/src/core/model/integrity.ts#L100-L113), [ตัวตรวจสมาชิกที่แก้](../../web/src/core/model/integrity.ts#L151-L170), [ความยาวและปริมาตร](../../web/src/core/model/members.ts#L36-L63)
- **ทำซ้ำ:** ใช้คานสี่เหลี่ยม 250×500 มม. หนึ่งชิ้น จุดต่อ `(0,0,0)` และ `(0,0,3000)` โดยตั้ง story/grid ของจุดต่อเป็น null, cardinal 10, level offset `{start:0,end:-2500}` และ end offset `{start:1000,end:0}` เปิด JSON v4 และตรวจทั้งสองฝั่ง ความยาวจริง 500 มม. ความยาวสุทธิ −500 มม. เว็บวาดชิ้นเป็น invalid แต่ TS/Python มี error 0, ผ่าน `assertMemberIntegrity` และทั้งสองสรุปปริมาณเป็น `provisional` เท่ากับ 0 โดยตัดชิ้นออก เครื่องมือแก้ level offset โดยตรงมี guard ของตัวเอง แต่การเปิดไฟล์และ integrity ใช้คนละกติกา
- **กรณีกลับกัน:** จุดต่อห่างแนวราบ 4,000 มม. ยกปลาย 3,000 มม. ความยาวจริง 5,000 มม. ใส่ end offset 4,500 มม. เหลือ 500 มม. ปริมาตร 0.0625 ม³ และ renderer วาด solid ทั้งสอง validator กลับให้ `INVALID_OFFSET` และ block ยอดรวม เว็บปฏิเสธการแก้ผ่าน integrity
- **เกณฑ์ปิด:** ทั้งสองฝั่งตรวจ analytical connectivity และ physical geometry รวม clear length แยกตามความหมาย ใช้เกณฑ์เดียวกันผ่าน open, node/story/grid edit, merge, copy และแก้ offsets ต้องรายงาน error เมื่อ physical line ยุบ ออกนอกช่วงตัวเลข หรือ clear length ≤ 0 เพิ่ม contract สำหรับกรณีสั้นลง/ยาวขึ้นและพิกัดสุดขอบ

### C02 · Merge Preview ทิ้งค่า level offset, cardinal และ usage ของคาน v4

- **ตำแหน่ง:** [memberDifferences](../../web/src/core/model/nodes.ts#L173-L190), [preview](../../web/src/core/model/nodes.ts#L213-L220), [merge เลือกตัวแรก](../../web/src/core/model/nodes.ts#L252-L280)
- **ทำซ้ำ:** สร้างคาน B1 จาก A(0,0,0) ถึง B(4000,0,0) และ B2 จาก A′(0,0.5,0) ถึง B ใช้ merge tolerance 1 มม. ให้ type, section, material, rotation, end offsets และ metadata เหมือนกัน B1 ใช้ cardinal 10 และ level offsets 0 ทั้งคู่ ส่วน B2 ใช้ cardinal 8, level offsets 250/1000 มม. และ override `cantilever` เรียก `previewMerge` จะมี duplicate group แต่ `memberConflicts=[]` แล้ว `mergeDuplicateNodes` เก็บ B1 และลบ B2 โดยไม่ขอให้เลือก Probe ผ่าน store พบ undo คืน B2 พร้อมค่าครบ และ redo ลบอีกครั้ง
- **เกณฑ์ปิด:** Preview ระบุความต่างของค่า v4 และบังคับเลือกเมื่อรูปทรงหรือ usage ต่างกัน รวมกรณีคานสลับปลายและการเทียบแนว cardinal ที่สัมพันธ์กับ local axes

## Major

### M01 · Properties และ Member Schedule/CSV แสดงปริมาตรจาก geometry ที่ Validate ว่าผิด

- **ตำแหน่ง:** [memberVolume](../../web/src/core/model/members.ts#L48-L63), [Properties](../../web/src/ui/Properties.tsx#L89-L110), [schedule/grouping](../../web/src/core/model/modeling.ts#L193-L217), [dialog และ CSV](../../web/src/ui/Dialogs.tsx#L349-L384)
- **ทำซ้ำ:** คานยาว 4,000 มม. หน้าตัด 250×500 มม. และ `offsets.start=-100` ใน JSON v4 ทั้งสอง validator แจ้ง error และ block ยอดรวม แต่แถว schedule ได้ 512,500,000 มม.³ (0.5125 ม³) เพราะลบ offset ติดลบแล้วได้ 4,100 มม. Properties และ CSV อ่านผลเดียวกัน การนำเข้าคานคู่ที่มี endpoint เหมือนกันยังสะสมปริมาตรซ้ำได้ในกลุ่ม ตารางมีหมายเหตุว่าเป็นปริมาณโมเดลและยังไม่หักส่วนซ้อน ส่วน CSV มีแต่หัวข้อและตัวเลข
- **เกณฑ์ปิด:** Properties/ตาราง/CSV ระบุ invalid หรือ blocked เมื่อ geometry ใช้คำนวณไม่ได้ และมีสถานะ provisional กำกับปริมาณที่คำนวณได้จากโมเดล สอดคล้องกับ M01 เดิมและกติกาข้อ 5

### M02 · Cardinal 11 แสดงชื่อ shear centre ทั้งที่ใช้ค่าจำลอง

- **ตำแหน่ง:** [ป้ายชื่อ cardinal](../../web/src/core/model/modeling.ts#L27-L34), [ตัวเลือก UI](../../web/src/ui/Properties.tsx#L159-L163), [สูตรและ fallback](../../web/src/core/model/physical.ts#L25-L36), [envelope เหล็ก](../../web/src/render/memberSpec.ts#L33-L50)
- **ทำซ้ำ:** ใช้หน้าตัด Channel เช่น h=300, b=100, tw=6, tf=10 มม. กับคาน แล้วสลับ 10 → 11 ตัวเลือกและไฟล์บันทึกว่า 11 แต่ตำแหน่ง outline ไม่ขยับ เพราะคืน shift [0,0] สำหรับทั้งสองค่า และยังไม่มีผลคำนวณ centroid/shear centre ของหน้าตัดนี้ การเขียนว่า section properties เป็น Pending ใน Library ไม่ได้แจ้งสถานะของตัวเลือกที่กำลังใช้กับคาน
- **เกณฑ์ปิด:** แสดง Pending หรือหยุดใช้ผลจัดวางที่ต้องอาศัย centroid/shear centre จนมีค่าที่คำนวณได้ ป้ายและไฟล์แยกความหมายของ envelope ออกจากหน้าตัดจริง

### M03 · Copy to Stories ใช้ไม่ได้กับปลายต่ำกว่าชั้นล่างสุด และอาจซ่อนสำเนาจากตัวกรองชั้น

- **ตำแหน่ง:** [reference และ target check](../../web/src/core/model/modeling.ts#L120-L164), [copy และกำหนด node/story](../../web/src/core/model/members.ts#L378-L407), [storyRefs](../../web/src/core/model/members.ts#L290-L293), [Active Story filter](../../web/src/render/Viewport.tsx#L419-L432)
- **ทำซ้ำ:** ชั้นต่ำสุด 0 มม. เลือกชิ้นส่วนระหว่าง Z=−500 และ +500 มม. ที่จุดต่อทั้งสองอยู่นอกชั้น แล้ว Copy to Stories ฟังก์ชัน `copyReference` ปฏิเสธเพราะไม่มีชั้นต่ำกว่าปลายต่ำสุด แม้แปลตำแหน่งตามระดับที่ผู้ใช้เลือกได้ ตัวอย่างนี้ตรวจซ้ำด้วย probe อีกกรณี สร้างชั้น 0 และ 3,000 มม. คัดลอกคานจากปลาย Z=0 และ 500 ไปชั้น 3,000 สำเนาจะได้ปลาย Z=3,000 และ 3,500 กับ `storyId=null` ในโหมด Active Story ชั้น 3,000 ตัวกรองซ่อนคานนี้เพราะกำหนดให้ปลายทั้งสองห่างระดับชั้นน้อยกว่า 1 มม.
- **เกณฑ์ปิด:** ให้ระบุชั้นอ้างอิงเมื่อต่ำกว่าชั้นฐาน และกำหนดกติกา ownership ของชิ้นข้ามชั้น/นอกชั้น ทดสอบ offset สัมพัทธ์, snap, ผล per-target และ undo/redo ทั้งชุด

### M04 · Structural Usage ใช้การต่อถึงคานอื่นแทนการไล่เส้นทางไปยังจุดรองรับ

- **ตำแหน่ง:** [usageContext และ classifier](../../web/src/core/model/modeling.ts#L54-L96)
- **ทำซ้ำ:** วางคานสามชิ้นเป็นสามเหลี่ยมเชื่อม node A(0,0), B(4000,0), C(0,3000) ที่ระดับเดียว ไม่มีเสาและ restraint ผลที่ยืนยันด้วย `beamUsage` คือ secondary ทั้งสามชิ้น เพราะแต่ละปลายพบคานตัด แม้กลุ่มไม่มี primary support เลย `restraintId` ที่เป็นสตริงก็ถือเป็น primary โดยไม่ตรวจ reference หรือ DOF
- **เกณฑ์ปิด:** แยกผลจำแนกเชิง topology ออกจาก support ที่ยืนยันได้ กำหนดพฤติกรรมเมื่อเป็นวงจร, reference ขาด หรือรองรับบาง DOF และให้ usage override ใช้เฉพาะเจตนาผู้ใช้ UI ปัจจุบันระบุอยู่แล้วว่าจำแนกจากการเชื่อมต่อ

### M05 · Save As ที่เขียนไม่สำเร็จยังเปลี่ยนปลายทางของ Save

- **ตำแหน่ง:** [เลือกและผูก handle](../../web/src/io/fileio.ts#L62-L87), [markSaved](../../web/src/store/store.ts#L207-L223)
- **ทำซ้ำ:** Save ลง A ให้สำเร็จ จากนั้น Save As เลือก B แล้วจำลอง `write()` ของ B ให้ throw เช่น disk full UI ยังอ้างชื่อ A แต่ Save ถัดไปเขียน B โดยไม่เรียก picker อีก Probe ยืนยัน A ถูกเขียน 1 ครั้ง, B ถูกเรียกเขียน 2 ครั้ง, picker ถูกเรียกเพียง 2 ครั้ง
- **เกณฑ์ปิด:** ผูก handle ใหม่หลังเขียนและปิดสำเร็จใน session เดิม และใช้ handle เดิมต่อเมื่อ Save As ล้มเหลว

### M06 · สัญญา unknown fields สูญข้อมูลในเว็บทั้งตอนเปิดและตอนเปลี่ยน preset

- **ตำแหน่ง:** [restoreUnknown](../../web/src/core/model/serialize.ts#L71-L84), [Python extra](../../engine/civilverse_engine/schema.py#L73-L75), [unknown_fields](../../engine/civilverse_engine/schema.py#L391-L403), [Units preset](../../web/src/ui/Dialogs.tsx#L59-L67)
- **ทำซ้ำ:** เพิ่ม top-level `"constructor":"retained"` ใน JSON v4 ฝั่ง TS เปิดได้ แต่ไม่เก็บและรายงาน unknownFields ว่าง เพราะ `k in parsed` เจอ key จาก prototype ฝั่ง Python เปิดได้และรายงาน `constructor` อีกกรณีเพิ่ม `settings.units.vendorUnit` กับ `settings.units.structureLength.vendorFormat` เปิด Units แล้วเลือก preset จากนั้น Save ตัวเลือก preset แทนที่ `units` ทั้งก้อนจึงทิ้งข้อมูลเสริมทั้งสอง
- **เกณฑ์ปิด:** กำหนดนโยบายร่วมสำหรับชื่อ key ที่สงวนไว้ และรักษา extension ของ field ที่แก้ได้ ตลอด open → edit → save → reopen ให้ตรงตาม ADR-013 และ M07

## Minor

| รหัส | ข้อสังเกตและวิธีทำซ้ำ | ตำแหน่ง |
|---|---|---|
| m01 | `meta.projectVersion=9007199254740992` เปิดได้ใน Python แต่ TS ปฏิเสธ จำนวนเต็มใน schema ต้องมีขอบเขตเดียวกันเพื่อให้ไฟล์แลกเปลี่ยนได้ | [TS](../../web/src/core/model/schema.ts#L37-L48), [Python](../../engine/civilverse_engine/schema.py#L55-L70), [ProjectMeta](../../engine/civilverse_engine/schema.py#L136-L146) |
| m02 | เมื่อยกปลายคาน 3,000 มม. จาก span 4,000 มม. Properties และ CSV แสดง Length 4,000 แต่ Clear length เป็น 5,000 เมื่อ end offset เป็น 0 ป้าย Length ไม่บอกว่าเป็น analytical และ viewport ใช้แกน physical ต่างจากแกน analytical ใน Properties อีกกรณีทดสอบ Z ปลายทั้งคู่ 10¹⁶ มม., level offset +1 มม. เท่ากัน ให้ TS คำนวณ 4000.000125 มม. แต่ Python/renderer ให้ 4000 เพราะจัดลำดับคำนวณต่างกัน | [Properties](../../web/src/ui/Properties.tsx#L102-L110), [schedule](../../web/src/core/model/modeling.ts#L198-L207), [TS สูตร](../../web/src/core/model/members.ts#L41-L45), [Python สูตร](../../engine/civilverse_engine/validate.py#L366-L373), [แกน renderer](../../web/src/render/Viewport.tsx#L55-L69) |
| m03 | Perspective sprite ใช้ระยะตรงจากกล้องแทน camera-space depth ป้ายที่เยื้องแกน 45° แต่มี depth เท่ากันจึงใหญ่ขึ้นตามสูตรประมาณ 41% ส่วน Orthographic คิดจาก frustum และ zoom และ sprites ทั้งสองชนิดปิด raycast ในโค้ด อีกกรณี `gridBubbleSize([0,50],[])` ได้ 100 มม. ตาม clamp จึงยังซ้อนใน Top View สำหรับกริดชิด | [labels](../../web/src/render/labels.tsx#L89-L138) |
| m04 | E2E รอบแรกคลิก viewport แล้ว `picked=null` และคลิกวาดคานแล้วยอดยัง 87 จากที่คาด 88 ผ่านทั้งคู่เมื่อรันซ้ำเฉพาะเคส และรอบเต็มครั้งที่สองผ่าน 11/11 Test รอเพียง canvas แล้วคลิกพิกัดสัดส่วนจอ เพิ่มสัญญาณ scene พร้อม, จุดคลิกจาก world→screen และ assert ID/ตำแหน่งปลายที่คาด | [select](../../web/e2e/modeling.spec.ts#L33-L52), [draw](../../web/e2e/modeling.spec.ts#L69-L77) |
| m05 | ค่าวิวเท่านั้นเปลี่ยนแล้วรอ autosave หรือ reload จะไม่มี snapshot ใหม่ หาก `dirty=false` ทั้ง periodic timer และ beforeunload เช็ก `dirty` อย่างเดียว แม้ `writeAutosave` รองรับ `viewDirty` และ Save ปกติเก็บ view ได้ | [App](../../web/src/App.tsx#L32-L36), [writeAutosave](../../web/src/io/fileio.ts#L229-L234) |
| m06 | ข้อ 7 กำหนดให้รวม factor ใน units แต่ summary ใช้ `vol / 1e9`, legacy ใช้ `gamma * 1000` และ render มี `RENDER_SCALE=1000` ค่าตัวอย่างได้ปริมาณถูกต้องในรอบนี้ ส่วน DATA_SCHEMA ยังระบุ top-level 1 และ sample ปัจจุบัน v3 ขณะที่ source และ sample เป็น v4 | [summary](../../engine/civilverse_engine/validate.py#L403-L412), [legacy](../../web/src/core/model/legacyImport.ts#L96-L107), [transform](../../web/src/core/coords/transform.ts#L15-L23), [schema guide](../DATA_SCHEMA.md#L9-L15), [schema guide v2](../DATA_SCHEMA.md#L185-L189) |

## สรุปการตรวจตามขอบเขต

**Schema และ migration** ทดลอง v1 ของตัวอย่างจริงและ v2/v3/v4 ที่สร้างต่อด้วยรูปแบบข้อมูลของแต่ละรุ่น บันทึก JSON ที่ TS parse แล้วเทียบทั้ง object กับ `model_dump(mode="json", by_alias=True)` ของ Python รวม `unknownFields` และ `migratedFrom` ตรงกันทั้งสี่ชุดสำหรับข้อมูลปกติ v1→v2 เพิ่ม metadata/verification ที่ขาด, v2→v3 จัดหน่วยตาม quantity kind, v3→v4 ใส่ centroid 10, level offset ศูนย์ และ usage null โดยคงค่าที่มีอยู่ คานสร้างใหม่ใช้ 8 และ legacy import ใช้ 10 กรณีที่สัญญาแตกแสดงใน M06/m01 ควรเพิ่ม fixture v3 ที่มีชื่อ extension ชนกับฟิลด์ v4 และยืนยันนโยบายของ migration เมื่อค่าเดิมไม่ตรง type

**หน่วยและ hand checks** ตารางแปลงหลักผูก mm, N, MPa และหน่วย display ของ 15 quantity kinds เหมือนกัน ตัวอย่าง 1 tf = 9,806.65 N, 1 ksc = 0.0980665 MPa และ 1 kN/m = 1 N/mm ตามนิยาม หน้าตัดตัน 250×500 มม. ได้ A=125,000 มม.², Iy≈2.60417×10⁹, Iz≈6.51042×10⁸ และ J≈1.78813×10⁹ มม.⁴ ตาม Roark approximation วงกลมตัน Ø200 มม. ได้ A≈31,415.93 มม.², Iy=Iz≈78,539,816.34 และ J≈157,079,632.68 มม.⁴ คานของหน้า 250×500 ยาว 4,000 มม. ได้ 0.500 ม³ เมื่อยกปลาย 3,000 มม. โดย end offset เป็นศูนย์ ได้ 5,000 มม. และ 0.625 ม³ Cardinal 8 ให้ centroid ต่ำลง 250 มม. สำหรับคานราบ และ 1 ให้ shift +125 ตาม local y และ +250 ตาม local z ทิศถูกสำหรับหน้าตัดตันสี่เหลี่ยม ตรวจแยกข้อยกเว้นช่วงตัวเลขและหน้าตัดยัง Pending ใน C01, M02, m02

**01.2 re-review** C01 gate ทำงานกับ geometry เดิม แต่ตกหล่น physical line ของ v4 ตาม C01 ในรายงานนี้ C02 การย้าย node เฉพาะสมาชิกคง ID/metadata และรายงาน node ที่ต้องเก็บเมื่อ snap ตามเทสต์เดิม C03 Preview เป็นทางเข้าปกติ แต่ค่า v4 ไม่เข้าการเปรียบเทียบ C04 การกัน save จาก session เก่าทำงานตาม regression ส่วน Save As failure พบ M05

**01.2 re-review ต่อ** M01 block ยอดรวมเมื่อ validator มี error แต่มีช่องว่างใน schedule/CSV และ error ที่ validator ไม่พบ M02 unit overflow/underflow ผ่าน regression M03 section overflow ผ่าน แต่ physical overflow ยังหลุด เช่น Z และ level offset เป็น 10³⁰⁸ ทั้งคู่ M04 verification เก็บ snapshot ซึ่งตรวจว่าตรงค่าปัจจุบันได้ M05 เก็บ legacy ID, endpoint order และ axis map ตามเทสต์ M06 undo/redo คง view และ save stamp แต่ autosave ของ view-only พบ m05 M07 เทสต์ edit เดิมผ่าน แต่พบ M06 ของรายงานนี้ m01 generator/allocator และ m02 instancing มี regression ที่ผ่านจริงโดยอาศัยผล performance/FPS ที่บันทึกไว้เดิมสำหรับเครื่องผู้พัฒนา รอบนี้ตรวจ production chunks และรันเทสต์ แต่ยังไม่มีการวัด FPS บน GPU จริง m03 ชุด pytest ตรวจ 413/400/422 ของ API ผ่าน

**กติกาข้อ 5** Run Analysis, RC Design, Loads, Drawing, Quantity Takeoff และ BOQ แสดง Coming Soon และ schema วาง analysis/design/quantity results เป็น null ตรวจเส้นทางนี้ได้จากเมนูและ engine API ซึ่งมี validation/summary และ conversion หน้าตัดเหล็กแสดง Pending และวาด envelope จากขนาดจริง ข้อมูล legacy ที่เติมค่าหรือคำนวณ fc′ ย้อนกลับตั้ง `sample:true` พร้อม source และเครื่องหมาย ≈ ประเด็นที่ต้องแก้คือ shear centre ที่ใช้ fallback โดยไม่มี Pending บนตัวเลือก และตัวเลขปริมาณที่ใช้ geometry ผิดหรือหลุดป้ายกำกับเมื่อ export ตาม M01/M02 [เมนู](../../web/src/ui/actions.ts#L101-L107) · [schema ผลลัพธ์](../../web/src/core/model/schema.ts#L175-L188) · [legacy material](../../web/src/core/model/legacyImport.ts#L96-L115)

## เทสต์ที่ให้หลักฐานไม่พอ

- `expect(generateColumns).toBeTypeOf('function')` ตรวจเพียงว่ามีฟังก์ชัน โค้ดส่วนอื่นของเคสเดียวกันตรวจยอด volume ของ demo จริง ควรเรียก generator ตรงและตรวจ count, offsets และ defaults ที่เกิดขึ้น [Package 01.5](../../web/src/regression/package01_5.test.ts#L198-L204)
- เทสต์หมุน cardinal ใช้ `Math.abs(pl.start[1])` จึงให้ผ่านแม้ shift ผิดเครื่องหมาย ควรตรวจเวกเตอร์พร้อมเครื่องหมายและตำแหน่ง insertion point หลังหมุน [cardinal rotation test](../../web/src/regression/package01_5.test.ts#L113-L119)
- เทสต์ v3 migration ที่ตั้งชื่อว่าเก็บ geometry ตรวจฟิลด์ cardinal/offset และ unknown key ยังไม่เทียบตำแหน่ง mesh, แกน หรือปริมาตรเดิม Contract Python ตรวจ accept, unknown paths, migratedFrom และ units โดยยังไม่เทียบทั้ง object ทุกเคส ส่วน validation contract เทียบผลกับ TS จึงผ่านได้หากทั้งสองใช้เส้นผิดเหมือนกัน ควรเพิ่มค่าคาดหมายจาก manual case และเทียบ JSON ทั้งชุด [TS migration test](../../web/src/regression/package01_5.test.ts#L44-L56) · [Python migration test](../../engine/tests/test_regression_015.py#L20-L35) · [contract](../../engine/tests/test_contract.py#L21-L51)
- Regex ไม่มี `<Html>`, DOM count เป็นศูนย์ และ `labelBox` ผ่าน ยังวัดไม่ได้ว่าป้ายวาดจริง มีขนาดพิกเซลคงที่ หรือคลิกทะลุได้ใน perspective/orthographic ควรตรวจพิกเซลหรือ projected bounds และคลิกจุดที่มีป้ายทับ [unit labels](../../web/src/regression/package01_5.test.ts#L223-L243) · [E2E labels](../../web/e2e/modeling.spec.ts#L179-L202)
- ให้ความสำคัญกับ regression ของ Merge v4 ทั้งทิศเดียวและสลับปลาย, การแก้ node ให้ physical line ยุบ, copy ชิ้นต่ำกว่าฐานและชิ้นนอกระดับ แล้วตรวจ apply/undo/redo, Save As ที่ล้มเหลว, CSV ของโมเดลผิด และ precision/finite parity ชุดเดิมยังให้ความมั่นใจได้กับ workflow ปกติ แต่กรณีเหล่านี้มีผลโดยตรงต่อการใช้งานเฟสถัดไป

## ความพร้อมเฟสถัดไป

| เฟส | พื้นฐานที่ใช้ต่อได้ | เงื่อนไขก่อนรับงาน |
|---|---|---|
| 01.6 เสาเข็ม ฐานราก ตอม่อ คานคอดิน | พิกัด Z นอกระดับชั้น, member ที่ใช้ node ร่วม, คานพร้อม offset และ validation pipeline | ปิด C01/C02 และตัดสิน reference สำหรับปลายเข็มต่ำกว่าชั้นฐานตาม M03 กำหนดชนิดเข็ม/ฐานราก, การอ้าง pile-cap/หัวเข็ม, จุดถ่ายแรงและแนวแกน, ปริมาตรแต่ละชิ้นและการนับซ้ำ |
| 01.7 พื้นบนดิน/บนคาน | กริด ชั้น หน่วยพื้นที่/ปริมาตร และ schema ที่เพิ่มรุ่นได้ | เพิ่ม polygon/ช่องเปิด, ความหนา/ระดับ, ตรวจ self-intersection กับช่องเปิดนอกขอบ, ความสัมพันธ์กับขอบรองรับ และทิศถ่ายน้ำหนักก่อนทำ analytical mapping ใช้ hand check พื้นที่สุทธิ × ความหนา |
| 01.8 โครงหลังคา | คานลาดด้วย level offsets และ insertion point, analytical nodes แยกจาก physical geometry | แก้ geometry/integrity และแกนให้ใช้ได้ทั้งสองเส้น ระบุ behaviour ของ cardinal สำหรับหน้าตัดเหล็กไม่สมมาตร รวมทิศจันทัน/แป, joint connectivity และ end releases ในสัญญาข้อมูล ทดสอบปริมาณและแนวแกนด้วยชิ้นงานลาดและหมุน |
| 01.9 → Package 02 | มีที่รองรับ schema ของ load, release และ boundary condition | ก่อนเปิดการวิเคราะห์ ให้ตรวจ references/DOF ของรายการสำรองและนิยาม rigid link จากจุดต่อไป physical line ตาม ADR-022 เพิ่มโมเดลบ้านจากเข็มถึงหลังคาพร้อมค่าตรวจมือและสถานะผลวิเคราะห์ที่ตรวจสอบย้อนกลับได้ |

เลือกให้ default 8 ใช้กับคานใหม่และคง 10 เมื่อ migrate ตาม ADR-022 ได้ต่อ หากเพิ่มคำสั่งเปลี่ยนทั้งโมเดลภายหลัง ควรแสดงตัวอย่างผลเปลี่ยนระดับจริงก่อน commit และย้อนกลับได้ใน undo เดียว ส่วน cardinal สำหรับเสาให้พิจารณาพร้อม schema ของฐานรากและจุดถ่ายแรง เพื่อให้ความเยื้องศูนย์มีความหมายเดียวกันในภาพ โมเดล และการวิเคราะห์
