"""Steady cell-centered finite volumes with rectangular, orthogonal cells."""

from math import inf, pi
from typing import Literal, Self

import numpy as np
from pydantic import Field, model_validator
from scipy.sparse import diags, kronsum
from scipy.sparse.linalg import spsolve

from .sdk import (
    Context,
    Curve,
    Evidence,
    Metric,
    Result,
    ScalarGrid,
    Solver,
    Strict,
    choice,
    number,
)


class Plate(Strict):
    width: float = number("Width", "Geometry", "m", 0.6, 0.001, 10)
    height: float = number("Height", "Geometry", "m", 0.4, 0.001, 10)
    conductivity: float = number("Conductivity", "Material", "W/(m·K)", 20, 0.01, 5000)
    pattern: Literal["Uniform", "Sine product"] = choice(
        "Generation profile", "Heat source", "Sine product"
    )
    generation: float = number("Source strength", "Heat source", "W/m³", 100000, 0, 1e8)
    left: float = number("Left edge", "Boundary conditions", "K", 293.15, 1, 5000)
    right: float = number("Right edge", "Boundary conditions", "K", 293.15, 1, 5000)
    sides: Literal["Fixed", "Insulated"] = choice("Top and bottom", "Boundary conditions", "Fixed")
    edge: float | None = Field(
        None,
        title="Edge temperature",
        ge=1,
        le=5000,
        json_schema_extra={
            "group": "Boundary conditions",
            "unit": "K",
            "example": 293.15,
            "when": ["sides", "Fixed"],
        },
    )
    nx: int = number("Columns", "Solver settings", "", 51, 5, 81)
    ny: int = number("Rows", "Solver settings", "", 35, 5, 81)

    @model_validator(mode="after")
    def geometry(self) -> Self:
        if (self.sides == "Fixed") != (self.edge is not None) or (
            "edge" in self.model_fields_set and self.edge is None
        ):
            raise ValueError("Supply edge temperature only with fixed top and bottom.")
        if not 0.1 <= self.width * self.ny / (self.height * self.nx) <= 10:
            raise ValueError("Adjust rows or columns for a cell aspect ratio between 0.1 and 10.")
        return self


