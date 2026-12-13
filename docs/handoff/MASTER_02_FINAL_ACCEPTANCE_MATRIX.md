# MASTER 02 FINAL ACCEPTANCE MATRIX (2026-12-13)

> **เอกสารหลักของ acceptance case ทั้งหมดจาก Master 02** · กฎอยู่ในเอกสารต้นทาง (อ้างในแต่ละหมวด) · สถานะ: **TESTED** = มีเทสต์อัตโนมัติวันนี้ · **SPEC** = เขียนเป็นเทสต์ก่อนโค้ดใน package ที่ระบุ
> ค่ากฎหมายทั้งหมดจากกฎกระทรวง 2566 (register SRC-TH-LAW-002) · ไม่มีค่าใดถูกใส่ในโค้ดรอบนี้

## A. Legal loads (LOAD spec §3 · Package 02 · SPEC)
| # | กรณี | คาดหวัง |
|---|---|---|
| A1 | ห้องเครื่อง 2×3 ม. ผู้ใช้ระบุ 750 kg/m² บนพื้นสำนักงาน 250 | พื้นที่ 2×3 ม. = 750 · ส่วนอื่น = 250 (LL-02 ข้อ 12 เฉพาะส่วน) |
| A2 | เสา อาคารสำนักงาน 8 ชั้น + ดาดฟ้า | ดาดฟ้า/ชั้นที่ 1/ชั้นที่ 2 ถัดจากดาดฟ้า 0% · ชั้นที่ 3 = 10% · 4 = 20% · 5 = 30% · 6 = 40% · 7 ลงไป = 50% · พื้นและคานของแต่ละชั้นไม่ลด (LL-03) |
| A2b | อาคารที่มี split level / ชั้นลอย / หลังคาหลายระดับ | ไม่ลดอัตโนมัติ · LL-07 Warning จนวิศวกรกำหนดวิธีนับ + เหตุผล + แหล่งอ้างอิง (D-03b) |
| A3 | เสาโรงเรียน (สถานศึกษา) 5 ชั้น | ทุกชั้น 0% (ข้อ 14(1)) · ตั้งให้ลด → LL-04 Error |
| A3b | ส่วน LL = **500** kg/m² (เช่น ห้องเก็บเอกสารในอาคารสำนักงาน) | ไม่ถูกห้ามด้วยข้อ 14(2) (ต้อง "เกิน 500") → ลดได้ถ้าไม่ติดข้ออื่น |
| A3c | ส่วน LL = **500.01** หรือ 600 kg/m² (หน่วยต้นฉบับ) | ส่วนนั้นห้ามลด (ข้อ 14(2)) · LL-05 Error ถ้าลด |
| A3d | อาคารสำนักงาน 6 ชั้นที่ชั้น 2 มีห้องสมุด (ข้อ 14(1)) | load share จากพื้นห้องสมุดไม่ลด · load share จากพื้นสำนักงานลดตามข้อ 13 · ถ้าการแบ่งส่วนไม่ชัด → ไม่ลดอัตโนมัติ (LL-09, D-15) |
| A4 | **Double reduction ข้ามสมาชิก:** LL พื้นชั้นที่ 4 ถัดจากดาดฟ้า → คาน B1 → เสา C1 (ลด 20% ที่ C1) → ฐานราก F1 | F1 รับ load share ที่ลดแล้วจาก C1 **โดยไม่ลดซ้ำ** · provenance ของ share มี `reductions: [{ method: 'clause13-storeys', factor: 0.8, appliedAtElementId: 'C1' }]` · F1 ที่พยายามลดอีก → LL-06/LL-08 Error |
| A4b | element เดียวเปิดทั้งวิธีวรรคสอง (ตามประกาศ) และวิธีนับชั้น | LL-06 Error · ใช้ได้วิธีเดียว |
| A5 | ตารางที่ 1, อาคาร H = 30 ม. (ผ่าน (ข),(ค)) — ส่วน **h** = 10.00 / 10.01 / 20.00 / 20.01 / 30.00 ม. | 0.6 / 0.8 / 0.8 / 1.2 / 1.2 kN/m² |
| A5b | **H** = 40.00 ม. (ผ่าน (ค)) ส่วน h = 40.00 | 1.2 (แถว 3) |
| A5c | **H** = 40.01 ม. | ทั้งอาคารใช้ตารางไม่ได้ แม้ส่วน h ≤ 10 (WL-01) |
| A5d | กว้างน้อยสุด 8 ม., H = 25 ม. (> 24) | ใช้ตารางไม่ได้ (WL-01 (ค)) |
| A6 | ผนังภายนอกของอาคาร A5 | ไม่ดึงค่าตาราง · PENDING จนมีค่าตามวรรคสาม (WL-04) |
| A7 | อาคารสาธารณะ 1,200 ม.² H = 15 ม. เมือง เข้าเงื่อนไขวรรคสอง (ข้อมูล D-16 ครบและวิศวกรยืนยัน) | ส่วน h ≤ 10: 0.60 × 1.15 = **0.69** kN/m² · ส่วน 10 < h ≤ 15: 0.80 × 1.15 = **0.92** kN/m² · **ห้ามใช้ 0.92 กับทั้งอาคาร** เว้นแต่ผู้ใช้เลือก envelope พร้อมเหตุผล |
| A7b | พื้นที่ (ตามฐานการคำนวณที่ยืนยัน) 999.99 / 1,000.00 / 1,000.01 ม.² | ไม่คูณ / ×1.15 / ×1.15 ("ตั้งแต่ 1,000") |
| A7c | ไม่ทราบประเภทอาคาร หรือฐานการคำนวณพื้นที่ | **PENDING** + รายการข้อมูลที่ขาด · ไม่สรุปจากพื้นที่รวม (D-16) |

