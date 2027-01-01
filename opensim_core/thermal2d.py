"""Steady, constant-thickness heat conduction on a labelled polygon."""

from math import dist
from time import perf_counter
from typing import Literal

import numpy as np
from pydantic import Field, model_validator
from scipy.sparse import coo_matrix
from scipy.sparse.linalg import spsolve

from .mesh import Sketch, Vertex, generate
from .sdk import Context, Evidence, Metric, Result, Solver, Strict, ThermalField, number


class Edge(Strict):
    kind: Literal["Insulated", "Temperature", "Heat flux", "Convection"]
    value: float = Field(ge=-1e8, le=1e8)

    h: float | None = Field(default=None, ge=0.01, le=1e6)

    @model_validator(mode="after")
    def physical(self) -> "Edge":
        if self.kind == "Convection" and self.h is None:
            raise ValueError("Convection requires a positive heat transfer coefficient h.")
        if self.kind != "Convection" and self.h is not None:
            raise ValueError("Only convection edges accept a heat transfer coefficient.")
        if self.kind in {"Temperature", "Convection"} and not 0 < self.value <= 5000:
            raise ValueError("Set each fixed or ambient temperature above 0 K and at most 5000 K.")
        if self.kind == "Insulated" and self.value != 0:
            raise ValueError("An insulated edge requires zero flux.")
        return self


INSULATED = Edge(kind="Insulated", value=0)
COLD = Edge(kind="Temperature", value=293.15)
HOT = Edge(kind="Temperature", value=373.15)


class Panel(Sketch):
    edges: list[Edge] = Field(
        min_length=3,
        max_length=24,
        title="Edge conditions",
        json_schema_extra={
            "group": "Edge conditions",
            "unit": "K or W/m², h in W/(m²·K)",
            "example": [
                e.model_dump(exclude_none=True)
                for e in (INSULATED, COLD, INSULATED, INSULATED, INSULATED, HOT)
            ],
        },
    )
    thickness: float = number("Thickness", "Panel", "m", 0.01, 1e-5, 1)
    conductivity: float = number("Conductivity", "Panel", "W/(m·K)", 205, 0.01, 5000)
    generation: float = number("Heat generation", "Panel", "W/m³", 0, 0, 1e9)

    @model_validator(mode="after")
    def check_edges(self) -> "Panel":
        if len(self.edges) != len(self.vertices):
            raise ValueError("Assign one condition per outline edge, including the closing edge.")
        if not any(e.kind in {"Temperature", "Convection"} for e in self.edges):
            raise ValueError(
                "Set a temperature or convection on at least one edge to anchor the solution."
            )
        for i, edge in enumerate(self.edges):
            prev = self.edges[i - 1]
            if prev.kind == edge.kind == "Temperature" and prev.value != edge.value:
                raise ValueError(
                    f"Fixed temperatures conflict at vertex {i + 1}. Match them or separate the edges."
                )
        return self


