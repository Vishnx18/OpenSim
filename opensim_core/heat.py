from math import inf
from typing import Literal, Self

import numpy as np
from pydantic import Field, model_validator
from scipy.linalg import solve_banded

from .sdk import Context, Curve, Evidence, Metric, Result, Solver, Strict, choice, number


class Rod(Strict):
    length: float = number("Rod length", "Geometry", "m", 1, 0.001, 100)
    conductivity: float = number("Conductivity", "Material", "W/(m·K)", 205, 0.01, 5000)
    generation: float = number("Heat generation", "Material", "W/m³", 0, 0, 1e8)
    left: float = number("Left temperature", "Boundary conditions", "K", 373.15, 1, 5000)
    boundary: Literal["Fixed temperature", "Convection"] = choice(
        "Right boundary", "Boundary conditions", "Fixed temperature"
    )
    right: float = number("Right temperature", "Boundary conditions", "K", 293.15, 1, 5000)
    h: float | None = Field(
        None,
        title="Film coefficient",
        ge=0.1,
        le=1e5,
        json_schema_extra={
            "group": "Boundary conditions",
            "unit": "W/(m²·K)",
            "example": 25,
            "when": ["boundary", "Convection"],
        },
    )
    nodes: int = number("Mesh nodes", "Solver settings", "", 51, 3, 1001)

    @model_validator(mode="after")
    def check_boundary(self) -> Self:
        if (self.boundary == "Convection") != (self.h is not None) or (
            "h" in self.model_fields_set and self.h is None
        ):
            raise ValueError("Provide h only for convection, using a positive film coefficient.")
        return self


def solve(p: Rod, context: Context) -> Result:
    n, k, g = p.nodes, p.conductivity, p.generation
    x = np.linspace(0, p.length, n)
    dx = p.length / (n - 1)
    # Unknowns exclude prescribed nodes. Last row represents a half cell for Robin.
    m = n - 2 if p.h is None else n - 1
    ab = np.full((3, m), -1.0)
    ab[1, :] = 2
    rhs = np.full(m, g * dx * dx / k)
    if p.h is None:
        rhs[-1] += p.right - p.left
    else:
        bi = p.h * dx / k
        ab[1, -1] = 1 + bi
        rhs[-1] = rhs[-1] / 2 + bi * (p.right - p.left)
    # Solve for rise above the left end to preserve very small gradients.
    rise = np.zeros(n)
    rise[-1] = p.right - p.left
    rise[1 : m + 1] = solve_banded((1, 1), ab, rhs)
    t = p.left + rise
    context.check()
    if t.max() > 10000:
        raise ValueError(
            "Model exceeds 10,000 K. Reduce generation or length, or increase heat removal."
        )
    flux = -k * np.gradient(rise, dx, edge_order=2)
    # Independent continuous solution: T = T0 - (q0*x + g*x²/2)/k
    resistance = 0.0 if p.h is None else k / p.h
    q0 = (k * (p.left - p.right) - g * p.length * (p.length / 2 + resistance)) / (
        p.length + resistance
    )
    exact = p.left - (q0 * x + g * x * x / 2) / k
    balance = flux[-1] - flux[0] - g * p.length
    warnings = []
    if t.max() > 1000:
        warnings.append(
            "High temperature. Check the constant conductivity and negligible radiation assumptions."
        )
    if g > 0:
        warnings.append("Extrema are sampled at nodes. A peak may lie between them.")
    return Result(
        metrics=[
            Metric(label="Maximum temperature", value=t.max(), unit="K"),
            Metric(label="Minimum temperature", value=t.min(), unit="K"),
            Metric(label="Heat flux at left", value=flux[0], unit="W/m²"),
            Metric(label="Heat flux at right", value=flux[-1], unit="W/m²"),
        ],
        curves=[
            Curve(
                title="Temperature profile",
                x_label="Position",
                x_unit="m",
                y_label="Temperature",
                y_unit="K",
                x=x.tolist(),
                y=t.tolist(),
            ),
            Curve(
                title="Heat flux",
                x_label="Position",
                x_unit="m",
                y_label="Heat flux",
                y_unit="W/m²",
                x=x.tolist(),
                y=flux.tolist(),
            ),
        ],
        diagnostics=[
            Metric(label="Energy imbalance", value=abs(balance), unit="W/m²"),
            Metric(label="Max nodal error", value=np.max(abs(t - exact)), unit="ΔK"),
        ],
        warnings=warnings,
    )


def verify() -> list[Evidence]:
    records = []
    for name, g, h, expected in [
        ("Linear midpoint", 0.0, None, 340.0),
        ("Quadratic midpoint", 400.0, None, 390.0),
        ("Robin surface", 0.0, 2.0, 340.0),
    ]:
        case = Rod(
            length=2.0,
            conductivity=4.0,
            generation=g,
            left=380.0,
            right=300.0,
            nodes=11,
            boundary="Convection" if h else "Fixed temperature",
            **({"h": h} if h else {}),
        )
        value = solve(case, Context(inf)).curves[0].y[-1 if h else 5]
        records.append(
            Evidence(reference=name, error=abs(value - expected), tolerance=1e-9, unit="K")
        )
    return records


plugin = Solver(
    "heat",
    "1.0.0",
    "Heat transfer",
    "1D heat conduction",
    "Aluminum rod",
    "Steady finite difference",
    "k T″ + g = 0 · q = −k dT/dx · q(L) = h[T(L) − T∞] for convection.",
    "Steady, one-dimensional rod. Constant area and conductivity, insulated sides, uniform generation. Left temperature fixed. Right temperature is prescribed or ambient for convection. Banded direct solve, no iterative tolerance. Compare nodal values with the exact quadratic.",
    "Position increases to the right. Positive flux is to the right. Imbalance = |q(L) − q(0) − gL|. Display in °C, exports in K.",
    Rod,
    solve,
    verify,
)