## B. Connectivity (LOAD spec §5 · SUPPORT spec · Package 01.10b · SPEC)
| # | โมเดล | คาดหวัง |
|---|---|---|
| B1 | เสาฐาน FIXED + คานยื่นปลายอิสระที่ผู้ใช้ยืนยัน intent | VALID_CONNECTIVITY + INTENTIONAL_FREE_END (Info) + REQUIRES_SOLVER_VERIFICATION |
| B2 | คานไม่ต่อทั้งสองปลาย | MISSING_CONNECTION Error |
| B3 | node ฐานเสามี Support **FREE** (ทุก DOF free ไม่มี spring) | ไม่ใช่ ACTIVE_BOUNDARY → LP-01 Error (component ไม่ถึง boundary) |
| B4 | support ROLLER-Z ทุกฐาน | VALID_CONNECTIVITY + POTENTIAL_INSTABILITY Warning (ไม่ยึด ux, uy) + REQUIRES_SOLVER_VERIFICATION |
| B5 | มี active support เพียงหนึ่งจุด (FIXED) ใต้โครงทั้งหลัง | VALID_CONNECTIVITY + REQUIRES_SOLVER_VERIFICATION · **ไม่สรุปว่า stable** |
| B6 | spring ค่า 0 / null ทุก DOF | ไม่ active (เท่ากับ FREE) |
| B7 | Mode A: superstructure ไม่มีฐานราก มี active support ที่ฐานเสา | VALID (ไม่บังคับฐานราก/เข็ม) |
| B8 | Mode B: ฐานรากผูกกับ node ที่มี support อยู่แล้ว | ไม่สร้าง boundary ซ้ำ · มี Fixed + spring ที่ DOF เดียวกัน → Error double restraint |
| B9 | Mode C: footing มีแต่ object ไม่มี soil/pile spring | ไม่ถึง ACTIVE_BOUNDARY → LP-01 Error · readiness: MISSING soil data → ไม่ INTEGRATED READY |
| B10 | Mode C: soil spring มีเฉพาะ kx, ky ไม่มี kz | POTENTIAL_INSTABILITY Warning (ทิศไม่ครบ) |
| B11 | เสาอยู่ในขอบพื้น ระดับปลายบนตรงผิวพื้น มี node ร่วม | (01.10b) VALID ถ้ามีวิธีต่อ slab–column · Phase 1: UNSUPPORTED_MODELLING_METHOD (slab analytical pending) |
| B12 | เสาอยู่กลาง **ช่องเปิด** ของพื้น | ไม่รองรับพื้น (ไม่นับ) |
| B13 | เสาอยู่ใต้พื้นแต่ปลายบนต่ำกว่าผิวล่างพื้น 300 มม. | ไม่รองรับพื้น · ไม่มี Warning การต่อ (ไม่ได้ตั้งใจต่อ) |
| B14 | เสาทะลุระดับพื้นโดยไม่มี node ร่วม | POSSIBLE_MISSING_CONNECTION Warning + preview · ไม่ต่อเอง |
| B15 | เสาริมพื้น (ศูนย์กลางห่างขอบ ≤ tolerance) | นับว่าอยู่ในขอบ (บนขอบ) → ตามกฎข้อ 2–4 |
| B16 | เสามุมพื้น | เหมือน B15 |
| B17 | Flat slab บนเสา 4 ต้น ไม่มีคาน | Phase 1: UNSUPPORTED_MODELLING_METHOD Warning (ไม่ใช่ Error, ไม่ใช่ VALID) |
| B18 | Slab on grade (`onGround`) ไม่มีคาน | VALID_CONNECTIVITY (สมมติฐานดินรองรับ แสดงในรายงาน) |
| B19 | tolerance 1 มม. ปลายคานห่างจุดต่อ 2 มม. อีกปลายถ่ายโมเมนต์ได้ | **POSSIBLE_MISSING_CONNECTION** "ห่าง 2.0 มม." · ไม่ใช่ cantilever · ไม่ขยาย tolerance · ไม่ merge เอง |
| B20 | ผู้ใช้ยืนยัน B19 เป็นปลายอิสระพร้อมเหตุผล | INTENTIONAL_FREE_END (intent + reason + ผู้ยืนยัน + เวลา บันทึก) |
| B21 | จันทันยื่นเลยคานชายคา 1.0 ม. | ปลายยื่น: INTENTIONAL_FREE_END เมื่อสร้างจากเครื่องมือหลังคา (intent มาจาก generator พร้อมเหตุผล "overhang") |
| B22 | โครงหลังคาลอยห่างคาน 50 มม. | MISSING_CONNECTION Error (component ไม่ถึง boundary) + จุดใกล้สุด |
| B23 | Transfer beam: เสาบนคานมี node ร่วม | VALID |
| B24 | คานต่อเนื่อง 3 ช่วงบนเสา 4 ต้น | VALID |
| B25 | Frame element release T ทั้งสองปลาย ไม่มีอะไรยึดบิด | POTENTIAL_INSTABILITY Warning (ไม่ใช่ Error) |
| B26 | Frame element release T ปลายเดียว | VALID + Info |
| B27 | R-PIN (My, Mz ปล่อยทั้งสองปลาย, T ต่อ) | VALID + CN-02 Info "ไม่ใช่ axial-only" · พฤติกรรมไม่เปลี่ยน (D-11) |
| B28 | ทุกชิ้นที่ node release รอบแกนเดียวกัน ไม่มี support ยึด | CN-03 Warning (inactive DOF) — ไม่ถือเป็น mechanism |
| B29 | release แรงตามแนวแกน N | Error (ไม่อนุญาตใน 01.10) |
| B30 | Tension-only member | UNSUPPORTED_MODELLING_METHOD จนกว่า Package 03 |

