"""Verification timestamp contract (Master 02 final closeout, review M02-C01).

Mirror of web/src/core/model/timestamp.ts; both are checked against samples/verification-contract.json.

    YYYY-MM-DDTHH:MM:SS[.f{1,9}](Z | +HH:MM | -HH:MM)

ASCII digits only, upper-case T and Z, nothing before or after the text; year 0001-9999; real calendar
day (Gregorian leap years); hour 00-23, minute 00-59, second 00-59 (no leap second); optional fraction
of 1-9 digits; timezone required, offset hour 00-23 and minute 00-59, "-00:00" (unknown offset,
RFC 3339 section 4.3) rejected.

datetime.fromisoformat() is NOT used: it accepts date-only text, a missing timezone, a space separator,
"+0700", a missing seconds field and other shapes outside the contract.
"""
from __future__ import annotations

import re
from typing import Optional

# [0-9] (not \d, which matches non-ASCII digits) and fullmatch (no trailing newline accepted by $)
_PATTERN = re.compile(r"([0-9]{4})-([0-9]{2})-([0-9]{2})T([0-9]{2}):([0-9]{2}):([0-9]{2})(\.[0-9]{1,9})?(Z|([+-])([0-9]{2}):([0-9]{2}))")


def is_leap_year(y: int) -> bool:
    return (y % 4 == 0 and y % 100 != 0) or y % 400 == 0


def days_in_month(y: int, m: int) -> int:
    return [31, 29 if is_leap_year(y) else 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][m - 1]


def verification_timestamp_problem(s: object) -> Optional[str]:
    """Why `s` is not a valid verification timestamp, or None when it is."""
    if not isinstance(s, str) or s == "":
        return "invalid verification date: empty"
    m = _PATTERN.fullmatch(s)
    if m is None:
        return f"invalid verification date: {s!r} is not YYYY-MM-DDTHH:MM:SS(.fff)Z or +-HH:MM"
    y, mo, d, h, mi, sec = (int(g) for g in m.groups()[:6])
    if y < 1:
        return f"invalid verification date: year {m.group(1)}"
    if not 1 <= mo <= 12:
        return f"invalid verification date: month {m.group(2)}"
    if not 1 <= d <= days_in_month(y, mo):
        return f"invalid verification date: day {m.group(3)} does not exist in {m.group(1)}-{m.group(2)}"
    if h > 23 or mi > 59 or sec > 59:
        return f"invalid verification date: time {m.group(4)}:{m.group(5)}:{m.group(6)}"
    if m.group(8) != "Z":
        oh, om = int(m.group(10)), int(m.group(11))
        if oh > 23 or om > 59:
            return f"invalid verification date: offset {m.group(8)}"
        if m.group(9) == "-" and oh == 0 and om == 0:
            return "invalid verification date: offset -00:00 (unknown offset)"
    return None
