"""Bilinear quadrilateral plane stress with distributed right-edge tractions."""

from math import inf
from typing import Literal, Self

import numpy as np
from pydantic import model_validator
from scipy.sparse import csr_matrix
from scipy.sparse.linalg import spsolve
from skfem import Basis, ElementQuad1, ElementVector, MeshQuad
from skfem.models.elasticity import linear_elasticity, plane_stress

from .sdk import (
    Context,
    Curve,
    Displacement,
    Evidence,
    Metric,
    Result,
    ScalarGrid,
    Solver,
    Strict,
    choice,
    number,
)


class Panel(Strict):
    width: float = number("Length", "Geometry", "m", 0.4, 0.01, 20)
    height: float = number("Height", "Geometry", "m", 0.1, 0.005, 10)
    thickness: float = number("Thickness", "Geometry", "m", 0.005, 0.00001, 1)
    young: float = number("Young’s modulus", "Material", "Pa", 2e11, 1e6, 1e12)
    poisson: float = number("Poisson ratio", "Material", "", 0.3, -0.5, 0.49)
    support: Literal["Clamped", "Guided"] = choice("Left edge", "Support", "Clamped")
    axial: float = number("Axial force", "Right edge", "N", 0, -1e7, 1e7)
    shear: float = number("Vertical force", "Right edge", "N", -1000, -1e7, 1e7)
    moment: float = number("End moment", "Right edge", "N·m", 0, -1e6, 1e6)
    nx: int = number("Columns", "Mesh", "", 48, 2, 96)
    ny: int = number("Rows", "Mesh", "", 12, 2, 40)

    @model_validator(mode="after")
    def conditions(self) -> Self:
        if self.support == "Guided" and self.shear != 0:
            raise ValueError("Set vertical force to zero for a guided edge, or choose Clamped.")
        if self.thickness > 0.2 * min(self.width, self.height):
            raise ValueError("Use a thin panel with thickness at most 20% of either span.")
        if not 0.2 <= (self.width / self.nx) / (self.height / self.ny) <= 5:
            raise ValueError(
                "Adjust mesh columns and rows for element aspect ratios from 0.2 to 5."
            )
        return self


def stiffness(p: Panel) -> tuple[Basis, csr_matrix]:
    mesh = MeshQuad.init_tensor(
        np.linspace(0, p.width, p.nx + 1), np.linspace(0, p.height, p.ny + 1)
    )
    basis = Basis(mesh, ElementVector(ElementQuad1()), intorder=2)
    form = linear_elasticity(*plane_stress(p.young, p.poisson))
    return basis, form.assemble(basis) * p.thickness


