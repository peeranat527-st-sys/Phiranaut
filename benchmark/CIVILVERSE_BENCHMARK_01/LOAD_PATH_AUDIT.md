# LOAD PATH AUDIT — CVP-BM-001 (Part 12)

**ประเมินเส้นทางถ่ายแรงเชิง topology เท่านั้น — ไม่ใช่หลักฐานเสถียรภาพ ไม่มีแรงปฏิกิริยา แรงภายใน หรือการเคลื่อนตัวใดในเอกสารนี้**

สถานะที่ใช้: VALID_CONNECTIVITY · INTENTIONAL_FREE_END · POSSIBLE_MISSING_CONNECTION · MISSING_CONNECTION · UNSUPPORTED_MODELLING_METHOD · POTENTIAL_INSTABILITY · REQUIRES_SOLVER_VERIFICATION

## 1. ROOF (หลังคาปั้นหยา)
| ขั้น | ในโมเดล | สถานะ |
|---|---|---|
| วัสดุมุง → แป | ไม่มีวัตถุ/โหลดวัสดุมุง | UNSUPPORTED_MODELLING_METHOD (load = Coming Soon) |
| แป → จันทัน/จันทันพราง/ตะเฆ่ | แป C-100 แบ่งที่ทุกจันทัน, node ร่วม, R-PIN | VALID_CONNECTIVITY |
| จันทัน → ring beam / ดั้ง | จันทันลงที่ node ring beam B1 +6.40 (generator แบ่งคาน 38 ตัว); อกไก่ → เสาดั้ง C-043/C-044 | VALID_CONNECTIVITY |
| Ring beam → เสา C1 → เสา C2 → ตอม่อ | node ร่วมทุกชั้น | VALID_CONNECTIVITY |
| ตอม่อ → จุดรองรับ | ไม่มี restraint (ไม่มี UI) | MISSING_CONNECTION (support) → POTENTIAL_INSTABILITY |
| → ฐานรากในอนาคต | Mode A: บันทึกนอกโปรแกรม (`schedules/supports.csv`) | REQUIRES_SOLVER_VERIFICATION |

## 2. FLOOR
| ขั้น | ในโมเดล | สถานะ |
|---|---|---|
| ผิวพื้น + LL → แผ่นพื้น | ไม่มี load | UNSUPPORTED_MODELLING_METHOD |
| แผ่นพื้น → คาน | slab เป็นวัตถุแยก; v8 ไม่มี tributary/การกระจาย load หรือ mesh | UNSUPPORTED_MODELLING_METHOD |
| คานหลัก B1/B2 → เสา | node ร่วม | VALID_CONNECTIVITY |
| คานรองขอบช่องบันได B-046/B-047 | ปลายตกกลางคาน ไม่มี node | MISSING_CONNECTION |
| คานรองห้องน้ำ B-048/B-049 | ต่อกันเองแต่ไม่ต่อกับโครง | MISSING_CONNECTION |
| พื้นห้องน้ำ drop SL-016 → คาน | ขอบพื้นอยู่บน B-048/B-049 ที่ลอย | MISSING_CONNECTION (ทางอ้อม) |

## 3. STAIR
| ขั้น | ในโมเดล | สถานะ |
|---|---|---|
| น้ำหนักบันได → แผ่นบันได | ไม่มี stair / inclined slab | UNSUPPORTED_MODELLING_METHOD |
| ชานพัก → คานรับ B-050 | คานอยู่ที่ +1.60 ปลายตกกลางเสา | MISSING_CONNECTION |
| → สมาชิกรองรับ → จุดรองรับ | — | UNSUPPORTED_MODELLING_METHOD |

v2: เพิ่มขั้นบันไดแบบคานเอียง ST1 + พื้นชานพัก — ภายในต่อกัน แต่ยัง MISSING_CONNECTION กับโครงหลัก (ดู `STAIR_ADDENDUM_V2.md`); v3 เพิ่มขั้นบันไดแบบ slab (ไม่ถ่ายแรง) — `STAIR_ADDENDUM_V3.md`; **v4 ต่อบันไดเข้าโครงหลักแล้ว (VALID_CONNECTIVITY)** — `STAIR_ADDENDUM_V4.md`

