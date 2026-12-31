"""Exact free response of a viscously damped, linear one-mass oscillator."""

from math import ceil, exp, inf, pi, sqrt
from typing import Self

import numpy as np
from pydantic import model_validator

from .sdk import Context, Curve, Evidence, Metric, Result, Solver, Strict, number


class Oscillator(Strict):
    mass: float = number("Mass", "System", "kg", 2, 0.001, 1e5)
    stiffness: float = number("Stiffness", "System", "N/m", 200, 0.01, 1e9)
    damping: float = number("Damping ratio", "System", "", 0.08, 0, 5)
    displacement: float = number("Displacement", "Initial conditions", "m", 0.05, -10, 10)
    velocity: float = number("Velocity", "Initial conditions", "m/s", 0, -100, 100)
    duration: float = number("Duration", "Solver settings", "s", 3, 0.0001, 1e4)

    def intervals(self) -> int:
        # Sample at least 40 points per undamped period and resolve fast decay.
        rate = sqrt(self.stiffness / self.mass) * max(40 / (2 * pi), 20 * self.damping)
        return max(400, ceil(rate * self.duration))

    @model_validator(mode="after")
    def resolution(self) -> Self:
        if self.intervals() > 2000:
            raise ValueError("Shorten duration to resolve the response within 2,000 intervals.")
        return self


def solve(p: Oscillator, context: Context) -> Result:
    w = sqrt(p.stiffness / p.mass)
    z = p.damping
    a = z * w
    x0, v0 = p.displacement, p.velocity
    t = np.linspace(0, p.duration, p.intervals() + 1)
    if z <= 1:
        b = w * sqrt(1 - z * z)
        decay = np.exp(-a * t)
        cosine = np.asarray(decay * np.cos(b * t), dtype=np.float64)
        sine = np.asarray(decay * (np.sin(b * t) / b if b else t), dtype=np.float64)
    else:
        # Avoid overflow in hyperbolic functions and cancellation near critical damping.
        b = w * sqrt(z * z - 1)
        slow = np.exp((-a + b) * t)
        cosine = np.asarray(slow * (1 + np.exp(-2 * b * t)) / 2, dtype=np.float64)
        sine = np.asarray(-slow * np.expm1(-2 * b * t) / (2 * b), dtype=np.float64)
    x = x0 * cosine + (v0 + a * x0) * sine
    v = v0 * cosine - (a * v0 + w * w * x0) * sine
    acceleration = -2 * a * v - w * w * x
    energy = 0.5 * (p.mass * v * v + p.stiffness * x * x)
    context.check()
    return Result(
        metrics=[
            Metric(label="Natural frequency", value=w / (2 * pi), unit="Hz"),
            Metric(label="Damping coefficient", value=2 * p.mass * a, unit="N·s/m"),
            Metric(label="Final displacement", value=x[-1], unit="m"),
            Metric(
                label="Energy dissipated",
                value=0.0 if z == 0 else max(0.0, energy[0] - energy[-1]),
                unit="J",
            ),
        ],
        diagnostics=[
            Metric(
                label="Largest energy increase", value=max(0.0, np.diff(energy).max()), unit="J"
            ),
            Metric(label="Sample interval", value=t[1], unit="s"),
        ],
        curves=[
            Curve(
                title=name,
                x_label="Time",
                x_unit="s",
                x=t.tolist(),
                y_label=name,
                y_unit=unit,
                y=values.tolist(),
            )
            for name, unit, values in [
                ("Displacement", "m", x),
                ("Velocity", "m/s", v),
                ("Acceleration", "m/s²", acceleration),
                ("Mechanical energy", "J", energy),
            ]
        ],
        warnings=["Zero initial conditions give a stationary mass."] if x0 == v0 == 0 else [],
    )


def verify() -> list[Evidence]:
    checks = []
    for z, duration, expected, label in [
        (0.0, pi / 2, 0.0, "Quarter period"),
        (1.0, 1.0, 2 / exp(1), "Critical decay"),
        (1.25, 1.0, (4 * exp(-0.5) - exp(-2)) / 3, "Overdamped decay"),
    ]:
        case = Oscillator(
            mass=1, stiffness=1, damping=z, displacement=1, velocity=0, duration=duration
        )
        value = solve(case, Context(inf)).curves[0].y[-1]
        checks.append(
            Evidence(reference=label, error=abs(value - expected), unit="m", tolerance=1e-12)
        )
    return checks


plugin = Solver(
    "vibration",
    "1.0.0",
    "Vibrations",
    "Free vibration",
    "Damped oscillator",
    "Exact free response",
    "m x″ + c x′ + k x = 0. ωₙ = √(k/m), c = 2ζmωₙ. Energy = (mv² + kx²)/2.",
    "One mass, linear spring, viscous damping and no forcing. Exact underdamped, critical and overdamped solutions sampled in time. Check the linear travel range independently.",
    "Displacement is measured from equilibrium, positive rightward. Natural frequency is undamped. Sample spacing affects plots only.",
    Oscillator,
    solve,
    verify,
)
