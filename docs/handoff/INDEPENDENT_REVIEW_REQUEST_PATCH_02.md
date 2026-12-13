# INDEPENDENT RE-REVIEW REQUEST — Master 02 Final Patch 02 (2026-12-13)

> Claude Code ไม่ได้ self-approve · **HOLD MERGE** · ไม่เปิด PR
- Repository `peeranat527-st-sys/Phiranaut` · branch `feature/engineering-foundation-audit`
- ฐาน `ee4ed73de967090071f8483febcc8c31fab754f3` · commit ที่ส่งตรวจ: ดู `00_START_HERE.md` ใน bundle
- schema v8 (ไม่เปลี่ยน) · main `094e4a6` ไม่ถูกแตะ

## ขอให้ตรวจ
1. **m01:** `web/src/regression/verificationTimestamp.test.ts` (`PROJECT_CASES`, เทสต์ "hand-written expected", การป้องกัน `UPDATE_SAMPLES`) · `engine/tests/test_verification_contract.py` (`HAND_PROJECTS`) · ทำซ้ำ mutation ของคุณ: codes ของ 1900-02-29 = `[]` แล้ว `UPDATE_SAMPLES=1 npm test -- verificationTimestamp` → ต้อง fail และ SHA-256 ของ `samples/verification-contract.json` ต้องไม่เปลี่ยน
2. **m02:** `web/src/core/model/disclaimer.ts`, `web/src/store/store.ts` (`origin`), `web/src/io/fileio.ts`, `web/src/ui/actions.ts`, `web/src/ui/Chrome.tsx`, `web/src/App.tsx` · `web/src/regression/projectNotices.test.ts`, `web/e2e/disclaimer.spec.ts` · demoProbe ของคุณ: API เปลี่ยนเป็น `projectNotices(origin)` จึงใช้ตรงตัวไม่ได้ — กรณีเดียวกันอยู่ใน "a project the user creates is never the demo — also with DEMO_NOTICE…" และ "save → reopen…"
3. ADR-036 และ D-26 (`PATCH_02_FOUNDER_DECISION_REQUIRED.md`): ข้อจำกัด v8 (demo ที่ Save → Open ไม่มีป้าย demo) ยอมรับได้หรือไม่ระหว่างรอ v9
4. PATCH02-OBS-01 (`#root { overflow: clip }` + e2e เปิดที่ 375 px ตั้งแต่แรก) — แก้นอก 2 findings เพราะมีหลักฐาน: production build ที่โหลดที่ 375 px ป้ายเริ่มที่ x = −83
5. Mutation MUT-01..MUT-10 (`mutations/`) ใน worktree แยก
6. Regression ที่ผ่านแล้วยังผ่าน (timestamp contract, D-20 1440/1024/375/375 ฟอนต์กว้าง, spec)

## สิ่งที่ยังรอการตัดสินใจ
D-21..D-25 (เดิม) · **D-26 ตัวตน demo แบบถาวร (ใหม่)** · การ merge (หลัง review + Founder)