## C. Readiness gate (MODEL_READINESS_LEVELS §2 · Package 01.15 · SPEC)
| # | โมเดล (workflow) | ระดับสูงสุดที่คาดหวัง | เหตุผลที่แสดง |
|---|---|---|---|
| C1 | ไฟล์ผ่าน schema แต่มีโหนดซ้ำ | DRAFT | geometry Error |
| C2 | geometry ครบ แต่มีคาน UNASSIGNED | GEOMETRY COMPLETE | section MISSING (จำเป็นทุก workflow) |
| C3 | ข้อมูลครบ (A) แต่ support ทุกตัว FREE | ENGINEERING DATA COMPLETE | ไม่ถึง ACTIVE_BOUNDARY |
| C4 | (A) ทุกอย่างครบ มี B19 ที่ยังไม่ตัดสิน | ENGINEERING DATA COMPLETE | POSSIBLE_MISSING_CONNECTION ค้าง |
| C5 | (A) ครบ ไม่มีฐานราก | SUPERSTRUCTURE INPUT READY + REQUIRES_SOLVER_VERIFICATION | ฐานรากไม่จำเป็นใน A |
| C6 | (B) เหมือน C5 แต่ไม่มีฐานรากใต้ support | SUPERSTRUCTURE INPUT READY | ฐานราก MISSING (จำเป็นใน B) → ไม่ FOUNDATION READY |
| C7 | (C) footing ครบ แต่ข้อมูลดิน PENDING | FOUNDATION ไม่เกี่ยว → SUPERSTRUCTURE ไม่ใช่ปลายทาง · INTEGRATED ไม่ READY | soil PENDING (จำเป็นใน C) |
| C8 | (A) flat slab (B17) | ENGINEERING DATA COMPLETE | UNSUPPORTED (slab–column) ในส่วนที่ workflow ใช้ |
| C9 | (A) โครงมี node 200 จุด support 50 จุด แต่ component หนึ่งลอย | ENGINEERING DATA COMPLETE | จำนวน node/support ไม่ใช่เหตุผลให้ READY |
| C10 | ทุก READY | แสดง REQUIRES_SOLVER_VERIFICATION · ไม่แสดง ANALYSIS/DESIGN COMPLETED | ไม่มี solver |

