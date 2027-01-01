"""Elastic stress profiles in circular shafts, cylinders and annular disks."""

from math import inf, pi, sqrt
from typing import Literal, Self

import numpy as np
from pydantic import model_validator

from .circular import Annulus, check, metric, profile
from .sdk import Context, Evidence, Result, Solver, choice, number


class Shaft(Annulus):
    inner: float = number("Bore radius", "Circular geometry", "m", 0.01, 0, 5)
    outer: float = number("Outer radius", "Circular geometry", "m", 0.02, 1e-4, 10)
    shear: float = number("Shear modulus", "Material", "Pa", 80e9, 1e5, 1e12)
    torque: float = number("End torque", "Boundary conditions", "N·m", 200, -1e9, 1e9)


def solve_shaft(p: Shaft, ctx: Context) -> Result:
    ctx.check()
    polar = pi * (p.outer**4 - p.inner**4) / 2
    stiffness = p.shear * polar / p.length
    twist = p.torque / stiffness
    r = p.radii()
    tau = p.torque * r / polar
    strain = tau / p.shear
    if abs(strain[-1]) > 0.05:
        raise ValueError("Shear strain exceeds 5%. Reduce the torque or increase stiffness.")
    x = np.linspace(0, p.length, 101)
    return Result(
        metrics=[
            metric("Peak shear stress", abs(tau[-1]), "Pa"),
            metric("End twist", twist, "rad"),
            metric("Stored energy", 0.5 * p.torque * twist, "J"),
        ],
        curves=[
            profile("Shear stress", "Pa", r, tau),
            profile("Shear strain", "1", r, strain),
            profile("Twist", "rad", x, x * twist / p.length, axial=True),
        ],
        diagnostics=[
            metric("Polar moment", polar, "m⁴"),
            metric("Torsional stiffness", stiffness, "N·m/rad"),
        ],
        warnings=["Check material linearity at this shear strain."]
        if abs(strain[-1]) > 0.002
        else [],
    )


def verify_shaft() -> list[Evidence]:
    p = Shaft(inner=0, outer=0.01, length=0.5, shear=1e10, torque=pi)
    r = solve_shaft(p, Context(inf))
    return [
        check("Solid shaft outer shear", r.metrics[0].value - 2e6, 1e-7, "Pa"),
        check("Solid shaft twist", r.metrics[1].value - 0.01, 1e-12, "rad"),
        check("Shear at half radius", r.curves[0].y[50] - 1e6, 1e-7, "Pa"),
    ]


shaft = Solver(
    id="torsion",
    version="1.0.0",
    discipline="Structures",
    name="Shaft torsion",
    example="Hollow drive shaft",
    method="Saint-Venant circular torsion",
    equations="J = π(b⁴−a⁴)/2. τ(r) = M r/J. θ(x) = M x/(GJ). Energy = Mθ(L)/2.",
    assumptions="Uniform isotropic circular shaft, linear elasticity and pure torque away from attachments. No yield, keyways or fatigue analysis.",
    conventions="Set bore radius a to zero for a solid shaft. Torque and twist follow the right-hand rule about +x from the fixed end. The geometry is undeformed.",
    model=Shaft,
    solve=solve_shaft,
    verify=verify_shaft,
)


class Vessel(Annulus):
    internal: float = number("Inside pressure", "Boundary conditions", "Pa", 6e6, 0, 1e9)
    external: float = number("Outside pressure", "Boundary conditions", "Pa", 0, 0, 1e9)
    ends: Literal["Closed", "Open"] = choice("Ends", "Boundary conditions", "Closed")


def solve_vessel(p: Vessel, ctx: Context) -> Result:
    ctx.check()
    a, b = p.inner, p.outer
    c = (p.internal * a * a - p.external * b * b) / (b * b - a * a)
    d = (p.internal - p.external) * a * a * b * b / (b * b - a * a)
    r = p.radii()
    radial = c - d / r**2
    hoop = c + d / r**2
    axial = c if p.ends == "Closed" else 0.0
    vm = np.sqrt(3 * (d / r**2) ** 2 + (c - axial) ** 2)
    warnings = []
    if p.external > p.internal:
        warnings.append(
            "Outside pressure exceeds inside pressure. This model excludes collapse and buckling."
        )
    if p.length < 4 * b:
        warnings.append("Short cylinder. End effects may dominate.")
    return Result(
        metrics=[
            metric("Bore hoop stress", hoop[0], "Pa"),
            metric("Axial stress", axial, "Pa"),
            metric("Peak von Mises", vm[0], "Pa"),
        ],
        curves=[
            profile("Hoop stress", "Pa", r, hoop),
            profile("Radial stress", "Pa", r, radial),
            profile("von Mises", "Pa", r, vm),
        ],
        diagnostics=[
            metric("Bore residual", abs(radial[0] + p.internal), "Pa"),
            metric("Outer residual", abs(radial[-1] + p.external), "Pa"),
            metric("Axial force", axial * p.area(), "N"),
        ],
        warnings=warnings,
    )