def solve(p: Panel, ctx: Context) -> Result:
    result, paths = generate(p, ctx)
    grid = result.mesh
    if grid is None or min(grid.quality) < 1e-5:
        raise ValueError("Triangles are too slender for heat flow. Adjust nearby vertices.")
    xy = np.asarray(grid.points)
    cells = np.asarray(grid.triangles)
    area = np.asarray(grid.areas)
    count = len(xy)
    # Each shape function has a constant gradient normal to its opposite edge.
    vertices = xy[cells]
    delta = np.roll(vertices, -1, axis=1) - np.roll(vertices, 1, axis=1)
    gradients = np.stack((delta[:, :, 1], -delta[:, :, 0]), axis=2) / (2 * area[:, None, None])
    volume = area * p.thickness
    local = p.conductivity * volume[:, None, None] * (gradients @ gradients.transpose(0, 2, 1))
    row = np.repeat(cells, 3, axis=1).ravel()
    col = np.tile(cells, (1, 3)).ravel()
    matrix = coo_matrix((local.ravel(), (row, col)), shape=(count, count)).tocsr()
    loads = np.zeros(count)
    np.add.at(loads, cells, (volume * p.generation / 3)[:, None])
    fixed = np.zeros(count, dtype=bool)
    # Solve for offsets to avoid cancellation near a uniform temperature.
    base = next(e.value for e in p.edges if e.kind in {"Temperature", "Convection"})
    # Integrated Robin stiffness, including the off-diagonal shape function products.
    film_rows: list[int] = []
    film_cols: list[int] = []
    film_values: list[float] = []
    films: list[tuple[int, int, int, float, float]] = []
    offset = np.zeros(count)
    supplied = 0.0
    for index, (edge, path) in enumerate(zip(p.edges, paths, strict=True)):
        if edge.kind == "Temperature":
            fixed[path] = True
            offset[path] = edge.value - base
        elif edge.h is not None:
            ambient = edge.value - base
            for a, b in zip(path[:-1], path[1:], strict=True):
                ha = edge.h * p.thickness * dist(xy[a], xy[b])
                film_rows.extend((a, a, b, b))
                film_cols.extend((a, b, a, b))
                film_values.extend((ha / 3, ha / 6, ha / 6, ha / 3))
                loads[[a, b]] += ha * ambient / 2
                films.append((index, a, b, ha, ambient))
        elif edge.kind == "Heat flux":
            for a, b in zip(path[:-1], path[1:], strict=True):
                power = edge.value * p.thickness * dist(xy[a], xy[b])
                supplied += power
                loads[[a, b]] += power / 2
    ctx.check()
    if films:
        matrix += coo_matrix((film_values, (film_rows, film_cols)), shape=(count, count)).tocsr()
    free = ~fixed
    if np.any(free):
        offset[free] = spsolve(matrix[free][:, free], (loads - matrix @ offset)[free])
    temperature = base + offset
    if not np.isfinite(temperature).all() or np.min(temperature) <= 0:
        raise ValueError(
            "Invalid absolute temperature. Check the heat flux, generation and conductivity."
        )
    flux = -p.conductivity * np.einsum("ij,ijk->ik", offset[cells], gradients)
    # Reactions on prescribed nodes give total power through temperature boundaries.
    residual = matrix @ offset - loads
    reactions = residual[fixed]
    generated = float(volume.sum()) * p.generation
    net = float(reactions.sum())
    cooling: dict[int, float] = {}
    for index, a, b, ha, ambient in films:
        watts = float(ha * ((offset[a] + offset[b]) / 2 - ambient))
        cooling[index] = cooling.get(index, 0.0) + watts
    removed = sum(cooling.values())
    error = abs(net + supplied + generated - removed)
    scale = max(
        1.0,
        float(abs(reactions).sum()) + sum(map(abs, cooling.values())) + generated + abs(supplied),
    )
    if max(error, float(abs(residual[free]).max(initial=0))) > 1e-8 * scale:
        raise ValueError("Heat balance failed. Improve element shapes or reduce input extremes.")
    ctx.check()
    grid.thermal = ThermalField(temperature=temperature.tolist(), flux=flux.tolist())
    result.metrics = [
        Metric(label="Hottest node", value=float(temperature.max()), unit="K"),
        Metric(label="Coldest node", value=float(temperature.min()), unit="K"),
        Metric(
            label="Mean temperature",
            value=float(np.average(temperature[cells].mean(axis=1), weights=area)),
            unit="K",
        ),
        Metric(
            label="Peak heat flux", value=float(np.linalg.norm(flux, axis=1).max()), unit="W/m²"
        ),
    ]
    result.diagnostics = [
        Metric(label="Fixed edges · net in", value=net, unit="W"),
        Metric(label="Flux edges · net in", value=supplied, unit="W"),
        Metric(label="Generated", value=generated, unit="W"),
        Metric(label="Heat imbalance", value=error, unit="W"),
        Metric(label="Fixed edges · in", value=float(reactions.clip(min=0).sum()), unit="W"),
        Metric(label="Fixed edges · out", value=float(-reactions.clip(max=0).sum()), unit="W"),
        Metric(label="Triangles", value=len(cells), unit="1"),
    ]
    if films:
        result.metrics.append(Metric(label="Convection · net out", value=removed, unit="W"))
        result.diagnostics.extend(
            Metric(label=f"Edge {i + 1} · film out", value=q, unit="W") for i, q in cooling.items()
        )
    if not free.any():
        result.warnings.append(
            "All nodes have prescribed temperatures. Increase refinement to resolve the interior."
        )
    if float(temperature.max()) > 5000:
        result.warnings.append(
            "Temperature exceeds 5000 K. Check input loads and constant property assumptions."
        )
    return result


