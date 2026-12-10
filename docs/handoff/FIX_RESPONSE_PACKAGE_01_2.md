# FIX RESPONSE — Development Package 01.2 (Engineering Integrity & Final Core Acceptance)

- **Branch:** `feature/package-01-2-engineering-integrity`, branched from `611ef71` (Package 01.1)
- **Responds to:** Independent Re-review of 611ef71, verdict REQUEST CHANGES (C01–C04, M01–M07, m01–m03)
- **Founder decisions** (made before work started):
  1. Schema v2 approved. `schemaVersion` bumped in both TS and Python, with a v1→v2 migration and regenerated samples.
  2. M06 approved as "counted separately from model work":
     - A view change sets `viewDirty` only and does not set `dirty`.
     - Save stores the view and clears the flag.
     - Undo/redo never changes the view.
- **Out of scope this round, by instruction:**
  - No Structural Solver.
  - Did not move on to Package 02.
  - No merge into `main`.
  - No made-up engineering values presented as real results.
  - No Thai standards cited without the document and clause. The `standard` strings in tests are marked `(example)`/`(test)` and are not real references.

## Method
1. **Tests first.** Regression tests for all 14 findings were written first:
   - `web/src/regression/package01_2.test.ts` (28 tests)
   - `engine/tests/test_regression_012.py` (12 tests)
2. **Run against the code before the fix:**
   - Web: 27 failed / 1 passed. See `review-handoff/p012_baseline_web_before_fix.txt`. It records `nextIds` 100k/1000 = 10,399 ms and generation of 4,080 members = 1,445 ms.
   - Python: 11 failed / 1 passed. See `review-handoff/p012_baseline_python_before_fix.txt`.
   - The tests that already passed are "moved members keep consistent story references" (01.1 already fixed that part) and "deep JSON is not 500" (FastAPI already returned 422).
3. **Run against the code after the fix:** every test passes. See [TEST_REPORT.md](../TEST_REPORT.md) and the `review-handoff/p012_after_*.txt` logs.
4. **Cross-language checks:**
   - Added 8 schema contract cases and 5 validation contract cases.
   - Every validation case now also records `quantity` (status / gross volume / errorCount). The Python engine must give the same result (rel. tol 1e-12).

## Per-finding response