def solve(p: Panel, context: Context) -> Result:
    context.check()
    basis, K = stiffness(p)
    x = np.linspace(0, p.width, p.nx + 1)
    y = np.linspace(0, p.height, p.ny + 1)
    dx, dy = x[1], y[1]
    # Map mesh vertices to (component, row, column) independent of storage order.
    ix = np.rint(basis.mesh.p[0] / dx).astype(int)
    iy = np.rint(basis.mesh.p[1] / dy).astype(int)
    dof = np.empty((2, len(y), len(x)), dtype=int)
    dof[:, iy, ix] = basis.nodal_dofs
    fixed = dof[:, :, 0].ravel() if p.support == "Clamped" else np.r_[dof[0, :, 0], dof[1, 0, 0]]
    free = np.setdiff1d(np.arange(basis.N), fixed)
    # Integrated line tractions in N/m. Integrate each linear edge shape exactly.
    tx = p.axial / p.height - 12 * p.moment * (y - p.height / 2) / p.height**3
    ty = np.full_like(y, p.shear / p.height)
    load = np.zeros(basis.N)
    for ids, q in zip(dof[:, :, -1], (tx, ty), strict=True):
        load[ids[:-1]] += dy / 6 * (2 * q[:-1] + q[1:])
        load[ids[1:]] += dy / 6 * (q[:-1] + 2 * q[1:])
    context.check()
    u = np.zeros_like(load)
    u[free] = spsolve(K[free][:, free], load[free])
    context.check()
    ux, uy = u[dof]
    peak = float(np.max(np.hypot(ux, uy)))

    # Q1 derivatives at the element center are edge-average differences.
    def gradient(a: np.ndarray) -> tuple[np.ndarray, np.ndarray]:
        gx, gy = np.diff(a, axis=1) / dx, np.diff(a, axis=0) / dy
        return (gx[:-1] + gx[1:]) / 2, (gy[:, :-1] + gy[:, 1:]) / 2

    ex, uxy = gradient(ux)
    uyx, ey = gradient(uy)
    gamma = uxy + uyx
    E, nu = p.young, p.poisson
    sx = E / (1 - nu**2) * (ex + nu * ey)
    sy = E / (1 - nu**2) * (ey + nu * ex)
    tau = E / (2 * (1 + nu)) * gamma
    vm = np.sqrt(sx**2 - sx * sy + sy**2 + 3 * tau**2)
    # Each Q1 gradient component varies linearly along its transverse direction.
    # Check edge values so averaging cannot hide a large corner gradient.
    slope = max(
        max(np.max(abs(np.diff(a, axis=1) / dx)), np.max(abs(np.diff(a, axis=0) / dy)))
        for a in (ux, uy)
    )
    if not np.isfinite(u).all() or slope > 0.05:
        raise ValueError(
            "Motion exceeds the small-deformation limit. Reduce loads or increase stiffness."
        )
    residual = K @ u - load
    reaction = np.zeros_like(load)
    reaction[fixed] = residual[fixed]
    rx, ry = reaction[dof[:, :, 0]]
    reaction_moment = float(-(y - p.height / 2) @ rx)
    xmid, ymid = (x[:-1] + x[1:]) / 2, (y[:-1] + y[1:]) / 2
    center = (uy[p.ny // 2] + uy[(p.ny + 1) // 2]) / 2
    warnings = []
    if p.support == "Clamped" and peak:
        warnings.append(
            "Clamp corners can concentrate stress. Compare refined meshes before interpreting local peaks."
        )
    if p.axial < 0:
        warnings.append("Compression can cause buckling. This linear model excludes instability.")
    if np.max(vm) / E > 0.002:
        warnings.append("Check elastic limits for your material. Plastic deformation is excluded.")
    return Result(
        metrics=[
            Metric(label="Peak von Mises", value=vm.max(), unit="Pa"),
            Metric(label="Max displacement", value=peak, unit="m"),
            Metric(label="Tip center Y", value=center[-1], unit="m"),
            Metric(label="Reaction X", value=rx.sum(), unit="N"),
            Metric(label="Reaction Y", value=ry.sum(), unit="N"),
            Metric(label="Reaction moment", value=reaction_moment, unit="N·m"),
        ],
        diagnostics=[
            Metric(
                label="Force imbalance",
                value=np.hypot(rx.sum() + p.axial, ry.sum() + p.shear),
                unit="N",
            ),
            Metric(
                label="Moment imbalance",
                value=abs(reaction_moment + p.moment + p.width * p.shear),
                unit="N·m",
            ),
            Metric(label="Free DOF residual", value=np.max(abs(residual[free])), unit="N"),
            Metric(label="Strain energy", value=0.5 * u @ (K @ u), unit="J"),
        ],
        grids=[
            ScalarGrid(label=label, unit=unit, x=xmid.tolist(), y=ymid.tolist(), values=a.tolist())
            for label, unit, a in [
                ("Von Mises", "Pa", vm),
                ("X stress", "Pa", sx),
                ("Y stress", "Pa", sy),
                ("Shear stress", "Pa", tau),
                ("X strain", "1", ex),
                ("Y strain", "1", ey),
                ("Shear strain", "1", gamma),
            ]
        ],
        displacement=Displacement(x=x.tolist(), y=y.tolist(), ux=ux.tolist(), uy=uy.tolist()),
        curves=[
            Curve(
                title=title,
                x_label=axis,
                x_unit="m",
                y_label=name,
                y_unit=unit,
                x=pos.tolist(),
                y=values.tolist(),
            )
            for title, axis, name, unit, pos, values in [
                ("Vertical displacement", "X", "Centerline Y motion", "m", x, center),
                (
                    "Axial displacement",
                    "X",
                    "Centerline X motion",
                    "m",
                    x,
                    (ux[p.ny // 2] + ux[(p.ny + 1) // 2]) / 2,
                ),
                (
                    f"Stress at x={xmid[p.nx // 2]:.4g} m",
                    "Y",
                    "X stress",
                    "Pa",
                    ymid,
                    sx[:, p.nx // 2],
                ),
            ]
        ],
        warnings=warnings,
    )


def verify() -> list[Evidence]:
    # Guided uniaxial patch. Stress = 5000/(0.25*0.01) Pa, extension = stress*L/E.
    patch = Panel(
        width=1,
        height=0.25,
        thickness=0.01,
        young=2e11,
        poisson=0.25,
        support="Guided",
        axial=5000,
        shear=0,
        moment=0,
        nx=8,
        ny=3,
    )
    result = solve(patch, Context(inf))
    # Pure bending at the lower-right corner gives M L² / (2 E I).
    bend = patch.model_copy(
        update={"axial": 0.0, "moment": -1000.0, "poisson": 0.3, "nx": 32, "ny": 8}
    )
    motion = solve(bend, Context(inf)).displacement
    if motion is None:
        raise ValueError("Missing nodal displacements.")
    return [
        Evidence(
            reference="Axial extension",
            error=abs(result.curves[1].y[-1] - 1e-5),
            tolerance=1e-13,
            unit="m",
        ),
        Evidence(
            reference="Uniform X stress",
            error=np.max(abs(np.array(result.grids[1].values) - 2e6)),
            tolerance=1e-5,
            unit="Pa",
        ),
        Evidence(
            reference="Pure bending, 32 × 8",
            error=abs(motion.uy[0][-1] + 0.000192),
            tolerance=1.92e-6,
            unit="m",
        ),
    ]


plugin = Solver(
    "elastic",
    "1.0.0",
    "Structures",
    "2D plane stress",
    "Cantilever panel",
    "scikit-fem · Q1",
    "K u = f. ε = sym ∇u. σₓ = E(εₓ + ν εᵧ)/(1−ν²), τ = E γ/(2+2ν). σᵥ = √(σₓ²−σₓσᵧ+σᵧ²+3τ²).",
    "Thin isotropic rectangle, linear small-strain plane stress. Four-node elements. Left edge fixed in both directions or guided in X with Y fixed only at the lower left. Guided cases allow axial load and bending only. No yielding, buckling or out-of-plane loads.",
    "Forces act across the right edge. Positive X right, Y up, moment counterclockwise. Reactions about left midpoint. Strains use engineering shear. Stresses are sampled at cell centers. Peak displacement uses nodes.",
    Panel,
    solve,
    verify,
)