def verify() -> list[Evidence]:
    ctx = Context(perf_counter() + 2)
    p = Panel(
        vertices=[Vertex(x=x, y=y) for x, y in [(0, 0), (0.2, 0), (0.2, 0.1), (0, 0.1)]],
        levels=2,
        thickness=0.01,
        conductivity=10,
        generation=0,
        edges=[INSULATED, Edge(kind="Heat flux", value=4000), INSULATED, COLD],
    )
    r = solve(p, ctx)
    if not r.mesh or not r.mesh.thermal:
        raise ValueError("Missing thermal field.")
    field = r.mesh.thermal
    expected = 293.15 + 400 * np.asarray(r.mesh.points)[:, 0]
    film = Edge(kind="Convection", value=293.15, h=50)
    p.edges = [INSULATED, film, INSULATED, HOT]
    cooled = solve(p, ctx)
    # R_cond = 20 K/W, R_film = 20 K/W. The 80 K drop splits equally.
    p.edges = [film] * 4
    equilibrium = solve(p, ctx)
    p.generation = 20000
    heated = solve(p, ctx)
    return [
        Evidence(
            reference="Conduction and film in series",
            error=abs(cooled.metrics[-1].value - 2),
            unit="W",
            tolerance=1e-9,
        ),
        Evidence(
            reference="Ambient equilibrium",
            error=max(abs(m.value - 293.15) for m in equilibrium.metrics[:2]),
            unit="K",
            tolerance=1e-9,
        ),
        Evidence(
            reference="Generated heat removed by films",
            error=abs(heated.metrics[-1].value - 4),
            unit="W",
            tolerance=1e-9,
        ),
        Evidence(
            reference="Linear temperature patch",
            error=float(np.max(abs(np.asarray(field.temperature) - expected))),
            tolerance=1e-9,
            unit="K",
        ),
        Evidence(
            reference="Fourier flux vector",
            error=float(np.max(abs(np.asarray(field.flux) - [-4000, 0]))),
            tolerance=1e-7,
            unit="W/m²",
        ),
        Evidence(
            reference="Cold edge removes 4 W",
            error=abs(r.diagnostics[0].value + 4),
            tolerance=1e-10,
            unit="W",
        ),
    ]


plugin = Solver(
    id="thermal2d",
    version="1.0.0",
    discipline="Heat transfer",
    name="Polygon heat flow",
    example="Heated bracket",
    method="Linear triangular finite elements",
    equations="−∇·(k ∇T) = Q. Heat flux q = −k ∇T. Element loads use the panel thickness. Fixed-edge powers are summed nodal reactions. Convection removes h(T − T∞) per unit area.",
    assumptions="Steady planar conduction, constant isotropic conductivity and thickness. Insulated front and back. Flux is constant per triangle. Corner peaks can depend strongly on refinement.",
    conventions="Edge i starts at vertex i and ends at the next vertex, wrapping to 1. Applied flux is positive into the panel. Positive film power leaves the panel. Each convection edge has its own ambient and h. Temperatures in K internally, °C in the editor. +x right, +y up.",
    model=Panel,
    solve=solve,
    verify=verify,
)