def verify_vessel() -> list[Evidence]:
    p = Vessel(inner=0.05, outer=0.1, length=1, internal=3e6, external=0, ends="Closed")
    r = solve_vessel(p, Context(inf))
    return [
        check("Bore hoop for b/a = 2", r.metrics[0].value - 5e6, 1e-7, "Pa"),
        check("Closed-end equilibrium", r.metrics[1].value - 1e6, 1e-7, "Pa"),
        check("Inner radial traction", r.curves[1].y[0] + 3e6, 1e-7, "Pa"),
    ]


vessel = Solver(
    id="cylinder",
    version="1.0.0",
    discipline="Structures",
    name="Thick cylinder stress",
    example="Pressurised cylinder",
    method="Lamé elastic stresses",
    equations="A = (pᵢ a²−pₒ b²)/(b²−a²), B = (pᵢ−pₒ) a² b²/(b²−a²). σᵣ = A−B/r², σθ = A+B/r². Closed ends give σₓ = A.",
    assumptions="Uniform isotropic wall, elastic small strains, away from end effects. No failure prediction, buckling, fittings or thermal loads.",
    conventions="Pressures are compressive magnitudes on a common datum. Stress is tensile positive. Open ends have zero axial stress. End caps are omitted in the view.",
    model=Vessel,
    solve=solve_vessel,
    verify=verify_vessel,
)


class Disk(Annulus):
    outer: float = number("Outer radius", "Circular geometry", "m", 0.12, 0.001, 10)
    length: float = number("Disk thickness", "Circular geometry", "m", 0.008, 1e-5, 1)
    density: float = number("Density", "Material", "kg/m³", 7800, 1, 30000)
    poisson: float = number("Poisson ratio", "Material", "", 0.3, 0, 0.49)
    speed: float = number("Angular speed", "Rotation", "rad/s", 300, 0, 1e5)

    @model_validator(mode="after")
    def thin(self) -> Self:
        if self.length > 0.2 * (self.outer - self.inner):
            raise ValueError("Use a thin disk with thickness at most 20% of its radial width.")
        return self


def solve_disk(p: Disk, ctx: Context) -> Result:
    ctx.check()
    a, b, n = p.inner, p.outer, p.poisson
    r = p.radii()
    factor = p.density * p.speed**2 / 8
    radial = factor * (3 + n) * (b * b - r * r) * (1 - a * a / r**2)
    hoop = factor * ((3 + n) * (a * a + b * b + a * a * b * b / r**2) - (1 + 3 * n) * r * r)
    mass = p.area() * p.length * p.density
    inertia = mass * (a * a + b * b) / 2
    return Result(
        metrics=[
            metric("Bore hoop stress", hoop[0], "Pa"),
            metric("Peak radial stress", factor * (3 + n) * (b - a) ** 2, "Pa"),
            metric("Kinetic energy", inertia * p.speed**2 / 2, "J"),
        ],
        curves=[
            profile("Hoop stress", "Pa", r, hoop),
            profile("Radial stress", "Pa", r, radial),
            profile("Tangential speed", "m/s", r, p.speed * r),
        ],
        diagnostics=[
            metric("Mass", mass, "kg"),
            metric("Axial inertia", inertia, "kg·m²"),
            metric("Peak radial location", sqrt(a * b), "m"),
        ],
        warnings=[
            "Compare the stress with independently validated elastic limits. No safe speed is calculated."
        ],
    )


def verify_disk() -> list[Evidence]:
    p = Disk(inner=0.05, outer=0.1, length=0.005, density=8000, poisson=0.25, speed=100)
    r = solve_disk(p, Context(inf))
    # At the bore σθ=ρω²[(3+ν)b²+(1−ν)a²]/4.
    return [
        check("Annulus bore stress", r.metrics[0].value - 687500, 1e-7, "Pa"),
        check("Free outer rim", r.curves[1].y[-1], 1e-8, "Pa"),
        check("Rim speed", r.curves[2].y[-1] - 10, 1e-12, "m/s"),
    ]


disk = Solver(
    id="disk",
    version="1.0.0",
    discipline="Structures",
    name="Rotating disk stress",
    example="Annular rotor",
    method="Axisymmetric plane stress",
    equations="C = ρω²/8. σᵣ = C(3+ν)(b²−r²)(1−a²/r²). σθ = C[(3+ν)(a²+b²+a²b²/r²)−(1+3ν)r²].",
    assumptions="Thin uniform elastic annulus, constant rotation and two free rims. No interference fit, thermal strain, imbalance, yielding or burst model.",
    conventions="a and b are positive bore and outer radii. Angular speed in rad/s. Tensile stress positive. The peak radial location is √(ab).",
    model=Disk,
    solve=solve_disk,
    verify=verify_disk,
)
