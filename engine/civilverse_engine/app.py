"""FastAPI service for the engineering engine.

Package 01 exposes only schema validation, model summary and unit conversion.
There is NO structural solver yet; endpoints never return analysis results.

Run:  .venv\\Scripts\\python -m uvicorn civilverse_engine.app:app --reload --port 8000
"""
from __future__ import annotations

from typing import Any

from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import ValidationError

from . import __version__
from .schema import SCHEMA_VERSION, ProjectFile, unknown_fields
from .units import UNIT_TABLE, UnitError, convert
from .validate import issues_as_dicts, summary, validate

app = FastAPI(title="CIVILVERSE PRO Engine", version=__version__)
app.add_middleware(CORSMiddleware, allow_origins=["http://localhost:5173"], allow_methods=["*"], allow_headers=["*"])


@app.get("/api/health")
def health() -> dict[str, Any]:
    return {"status": "ok", "version": __version__, "schemaVersion": SCHEMA_VERSION, "solver": "not available (Package 01)"}


@app.post("/api/v1/projects/validate")
def validate_project(body: dict[str, Any]) -> dict[str, Any]:
    try:
        p = ProjectFile.model_validate(body)
    except ValidationError as exc:
        raise HTTPException(status_code=422, detail=[{"loc": [str(x) for x in e["loc"]], "msg": e["msg"]} for e in exc.errors()[:50]]) from exc
    issues = validate(p)
    return {"summary": summary(p), "issues": issues_as_dicts(issues), "unknownFields": unknown_fields(p)}


@app.get("/api/v1/units/convert")
def convert_units(dim: str, value: float, src: str, dst: str) -> dict[str, Any]:
    if dim not in UNIT_TABLE:
        raise HTTPException(status_code=400, detail=f"unknown dimension {dim}")
    try:
        result = convert(dim, value, src, dst)
    except UnitError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    return {"dim": dim, "value": result, "unit": dst}
