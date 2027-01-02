"""Steady heat on a tensor product of linear triangles and uniform depth intervals."""

from math import cos, fsum, pi
from time import perf_counter
from typing import Self

import numpy as np
from pydantic import model_validator
from scipy.fft import dst, idst
from scipy.sparse import coo_matrix, csr_matrix
from scipy.sparse.linalg import spsolve

from .extrusion import Profile
from .extrusion import solve as build
from .mesh import BRACKET, Vertex
from .sdk import Context, Evidence, Metric, Result, Solver, WedgeHeat, number


class ThermalProfile(Profile):
    layers: int = number("Depth layers", "Extrusion", "", 8, 1, 32)
    conductivity: float = number("Conductivity", "Thermal material", "W/(m·K)", 16, 0.01, 5000)
    generation: float = number("Heat generation", "Thermal material", "W/m³", 0, 0, 1e9)
    base_temperature: float = number("Base temperature", "Fixed temperatures", "K", 373.15, 1, 3000)
    cap_temperature: float = number("Cap temperature", "Fixed temperatures", "K", 293.15, 1, 3000)
    side_h: float = number("Side film coefficient", "Side cooling", "W/(m²·K)", 0, 0, 1e5)
    ambient: float = number("Ambient temperature", "Side cooling", "K", 293.15, 1, 3000)

    @model_validator(mode="after")
    def interior(self) -> Self:
        if self.layers == 1 and (self.side_h or self.generation):
            raise ValueError("Use at least two depth layers for side cooling or internal heating.")
        return self


def assemble(ids: np.ndarray, local: np.ndarray, n: int) -> csr_matrix:
    rows = np.broadcast_to(ids[:, :, None], local.shape)
    cols = np.broadcast_to(ids[:, None, :], local.shape)
    return coo_matrix((local.ravel(), (rows.ravel(), cols.ravel())), shape=(n, n)).tocsr()


