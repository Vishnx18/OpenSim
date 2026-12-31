"""Straight circular pipe, fully developed flow. Darcy friction factor convention."""

from math import inf, log10, pi
from typing import Self

import numpy as np
from pydantic import model_validator
from scipy.optimize import brentq

from .sdk import Context, Curve, Evidence, Metric, Result, Solver, Strict, number


class Pipe(Strict):
    length: float = number("Length", "Geometry", "m", 10, 0.01, 1e5)
    diameter: float = number("Inner diameter", "Geometry", "m", 0.02, 0.0001, 10)
    roughness: float = number("Roughness", "Geometry", "m", 0, 0, 0.1)
    density: float = number("Density", "Fluid", "kg/m³", 1000, 0.1, 2e4)
    viscosity: float = number("Dynamic viscosity", "Fluid", "Pa·s", 0.001, 1e-6, 100)
    velocity: float = number("Mean speed", "Flow", "m/s", 0.05, 0.000001, 100)

    def reynolds(self) -> float:
        return self.density * self.velocity * self.diameter / self.viscosity

    @model_validator(mode="after")
    def limits(self) -> Self:
        if self.roughness / self.diameter > 0.05:
            raise ValueError("Relative roughness must be at most 0.05.")
        re = self.reynolds()
        if 2000 < re < 4000:
            raise ValueError("Transition region. Choose a speed giving Re ≤ 2000 or Re ≥ 4000.")
        if re > 1e7:
            raise ValueError("Re exceeds 10 million. Reduce speed or diameter.")
        return self


def colebrook(re: float, relative: float) -> tuple[float, float]:
    def residual(y: float) -> float:
        return y + 2 * log10(relative / 3.7 + 2.51 * y / re)

    y = brentq(residual, 1.0, 30.0, xtol=1e-12, maxiter=64)
    return 1 / y**2, abs(residual(y))


def solve(p: Pipe, context: Context) -> Result:
    re = p.reynolds()
    relative = p.roughness / p.diameter
    warnings = []
    diagnostics = []
    if re <= 2000:
        factor = 64 / re
        if p.roughness:
            warnings.append("Laminar flow uses 64/Re, independent of roughness.")
    else:
        factor, error = colebrook(re, relative)
        diagnostics.append(Metric(label="Colebrook residual", value=error, unit="1"))
    context.check()
    flow = pi * p.diameter**2 * p.velocity / 4
    dp = factor * p.length / p.diameter * p.density * p.velocity**2 / 2
    x = np.linspace(0, p.length, 101)
    loss = x / p.length * dp
    curves = [
        Curve(
            title="Pressure loss",
            x_label="Distance",
            x_unit="m",
            x=x.tolist(),
            y_label="Pressure loss",
            y_unit="Pa",
            y=loss.tolist(),
        )
    ]
    if re <= 2000:
        radius = np.linspace(-p.diameter / 2, p.diameter / 2, 101)
        speed = 2 * p.velocity * (1 - (2 * radius / p.diameter) ** 2)
        curves.append(
            Curve(
                title="Velocity profile",
                x_label="Across diameter",
                x_unit="m",
                x=radius.tolist(),
                y_label="Axial speed",
                y_unit="m/s",
                y=speed.tolist(),
            )
        )
    if p.length / p.diameter < (0.05 * re if re <= 2000 else 60):
        warnings.append("Short pipe. Check that the flow is fully developed at the inlet.")
    return Result(
        metrics=[
            Metric(label="Pressure drop", value=dp, unit="Pa"),
            Metric(label="Reynolds number", value=re, unit="1"),
            Metric(label="Darcy factor", value=factor, unit="1"),
            Metric(label="Volume flow", value=flow, unit="m³/s"),
            Metric(label="Hydraulic power", value=dp * flow, unit="W"),
        ],
        diagnostics=[
            Metric(label="Wall shear magnitude", value=dp * p.diameter / (4 * p.length), unit="Pa"),
            *diagnostics,
        ],
        curves=curves,
        warnings=warnings,
    )


def verify() -> list[Evidence]:
    checks = []
    for speed, expected, name in [
        (0.05, 0.064, "Laminar at Re 1,000"),
        (5.0, 0.01798977308427384, "Smooth at Re 100,000"),
    ]:
        p = Pipe(
            length=10, diameter=0.02, roughness=0, density=1000, viscosity=0.001, velocity=speed
        )
        value = solve(p, Context(inf)).metrics[2].value
        checks.append(
            Evidence(reference=name, error=abs(value - expected), unit="1", tolerance=1e-11)
        )
    return checks


plugin = Solver(
    "pipe",
    "1.0.0",
    "Fluid mechanics",
    "Circular pipe loss",
    "Water line",
    "Darcy–Weisbach",
    "Re = ρUD/μ. Δp = f (L/D) ρU²/2. Darcy f = 64/Re for Re ≤ 2000. Colebrook for 4000 ≤ Re ≤ 10⁷.",
    "Steady, fully developed, incompressible Newtonian flow in a straight horizontal full pipe. No entrance, fitting or elevation losses. Colebrook uses a bracketed root in 1/√f with absolute tolerance 10⁻¹².",
    "Positive flow from inlet to outlet. Loss is inlet pressure minus local pressure. Hydraulic power is Δp times flow. The parabolic profile applies only in laminar flow.",
    Pipe,
    solve,
    verify,
)
