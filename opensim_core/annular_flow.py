"""Pressure-driven fully developed flow between stationary concentric cylinders."""

from math import inf, log, pi, sqrt

import numpy as np

from .circular import Annulus, check, metric, profile
from .sdk import Context, Evidence, Result, Solver, number


class Passage(Annulus):
    inner: float = number("Inner radius", "Circular geometry", "m", 0.01, 1e-5, 5)
    outer: float = number("Outer radius", "Circular geometry", "m", 0.02, 1e-4, 10)
    length: float = number("Length", "Circular geometry", "m", 1, 0.0001, 100)
    density: float = number("Density", "Fluid", "kg/m³", 900, 0.1, 30000)
    viscosity: float = number("Dynamic viscosity", "Fluid", "Pa·s", 0.05, 0.000001, 100)
    drop: float = number("Pressure drop", "Boundary conditions", "Pa", 1000, 0, 1e8)


def solve(p: Passage, ctx: Context) -> Result:
    ctx.check()
    a, b = p.inner, p.outer
    g = p.drop / p.length
    s = (b * b - a * a) / log(b / a)
    mean = g * (a * a + b * b - s) / (8 * p.viscosity)
    diameter = 2 * (b - a)
    reynolds = p.density * mean * diameter / p.viscosity
    if reynolds > 2000:
        raise ValueError(
            "Reynolds number exceeds 2000. Reduce pressure drop or increase viscosity for laminar flow."
        )
    r = p.radii()
    velocity = g * (b * b - r * r - s * np.log(b / r)) / (4 * p.viscosity)
    velocity[[0, -1]] = 0
    shear = g * (-2 * r + s / r) / 4
    fastest = sqrt(s / 2)
    peak = g * (b * b - fastest**2 - s * log(b / fastest)) / (4 * p.viscosity)
    drag = 2 * pi * p.length * (a * shear[0] - b * shear[-1])
    rate = mean * p.area()
    return Result(
        metrics=[
            metric("Flow rate", rate, "m³/s"),
            metric("Mean velocity", mean, "m/s"),
            metric("Peak velocity", peak, "m/s"),
            metric("Reynolds number", reynolds, "1"),
        ],
        curves=[profile("Velocity", "m/s", r, velocity), profile("Shear stress", "Pa", r, shear)],
        diagnostics=[
            metric("Peak radius", fastest, "m"),
            metric("Hydraulic power", rate * p.drop, "W"),
            metric("Force residual", abs(p.drop * p.area() - drag), "N"),
        ],
        warnings=[
            "The estimated entrance length exceeds the passage. Use only for a fully developed inlet."
        ]
        if 0.05 * reynolds * diameter > p.length
        else [],
    )


def verify() -> list[Evidence]:
    case = Passage(inner=0.01, outer=0.02, length=1, density=900, viscosity=0.05, drop=1000)
    r = solve(case, Context(inf))
    # Reference from quadrature of 2πr u(r) across the gap.
    return [
        check("Annular flow integral", r.metrics[0].value - 0.0001583162131850538, 1e-14, "m³/s"),
        check("Velocity at r = 15 mm", r.curves[0].y[50] - 0.2524437510817342, 1e-12, "m/s"),
        check("Pressure and wall drag", r.diagnostics[-1].value, 1e-11, "N"),
    ]


plugin = Solver(
    id="annulus",
    version="1.0.0",
    discipline="Fluid mechanics",
    name="Laminar annular flow",
    example="Concentric oil passage",
    method="Analytical annular Poiseuille flow",
    equations="G = Δp/L, S = (b²−a²)/ln(b/a). u(r) = G[b²−r²−S ln(b/r)]/(4μ). Re uses hydraulic diameter 2(b−a).",
    assumptions="Steady fully developed incompressible Newtonian flow, stationary concentric walls, no slip. No fittings, eccentricity, entrance losses or turbulence. Re ≤ 2000.",
    conventions="The coloured annulus is the fluid. Pressure falls in +x. Shear is μ du/dr, positive near the inner wall.",
    model=Passage,
    solve=solve,
    verify=verify,
)
