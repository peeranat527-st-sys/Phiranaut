# DATA_SCHEMA — Project file `.cvp.json` (schema v1)

- ข้อกำหนดหลักอยู่ที่ `web/src/core/model/schema.ts` (zod) และมี mirror ที่ `engine/civilverse_engine/schema.py` (Pydantic)
- ตัวอย่างไฟล์จริง: [`samples/demo-project.cvp.json`](../samples/demo-project.cvp.json)
- **ตัวเลขทุกตัวในไฟล์ใช้หน่วย canonical:** mm, N, MPa, kg, rad, kg/m³

## Top level

| key | type | หมายเหตุ |
|---|---|---|
| `schema` | `"civilverse.project"` | ตัวระบุรูปแบบไฟล์ |
| `schemaVersion` | `1` | ไฟล์รุ่นใหม่กว่าจะถูกปฏิเสธ |
| `meta` | ProjectMeta | 1. Project Metadata |
| `settings` | Settings | หน่วยแสดงผล, ระบบพิกัด, merge tolerance |
| `grids` | Grids | 2. Grid |
| `stories` | Story[] | 2. Story |
| `nodes` | Node[] | 3. Node Data |
| `materials` | Material[] | 4. Material Data |
| `sections` | Section[] | 5. Section Data |
| `members` | Member[] | 6–8. Structural / Analytical / Physical (ข้อมูลชุดเดียว) |
| `future` | Future | schema สำรองสำหรับโมดูลอนาคต |
| `view` | ViewSettings | 9. View Settings |

ผลการตรวจสอบ (10. Validation Results) คำนวณใหม่ทุกครั้งจากโมเดล จึงไม่บันทึกลงไฟล์

## ProjectMeta
`projectId` (uuid), `name`, `number`, `description`, `client`, `location`, `engineer`, `createdAt`, `modifiedAt` (ISO 8601), `projectVersion` (เพิ่มขึ้นทุกครั้งที่ Save)

## Settings
- `units`: หน่วยแสดงผลต่อ dimension เช่น `{ length: "m", force: "kN", stress: "MPa", mass: "kg", angle: "deg", moment: "kN·m", area: "mm²", volume: "m³", density: "kg/m³" }` มีผลเฉพาะ UI ไม่มีผลกับค่าที่เก็บ
- `coordinateSystem`: `"global-rh-z-up"`
- `mergeTolerance`: mm (ค่าเริ่มต้น 1) ใช้ทั้ง snap จุดต่อ, ตรวจจุดซ้ำ และตรวจระดับชั้นหรือกริดซ้ำ

## Grids
`{ x: GridLine[], y: GridLine[], visible }` โดย GridLine = `{ id: "GX-01", label: "A", coord: 0 }`
- `x` คือเส้นที่มีค่า X คงที่ (ชื่อ A, B, C… โดยข้าม I และ O)
- `y` คือเส้นที่มีค่า Y คงที่ (ชื่อ 1, 2, 3…)

## Story
`{ id: "ST-01", name, elevation (mm), visible, description }` ไม่เก็บความสูงชั้น เพราะคำนวณจากระยะถึงชั้นถัดไป

## Node
```json
{ "id": "N-001", "x": 0, "y": 0, "z": 3000, "storyId": "ST-02",
  "grid": { "x": "GX-01", "y": "GY-01" }, "restraintId": null, "metadata": {} }
```
Connected Members ไม่ได้เก็บไว้ในไฟล์ แต่คำนวณจาก members (ดูที่ Properties panel)

## Material (discriminated by `kind`)
| kind | fields |
|---|---|
| `concrete` | `fc`, `E` (MPa), `poisson`, `density` (kg/m³), `thermal` (1/°C) |
| `rebar` | `grade`, `fy`, `fu`, `E`, `density` |
| `steel` | `grade`, `fy`, `fu`, `E`, `poisson`, `density` |

ทุกชนิดมี `id`, `name`, `source` (เอกสารอ้างอิง) และ `sample` (true = ข้อมูลตัวอย่าง ยังไม่ได้ตรวจกับมาตรฐาน)

## Section
`{ id, name, shape, dims, materialId }` ค่า dims เป็น mm

| shape | dims | properties |
|---|---|---|
| `rect` | `b` (แกน 2), `h` (แกน 3) | คำนวณ: A, centroid, Iy = bh³/12, Iz = hb³/12, Sy, Sz, J (Roark approx.) |
| `circle` | `d` | คำนวณ: A, I = πd⁴/64, J = πd⁴/32 |
| `H`, `I`, `channel` | `h`, `b`, `tw`, `tf` | **Pending** (ไม่สร้างค่าสมมติ) |
| `angle`, `RHS` | `h`, `b`, `t` | Pending |
| `SHS` | `b`, `t` | Pending |
| `CHS` | `d`, `t` | Pending |

คุณสมบัติหน้าตัดไม่ได้เก็บในไฟล์ เพราะคำนวณจาก dims ทุกครั้งเพื่อกันข้อมูลไม่ตรงกัน

## Member (discriminated by `type`)
```json
{ "id": "C-001", "type": "column", "startNode": "N-001", "endNode": "N-013",
  "sectionId": "SEC-C400", "materialId": "MAT-C24", "rotation": 0,
  "offsets": { "start": 0, "end": 0 }, "releaseId": null,
  "baseStoryId": "ST-01", "topStoryId": "ST-02" }
```
- คาน (beam) ใช้ `storyId` แทน `baseStoryId` และ `topStoryId`
- Length, Volume และ Local Axis เป็นค่าที่คำนวณได้ จึงไม่เก็บในไฟล์
- เสาเก็บ start node เป็นจุดล่างเสมอ

## Future (Package 02+)
`loadCases`, `loadCombinations`, `nodalLoads` (`F[6]`), `memberLoads`, `boundaryConditions` (`dof[6]`), `endReleases` (`start[6]`, `end[6]`), `analysisResults: null`, `designResults: null`, `reinforcement`, `quantities: null`, `drawingRefs`

## ViewSettings
`displayMode` (`solid | wireframe | analytical`), `projection` (`perspective | orthographic`), `show.{grid, nodes, columns, beams, stories, labels, globalAxes, localAxes}`, `activeStoryId`, `storyFilter` (`all | active`)

## รหัส ID
| prefix | object |
|---|---|
| `N-001` | node |
| `C-001` | column |
| `B-001` | beam |
| `MAT-…` | material |
| `SEC-…` | section |
| `ST-01` | story |
| `GX-01`, `GY-01` | grid line |

ID ใหม่จะได้เลขถัดจากเลขสูงสุดที่มีอยู่

## Versioning
เมื่อแก้ schema ให้:
1. bump `SCHEMA_VERSION` ทั้งใน TypeScript และ Python
2. เพิ่ม migration ใน `serialize.ts › migrate()`
3. regenerate sample ด้วย `UPDATE_SAMPLES=1 npx vitest run sample`
4. บันทึกใน CHANGELOG
