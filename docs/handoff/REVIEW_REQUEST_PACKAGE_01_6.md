# REVIEW REQUEST — Package 01.6 ฐานรากและเสาเข็ม (schema v5)

ถึง: Independent Reviewer (Codex) · Branch: `feature/package-01-6-foundations` → `main`

## ขอบเขต
ADR-025 · CHANGELOG 0.1.6 · `web/src/core/model/foundations.ts`, `validateFoundations` (TS) / `_validate_foundations` (Python), `render/FoundationsView.tsx`, Foundation / Pile As-built dialogs, Properties ของฐานรากและเข็ม

## จุดที่ขอให้ตรวจเป็นพิเศษ
| # | เรื่อง |
|---|---|
| R1 | migration v4 → v5 และ schema ของ `footings` / `piles` ตรงกัน TS/Python |
| R2 | เรขาคณิตของกลุ่มเข็ม 1–6 ต้น, ขนาดฐานรากอัตโนมัติ, การหมุนฐานราก (`toFootingLocal`) |
| R3 | ตำแหน่งตามแบบ vs ตำแหน่งจริง: ทุกการตรวจใช้ `pilePlan` ถูกจุดไหม, ย้าย/หมุนฐานรากไม่แตะ as-built |
| R4 | ค่าเยื้องศูนย์ของกลุ่มเข็ม (เรขาคณิต) และการอ้างอิงตำแหน่งเสา |
| R5 | validation 12 รายการ TS/Python ตรงกัน และระยะ slack 1e-6 มม. ที่ขอบเกณฑ์ |
| R6 | ค่าเกณฑ์ทั้งหมดติดป้ายค่าตัวอย่าง (AGENTS.md ข้อ 5–6) และไม่มีอะไรแสดงเหมือนผลคำนวณแรงในเข็ม |
| R7 | หน่วยใน Foundation / As-built dialog (ค่าเริ่มต้นและการแปลงตามหน่วยแสดงผล) |

## คำถามที่ Founder ต้องตัดสิน
- เกณฑ์ระยะห่างเข็ม ระยะขอบ ค่ายอมให้การเยื้อง และระยะฝังหัวเข็ม จะอ้างมาตรฐานฉบับใด
- ต้องรองรับเข็มเอียง (batter pile) หรือการเยื้องในแนวดิ่ง (ความเอียงจริงของเข็ม) หรือไม่
