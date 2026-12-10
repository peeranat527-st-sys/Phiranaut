"""Pydantic mirror of the project file schema (web/src/core/model/schema.ts).

The TypeScript zod schema is the primary definition; this mirror lets the
Python engine read and validate the same JSON. Keep both in sync and bump
SCHEMA_VERSION together. See docs/DATA_SCHEMA.md.
"""
from __future__ import annotations

import math
from typing import Annotated, Any, Literal, Optional, Union

from pydantic import AfterValidator, BaseModel, ConfigDict, Field

from .units import UNIT_TABLE

SCHEMA_ID = "civilverse.project"
SCHEMA_VERSION = 1


def _finite(v: float) -> float:
    if not math.isfinite(v):
        raise ValueError("must be a finite number")
    return v


def _positive(v: float) -> float:
    _finite(v)
    if v <= 0:
        raise ValueError("must be > 0")
    return v


Finite = Annotated[float, AfterValidator(_finite)]
Positive = Annotated[float, AfterValidator(_positive)]
Id = Annotated[str, Field(min_length=1)]


class Strict(BaseModel):
    model_config = ConfigDict(extra="forbid")


class DisplayUnits(Strict):
    length: str
    force: str
    stress: str
    mass: str
    angle: str
    moment: str
    area: str
    volume: str
    density: str

    def problems(self) -> list[str]:
        return [f"unknown {d} unit '{u}'" for d, u in self.model_dump().items() if u not in UNIT_TABLE[d]]


class ProjectMeta(Strict):
    projectId: Id
    name: str
    number: str
    description: str
    client: str
    location: str
    engineer: str
    createdAt: str
    modifiedAt: str
    projectVersion: int = Field(ge=0)


class Settings(Strict):
    units: DisplayUnits
    coordinateSystem: Literal["global-rh-z-up"]
    mergeTolerance: Positive


class GridLine(Strict):
    id: Id
    label: Annotated[str, Field(min_length=1)]
    coord: Finite


class Grids(Strict):
    x: list[GridLine]
    y: list[GridLine]
    visible: bool


class Story(Strict):
    id: Id
    name: Annotated[str, Field(min_length=1)]
    elevation: Finite
    visible: bool
    description: str


class GridRef(Strict):
    x: Optional[Id]
    y: Optional[Id]


class Node(Strict):
    id: Id
    x: Finite
    y: Finite
    z: Finite
    storyId: Optional[Id]
    grid: GridRef
    restraintId: Optional[Id]
    metadata: dict[str, Any]


class _MaterialBase(Strict):
    id: Id
    name: Annotated[str, Field(min_length=1)]
    density: Positive
    source: str
    sample: bool


class Concrete(_MaterialBase):
    kind: Literal["concrete"]
    fc: Positive
    E: Positive
    poisson: Annotated[float, Field(ge=0, lt=0.5)]
    thermal: Finite


class Rebar(_MaterialBase):
    kind: Literal["rebar"]
    grade: Annotated[str, Field(min_length=1)]
    fy: Positive
    fu: Positive
    E: Positive


class Steel(_MaterialBase):
    kind: Literal["steel"]
    grade: Annotated[str, Field(min_length=1)]
    fy: Positive
    fu: Positive
    E: Positive
    poisson: Annotated[float, Field(ge=0, lt=0.5)]


Material = Annotated[Union[Concrete, Rebar, Steel], Field(discriminator="kind")]

SectionShape = Literal["rect", "circle", "H", "I", "channel", "angle", "RHS", "SHS", "CHS"]


class Section(Strict):
    id: Id
    name: Annotated[str, Field(min_length=1)]
    shape: SectionShape
    dims: dict[str, Finite]
    materialId: Id


class Offsets(Strict):
    start: Finite
    end: Finite


class _MemberBase(Strict):
    id: Id
    startNode: Id
    endNode: Id
    sectionId: Id
    materialId: Id
    rotation: Finite
    offsets: Offsets
    releaseId: Optional[Id]


class Column(_MemberBase):
    type: Literal["column"]
    baseStoryId: Optional[Id]
    topStoryId: Optional[Id]


class Beam(_MemberBase):
    type: Literal["beam"]
    storyId: Optional[Id]


Member = Annotated[Union[Column, Beam], Field(discriminator="type")]


class Future(Strict):
    loadCases: list[dict[str, Any]]
    loadCombinations: list[dict[str, Any]]
    nodalLoads: list[dict[str, Any]]
    memberLoads: list[dict[str, Any]]
    boundaryConditions: list[dict[str, Any]]
    endReleases: list[dict[str, Any]]
    analysisResults: None
    designResults: None
    reinforcement: list[Any]
    quantities: None
    drawingRefs: list[Any]


class ViewShow(Strict):
    grid: bool
    nodes: bool
    columns: bool
    beams: bool
    stories: bool
    labels: bool
    globalAxes: bool
    localAxes: bool


class ViewSettings(Strict):
    displayMode: Literal["solid", "wireframe", "analytical"]
    projection: Literal["perspective", "orthographic"]
    show: ViewShow
    activeStoryId: Optional[Id]
    storyFilter: Literal["all", "active"]


class ProjectFile(Strict):
    schema_: Literal["civilverse.project"] = Field(alias="schema")
    schemaVersion: Literal[1]
    meta: ProjectMeta
    settings: Settings
    grids: Grids
    stories: list[Story]
    nodes: list[Node]
    materials: list[Material]
    sections: list[Section]
    members: list[Member]
    future: Future
    view: ViewSettings

    model_config = ConfigDict(extra="forbid", populate_by_name=True)