def solve(p: ThermalProfile, ctx: Context) -> Result:
    result = build(p, ctx)
    grid = result.mesh
    if grid is None or grid.extrusion is None:
        raise ValueError("Missing wedge mesh.")
    solid = grid.extrusion
    if min(grid.quality) < 1e-5 or max(solid.aspect) > 1e4:
        raise ValueError("Wedges too slender for heat analysis. Adjust depth, layers or outline.")
    xy = np.asarray(grid.points)
    n = len(xy)
    tri = np.asarray(grid.triangles)
    area = np.asarray(grid.areas)
    total = fsum(grid.areas)
    layers = p.layers
    dz = p.depth / layers
    k = p.conductivity
    # Exact triangle shape gradients and consistent mass on the profile.
    vertices = xy[tri]
    opposite = np.roll(vertices, -1, axis=1) - np.roll(vertices, 1, axis=1)
    gradients = np.stack([opposite[:, :, 1], -opposite[:, :, 0]], axis=2) / (
        2 * area[:, None, None]
    )
    stiffness = assemble(tri, area[:, None, None] * (gradients @ gradients.transpose(0, 2, 1)), n)
    mass = assemble(tri, area[:, None, None] * (1 + np.eye(3)) / 12, n)
    segments = np.asarray(
        [(a, b) for f in solid.faces[2:] for a, b in zip(f.path[:-1], f.path[1:], strict=True)]
    )
    lengths = np.linalg.norm(xy[segments[:, 1]] - xy[segments[:, 0]], axis=1)
    edge_mass = assemble(segments, lengths[:, None, None] * (1 + np.eye(2)) / 6, n)
    surface = p.side_h * edge_mass
    planar = k * stiffness + surface
    weights = mass @ np.ones(n)
    film = surface @ np.ones(n)
    # Subtract the linear lifting of the two end temperatures. Only interior
    # levels are unknown. The line mass and stiffness share a sine basis.
    line = np.linspace(p.base_temperature, p.cap_temperature, layers + 1)
    delta = np.zeros((layers + 1, n))
    rhs = dz * (p.generation * weights + (p.ambient - line[1:-1, None]) * film)
    residual = 0.0
    if layers > 1 and np.any(rhs):
        modes = dst(rhs, type=1, norm="ortho", axis=0, workers=1)
        for i in range(1, layers):
            ctx.check()
            c = cos(pi * i / layers)
            operator = (dz * (2 + c) / 3) * planar + (2 * k * (1 - c) / dz) * mass
            modes[i - 1] = spsolve(operator, modes[i - 1])
        delta[1:-1] = idst(modes, type=1, norm="ortho", axis=0, workers=1)
        # Check the original coupled interior equations, independently of the transform.
        lower, middle, upper = delta[:-2], delta[1:-1], delta[2:]
        lateral = (planar @ (lower + 4 * middle + upper).T).T * (dz / 6)
        axial = (mass @ (2 * middle - lower - upper).T).T * (k / dz)
        residual = float(np.max(np.abs(lateral + axial - rhs)))
    ctx.check()
    temp = line[:, None] + delta
    if not np.isfinite(temp).all() or temp.min() < 1 - 1e-8 or temp.max() > 3000 + 1e-8:
        raise ValueError("Temperatures must stay within 1–3000 K. Check power, cooling and mesh.")
    if (
        temp.min()
        < min(p.base_temperature, p.cap_temperature, p.ambient if p.side_h else 3000) - 1e-6
    ):
        raise ValueError(
            "Temperature undershoot. Refine the mesh or reduce the side film coefficient."
        )
    upper_limit = max(p.base_temperature, p.cap_temperature, p.ambient if p.side_h else 0)
    if temp.max() > upper_limit + p.generation * p.depth**2 / (8 * k) + 1e-6:
        raise ValueError(
            "Temperature overshoot. Refine the mesh or reduce the side film coefficient."
        )
    # Centre flux is the volume average of -k grad(T) on each straight wedge.
    mid = (delta[1:] + delta[:-1]) / 2
    flux = np.empty((layers, len(tri), 3))
    flux[:, :, :2] = -k * np.einsum("lti,tij->ltj", mid[:, tri], gradients)
    axial_gradient = (p.cap_temperature - p.base_temperature) / p.depth + np.diff(
        delta, axis=0
    ) / dz
    flux[:, :, 2] = -k * axial_gradient[:, tri].mean(axis=2)
    power = flux[:, :, 2] @ area
    means = line + (delta @ weights) / total
    # Integrate convection per original side, including all refined edge segments.
    face_mean = [p.base_temperature, p.cap_temperature]
    side_power = []
    offset = 0
    for f in solid.faces[2:]:
        stop = offset + len(f.path) - 1
        edge_means = (temp[:, f.path[:-1]] + temp[:, f.path[1:]]) / 2
        t = float(
            np.average(
                ((edge_means[:-1] + edge_means[1:]) / 2).mean(axis=0), weights=lengths[offset:stop]
            )
        )
        face_mean.append(t)
        side_power.append(f.area * p.side_h * (t - p.ambient))
        offset = stop

    # Weak end reactions include the half-layer source and the load assigned
    # to end nodes by the bilinear side elements. Outward is positive.
    generation = p.generation * total * p.depth

    def correction(end: int, adjacent: int) -> float:
        excess = 2 * (temp[end] - p.ambient) + (temp[adjacent] - p.ambient)
        return generation / (2 * layers) - float(film @ excess) * dz / 6

    base = -float(power[0]) + correction(0, 1)
    cap = float(power[-1]) + correction(-1, -2)
    outward = [base, cap, *side_power]
    imbalance = abs(fsum(outward) - generation)
    scale = max(1.0, generation, fsum(abs(v) for v in outward))
    if not np.isfinite(flux).all() or max(imbalance, residual) > 1e-7 * scale:
        raise ValueError("Power balance failed. Check geometry, temperatures and mesh quality.")
    solid.heat = WedgeHeat(
        temperature=temp.ravel().tolist(),
        flux=flux.reshape(-1, 3).tolist(),
        plane_mean=means.tolist(),
        through=power.tolist(),
        face_mean=face_mean,
        outward=outward,
    )
    result.diagnostics.extend(result.metrics)
    result.diagnostics.extend(
        [
            Metric(label="Power imbalance", value=imbalance, unit="W"),
            Metric(label="Max nodal residual", value=residual, unit="W"),
            Metric(label="Peak centre flux", value=np.linalg.norm(flux, axis=2).max(), unit="W/m²"),
        ]
    )
    result.metrics = [
        Metric(label="Hottest node", value=temp.max(), unit="K"),
        Metric(label="Coldest node", value=temp.min(), unit="K"),
        Metric(label="Base outward", value=base, unit="W"),
        Metric(label="Cap outward", value=cap, unit="W"),
        Metric(label="Sides outward", value=fsum(side_power), unit="W"),
        Metric(label="Heat generated", value=generation, unit="W"),
    ]
    if p.side_h or p.generation:
        result.warnings.append(
            "Refine the outline and depth to check peak temperatures and flux. End powers include boundary reactions."
        )
    ctx.check()
    return result


