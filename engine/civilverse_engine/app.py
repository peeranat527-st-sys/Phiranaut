"""FastAPI service for the engineering engine.

Package 01 exposes only schema validation, model summary and unit conversion.
There is NO structural solver yet; endpoints never return analysis results.

Package 01.2 (m03): the request body is read and parsed here, with limits:
  body larger than MAX_BODY_BYTES -> 413; not JSON / nested deeper than MAX_JSON_DEPTH -> 400;
  schema errors, too many objects (MAX_OBJECTS per list) or unsupported schemaVersion -> 422.
  No input gives a 500.

Run:  .venv\\Scripts\\python -m uvicorn civilverse_engine.app:app --reload --port 8000
"""
from __future__ import annotations

import json
from typing import Any

from fastapi import FastAPI, HTTPException, Request
from fastapi.middleware.cors import CORSMiddleware
from pydantic import ValidationError

from . import __version__
from .schema import MAX_BODY_BYTES, MAX_JSON_DEPTH, SCHEMA_VERSION, ProjectFileError, load_project_with_report, unknown_fields
from .units import UNIT_TABLE, UnitError, convert
from .validate import issues_as_dicts, summary, validate

app = FastAPI(title="CIVILVERSE PRO Engine", version=__version__)
app.add_middleware(CORSMiddleware, allow_origins=["http://localhost:5173"], allow_methods=["*"], allow_headers=["*"])


@app.get("/api/health")
def health() -> dict[str, Any]:
    return {"status": "ok", "version": __version__, "schemaVersion": SCHEMA_VERSION, "solver": "not available (Package 01)"}


def _depth_ok(obj: Any, limit: int) -> bool:
    """Iterative depth check (no recursion)."""
    stack = [(obj, 1)]
    while stack:
        o, d = stack.pop()
        if isinstance(o, (dict, list)):
            if d > limit:
                return False
            stack.extend((v, d + 1) for v in (o.values() if isinstance(o, dict) else o))
    return True


async def _read_json(request: Request) -> Any:
    declared = request.headers.get("content-length")
    if declared is not None and declared.isdigit() and int(declared) > MAX_BODY_BYTES:
        raise HTTPException(status_code=413, detail=f"request body larger than {MAX_BODY_BYTES} bytes")
    body = bytearray()
    async for chunk in request.stream():
        body += chunk
        if len(body) > MAX_BODY_BYTES:
            raise HTTPException(status_code=413, detail=f"request body larger than {MAX_BODY_BYTES} bytes")
    try:
        data = json.loads(body)
    except (ValueError, RecursionError) as exc:  # JSONDecodeError, bad UTF-8, too deep for the parser
        raise HTTPException(status_code=400, detail="body is not valid JSON or is nested too deeply") from exc
    if not _depth_ok(data, MAX_JSON_DEPTH):
        raise HTTPException(status_code=400, detail=f"JSON nested deeper than {MAX_JSON_DEPTH} levels")
    return data


@app.post("/api/v1/projects/validate")
async def validate_project(request: Request) -> dict[str, Any]:
    data = await _read_json(request)
    try:
        p, migrated_from = load_project_with_report(data)
    except ProjectFileError as exc:
        raise HTTPException(status_code=422, detail=[{"loc": ["schemaVersion"], "msg": str(exc)}]) from exc
    except ValidationError as exc:
        raise HTTPException(status_code=422, detail=[{"loc": [str(x) for x in e["loc"]], "msg": e["msg"]} for e in exc.errors()[:50]]) from exc
    issues = validate(p)
    return {"summary": summary(p, issues), "issues": issues_as_dicts(issues), "unknownFields": unknown_fields(p), "migratedFrom": migrated_from}


@app.get("/api/v1/units/convert")
def convert_units(dim: str, value: float, src: str, dst: str) -> dict[str, Any]:
    if dim not in UNIT_TABLE:
        raise HTTPException(status_code=400, detail=f"unknown dimension {dim}")
    try:
        result = convert(dim, value, src, dst)
    except UnitError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    return {"dim": dim, "value": result, "unit": dst}