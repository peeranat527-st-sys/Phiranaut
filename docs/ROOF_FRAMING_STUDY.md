# ROOF_FRAMING_STUDY — การศึกษาการโมเดลโครงหลังคาเหล็กใน Revit / Robot Structural Analysis

> ศึกษาจากเอกสารช่วยเหลือและบทความที่เผยแพร่ออนไลน์ (2026-12-11) เพื่อนำ**แนวคิด**มาใช้ ไม่ได้คัดลอกหน้าตา โค้ด หรือข้อความ

## สิ่งที่พบ
| หัวข้อ | Revit | Robot Structural Analysis | นำมาใช้ใน CIVILVERSE (Package 01.9) |
|---|---|---|---|
| โครงถักคืออะไร | Truss = layout ของเส้น top chord / bottom chord / web เส้นเหล่านี้กำหนดตำแหน่งชิ้นส่วนย่อย | สร้างโครงถักด้วย wizard ของโครงสร้าง 2D/3D | `trussLayout()` สร้าง layout 2D ตามบทบาท แล้ววางซ้ำตามระยะห่าง |
| หน้าตัดตามบทบาท | Truss type กำหนด framing type แยก top chord, vertical web, diagonal web, bottom chord | — | เลือกหน้าตัดแยก คอร์ดบน / คอร์ดล่าง / ตัวตั้ง-ตัวทแยง / แป / ค้ำยัน |
| เงื่อนไขปลาย | แต่ละบทบาทกำหนด release เป็น Pinned / Fixed / Bending Moment และควรตรวจ release ก่อนส่งวิเคราะห์ (เสถียรภาพ) | — | ตัวตั้ง ตัวทแยง แป ค้ำยัน = R-PIN (ปล่อยโมเมนต์สองปลาย) คอร์ดต่อเนื่อง และตรวจ `INVALID_RELEASE_REF` |
| ลำดับการโมเดล | — | rafters/trusses → purlins → wall girts & bracing → gable walls | โครงถัก → แป → ค้ำยัน |
| แปกับ analytical model | แบ่งแป (split) ตรงจุดที่ตัดกับจันทัน/โครงถัก เพื่อให้แปเกาะ analytical model | ใช้ offset จัดแนวแปให้ตรงกับจันทัน | แปเป็นชิ้นละช่วง (ระหว่างโครงถัก) วางบนจุดต่อของคอร์ดบน และตั้งแกน local z ตั้งฉากกับผืนหลังคา |
| แผ่นมุงหลังคา | — | Cladding กระจายน้ำหนักแบบ one-way / two-way และตั้งค้ำยันเป็น Ignore ไม่ให้รับน้ำหนักจาก cladding | ยังไม่ทำ — วางแผนใน Package 02 (cladding แบบรับน้ำหนักอย่างเดียว ไม่มี stiffness ถ่ายลงแป ค้ำยันไม่รับ) |
| ชนิดโครงถัก | เริ่มจาก Howe / Pratt แล้วปรับ layout | wizard มีหลายชนิด | Howe, Pratt, Warren, Fink (W), King post ทั้งจั่ว เพิง และคอร์ดขนาน |

## ข้อควรระวังที่พบและวิธีจัดการ
- โครงถักวางพาดคานเดิมกลางช่วง: ใน analytical model ต้องมีจุดต่อ → แบ่งคานเดิมที่จุดรองรับ (`splitBeamsAt`)
- โครงถักที่วางทับคานเดิมในแนวเดียวกัน (โครงถักริมบนคานแนวกริด): ห้ามสร้างคอร์ดล่างซ้อน → ใช้คานเดิมเป็นคอร์ดล่าง
- แปที่แนวชายคาตรงกับคานรัดหัวเสา: ใช้คานเดิม ไม่สร้างซ้อน
- release ทุกปลายของทุกชิ้น (pin-jointed ทั้งหมด) ใน 3D อาจไม่เสถียร จึงให้คอร์ดต่อเนื่องเป็นค่าเริ่มต้น

## แหล่งที่มา
- Autodesk Revit Help — [About Trusses](https://help.autodesk.com/cloudhelp/2016/ENU/Revit-Model/files/GUID-D104E386-E47F-4228-BBE2-7C4260CC22B8.htm), [Sketch a New Truss Family Layout](https://help.autodesk.com/cloudhelp/2026/ENU/Revit-StructEng/files/GUID-84683BC6-D2F8-478D-9B8E-72CFDF4D1499.htm), [Truss type parameters](https://help.autodesk.com/cloudhelp/2014/ENU/Revit/files/GUID-6C040597-63D0-4F10-84E7-A5E5F8B06A75.htm)
- Autodesk — [Checking member releases](https://www.autodesk.com/learn/ondemand/course/create-the-analytical-model-in-revit-for-structural-analysis/unit/3JNT43W5zo2HtD3o5RFQgo)
- MGFX — [Revit 2021 Purlins on Rafter Analytic Workplane](https://mgfx.co.za/blog/building-architectural-design/revit-2021-structures-purlins-on-rafter-analytic-workplane/), [Purlins Array Split to Attach Nodes to Trusses](https://mgfx.co.za/blog/building-architectural-design/revit-2021-purlins-array-split-to-attach-nodes-to-trusses/)
- Autodesk Forum — [Beam system with trusses under a sloped roof](https://forums.autodesk.com/t5/revit-structure-forum/beam-system-with-trusses-under-a-sloped-roof/td-p/10019986)
- Autodesk Learn (Robot) — [Add purlins](https://autodesk.com/learn/ondemand/tutorial/add-purlins)
- Autodesk Support (Robot) — [Load distribution on members for one-way cladding](https://autodesk.com/support/technical/article/caas/sfdcarticles/sfdcarticles/Load-Distribution.html), [Robot help: cladding load distribution](https://help.autodesk.com/cloudhelp/2015/ENU/Robot/files/GUID-FA1CD831-C70E-4407-A85D-3FFCA2C8DB80.htm)
