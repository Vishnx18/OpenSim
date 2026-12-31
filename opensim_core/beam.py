from math import inf
from typing import Literal

import numpy as np

from .sdk import Context, Curve, Evidence, Metric, Result, Solver, Strict, choice, number


class Beam(Strict):
    support: Literal["Simply supported", "Cantilever"] = choice(
        "Support", "Geometry", "Simply supported"
    )
    length: float = number("Span", "Geometry", "m", 2, 0.01, 100)
    modulus: float = number("Young’s modulus", "Material", "Pa", 2e11, 1e5, 1e12)
    inertia: float = number("Second moment", "Material", "m⁴", 8e-6, 1e-12, 1)
    load: Literal["Point", "Uniform"] = choice("Load type", "Boundary conditions", "Point")
    force: float = number("Total load", "Boundary conditions", "N", 1200, 0, 1e7)


def solve(b: Beam, context: Context) -> Result:
    length, f, ei = b.length, b.force, b.modulus * b.inertia
    fixed = b.support == "Cantilever"
    point = b.load == "Point"
    x = np.linspace(0, length, 101)
    if fixed:
        shear = f * np.ones_like(x) if point else f * (1 - x / length)
        moment = -f * (length - x) if point else -f * (length - x) ** 2 / (2 * length)
        if point:
            v = f * x**2 * (3 * length - x) / (6 * ei)
            rotation = f * x * (2 * length - x) / (2 * ei)
        else:
            v = f * x**2 * (6 * length**2 - 4 * length * x + x**2) / (24 * length * ei)
            rotation = f * (length**3 - (length - x) ** 3) / (6 * length * ei)
    elif point:
        # Include both one-sided values across the shear jump.
        x = np.insert(x, 50, length / 2)
        sign = np.where(np.arange(len(x)) <= 50, 1.0, -1.0)
        z = np.minimum(x, length - x)
        shear = sign * f / 2
        moment = f * z / 2
        v = f * z * (3 * length**2 - 4 * z**2) / (48 * ei)
        rotation = sign * f * (length**2 - 4 * z**2) / (16 * ei)
    else:
        shear = f * (0.5 - x / length)
        moment = f * x * (length - x) / (2 * length)
        v = f * x * (length**3 - 2 * length * x**2 + x**3) / (24 * length * ei)
        rotation = f * (length**3 - 6 * length * x**2 + 4 * x**3) / (24 * length * ei)
    context.check()
    left = f if fixed else f / 2
    right = f - left
    arm = length if fixed and point else length / 2
    couple = f * arm if fixed else 0.0
    if v.max() / length > 0.1:
        raise ValueError("Deflection exceeds 10% of span. Reduce load or increase stiffness.")
    warnings = (
        ["Deflection exceeds 1% of span. Small-deflection theory may be inaccurate."]
        if v.max() / length > 0.01
        else []
    )
    return Result(
        metrics=[
            Metric(label="Peak deflection", value=v.max(), unit="m"),
            Metric(label="Peak |moment|", value=np.max(abs(moment)), unit="N·m"),
            Metric(label="Left reaction", value=left, unit="N"),
            Metric(label="Right reaction", value=right, unit="N"),
            Metric(label="Left couple", value=couple, unit="N·m"),
        ],
        diagnostics=[
            Metric(label="Force residual", value=abs(left + right - f), unit="N"),
            Metric(
                label="Moment residual", value=abs(right * length + couple - f * arm), unit="N·m"
            ),
        ],
        warnings=warnings,
        curves=[
            Curve(
                title=name,
                x_label="Position",
                x_unit="m",
                x=x.tolist(),
                y_label=name,
                y_unit=unit,
                y=values.tolist(),
            )
            for name, unit, values in [
                ("Deflection", "m", v),
                ("Rotation", "rad", rotation),
                ("Bending moment", "N·m", moment),
                ("Shear force", "N", shear),
            ]
        ],
    )


def verify() -> list[Evidence]:
    records = []
    for support in ("Simply supported", "Cantilever"):
        for load in ("Point", "Uniform"):
            b = Beam.model_validate(
                dict(
                    length=2.0, modulus=2e11, inertia=8e-6, force=1200.0, load=load, support=support
                )
            )
            expected = {
                "Simply supported": {"Point": 0.000125, "Uniform": 0.000078125},
                "Cantilever": {"Point": 0.002, "Uniform": 0.00075},
            }
            actual = solve(b, Context(inf)).metrics[0].value
            records.append(
                Evidence(
                    reference=support + " · " + load,
                    error=abs(actual - expected[support][load]),
                    unit="m",
                    tolerance=1e-12,
                )
            )
    return records


plugin = Solver(
    "beam",
    "1.0.0",
    "Structures",
    "Euler–Bernoulli beam",
    "Steel beam",
    "Closed form",
    "EI v″ = −M · V = dM/dx. Point load at midspan (simple) or free tip (cantilever). Uniform intensity = total load / span.",
    "Prismatic slender beam, constant EI, linear elasticity and small slopes. Simple supports at ends or clamp at left. No shear deformation, buckling, fracture or fatigue. Exact formulas sampled at 101 stations. Both shear limits at the midspan jump.",
    "Positive deflection and load downward. Rotation = dv/dx. Reactions upward, external couple counterclockwise, sagging moment positive. Shear inside span, just before end loads.",
    Beam,
    solve,
    verify,
)
