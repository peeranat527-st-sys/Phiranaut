# REVIEW REQUEST — Package 01.2 Re-review + Package 01.5

ถึง: Independent Reviewer (Codex)
Branch: `feature/package-01-5-closeout` (ฐาน `main` = `834cdec`, รวม `feature/ci-github-actions`)

## ขอบเขตที่ขอให้ตรวจ
1. **Re-review ของ 01.2** ที่ค้างอยู่ (C01–C04, M01–M07, m01–m03) ดู [FIX_RESPONSE_PACKAGE_01_2.md](FIX_RESPONSE_PACKAGE_01_2.md)
2. **Package 01.5** ทั้งหมด ดู CHANGELOG 0.1.5 และ ADR-022 ถึง ADR-024

## จุดที่อยากให้ตรวจเป็นพิเศษ
| # | เรื่อง | ไฟล์ |
|---|---|---|
| R1 | migration v3 → v4 เหมือนกันทั้ง TS และ Python และไม่เปลี่ยนค่าเดิม | `serialize.ts`, `schema.py` |
| R2 | ทิศของ cardinal point (ซ้าย = −y, บน = +z local) และเครื่องหมายของ shift | `physical.ts` |
| R3 | ความยาว/ปริมาตรคานใช้ physical line ตรงกันทั้งสองฝั่ง | `members.ts`, `validate.py` |
| R4 | Copy to Stories กับจุดต่อนอกระดับชั้น: กติกาเลือกชั้นอ้างอิงและการปฏิเสธ | `modeling.ts` |
| R5 | ป้าย sprite: ขนาดคงที่ทั้ง perspective และ orthographic, ไม่ถูก pick | `render/labels.tsx` |
| R6 | e2e `select a member in the 3D viewport…` ไม่ผ่านใน container Linux ทั้งบน `main` และ branch นี้ ขอผลจาก GitHub Actions | `e2e/modeling.spec.ts` |

## คำถามที่ Founder อาจต้องตัดสินต่อ
- คานใหม่ใช้ cardinal 8 แต่คานจากไฟล์เดิมเป็น 10 ในโมเดลเดียวกันจึงอาจมีทั้งสองแบบ ควรมีปุ่มแปลงทั้งโมเดลหรือไม่
- `cardinalPoint` ยังมีเฉพาะคาน ควรเพิ่มให้เสาด้วยหรือไม่ (เช่น เสาริมอาคารชิดขอบ)