## 4. WALL
ผนังก่อ → คาน: ไม่มีวัตถุผนังและไม่มี line load → **UNSUPPORTED_MODELLING_METHOD** (ดู `architectural-reference/S-03_WALL_SCHEDULE.csv`)

## 5. BALCONY (x 5.6–8.0, y −1.5–0)
| ขั้น | ในโมเดล | สถานะ |
|---|---|---|
| พื้นระเบียง SL-017 → คาน | B-043 (แนว P), B-044 (แนว C), B-045 (ขอบ) | VALID_CONNECTIVITY (topology) |
| คาน → โครงหลัก | B-043 ต่อเนื่องกับ B-042 ไปเสาโรงจอด C-030 (ไม่ใช่ cantilever จริง); B-044 ยื่นจาก C-019 แล้วปลายต่อ B-045 | VALID_CONNECTIVITY |
| ถ่ายโมเมนต์ที่โคนคานยื่น | ไม่มี release ใน RC (ต่อแข็ง) | REQUIRES_SOLVER_VERIFICATION |

## 6. CARPORT
| ขั้น | ในโมเดล | สถานะ |
|---|---|---|
| หลังคาเพิง: แป → จันทัน | node ร่วม, R-PIN | VALID_CONNECTIVITY |
| จันทันปลายต่ำ → คาน B-040 (+3.20 แนว CP) | generator แบ่ง B-040 เป็น 6 ท่อน | VALID_CONNECTIVITY |
| อกไก่/ปลายสูง → เสาดั้ง C-045/C-046 → หัวเสา GF | เสาดั้ง**ซ้อน**อยู่ในเสา C-031/C-032 และ node อกไก่ไม่ต่อกับเสา | **MISSING_CONNECTION + POTENTIAL_INSTABILITY** (BUG-01) |
| เสาดั้ง C-047 ที่ P1 | ตั้งบนหัวเสา C-018 | VALID_CONNECTIVITY |
| เสาโรงจอด C1 → ตอม่อ → support | ไม่มี restraint | MISSING_CONNECTION (support) |

## 7. HORIZONTAL LOAD PATH
| หัวข้อ | สถานะ |
|---|---|
| Wind load / Seismic load | UNSUPPORTED_MODELLING_METHOD (ไม่มี load engine) |
| Roof bracing | ค้ำยัน RB12 ×12 R-PIN ในระนาบหลังคา — VALID_CONNECTIVITY (topology), REQUIRES_SOLVER_VERIFICATION |
| Floor diaphragm | NOT IMPLEMENTED (slab ไม่เป็น diaphragm / ไม่มี constraint) |
| Moment frame | โครง RC ต่อแข็ง ไม่มี release — REQUIRES_SOLVER_VERIFICATION |
| Vertical stabilising system | ไม่มีผนังรับแรงเฉือนหรือค้ำยันแนวดิ่ง — REQUIRES_SOLVER_VERIFICATION |
| Foundation interface | ไม่มี support → POTENTIAL_INSTABILITY |
| Uplift path | แป–จันทัน (pin) → ring beam (ต่อแข็ง) → เสา — VALID_CONNECTIVITY; หลังคาโรงจอดขาดตาม BUG-01 |

## สรุป
โครง RC หลักและหลังคาปั้นหยามี topology ต่อเนื่องถึงโคนตอม่อ แต่ **ทั้งโมเดลยังไม่มีจุดรองรับ**, มีคานรอง/คานชานพักที่ไม่ต่อ 5 ตัว, และหลังคาโรงจอดต่อผิดที่เสา 2 ต้น จึงยังไม่พร้อมเป็นข้อมูลนำเข้า solver
