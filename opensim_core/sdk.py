"""Trusted solver contract, version 1. All serialized quantities are SI."""

from collections.abc import Callable
from dataclasses import dataclass
from time import perf_counter
from typing import Any, Generic, Literal, TypeVar

from pydantic import BaseModel, ConfigDict, Field, ValidationError


class Strict(BaseModel):
    model_config = ConfigDict(strict=True, extra="forbid", allow_inf_nan=False)


class Case(Strict):
    schema_version: Literal["1"]
    solver: str = Field(max_length=48)
    version: str = Field(max_length=24)
    units: Literal["SI"]
    inputs: dict[str, int | float | str | list[dict[str, int | float | str]]]

    def numeric(self, key: str) -> float:
        value = self.inputs[key]
        if not isinstance(value, (int, float)):
            raise ValueError(f"Expected numeric {key}.")
        return float(value)


class Metric(Strict):
    label: str
    value: float
    unit: str


class Curve(Strict):
    title: str
    x_label: str
    y_label: str
    x_unit: str
    y_unit: str
    x: list[float]
    y: list[float]


class ScalarGrid(Strict):
    """Cell-centered samples in SI. Rows increase in y, columns in x."""

    label: str
    unit: str
    x: list[float]
    y: list[float]
    values: list[list[float]]


class Displacement(Strict):
    """Nodal coordinates and motion in metres, row order increasing in y."""

    x: list[float]
    y: list[float]
    ux: list[list[float]]
    uy: list[list[float]]


class Branch(Strict):
    flow: float
    speed: float
    reynolds: float
    loss: float
    factor: float | None


class Hydraulics(Strict):
    pressures: dict[str, float]
    branches: list[Branch]


class ThermalField(Strict):
    """Temperature at nodes in K and per-triangle Fourier flux in W/m²."""

    temperature: list[float]
    flux: list[list[float]]


class PrismFace(Strict):
    name: str
    area: float
    normal: list[float]
    center: list[float]
    # Side chains follow the positive outline, regardless of entered winding.
    path: list[int] = []


class WedgeHeat(Strict):
    """Layer-major nodal K, wedge-centre flux and integrated boundary data in SI."""

    temperature: list[float]
    flux: list[list[float]]
    conductivity: list[float] | None = None
    split: int | None = None
    plane_mean: list[float]
    through: list[float]
    face_mean: list[float]
    outward: list[float]


class Extrusion(Strict):
    depth: float
    layers: int
    faces: list[PrismFace]
    aspect: list[float]
    heat: WedgeHeat | None = None


class TriangleMesh(Strict):
    """SI nodes and positively oriented elements with zero-based node indices."""

    points: list[list[float]]
    triangles: list[list[int]]
    areas: list[float]
    quality: list[float]
    thermal: ThermalField | None = None
    extrusion: Extrusion | None = None


class CellField(Strict):
    label: str
    unit: str
    values: list[float]


class ContactFace(Strict):
    """Zero-based patch indices, temperatures and jump in K, signed +X flux in W/m²."""

    y: int
    z: int
    left: float
    right: float
    jump: float
    flux: float


class ThermalInterface(Strict):
    """Join between consecutive sections. Temperatures and jump are area means."""

    x: float
    area: float
    resistance: float
    left: float
    right: float
    jump: float
    power: float
    relative_imbalance: float
    faces: list[ContactFace]


class FilmSurface(Strict):
    """Per-film summary and aligned cell IDs, areas, temperatures and outward fluxes."""

    section: int
    face: str
    area: float
    mean_temperature: float
    power: float
    cells: list[int]
    areas: list[float]
    temperature: list[float]
    flux: list[float]


class JouleHeating(Strict):
    """Terminal volts, signed amperes and integrated losses in W in section order."""

    voltage: float
    current: float
    section_power: list[float]
    relative_error: float


class HeatFrame(Strict):
    """End of one implicit step, in seconds, watts, joules and kelvin."""

    time: float
    stage: int
    factor: float
    generated: float
    outward: float
    stored: float
    peak: float
    mean: float
    temperature: list[float]


class HeatHistory(Strict):
    frames: list[HeatFrame]
    nominal_generation: list[float]
    nominal_watts: list[float]
    minimum: float
    maximum: float


class Structure(Strict):
    """Reference nodes in m, VTK hexahedra and physical displacement vectors in m."""

    points: list[list[float]]
    cells: list[list[int]]
    displacement: list[list[float]]


class Volume(Strict):
    """Rectilinear face coordinates, occupied cell indices and zero-based part IDs."""

    x: list[float]
    y: list[float]
    z: list[float]
    cells: list[list[int]]
    parts: list[int]
    fields: list[CellField]
    interfaces: list[ThermalInterface] = []
    surfaces: list[FilmSurface] = []
    joule: JouleHeating | None = None
    history: HeatHistory | None = None
    structure: Structure | None = None


class Result(Strict):
    metrics: list[Metric]
    curves: list[Curve]
    diagnostics: list[Metric]
    warnings: list[str] = []
    states: list[dict[str, float]] = []
    grids: list[ScalarGrid] = []
    displacement: Displacement | None = None
    network: Hydraulics | None = None
    mesh: TriangleMesh | None = None
    volume: Volume | None = None


class Evidence(Strict):
    reference: str
    error: float
    tolerance: float
    unit: str


@dataclass(frozen=True)
class Context:
    deadline: float

    def check(self) -> None:
        if perf_counter() > self.deadline:
            raise TimeoutError("Local solve exceeded the time budget")


T = TypeVar("T", bound=Strict)


@dataclass(frozen=True)
class Solver(Generic[T]):
    id: str
    version: str
    discipline: str
    name: str
    example: str
    method: str
    equations: str
    assumptions: str
    conventions: str
    model: type[T]
    solve: Callable[[T, Context], Result]
    verify: Callable[[], list[Evidence]]

    def input_schema(self) -> dict[str, Any]:
        schema = self.model.model_json_schema()
        fields = dict(schema["properties"])
        # The catalog publishes the fields separately, without the schema root.
        for spec in fields.values():
            for variant in spec.get("anyOf", [spec]):
                ref = variant.get("items", {}).get("$ref")
                if ref:
                    variant["items"] = schema["$defs"][ref.rsplit("/", 1)[1]]
        return fields

    def metadata(self) -> dict[str, Any]:
        return {
            k: getattr(self, k)
            for k in (
                "id",
                "version",
                "discipline",
                "name",
                "example",
                "method",
                "equations",
                "assumptions",
                "conventions",
            )
        } | {"fields": self.input_schema()}

    def validate(self, case: Case) -> T:
        if case.solver != self.id or case.version != self.version:
            raise ValueError("Incompatible solver or version. Migrate the case explicitly.")
        try:
            return self.model.model_validate(case.inputs)
        except ValidationError as exc:
            errors = exc.errors(include_input=False)
            raise ValueError(
                "; ".join(f"{'.'.join(map(str, e['loc']))}: {e['msg']}" for e in errors[:4])
            ) from exc

    def export(self, result: Result) -> dict[str, Any]:
        return result.model_dump(mode="json")


def number(title: str, group: str, unit: str, default: float, low: float, high: float) -> Any:
    return Field(
        title=title,
        ge=low,
        le=high,
        json_schema_extra={"group": group, "unit": unit, "example": default},
    )


def choice(title: str, group: str, default: str) -> Any:
    return Field(title=title, json_schema_extra={"group": group, "unit": "", "example": default})