## D. Verification timestamp (DATA_SCHEMA "Verification timestamp" · **TESTED**)
53 กรณีใน `web/src/regression/verificationTimestamp.test.ts` (`TIMESTAMP_CASES`) + 25 กรณีอิสระใน `engine/tests/test_verification_contract.py` (`HAND`) + 9 project cases ใน `samples/verification-contract.json`:
| กลุ่ม | ตัวอย่าง | คาดหวัง |
|---|---|---|
| valid | 2024-02-29T00:00:00Z · 2025-02-28T23:59:59Z · 2026-12-13T10:30:00.000Z · 2000-02-29T12:00:00Z · +07:00 · -03:30 · .5 · .123456789 | verified (material + section) |
| calendar | 2025-02-29 · 2025-02-30 · 2025-04-31 · 2025-13-01 · 2025-00-01 · 1900-02-29 · 2100-02-29 · 0000-01-01 | stale · material `error:UNVERIFIED_MATERIAL` · section `warning:SECTION_VERIFICATION_STALE` |
| time / zone | 24:00:00 · 10:60 · :60 · ไม่มีเขตเวลา · +24:00 · +07:60 · -00:00 · +0700 · z ตัวเล็ก | stale |
| shape | date-only · "" · ข้อความ · space separator · ช่องว่าง/newline ท้าย · ตัวเลข full-width · basic format | stale ("" ถูก schema ปฏิเสธตอนเปิดไฟล์) |
| save → reopen | record เดิม byte-for-byte · สถานะเดิม · ไฟล์เปิดได้ | ✔ |
| snapshot ไม่ตรง (timestamp ถูก) | material ไม่ verified | ✔ |

