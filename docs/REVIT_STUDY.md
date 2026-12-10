# REVIT_STUDY — สรุปการศึกษาแนวทางโมเดลโครงสร้างของ Revit Structure

> ศึกษาจากคู่มือออนไลน์ (Autodesk Help และบทความสอน) เพื่อนำ **แนวคิด** มาปรับปรุง CIVILVERSE PRO
> ไม่ได้คัดลอกหน้าตา ชื่อไฟล์ หรือโค้ด ไม่ได้เปิดโปรแกรม Revit (เครื่องนี้ license/sign-in ใช้งานไม่ได้)
> วันที่ศึกษา: 2026-12-10

## 1. ลำดับการโมเดลที่คู่มือส่วนใหญ่แนะนำ
1. Levels และ Grids ก่อนเสมอ ให้ทุกองค์อาคาร snap และอ้างอิงตามได้
2. เสาที่จุดตัดกริด (At Grids เลือกหลายจุดตัดพร้อมกัน)
3. คาน (On Grids สร้างคานตามแนวกริดระหว่างเสาที่พบ)
4. พื้น, ฐานราก, ผนัง
5. Section, Schedule, Sheet

**CIVILVERSE:** ลำดับนี้ตรงกับของเราอยู่แล้ว (Grid → Story → เสาทุกจุดตัด → คานตามกริด) **คงไว้**

## 2. สิ่งที่ Revit ทำ และสถานะในโปรแกรมของเรา

| แนวคิดใน Revit | สรุปจากคู่มือ | CIVILVERSE | สถานะ |
|---|---|---|---|
| Base / Top Level + Offset ของเสา | เสาผูกกับระดับล่างและบน มี offset จากระดับ | `baseStoryId` / `topStoryId` ผูกกับ Story, แก้ระดับชั้นแล้วจุดต่อเลื่อนตาม | มีแล้ว (ยังไม่มี offset) |
| Start / End Level Offset ของคาน | ปลายคานแต่ละข้างเลื่อนจากระดับอ้างอิงได้ | — | เสนอทำ (ต้องแก้ schema) |
| y / z Justification | เลื่อนรูปทรงจริงเทียบกับเส้นอ้างอิง (Left/Center/Right, Top/Center/Bottom) | — | เสนอทำ (ต้องแก้ schema) = Cardinal point ของ ETABS |
| Structural Usage | Revit จำแนก Girder / Joist / Purlin / Other อัตโนมัติจากสิ่งที่รองรับ, override ได้ | **Package 01.4:** จำแนกอัตโนมัติ Girder / Secondary / Cantilever / Unsupported | ทำแล้ว (ยังไม่มี override) |
| Paste Aligned to Selected Levels | คัดลอกองค์อาคารไปหลายชั้นพร้อมกัน เลือกชั้นจากรายการ | **Package 01.4:** Copy to Stories | ทำแล้ว |
| Select All Instances (Visible in View / In Entire Project) | เลือกทุกชิ้นที่เป็น type เดียวกัน | **Package 01.4:** ชนิด + หน้าตัดเดียวกัน ทั้งโครงการ / ชั้นเดียวกัน | ทำแล้ว |
| Schedules / Material Takeoff | ตารางองค์อาคาร เลือก field, group/sort, รวมปริมาตร | **Package 01.4:** Member Schedule + สรุปตามหน้าตัด + CSV | ทำแล้ว (ยังเลือก field เองไม่ได้) |
| Type / Instance properties | ขนาดเป็นของ Type, การวางเป็นของ Instance | Section = type, Member = instance | มีแล้ว คงไว้ |
| Physical ↔ Analytical model | โมเดลวิเคราะห์แยกจากโมเดลจริงแต่เชื่อมกัน (Revit 2023+ ใช้ association) | แยก physical/analytical ตั้งแต่ ADR-004 | มีแล้ว คงไว้ |
| Beam System | วางคานรองในพื้นที่ปิดตามระยะห่าง (one-click / sketch) | — | เสนอทำหลังมี Slab |
| Cutback / Join | ตัดปลายคานชนเสา/คานในมุมมองละเอียด | ใช้ rigid end offset แทนในเชิงวิเคราะห์ | ยังไม่จำเป็น |
| Plan views ต่อระดับ + View Range | ทำงานในแปลนทีละชั้นเป็นหลัก | มี Top view + filter ชั้น | เสนอทำ 2D Plan view |