def verify() -> list[Evidence]:
    p = ThermalProfile(
        vertices=[Vertex(x=x, y=y) for x, y in BRACKET],
        depth=0.08,
        layers=4,
        levels=1,
        base_name="Base",
        cap_name="Cap",
        conductivity=20,
        generation=0,
        base_temperature=360,
        cap_temperature=300,
        side_h=0,
        ambient=300,
    )
    ctx = Context(perf_counter() + 2)

    def field(data: ThermalProfile) -> WedgeHeat:
        mesh = solve(data, ctx).mesh
        if not mesh or not mesh.extrusion or not mesh.extrusion.heat:
            raise ValueError("Reference produced no wedge heat field.")
        return mesh.extrusion.heat

    linear = field(p)
    generated = field(p.model_copy(update={"generation": 1.5e6, "base_temperature": 300.0}))
    # Independent Robin eigenfunction series in tests/test_wedge_heat.py.
    cube = field(
        p.model_copy(
            update={
                "vertices": [Vertex(x=x, y=y) for x, y in [(0, 0), (0.1, 0), (0.1, 0.1), (0, 0.1)]],
                "depth": 0.1,
                "layers": 8,
                "levels": 2,
                "cap_temperature": 360.0,
                "conductivity": 10.0,
                "side_h": 200.0,
            }
        )
    )
    temperatures = np.asarray(linear.temperature).reshape(5, -1)
    return [
        Evidence(
            reference="Linear depth field",
            error=np.abs(temperatures - np.arange(360, 299, -15)[:, None]).max(),
            tolerance=1e-9,
            unit="K",
        ),
        Evidence(
            reference="Fourier vector",
            error=np.abs(np.asarray(linear.flux) - [0, 0, 15000]).max(),
            tolerance=1e-7,
            unit="W/m²",
        ),
        Evidence(
            reference="Signed end powers",
            error=max(abs(linear.outward[0] + 438), abs(linear.outward[1] - 438)),
            tolerance=1e-8,
            unit="W",
        ),
        Evidence(
            reference="Uniform source midplane",
            error=abs(generated.plane_mean[2] - 360),
            tolerance=1e-8,
            unit="K",
        ),
        Evidence(
            reference="Uniform source exit powers",
            error=max(abs(v - 1752) for v in generated.outward[:2]),
            tolerance=1e-7,
            unit="W",
        ),
        Evidence(
            reference="Cooled cube midplane mean",
            error=abs(cube.plane_mean[4] - 331.8615955004645),
            tolerance=0.45,
            unit="K",
        ),
        Evidence(
            reference="Side convection and reactions",
            error=abs(fsum(cube.outward)),
            tolerance=1e-8,
            unit="W",
        ),
    ]


plugin = Solver(
    id="wedgeheat",
    version="1.0.0",
    discipline="Heat transfer",
    name="3D extrusion heat flow",
    example="Heat through a solid",
    method="Six-node wedge FEM with exact depth mode separation",
    equations="−∇·(k ∇T) = Q. Heat flux q = −k ∇T. On each side q·n = h(T − Tₐ). Outward end reactions plus side losses equal generated heat.",
    assumptions="Steady isotropic conduction. Constant conductivity, uniform volumetric heating, fixed end temperatures and one uniform side film. Set h to zero for insulation. Straight extrusion with equal layers. No radiation or contact resistance.",
    conventions="Base at Z = 0, cap at Z = depth. Positive face power leaves the solid. Through power follows +Z at each layer centre. Temperatures at nodes, flux vectors at wedge centres. SI in exports except STL and DXF in mm.",
    model=ThermalProfile,
    solve=solve,
    verify=verify,
)