| # | Fix (file:line) | Regression test |
|---|---|---|
| **C01** Integrity gate before commit | `assertMemberIntegrity` / `memberIntegrityProblems` in `web/src/core/model/integrity.ts:100,131`. Checks: nodes exist, zero/non-finite length, duplicate member on the same node pair, offsets (finite, ≥0, sum < L), finite local axes, story refs that exist and agree with the nodes. `geometryChangedMembers` (`integrity.ts:151`) picks out the members a change touched: new members, changed ends/offsets/rotation/story refs, or nodes that moved. `store.apply` (`web/src/store/store.ts:175`) **refuses to commit** if any touched member fails, logs every problem and leaves the project unchanged. Move onto an existing member now throws (`members.ts:269`, inside `copyMembers`). Copy reports the members it skipped (`CopyReport.skippedDuplicates`, `members.ts:235`), and the UI shows them (`ui/Dialogs.tsx:271`). | `package01_2.test.ts:45, 57, 68, 80, 91` |
| **C02** Move keeps node data | New `copyMembers(…, move=true)` (`members.ts:269`):<ul><li>A node used only by moved members is **translated** and keeps its id, restraint and metadata.</li><li>A node shared with members that stay gets a node at the target.</li><li>If the target snaps to another node, the original is removed only when it carries no data (`nodeHasData`, `nodes.ts:58`). Otherwise it is kept and reported in `keptNodes`.</li><li>Removed nodes are listed in `removedNodes`.</li><li>The result is reconciled (story refs, column orientation, local axes) and checked by `assertMemberIntegrity`.</li></ul>UI messages are in `ui/Dialogs.tsx:271–273`. | `package01_2.test.ts:103, 115` |
| **C03** Merge preview + conflict resolution | `previewMerge` (`nodes.ts:198`) lists clusters, zero-length members, duplicate groups, **member conflicts** and **node conflicts**:<ul><li>Member conflicts compare type, sectionId, materialId, releaseId, offsets (direction-aware), rotation (as the local-z direction) and metadata.</li><li>Node conflicts compare restraint and metadata.</li></ul>`mergeDuplicateNodes(p, tol, resolution)` (`nodes.ts:252`) throws `MergeConflictError` and changes nothing until every conflict is resolved. Identical duplicates are still merged automatically. The UI action always opens `MergePreviewDialog` (`ui/Dialogs.tsx:421`). The merge button stays disabled until a choice has been made for each conflict. | `package01_2.test.ts:140, 149, 159`; e2e "merge duplicate nodes goes through a preview" |
| **C04** Save/Open race | <ul><li>`AppState.sessionId` (`store.ts:136`) is new on every `load`/`newProject`.</li><li>`markSaved(…, sessionId)` (`store.ts:209`) ignores a save from another session and only logs it.</li><li>The file handle is bound to its session (`fileio.ts:29`), so project A's handle is never used for B.</li><li>Saves are locked per session (`fileio.ts:32`).</li><li>`saveProject` (`fileio.ts:62`) captures session, snapshot and handle at the start and applies the result only to the same session.</li><li>`openProject` asks again if the project changed while the picker was open (`fileio.ts:186`).</li></ul> | `package01_2.test.ts:179, 199, 210` |
| **M01** No verified-looking quantities for an invalid model | `projectQuantities` (`web/src/core/model/quantities.ts:29`) returns:<ul><li>`blocked` with `grossVolume = null` when there are validation errors;</li><li>otherwise `provisional`, labelled "not verified, not a BOQ".</li></ul>The engine `summary()` (`engine/civilverse_engine/validate.py:366`) adds `quantityStatus` and `errorCount`, and gives `grossVolume_m3 = None` when blocked. | `package01_2.test.ts:221`; `test_regression_012.py:37`; contract `quantity` on 17 cases |
| **M02** Finite before and after conversion | `checkResult` (`web/src/core/units/units.ts:99`) refuses overflow (non-finite result) and underflow (non-zero input → \|result\| < 2.2250738585072014e-308). `parseQuantity` returns null for out-of-range input (`units.ts:164`). `formatQuantity` / `toInput` show "—" / empty instead of throwing. Python mirror: `_result` (`engine/civilverse_engine/units.py:67`) also catches `OverflowError` for huge ints. The API returns 400. | `package01_2.test.ts:238`; `test_regression_012.py:55, 60` |
| **M03** Finite section properties, length, volume | <ul><li>`computeSectionProps` (`sections.ts:61`) reports `invalid` when any property is non-finite or ≤ 0 (overflow or underflow of b·h³ etc.).</li><li>`memberLength`, `memberClearLength` and `memberVolume` (`members.ts:25–43`) return NaN ("not available") instead of ±Infinity.</li><li>New validation error `NON_FINITE_GEOMETRY` (`validate.ts:128`).</li><li>Python computes the same property set (`validate.py:77`) and the same code (`validate.py:294`).</li></ul> | `package01_2.test.ts:249, 254`; `test_regression_012.py:69, 82`; contract "non-finite geometry" |
| **M04** Traceable material verification | Schema v2 `Material.verification = {standard, clause, verifiedBy, verifiedAt, values, note} \| null`.<ul><li>`updateMaterial(…, {verification})` (`materials.ts:121`) stores time and a snapshot of the values (`VERIFIED_KEYS`, `materials.ts:68`).</li><li>`confirmStandard` with a source text alone is now refused.</li><li>Editing values returns the material to sample data and keeps the old record for traceability.</li><li>`verificationProblem` (`materials.ts:84`) feeds the new validation **error** `UNVERIFIED_MATERIAL`, which replaces the 01.1 warning `UNVERIFIED_MATERIAL_SOURCE`. Python mirror: `validate.py:120`.</li><li>UI: `VerifyMaterialForm` (`ui/Properties.tsx:297`) needs standard, clause, verifier and an explicit check box; nothing is pre-filled.</li></ul> | `package01_2.test.ts:268, 273, 283`; `test_regression_012.py:89, 95`; e2e "material verification is recorded"; contract cases ×4 |
| **M05** Legacy id, endpoint order, axis map | `legacyImport.ts:184` stores `metadata.legacy = {id, i, j, section, endpointsReversed, axisMap:{local1:{x,±1}, local2:{z,±1}, local3:{y,±1}}}` (CIVILVERSE local n = sign × legacy axis). The sign is computed from the actual axes, not assumed. | `package01_2.test.ts:302` |
| **M06** View dirty per save policy | `viewDirty` flag (`store.ts`):<ul><li>`setView` sets it (`store.ts:192`) and does not set `dirty`;</li><li>`markSaved` clears it;</li><li>`load` resets it;</li><li>undo/redo leave both view and flag unchanged.</li></ul>The title shows "◦" and the status bar shows "มุมมองเปลี่ยน ยังไม่บันทึก" (view changed, not yet saved). Autosave also covers a view-only change. | `package01_2.test.ts:327, 334` |
| **M07** Unknown fields survive every edit | Rebuilt objects now spread the original:<ul><li>`reconcileMembers` offsets swap (`integrity.ts:65`)</li><li>`updateNode` grid ref (`nodes.ts:94`)</li><li>`updateMembers` offsets patch (`members.ts:214`)</li><li>`deleteGridLine` grid ref</li><li>moved nodes in `copyMembers`</li><li>merge keeps the kept node object.</li></ul>The test tags unknown keys at every level and runs 8 edit commands, each followed by save → reopen. | `package01_2.test.ts:381` |
| **m01** `nextIds` O(n²) | <ul><li>`nextIds` (`project.ts:14`) is one pass plus sequential ids.</li><li>`idAllocator` (`project.ts:32`) is O(1) per id.</li><li>`NodeIndex` spatial hash (`project.ts:44`).</li><li>The generators use a batch builder (`members.ts:138`) with the same snap and skip rules.</li></ul>Measured: `nextIds` 100k/1000 **10,399 ms → 55 ms**; generating 4,080 members **1,445 ms → 130 ms**. | `package01_2.test.ts:400, 410` |
| **m02** Draw calls + FPS | <ul><li>`buildMemberBatches` (`render/memberBatches.ts:12`).</li><li>`InstancedMembers` (`render/Viewport.tsx:119`) draws normal members with one InstancedMesh per geometry plus one merged edge `LineSegments` (wireframe/analytical: one merged line set and invisible instanced pick boxes).</li><li>Selected, hovered, invalid and pending-section members are drawn singly.</li><li>Picking uses `instanceId` (`Viewport.tsx:529`).</li></ul>FPS was measured in the real browser with DEV-only `?perf=N` and `window.__cvPerf` (`Viewport.tsx:558`, `src/dev/perfModel.ts`). See the table below. | `package01_2.test.ts:430`; e2e viewport-click picking test (instanced path) |
| **m03** Engine request limits | `app.py:48` reads the body itself:<ul><li>body > `MAX_BODY_BYTES` (50 MB, same as web) → **413**;</li><li>invalid JSON or nesting > `MAX_JSON_DEPTH` (64, iterative check `app.py:36`) → **400**;</li><li>lists > `MAX_OBJECTS` (200,000, same as zod `.max`) → **422**;</li><li>wrong or newer `schemaVersion` → 422.</li></ul> | `test_regression_012.py:107, 113, 119` |

