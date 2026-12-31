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
    inputs: dict[str, int | float | str]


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


class Result(Strict):
    metrics: list[Metric]
    curves: list[Curve]
    diagnostics: list[Metric]
    warnings: list[str] = []
    states: list[dict[str, float]] = []
    grids: list[ScalarGrid] = []
    displacement: Displacement | None = None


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
        return dict(self.model.model_json_schema()["properties"])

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
