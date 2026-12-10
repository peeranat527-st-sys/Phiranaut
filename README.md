# CIVILVERSE PRO — Thailand Edition

แพลตฟอร์ม BIM และงานวิศวกรรมโยธา · **Module 02 — Structural Modeling · Development Package 01 (Core Foundation)**

> สถานะ: Package 01 สร้างโมเดลเสาและคานได้เท่านั้น ยังไม่มีการวิเคราะห์โครงสร้าง การออกแบบ แบบก่อสร้าง หรือ BOQ
> เมนูที่ยังไม่พัฒนาจะแสดงเป็น **Coming Soon** และกดใช้ไม่ได้

## โครงสร้าง repository

```
CIVILVERSE-PRO/
├─ web/        React + TypeScript + Vite + Three.js (React Three Fiber) + Zustand  ← โปรแกรมหลัก
├─ engine/     Python + FastAPI + Pydantic (+ NumPy/SciPy) — schema mirror, validation, unit API
├─ samples/    demo-project.cvp.json (Demonstration Model, ใช้เป็น test fixture ทั้งสองฝั่ง)
└─ docs/       ARCHITECTURE, DATA_SCHEMA, MODELING_GUIDE, TEST_REPORT, DEVELOPMENT_STATUS, CHANGELOG
```

## วิธีเปิดใช้งาน

ต้องมี Node.js ≥ 20 (ทดสอบกับ 26.13) และ Python ≥ 3.12 (ทดสอบกับ 3.15)

```powershell
cd web
npm install
npm run dev          # เปิด http://localhost:5173
```

Engine (ไม่บังคับใน Package 01 — โปรแกรมหลักทำงานในเบราว์เซอร์ได้เอง):

```powershell
cd engine
py -m venv .venv
.\.venv\Scripts\python -m pip install -e ".[test]"
.\.venv\Scripts\python -m uvicorn civilverse_engine.app:app --reload --port 8000
```

## การทดสอบ

```powershell
cd web;    npm test            # Vitest: core model, units, coordinates, store (44 tests)
cd web;    npx tsc -b          # typecheck
cd web;    npx playwright install chromium; npm run e2e   # Playwright UI tests (ต้องเปิด npm run dev)
cd engine; .\.venv\Scripts\python -m pytest -q             # Pytest (7 tests)
```

ผลการทดสอบล่าสุดอยู่ที่ [docs/TEST_REPORT.md](docs/TEST_REPORT.md)

## เอกสาร

- [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) — สถาปัตยกรรมและการตัดสินใจ (ADR)
- [docs/DATA_SCHEMA.md](docs/DATA_SCHEMA.md) — schema ไฟล์โปรเจค `.cvp.json`
- [docs/MODELING_GUIDE.md](docs/MODELING_GUIDE.md) — คู่มือใช้งานการสร้างโมเดล
- [docs/DEVELOPMENT_STATUS.md](docs/DEVELOPMENT_STATUS.md) — สิ่งที่เสร็จ ค้าง และข้อจำกัด
- [docs/CHANGELOG.md](docs/CHANGELOG.md)
- [AGENTS.md](AGENTS.md) — กติกาการทำงานร่วมกันระหว่าง Founder, ChatGPT และ Claude Code (ฉบับเสนอ)

## ข้อจำกัดความรับผิดชอบ

ค่าวัสดุและขนาดหน้าตัดในโมเดลตัวอย่างเป็น **Sample Data** สำหรับทดสอบซอฟต์แวร์ ไม่ได้อ้างว่าเป็นไปตามมาตรฐานวิศวกรรมไทย
โมเดลตัวอย่างระบุ **DEMONSTRATION MODEL — NOT FOR CONSTRUCTION** ผลทุกอย่างต้องให้วิศวกรผู้รับผิดชอบตรวจสอบ