## 3. สิ่งที่ตั้งใจไม่ทำตาม Revit
- **Select by category ต้องผ่าน type:** Revit เลือกได้ตาม type ทีละ type เท่านั้น ของเราเลือกตาม *ชนิด + หน้าตัด* และเลือกจำกัดชั้นได้ ซึ่งตรงงานโครงสร้างกว่า
- **Paste Aligned ที่เกิด offset แปลก ๆ** (รายงานในฟอรัม): ของเราคำนวณจากระดับชั้นตรง ๆ และปฏิเสธชั้นที่ทำให้จุดต่อไม่อยู่บนระดับชั้น แทนการวางแบบลอย ๆ

## 4. ข้อเสนองานถัดไป (ต้องให้ Founder อนุมัติ เพราะแก้ schema)
1. Beam Start/End Level Offset + y/z Justification (Cardinal point)
2. Structural Usage override (เก็บค่าที่ผู้ใช้กำหนดเอง)
3. 2D Plan / Elevation view ต่อชั้น

## แหล่งที่มา
- Autodesk Help — Structural Column instance properties (Base/Top Level, Offset): https://help.autodesk.com/cloudhelp/2026/ENU/Revit-StructEng/files/GUID-5EBA5016-4E9C-4131-BD5B-36FC99A92846.htm
- Autodesk Help — Structural Framing instance properties (Justification, Start/End Level Offset, Structural Usage): https://help.autodesk.com/cloudhelp/2026/ENU/Revit-StructEng/files/GUID-89D4AB0D-4D2E-4391-802E-F8AF478637FC.htm
- Autodesk Help — Place Multiple Columns by Grid: https://help.autodesk.com/cloudhelp/2019/ENU/Revit-Model/files/GUID-87745305-600D-47C8-9BE9-AA4D29301D7A.htm
- Autodesk Help — Place Beams with the Grid Tool: https://help.autodesk.com/cloudhelp/2023/ENU/Revit-StructEng/files/GUID-6EEC6840-13D2-4A45-9220-82B8D1785634.htm
- Autodesk Help — Paste Aligned Elements: https://help.autodesk.com/cloudhelp/2025/ENU/Revit-Model/files/GUID-4E8562EC-38C4-485E-A86D-D459096187AF.htm
- Autodesk Help — Select All Instances: https://help.autodesk.com/cloudhelp/2026/ENU/Revit-WhatsNew/files/GUID-7DF6C28E-72AA-4840-9EFE-81FA501D8543.htm
- Autodesk Help — Select Fields for a Schedule: https://help.autodesk.com/cloudhelp/2023/ENU/Revit-DocumentPresent/files/GUID-F7D48874-EDB0-454B-8E5B-19C551A78978.htm
- Autodesk Help — About Beam to Beam Cutback: https://help.autodesk.com/cloudhelp/2016/ENU/Revit-Model/files/GUID-ABA2701D-F760-4722-853B-75EB6B1F21DC.htm
- Autodesk Help — Analytical model associations: https://help.autodesk.com/cloudhelp/2026/ENU/Revit-StructEng/files/GUID-2CB7C97F-D38A-4A17-9B83-B5BE8E2C2E65.htm
- Autodesk Blog — New Structural Analytical Model in Revit (2023): https://www.autodesk.com/blogs/aec/2023/01/23/structural-analytical-model-automation/
- Autodesk Learn — Working with structural framing (Structural Usage): https://autodesk.com/learn/ondemand/course/revit-structural-design-cert-prep/unit/1e55y8yl5MjQ9KcZ4lYuJp
- UTA Pressbooks — BIM Chapter 16: Structural Systems: https://uta.pressbooks.pub/buildinginformationmodeling/chapter/chapter-16/
- BIM Associates — Structural Revit Model in Design Development: https://www.bimassociates.com/blog/structural-revit-model-design-development/
- Autodesk Forum — Paste Aligned to Selected Levels offset issue: https://forums.autodesk.com/t5/revit-architecture-forum/paste-aligned-to-selected-levels-command-keeps-adding-random-and/m-p/7836801
