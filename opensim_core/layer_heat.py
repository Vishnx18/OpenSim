"""Two bonded sections of an insulated constant-area extrusion."""

from math import fsum
from time import perf_counter
from typing import Any, Self

import numpy as np
from pydantic import Field, model_validator

from .extrusion import Profile
from .extrusion import solve as build
from .mesh import BRACKET, Vertex
from .sdk import Context, Evidence, Metric, Result, Solver, WedgeHeat, number
from .solid import MATERIALS


def conductivity(label: str, default: float) -> Any:
    return Field(
        title=label,
        ge=0.01,
        le=5000,
        json_schema_extra={
            "group": "Section materials",
            "unit": "W/(m·K)",
            "example": default,
            "metals": {name: m["k"] for name, m in MATERIALS.items()},
        },
    )


class Layers(Profile):
    layers: int = number("Depth layers", "Section materials", "", 8, 2, 32)
    split: int = number("Join after layer", "Section materials", "", 4, 1, 31)
    base_k: float = conductivity("Base conductivity", 400)
    cap_k: float = conductivity("Cap conductivity", 50)
    base_temperature: float = number("Base temperature", "Fixed temperatures", "K", 373.15, 1, 3000)
    cap_temperature: float = number("Cap temperature", "Fixed temperatures", "K", 293.15, 1, 3000)

    @model_validator(mode="after")
    def interior(self) -> Self:
        if self.split >= self.layers:
            raise ValueError(
                "Place the join before the last layer. Each section needs at least one layer."
            )
        return self


def solve(p: Layers, ctx: Context) -> Result:
    result = build(p, ctx)
    grid = result.mesh
    if grid is None or grid.extrusion is None:
        raise ValueError("Missing wedge mesh.")
    solid = grid.extrusion
    area = fsum(grid.areas)
    dz = p.depth / p.layers
    z = dz * p.split
    k = np.where(np.arange(p.layers) < p.split, p.base_k, p.cap_k)
    resistance = dz / k
    total = fsum(resistance)
    q = (p.base_temperature - p.cap_temperature) / total
    watts = q * area
    temp = p.base_temperature - q * np.r_[0.0, np.cumsum(resistance)]
    temp[-1] = p.cap_temperature
    join = float(temp[p.split])
    # The cross section is isothermal. Integrate each linear segment separately.
    mean = (
        p.split * (p.base_temperature + join) + (p.layers - p.split) * (join + p.cap_temperature)
    ) / (2 * p.layers)
    count = len(grid.triangles)
    solid.heat = WedgeHeat(
        temperature=np.repeat(temp, len(grid.points)).tolist(),
        flux=[[0.0, 0.0, q] for _ in range(count * p.layers)],
        plane_mean=temp.tolist(),
        through=[watts] * p.layers,
        face_mean=[p.base_temperature, p.cap_temperature] + [mean] * (len(solid.faces) - 2),
        outward=[-watts, watts] + [0.0] * (len(solid.faces) - 2),
        conductivity=k.tolist(),
        split=p.split,
    )
    result.diagnostics.extend(result.metrics)
    result.metrics = [
        Metric(label="Interface temperature", value=join, unit="K"),
        Metric(label="Interface depth", value=z, unit="m"),
        Metric(label="Through power", value=watts, unit="W"),
        Metric(label="Thermal resistance", value=total / area, unit="K/W"),
        Metric(label="Effective conductivity", value=p.depth / total, unit="W/(m·K)"),
    ]
    ctx.check()
    return result


def verify() -> list[Evidence]:
    # Equal 40 mm sections at 20 and 10 W/(m K) have drops of 20 and 40 K.
    p = Layers(
        vertices=[Vertex(x=x, y=y) for x, y in BRACKET],
        depth=0.08,
        layers=4,
        split=2,
        levels=1,
        base_name="Base",
        cap_name="Cap",
        base_k=20,
        cap_k=10,
        base_temperature=360,
        cap_temperature=300,
    )
    r = solve(p, Context(perf_counter() + 2))
    return [
        Evidence(reference=label, error=abs(m.value - target), tolerance=1e-9, unit=m.unit)
        for label, m, target in [
            ("Bond temperature", r.metrics[0], 340.0),
            ("Series heat rate", r.metrics[2], 292.0),
            ("Total resistance", r.metrics[3], 60 / 292),
        ]
    ]


plugin = Solver(
    id="layerheat",
    version="1.0.0",
    discipline="Heat transfer",
    name="Two-material extrusion",
    example="Copper and steel bracket",
    method="Exact series thermal resistance on an extruded profile",
    equations="R = (L₁/k₁ + L₂/k₂)/A. P = (T₁ − T₂)/R. Interface temperature = T₁ − P L₁/(k₁ A).",
    assumptions="Steady conduction through two uniform sections of one profile. Insulated sides, fixed end temperatures, perfect contact and no internal generation. Preset conductivities are illustrative.",
    conventions="Base at Z = 0. Positive power travels toward the cap. Outward face power is positive for heat leaving the solid.",
    model=Layers,
    solve=solve,
    verify=verify,
)
