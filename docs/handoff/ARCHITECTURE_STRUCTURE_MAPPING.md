# ARCHITECTURE–STRUCTURE MAPPING และ GENERATE STRUCTURAL MODEL (Master 02 Part 11–12 · Group C · ARCHITECTURE PROPOSAL ONLY)

## 1. Mapping (many-to-many)
```ts
ArchStructLink { id, archObjectId, structObjectId, relation: 'supports' | 'carries-load-of' | 'derived-geometry' | 'opening-in',
  status: 'IMPORTED' | 'PROPOSED' | 'ENGINEER_CONFIRMED' | 'CONFLICT' | 'PENDING' | 'OUTDATED',
  archRevision, createdBy: 'system' | 'ai' | 'engineer', overrides: Record<string, unknown> /* วิศวกรแก้เอง */ }
```
ผนังหนึ่งแนวอาจโยงคานหลายช่วง และคานหนึ่งตัวอาจรับผนังหลายชิ้น

## 2. GENERATE STRUCTURAL MODEL — สิ่งที่ระบบ "เสนอ"
grid reference, story levels (แยก FFL/SSL), structural level suggestions, ตำแหน่งเสาที่เสนอ, แนวคานที่เสนอ, ขอบพื้น, ช่องเปิด, บันได, หลังคา, ข้อมูลแหล่ง wall load, occupancy mapping, material mapping, equipment load source
- ทุกวัตถุที่สร้าง = **PROPOSED** · วิศวกร Accept / Reject / Modify / Reassign / Ignore / Review changes
- **ห้าม:** ถือว่าผนังทุกแนวต้องมีคาน · ถือว่าขอบห้องคือแนวคาน · สร้างเสาทุกมุมห้อง · ใช้ load mapping จาก AI เป็นข้อมูลรับรอง

## 3. Load path (Part 12) — ขึ้นกับระบบโครงสร้าง
Roof sheet → purlin → rafter/truss → beam/column → foundation interface · Floor load → slab → beam/column/wall → foundation interface · Stair flight → landing/stair beam → supporting member · Wall → beam/slab/foundation · Foundation → pile/soil/support · Slab on grade → soil
- Superstructure only จบที่ analytical support ได้
- **Load Path Inspector (อนาคต)** แยกชั้นข้อมูล: connectivity · load source · geometric distribution · tributary distribution · solver result · reaction · design force — ห้ามอ้างว่าแรงกระจายแล้วจากการที่ geometry ต่อกัน (LOAD_SYSTEM_AND_LOAD_PATH_SPEC §5 LP-09)

## 4. เมื่อแบบสถาปัตย์แก้ไข
compare revisions → added / deleted / modified objects → structural members และ load sources ที่กระทบ (ตาม link) → preview → วิศวกรอนุมัติ → **คง engineering overrides** → ผลที่กระทบ OUTDATED (`engineeringInputKey`) · **ห้าม silent overwrite**

## 5. ลำดับก่อนพัฒนา
ต้องมี: Architectural Model (BIM proposal), stable ids ข้าม revision, analytical layer (01.10), load model (Package 02)
