# ARCHITECTURAL BIM PROPOSAL (Master 02 Part 9.2–9.3 · Group C · ARCHITECTURE PROPOSAL ONLY — ไม่ implement รอบนี้)

## 1. แยกโมเดล 4 ชั้น ใน Project เดียว (shared project information + stable IDs)
| ชั้น | เจ้าของ | ตัวอย่าง |
|---|---|---|
| Architectural Model | ลูกค้า / สถาปนิก | room, wall, door, window, finish |
| Structural Physical Model | วิศวกร | column, beam, slab (มีวันนี้) |
| Analytical Model | วิศวกร (derived + override) | node, segment, support, release (ANALYTICAL_MODEL_ARCHITECTURE_PROPOSAL) |
| Load Model | วิศวกร | load case, area load ที่อ้าง room/occupancy |
ความสัมพันธ์ข้ามชั้นผ่าน ARCHITECTURE_STRUCTURE_MAPPING เท่านั้น — ไม่มี object ใดเป็นทั้งสองอย่าง

## 2. Parametric architectural objects (ทุกตัวมี stable id, revision, owner)
Site · Building · Story · Room · Space · Wall · Door · Window · Floor · Floor finish · Ceiling · Stair · Landing · Roof · Roof covering · Opening · Balcony · Canopy · Equipment · Water tank · Solar panel
- **Wall:** baseline, thickness, height, material, layers, finishing, openings, base level, top constraint, associated rooms, structural relationship (`none | load-bearing-proposed | mapped`)
- **Room:** boundary, area (derived), occupancy (→ ข้อ 11 occupancy ของ load model ผ่าน mapping), floor finish, FFL, ceiling height, name, number
- Equipment / water tank / solar panel: มวลและ footprint (→ load source ที่วิศวกรยืนยัน)

## 3. Automatic drawings (แนวทาง)
site plan, floor plans, roof plan, elevations 4 ด้าน, sections จาก section cut line, stair details, schedules (door, window, room, finish, area), 3D
- View = query บน model (เหมือน `render/views2d.ts` วันนี้: spec เดียวกับ 3D) → geometry เปลี่ยน view อัปเดตเอง
- แยก: model-generated geometry / annotation / manually drafted detail / professional review status
- **ห้าม**สร้างรายละเอียดก่อสร้างสมมติแล้วเรียกว่าพร้อมก่อสร้าง · ทุกแผ่นมีสถานะ review

## 4. Dependencies ก่อนเริ่ม
stable id ข้าม revision, revision management, permissions (PROJECT_HANDOFF_AND_HIRING_PROPOSAL), story levels FFL/SSL (ARCHITECTURAL_REFERENCE_SPEC §4) · ประเมินแยก package หลัง Phase 1 closeout
