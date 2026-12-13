/**
 * Verification timestamp contract (Master 02 final closeout, review M02-C01).
 * Mirror: engine/civilverse_engine/timestamp.py — both are checked against samples/verification-contract.json.
 *
 *   YYYY-MM-DDTHH:MM:SS[.f{1,9}](Z | ±HH:MM)
 *
 * - ASCII digits only, upper-case "T" and "Z", nothing before or after the text
 * - year 0001–9999, month 01–12, day 01–last day of that month (Gregorian leap years)
 * - hour 00–23, minute 00–59, second 00–59 (leap second 60 is not accepted)
 * - optional fraction of 1–9 digits
 * - timezone required: "Z" or ±HH:MM with HH 00–23 and MM 00–59; "-00:00" (unknown offset, RFC 3339 §4.3) rejected
 *
 * Date.parse() is NOT used: it normalises impossible dates (2025-02-30 → 2025-03-02) and accepts other shapes.
 * Timestamps written by the program come from Date.toISOString() (always "YYYY-MM-DDTHH:MM:SS.sssZ").
 */
const PATTERN = /^([0-9]{4})-([0-9]{2})-([0-9]{2})T([0-9]{2}):([0-9]{2}):([0-9]{2})(\.[0-9]{1,9})?(Z|([+-])([0-9]{2}):([0-9]{2}))$/;

export function isLeapYear(y: number): boolean {
  return (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0;
}

export function daysInMonth(y: number, m: number): number {
  return [31, isLeapYear(y) ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][m - 1];
}

/** Why `s` is not a valid verification timestamp, or null when it is. */
export function verificationTimestampProblem(s: unknown): string | null {
  if (typeof s !== 'string' || s === '') return 'วันที่ตรวจสอบไม่ถูกต้อง: ว่าง';
  const m = PATTERN.exec(s);
  if (!m) return `วันที่ตรวจสอบไม่ถูกต้อง: "${s}" ไม่อยู่ในรูปแบบ YYYY-MM-DDTHH:MM:SS(.fff)Z หรือ ±HH:MM`;
  const [y, mo, d, h, mi, sec] = m.slice(1, 7).map(Number);
  if (y < 1) return `วันที่ตรวจสอบไม่ถูกต้อง: ปี ${m[1]}`;
  if (mo < 1 || mo > 12) return `วันที่ตรวจสอบไม่ถูกต้อง: เดือน ${m[2]}`;
  if (d < 1 || d > daysInMonth(y, mo)) return `วันที่ตรวจสอบไม่ถูกต้อง: วันที่ ${m[3]} ไม่มีในเดือน ${m[2]}/${m[1]}`;
  if (h > 23 || mi > 59 || sec > 59) return `วันที่ตรวจสอบไม่ถูกต้อง: เวลา ${m[4]}:${m[5]}:${m[6]}`;
  if (m[8] !== 'Z') {
    const oh = Number(m[10]), om = Number(m[11]);
    if (oh > 23 || om > 59) return `วันที่ตรวจสอบไม่ถูกต้อง: เขตเวลา ${m[8]}`;
    if (m[9] === '-' && oh === 0 && om === 0) return 'วันที่ตรวจสอบไม่ถูกต้อง: เขตเวลา -00:00 (ไม่ทราบเขตเวลา)';
  }
  return null;
}
