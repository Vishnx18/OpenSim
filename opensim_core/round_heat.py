"""Analytical steady cooling of a cylindrical pin and a pipe jacket."""

from math import exp, inf, log, pi, sqrt, tanh
from typing import Self

import numpy as np
from pydantic import model_validator

from .circular import Annulus, check, metric, profile
from .sdk import Context, Evidence, Result, Solver, Strict, number


class Fin(Strict):
    outer: float = number("Pin radius", "Circular geometry", "m", 0.005, 1e-5, 1)
    length: float = number("Fin length", "Circular geometry", "m", 0.08, 0.0001, 10)
    conductivity: float = number("Conductivity", "Material", "W/(m·K)", 205, 0.01, 5000)
    base: float = number("Base temperature", "Boundary conditions", "K", 373.15, 1, 3000)
    ambient: float = number("Ambient temperature", "Boundary conditions", "K", 293.15, 1, 3000)
    h: float = number("Film coefficient", "Boundary conditions", "W/(m²·K)", 40, 0.01, 1e6)

    @model_validator(mode="after")
    def slender(self) -> Self:
        if self.h * self.outer / (2 * self.conductivity) > 0.1:
            raise ValueError(
                "Cross-section Biot number exceeds 0.1. Reduce radius or h, or increase conductivity."
            )
        return self


def solve_fin(p: Fin, ctx: Context) -> Result:
    ctx.check()
    r, k, L = p.outer, p.conductivity, p.length
    area = pi * r * r
    m = sqrt(2 * p.h / (k * r))
    ml = m * L
    x = np.linspace(0, L, 101)
    # Scaled exponentials avoid overflow and expm1 preserves the small-flux limit.
    amplitude = (p.base - p.ambient) * np.exp(-m * x) / (1 + exp(-2 * ml))
    decay = -2 * m * (L - x)
    temp = p.ambient + amplitude * (1 + np.exp(decay))
    power = k * area * m * amplitude * (-np.expm1(decay))
    eff = tanh(ml) / ml
    return Result(
        metrics=[
            metric("Heat from base", power[0], "W"),
            metric("Tip temperature", temp[-1], "K"),
            metric("Fin efficiency", 100 * eff, "%"),
        ],
        curves=[
            profile("Temperature", "K", x, temp, axial=True),
            profile("Axial power", "W", x, power, axial=True),
        ],
        diagnostics=[
            metric("Biot number", p.h * r / (2 * k), "1"),
            metric("mL", ml, "1"),
            metric(
                "Heat imbalance",
                abs(power[0] - eff * p.h * 2 * pi * r * L * (p.base - p.ambient)),
                "W",
            ),
        ],
        warnings=[
            "A long fin concentrates heat transfer near the base. The plot samples 101 axial stations."
        ]
        if ml > 20
        else [],
    )


def verify_fin() -> list[Evidence]:
    # For mL=ln(2), sech(mL)=4/5 and tanh(mL)=3/5.
    r = 0.01
    p = Fin(outer=r, length=log(2) / 10, conductivity=100, h=50, base=400, ambient=300)
    out = solve_fin(p, Context(inf))
    return [
        check("Adiabatic tip at mL = ln 2", out.metrics[1].value - 380, 1e-10, "K"),
        check("Pin base heat rate", out.metrics[0].value - 6 * pi, 1e-10, "W"),
        check("Zero tip heat rate", out.curves[1].y[-1], 1e-12, "W"),
    ]


fin = Solver(
    id="fin",
    version="1.0.0",
    discipline="Heat transfer",
    name="Pin fin cooling",
    example="Aluminium cooling pin",
    method="Analytical fin with insulated tip",
    equations="m² = 2h/(kr). T(x) − T∞ = (Tb − T∞) cosh[m(L−x)] / cosh(mL). Efficiency = tanh(mL)/(mL).",
    assumptions="Uniform circular pin, constant properties, steady 1D conduction and side convection. Insulated tip. No radiation. Cross-section Bi ≤ 0.1.",
    conventions="x starts at the base. Positive axial power runs toward the tip. Efficiency compares heat transfer with the same side area held at base temperature.",
    model=Fin,
    solve=solve_fin,
    verify=verify_fin,
)


class Jacket(Annulus):
    conductivity: float = number("Conductivity", "Material", "W/(m·K)", 0.045, 0.001, 5000)
    wall: float = number("Pipe surface", "Boundary conditions", "K", 393.15, 1, 3000)
    ambient: float = number("Ambient temperature", "Boundary conditions", "K", 293.15, 1, 3000)
    h: float = number("Film coefficient", "Boundary conditions", "W/(m²·K)", 12, 0.01, 1e6)


def solve_jacket(p: Jacket, ctx: Context) -> Result:
    ctx.check()
    a, b, k, L = p.inner, p.outer, p.conductivity, p.length
    ambient = p.ambient
    film = 1 / (2 * pi * b * L * p.h)
    conduction = log(b / a) / (2 * pi * k * L)
    heat = (p.wall - ambient) / (film + conduction)
    bare = (p.wall - ambient) * 2 * pi * a * L * p.h
    r = p.radii()
    temp = p.wall - heat * np.log(r / a) / (2 * pi * k * L)
    flux = heat / (2 * pi * r * L)
    return Result(
        metrics=[
            metric("Heat to air", heat, "W"),
            metric("Outer surface", temp[-1], "K"),
            metric("Bare pipe heat", bare, "W"),
            metric("Critical radius", k / p.h, "m"),
        ],
        curves=[profile("Temperature", "K", r, temp), profile("Radial heat flux", "W/m²", r, flux)],
        diagnostics=[
            metric("Wall resistance", conduction, "K/W"),
            metric("Film resistance", film, "K/W"),
            metric("Heat imbalance", abs(heat - (temp[-1] - ambient) / film), "W"),
        ],
        warnings=[
            "Heat transfer is larger than for the bare pipe. The extra surface area outweighs the added resistance."
        ]
        if abs(heat) > abs(bare)
        else [],
    )


def verify_jacket() -> list[Evidence]:
    # Match the film and wall resistances, each 1/(2π) K/W.
    p = Jacket(inner=0.05, outer=0.1, length=1, conductivity=log(2), wall=360, ambient=300, h=10)
    r = solve_jacket(p, Context(inf))
    return [
        check("Equal resistances, surface", r.metrics[1].value - 330, 1e-10, "K"),
        check("Equal resistances, rate", r.metrics[0].value - 60 * pi, 1e-10, "W"),
        check("Flux at inner radius", r.curves[1].y[0] - 600, 1e-10, "W/m²"),
    ]


jacket = Solver(
    id="insulation",
    version="1.0.0",
    discipline="Heat transfer",
    name="Pipe insulation",
    example="Insulated hot pipe",
    method="Cylindrical wall and film resistances",
    equations="R = ln(b/a)/(2πkL) + 1/(2πbhL). Q = (Tw − T∞)/R. Critical outer radius = k/h.",
    assumptions="Long cylinder. A single uniform jacket between radii a and b, fixed inner surface temperature and uniform outside film. No end losses, contact resistance or radiation.",
    conventions="Positive heat transfer is outward. Bare pipe uses the same wall temperature, length and film coefficient at radius a.",
    model=Jacket,
    solve=solve_jacket,
    verify=verify_jacket,
)