def solve(p: Plate, context: Context) -> Result:
    nx, ny, k = p.nx, p.ny, p.conductivity
    dx, dy = p.width / nx, p.height / ny
    x = (np.arange(nx) + 0.5) * dx
    y = (np.arange(ny) + 0.5) * dy
    source = np.full((ny, nx), p.generation)
    if p.pattern == "Sine product":
        source *= np.sin(pi * y[:, None] / p.height) * np.sin(pi * x[None, :] / p.width)

    # Each fixed edge has a half-cell resistance. Insulated faces have no conductance.
    def diagonal(size: int, fixed: bool) -> np.ndarray:
        d = np.full(size, 2.0)
        d[[0, -1]] = 3 if fixed else 1
        return d

    ax = diags([-np.ones(nx - 1), diagonal(nx, True), -np.ones(nx - 1)], [-1, 0, 1]) / dx**2
    ay = (
        diags([-np.ones(ny - 1), diagonal(ny, p.edge is not None), -np.ones(ny - 1)], [-1, 0, 1])
        / dy**2
    )
    # Reference to left temperature to retain small rises above a uniform background.
    rhs = source / k
    rhs[:, -1] += 2 * (p.right - p.left) / dx**2
    if p.edge is not None:
        rhs[[0, -1], :] += 2 * (p.edge - p.left) / dy**2
    matrix = kronsum(ax, ay, format="csr")
    context.check()
    rise = spsolve(matrix, rhs.ravel()).reshape(ny, nx)
    context.check()
    temp = rise + p.left
    if not np.isfinite(temp).all() or temp.max() > 10000:
        raise ValueError(
            "Temperature exceeds the numerical range. Reduce generation or plate size."
        )
    # Signed face fluxes use the same conductances as the energy equation.
    fx = np.zeros((ny, nx + 1))
    fy = np.zeros((ny + 1, nx))
    fx[:, 1:-1] = -k * np.diff(rise, axis=1) / dx
    fy[1:-1, :] = -k * np.diff(rise, axis=0) / dy
    fx[:, 0] = -2 * k * rise[:, 0] / dx
    fx[:, -1] = 2 * k * (rise[:, -1] - (p.right - p.left)) / dx
    if p.edge is not None:
        fy[0, :] = -2 * k * (rise[0, :] - (p.edge - p.left)) / dy
        fy[-1, :] = 2 * k * (rise[-1, :] - (p.edge - p.left)) / dy
    generated = float(np.sum(source) * dx * dy)
    out = float(np.sum(fx[:, -1] - fx[:, 0]) * dy + np.sum(fy[-1, :] - fy[0, :]) * dx)
    qx = (fx[:, 1:] + fx[:, :-1]) / 2
    qy = (fy[1:, :] + fy[:-1, :]) / 2
    residual = np.diff(fx, axis=1) * dy + np.diff(fy, axis=0) * dx - source * dx * dy
    warnings = []
    if p.edge is not None and (p.left != p.edge or p.right != p.edge):
        warnings.append(
            "Prescribed temperatures jump at a corner. Local corner fluxes are mesh-dependent."
        )
    if temp.max() > 1000:
        warnings.append("Check constant conductivity and negligible radiation at this temperature.")
    return Result(
        metrics=[
            Metric(label="Hottest cell", value=temp.max(), unit="K"),
            Metric(label="Coolest cell", value=temp.min(), unit="K"),
            Metric(label="Heat generated", value=generated, unit="W/m"),
            Metric(label="Net heat leaving", value=out, unit="W/m"),
        ],
        diagnostics=[
            Metric(label="Energy imbalance", value=abs(generated - out), unit="W/m"),
            Metric(label="Max cell residual", value=abs(residual).max(), unit="W/m"),
        ],
        grids=[
            ScalarGrid(label=label, unit=unit, x=x.tolist(), y=y.tolist(), values=values.tolist())
            for label, unit, values in [
                ("Temperature", "K", temp),
                ("X flux", "W/m²", qx),
                ("Y flux", "W/m²", qy),
            ]
        ],
        curves=[
            Curve(
                title=f"Row at y={y[ny // 2]:.5g} m",
                x_label="X",
                x_unit="m",
                y_label="Temperature",
                y_unit="K",
                x=x.tolist(),
                y=temp[ny // 2, :].tolist(),
            ),
            Curve(
                title=f"Column at x={x[nx // 2]:.5g} m",
                x_label="Y",
                x_unit="m",
                y_label="Temperature",
                y_unit="K",
                x=y.tolist(),
                y=temp[:, nx // 2].tolist(),
            ),
        ],
        warnings=warnings,
    )


def verify() -> list[Evidence]:
    params = dict(width=1.0, height=1.0, conductivity=1.0, left=300.0, nx=21, ny=21)
    linear = Plate.model_validate(
        dict(params, right=400.0, generation=0.0, pattern="Uniform", sides="Insulated")
    )
    sine = Plate.model_validate(
        dict(
            params,
            right=300.0,
            edge=300.0,
            generation=2 * pi * pi,
            pattern="Sine product",
            sides="Fixed",
        )
    )
    return [
        Evidence(
            reference=title,
            error=abs(solve(case, Context(inf)).grids[0].values[10][10] - expected),
            tolerance=tol,
            unit="K",
        )
        for case, title, expected, tol in [
            (linear, "Insulated strip", 350.0, 1e-9),
            (sine, "Sine source, 21 × 21", 301.0, 0.002),
        ]
    ]


plugin = Solver(
    "plate",
    "1.0.0",
    "Heat transfer",
    "2D steady conduction",
    "Heated plate",
    "Finite volume",
    "−k∇²T = g. Uniform g = G, or g = G sin(πx/W) sin(πy/H). Face flux = −k∇T.",
    "Constant conductivity, steady rectangular plate. Left and right fixed. Top and bottom fixed or insulated. No through-thickness loss. Sparse direct solve with cell-centered samples. Refine both axes to assess accuracy.",
    "Origin at lower left. Positive flux points right or up. Heat rates and residuals are per metre of thickness. Flux maps average adjacent face values. Extrema exclude boundary faces.",
    Plate,
    solve,
    verify,
)
