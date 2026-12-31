"""Backward Euler integration of an initially heated rod with clamped end temperatures."""

from math import exp, inf, pi
from typing import Self

import numpy as np
from pydantic import model_validator
from scipy.linalg import cho_solve_banded, cholesky_banded

from .sdk import Context, Curve, Evidence, Metric, Result, Solver, Strict, number


class CoolingRod(Strict):
    length: float = number("Rod length", "Geometry", "m", 0.2, 0.001, 100)
    conductivity: float = number("Conductivity", "Material", "W/(m·K)", 200, 0.01, 5000)
    density: float = number("Density", "Material", "kg/m³", 2500, 1, 30000)
    capacity: float = number("Specific heat", "Material", "J/(kg·K)", 800, 10, 20000)
    sink: float = number("Both ends", "Initial and boundary conditions", "K", 293.15, 1, 3000)
    amplitude: float = number(
        "Initial center rise", "Initial and boundary conditions", "ΔK", 80, 0, 2000
    )
    duration: float = number("Duration", "Solver settings", "s", 40, 0.0001, 1e6)
    nodes: int = number("Nodes (odd)", "Solver settings", "", 101, 5, 301)
    steps: int = number("Time steps", "Solver settings", "", 200, 10, 2000)

    @model_validator(mode="after")
    def grid(self) -> Self:
        if self.nodes % 2 == 0:
            raise ValueError("Choose an odd node count to sample the center.")
        if self.decay() / self.steps > 1:
            raise ValueError(
                "Time step exceeds one decay time. Shorten duration or increase steps."
            )
        return self

    def decay(self) -> float:
        return (
            pi**2
            * self.conductivity
            * self.duration
            / (self.density * self.capacity * self.length**2)
        )


def solve(p: CoolingRod, context: Context) -> Result:
    n = p.nodes
    dx = p.length / (n - 1)
    dt = p.duration / p.steps
    storage = p.density * p.capacity * dx
    r = p.conductivity * dt / (storage * dx)
    x = np.linspace(0, p.length, n)
    time = np.linspace(0, p.duration, p.steps + 1)
    # Unknowns are interior temperature rises above the common sink.
    initial = p.amplitude * np.sin(pi * x[1:-1] / p.length)
    u = initial.copy()
    ab = np.full((2, n - 2), -r)
    ab[0, :] = 1 + 2 * r
    factor = cholesky_banded(ab, lower=True)
    frames = []
    snapshots = set(np.linspace(0, p.steps, 11, dtype=int))
    center = [p.sink + p.amplitude]
    released = 0.0
    for step in range(p.steps + 1):
        if step:
            context.check()
            u = cho_solve_banded((factor, True), u, check_finite=False)
            released += dt * p.conductivity * (u[0] + u[-1]) / dx
            center.append(float(p.sink + u[len(u) // 2]))
        if step in snapshots:
            frames.append(
                Curve(
                    title=f"Field at {time[step]:.6g} s",
                    x_label="Position",
                    x_unit="m",
                    y_label="Temperature",
                    y_unit="K",
                    x=x.tolist(),
                    y=(p.sink + np.pad(u, 1)).tolist(),
                )
            )
    flux = -p.conductivity * np.gradient(np.pad(u, 1), dx, edge_order=2)
    error = max(abs(u - initial * exp(-p.decay())))
    return Result(
        metrics=[
            Metric(label="Final center temperature", value=center[-1], unit="K"),
            Metric(label="Center cooling", value=center[0] - center[-1], unit="ΔK"),
            Metric(label="Heat removed per area", value=released, unit="J/m²"),
            Metric(label="Time step", value=dt, unit="s"),
        ],
        diagnostics=[
            Metric(label="Final max error", value=error, unit="ΔK"),
            Metric(
                label="Energy imbalance",
                value=abs(storage * np.sum(initial - u) - released),
                unit="J/m²",
            ),
        ],
        curves=[
            Curve(
                title="Center history",
                x_label="Time",
                x_unit="s",
                y_label="Temperature",
                y_unit="K",
                x=time.tolist(),
                y=center,
            ),
            Curve(
                title="Final heat flux",
                x_label="Position",
                x_unit="m",
                y_label="Heat flux",
                y_unit="W/m²",
                x=x.tolist(),
                y=flux.tolist(),
            ),
            *frames,
        ],
        warnings=["Coarse resolution. Increase the node or step count and compare results."]
        if p.decay() / p.steps > 0.05 or n < 21
        else [],
    )


def verify() -> list[Evidence]:
    checks = []
    for amplitude in (0.0, 80.0):
        p = CoolingRod(
            length=0.2,
            conductivity=200,
            density=2500,
            capacity=800,
            sink=293.15,
            amplitude=amplitude,
            duration=40,
            nodes=101,
            steps=200,
        )
        expected = 293.15 + amplitude * exp(-pi * pi / 10)
        result = solve(p, Context(inf))
        checks.append(
            Evidence(
                reference="Sine decay at 40 s" if amplitude else "Isothermal limit",
                error=abs(result.metrics[0].value - expected),
                tolerance=0.08 if amplitude else 1e-10,
                unit="K",
            )
        )
    return checks


plugin = Solver(
    "transient",
    "1.0.0",
    "Heat transfer",
    "Transient rod cooling",
    "Cooling pulse",
    "Backward Euler",
    "ρ cp ∂T/∂t = k ∂²T/∂x². Initially T = Tₑ + A sin(πx/L). Exact amplitude scales as exp(−π²kt/(ρ cp L²)).",
    "Constant material properties and cross-section. No generation or side losses. Both ends held at Tₑ. Centered spatial differences and implicit time stepping. Refine both grids to reduce error.",
    "Flux positive to the right. Heat removed sums outward boundary-face fluxes at each time step. Final flux curve uses second-order derivatives. Temperatures in K in tables and exports.",
    CoolingRod,
    solve,
    verify,
)