## E. Schema v9 migration (NEXT_PACKAGE_IMPLEMENTATION_PLAN §2 · Package 01.10a · SPEC)
| จาก | fixture | คาดหวังหลัง migrate เป็น v9 |
|---|---|---|
| v1 | `legacy-v1-demo-project.cvp.json` | ผ่านทุกขั้น v1→…→v9 เหมือน v8 เดิม + field ใหม่ default · ไม่มี VERIFIED ใหม่ |
| v2 | units แบบ v2 (SI/MKS/N-mm — มีใน schema-contract) | display kinds ใหม่ตาม preset ที่ตรง |
| v3–v7 | fixture รายเวอร์ชัน (สร้างใน 01.10a) | ค่าวิศวกรรมเท่าเดิมทุกบิต |
| v8 SI preset | demo | kinds ใหม่จาก SI-kN-m |
| v8 custom units (`matchPreset` = null), force tf + length m | ใหม่ | kinds เดิมคง unit+digits · kinds ใหม่จาก MKS-tf-m · report |
| v8 custom ที่ไม่ตรง preset ใด | ใหม่ | kinds ใหม่ SI เท่านั้น · ไม่เปลี่ยน kinds เดิม · report |
| v8 extension key ชื่อชนกับ kind ใหม่ ค่าไม่ valid | ใหม่ | ไม่เขียนทับ → `unitsExtensions` + report |
| v8 material verified ถูกต้องทุกข้อ | ใหม่ | VERIFIED |
| v8 material/section verifiedAt = 2025-02-30T00:00:00Z | `verification-contract.json` | STALE · record คงเดิม · ไม่ VERIFIED |
| v8 section snapshot ไม่ตรง | ใหม่ | STALE |
| v8 `sample: true` มี record | ใหม่ | SAMPLE (record เก็บ) |
| v8 boundaryConditions dof `[t,t,t,f,f,f]` + node.restraintId | ใหม่ | support fixed `[t,t,t,f,f,f]` (ไม่กลับค่า) · springs null · node ผูก id เดิม |
| v8 boundary dof ทั้งหมด false | ใหม่ | support FREE (ไม่ active) |
| v8 restraintId ชี้ id ที่ไม่มี | ใหม่ | คงค่า + Error MISSING_SUPPORT_REF · ไม่สร้าง support |
| v8 boundaryConditions id ซ้ำ | ใหม่ | Error DUPLICATE_SUPPORT_ID · ไฟล์เปิดได้ |
| v8 dof ยาว 5 | negative | schema ปฏิเสธ (เหมือนเดิม) |
| v8 endReleases R-PIN + releaseId | demo หลังคา | release เดิมทุก DOF (D-11) |
| v8 unknown fields ใน support/release/settings | schema-contract case | คงอยู่ |
| v8 node ฐานเสาไม่มี restraintId | demo | ไม่มี support ใหม่ |
| ไฟล์ contract (`unit-`, `validation-`, `schema-`, `verification-contract.json`) | manifest | **ไม่** ผ่าน project migration |

## F. Notices (Founder D-20 · **TESTED**)
| # | กรณี | คาดหวัง | เทสต์ |
|---|---|---|---|
| F1 | demo | `DEMONSTRATION MODEL` + `NOT FOR CONSTRUCTION · NOT STRUCTURALLY VERIFIED` | `projectNotices.test.ts`, `e2e/disclaimer.spec.ts`, `e2e/modeling.spec.ts` |
| F2 | New Project ของผู้ใช้ / save → reopen | status เท่านั้น ไม่มี demo | เหมือนกัน |
| F3 | 1440 / 1024 / 375 px | ไม่ทับชื่อโครงการ ไม่ล้นลงเมนู/ribbon ข้อความไม่ถูกตัด | `e2e/disclaimer.spec.ts` |

## G. Self weight / mass conservation (D-17 · SELF_WEIGHT_AND_DEPENDENCY_SPEC §4 · Package 02 · SPEC)
| # | กรณี | คาดหวัง |
|---|---|---|
| G1 | เสา 400×400 สูง 3 ม. + คาน 300×600 ยาว 6 ม. (ศูนย์กลาง–ศูนย์กลาง) ต่อที่หัวเสา | gross = 0.48 + 1.08 = 1.56 ม.³ · ปริมาตรซ้อน = 0.3 × 0.6 × 0.2 (ครึ่งเสา) = 0.036 ม.³ · BOQ net (เสา → คาน → พื้น) = 1.524 ม.³ · ผลต่างแสดงในรายงาน |
| G2 | analysis mass ของ G1 | มวลจริงนับครั้งเดียวตามสมมติฐานที่อนุมัติ · ถ้าใช้ analytical length → แสดงส่วนเกิน 0.036 ม.³ × ρ |
| G3 | ผลรวม self weight ทั้งโมเดล vs Σ(net volume × ρ × g) | ต่างได้เฉพาะส่วนซ้อนที่เปิดเผย (G2) |
| G4 | material `reinforced-composite` + มีข้อมูลเหล็กเสริม | ไม่บวกมวลเหล็กซ้ำ |
| G5 | material `plain` + เหล็กเสริม | concrete = รวม − เหล็ก · เหล็กบวกแยก · รวม = เดิม |
| G6 | การประมาณเกินจริง | รายงานผลต่อ uplift / overturning / seismic mass / reactions ไม่ถือว่า "ปลอดภัยเสมอ" |
