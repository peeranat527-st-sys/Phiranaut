# FIX RESPONSE — Codex review ของ PR #10 (Package 01.7)

ตรวจที่ `a582b52` · แก้บน `feature/package-01-7-slabs` (PR #10 เดิม) · Claude Code · 2026-12-11

| # | ระดับ (Codex) | เรื่อง | ผล | สิ่งที่แก้ | Regression |
|---|---|---|---|---|---|
| 1 | Major (P2) | `polygonWithin` พลาดช่วงขอบที่อยู่นอกช่องเปิด เมื่อขอบพื้นผ่านจุดยอดของรอยเว้า → ไม่แจ้ง `SLAB_OVERLAP` นับปริมาณซ้ำ | ✅ | แบ่งขอบของพื้นทุกเส้นที่จุดตัดและจุดยอดของช่องเปิดที่อยู่บนขอบ แล้วตรวจจุดกลางของ**ทุกช่วง** + ห้ามมีจุดยอดของช่องเปิดอยู่ภายในพื้น (TS `slabs.ts`, Python `slabs.py`) | เคสของ Codex → false, `SLAB_OVERLAP`, ปริมาณ blocked · รูปที่พ้นรอยเว้า → true · contract TS↔Python 1 เคส · pytest 1 ข้อ |
| 2 | Major (P2) | Opening dialog สร้างช่องเปิดจากบรรทัดที่อ่านได้ ทั้งที่มีบรรทัดผิด | ✅ | ปุ่มและ handler ปิดเมื่อโหมดพิกัดมี error (Slab dialog เพิ่ม guard ใน handler ด้วย) | e2e: `1,1 / 3,1 / 3,x / 1,3` → ปุ่มถูกปิด |
| 3 | Minor (P2) | เลือกพื้นพร้อมคานแล้วลบ → คานหาย พื้นไม่หาย | ✅ | `deleteSelection` ลบทุกชนิดที่เลือก (จุดต่อ ชิ้นส่วน ฐานราก เข็ม พื้น) ใน transaction เดียว Undo ครั้งเดียวคืนทั้งหมด | vitest ผ่าน store จริง |
| 4 | Major (P1) | `contentKey` ไม่รวม slabs → Undo/Redo แล้ว dirty = false, autosave/confirm ข้าม | ✅ | เพิ่ม `slabs` และ**ข้อเดียวกันของ 01.6: `footings`, `piles`** (ไม่เคยถูกรายงาน) เข้า content key | แก้พื้นอย่างเดียว → Undo → Redo ยัง dirty |
| 5 | Major (P2) | รูปเกิน 1,000 จุดถูกสร้างได้ แต่ไฟล์เปิดกลับไม่ได้ | ✅ | `polygonProblem` คืน `tooMany` เมื่อเกิน 1,000 จุด ใช้กับ createSlabs / updateSlab / addOpening · ช่องเปิดต่อแผ่นไม่เกิน 1,000 · จำนวนพื้นไม่เกิน `MAX_OBJECTS` | 1,001 จุดถูกปฏิเสธทั้ง 3 ทาง · 1,000 จุดบันทึกแล้วเปิดกลับได้ |
| 6 | Major (P2) | ลบวัสดุที่ใช้กับพื้นเท่านั้นได้ → `INVALID_MATERIAL_REF` | ✅ | `materialUsage` / `deleteMaterial` นับพื้น และ**ฐานราก/เข็มของ 01.6** ด้วย · ตาราง Material Library แสดงจำนวนรวม | วัสดุของพื้น/ฐานรากลบไม่ได้ · ใช้ไม่อยู่แล้วลบได้ |

## ผลทดสอบจริง (Linux container, Node 22, Python 3.13)
| คำสั่ง | ผล |
|---|---|
| `cd web; npx tsc -b` | ✅ exit 0 |
| `cd web; npx vitest run` | ✅ 236 / 236 (เพิ่ม 5) |
| `cd web; npm run build` | ✅ |
| `cd web; npx playwright test` | ✅ 14 / 14 สองรอบ |
| `cd engine; python -m pytest -q` | ✅ 195 / 195 (เพิ่ม 1 + contract 1 เคส) |

ไม่มีข้อค้าง