### m02 measurements (built-in browser pane, real GPU)
Viewport 658×674 CSS px, DPR 1.25, solid mode, everything visible. Each run is 5 s of `requestAnimationFrame` counting.

| Model | Members | FPS | Draw calls (`gl.info.render.calls`) | Triangles |
|---|---|---|---|---|
| `?perf=2000` | 1,960 (700 C + 1,260 B) | 114.7 | 20 | 157,950 |
| `?perf=5000` | 4,896 (1,728 C + 3,168 B) | 144 (display refresh cap) | 23 | 373,268 |

The remaining draw calls come from grid, stories, labels, nodes and axes, and do not grow with member count. **FPS was not measured before the fix.** The 01.1 renderer used at least 2 draw calls per member (mesh + edges) by construction, so ≥ 3,920 / 9,792. This is a structural count, not a measurement. The test machine is the developer's PC; no other hardware was tested.

## Behaviour changes that altered existing tests
Each change below is required by a finding. The old test was updated and the reason is written next to it.

| Old test | Change | Reason |
|---|---|---|
| `package01_1.test.ts` R10 "removes duplicates of any member type" | Must first throw `conflict`, then merge with an explicit choice | C03: a column and a beam on the same nodes differ, so the user must choose |
| `package01_1.test.ts` R06 (3 tests) | `{confirmStandard:true}` → `{verification:{standard, clause, verifiedBy}}`; `UNVERIFIED_MATERIAL_SOURCE` (warning) → `UNVERIFIED_MATERIAL` (error) | M04 |
| `model.test.ts` "creates an empty project" | `schemaVersion` 1 → 2 | Schema v2 (Founder approved) |
| `engine/tests/test_engine.py` | Rejected newer version 2 → 3 | Schema v2 |
| `engine/tests/test_regression.py` R08 int-like / R07 invalid section | `schemaVersion` 1.0 → 2.0; volume of a model with errors: finite → `None` + `blocked` | Schema v2; M01 |
| Contract "newer schema version" | 2 → 3 | Schema v2 |

## Still open / not done
- **FPS before the fix:** not measured (see above). FPS on other hardware: not measured.
- **React console error in DEV:** "Attempted to synchronously unmount a root while React was already rendering" appears in DEV on the plain demo page too. It most likely comes from the drei `<Html>` label roots. It was not investigated in this package and it is not yet known whether 01.1 had it. Tests and functions are not affected.
- **Section sizes in the 3D view (outline / invalid):** members whose section is still pending (steel) are still drawn singly. That is fine at today's sizes; batching them is left for later.
- **Real material verification:** the record only stores what the engineer enters. **The program does not check the standard itself.** Materials in the demo model remain sample data.
