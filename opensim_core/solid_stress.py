"""Bonded linear thermoelastic bricks with full Gauss integration."""

from typing import TYPE_CHECKING

import numpy as np
from scipy.sparse import coo_matrix
from scipy.sparse.linalg import spsolve

from .sdk import CellField, Context, Metric, Result, Structure, Volume

if TYPE_CHECKING:
    from .solid import Thermal

# Rounded teaching constants: E (GPa), Poisson ratio, alpha (µm/m/K), yield (MPa).
# Strength is an illustrative input. Actual alloy, temper and temperature matter.
ELASTIC = {
    "Copper": (110, 0.34, 16.5, 70),
    "Steel": (200, 0.30, 12, 250),
    "Aluminium": (69, 0.33, 23, 90),
    "Titanium": (116, 0.34, 8.6, 275),
    "Brass": (100, 0.34, 19, 150),
    "Nichrome": (200, 0.30, 14, 350),
    "Stainless 304": (193, 0.29, 17.3, 205),
    "Nickel": (200, 0.31, 13.4, 100),
    "Zinc": (108, 0.25, 30, 40),
    "Tungsten": (400, 0.28, 4.5, 550),
    "Silver": (83, 0.37, 19, 55),
    "Bronze": (110, 0.34, 18, 180),
    "Iron": (211, 0.29, 11.8, 100),
    "Magnesium": (45, 0.35, 26, 90),
}

CORNERS = np.array(
    [[0, 0, 0], [1, 0, 0], [1, 1, 0], [0, 1, 0], [0, 0, 1], [1, 0, 1], [1, 1, 1], [0, 1, 1]]
)


def nodes(grid: Volume) -> tuple[np.ndarray, np.ndarray]:
    corners = np.asarray(grid.cells)[:, None, :] + CORNERS
    indices, inverse = np.unique(corners.reshape(-1, 3), axis=0, return_inverse=True)
    points = np.column_stack(
        [np.asarray(axis)[indices[:, d]] for d, axis in enumerate((grid.x, grid.y, grid.z))]
    )
    return points, inverse.reshape(-1, 8)


def strain_matrices(sizes: np.ndarray) -> np.ndarray:
    # Derivatives of trilinear shape functions in physical coordinates.
    signs: np.ndarray = 2 * CORNERS - 1
    matrices = np.zeros((8, 6, 24))
    for b, point in zip(matrices, signs / np.sqrt(3), strict=True):
        basis: np.ndarray = 1 + point * signs
        gradient: np.ndarray = signs * basis.prod(axis=1)[:, None]
        gradient /= basis
        gradient /= 4 * sizes
        x, y, z = gradient.T
        b[0, ::3], b[1, 1::3], b[2, 2::3] = x, y, z
        b[3, ::3], b[3, 1::3] = y, x
        b[4, 1::3], b[4, 2::3] = z, y
        b[5, ::3], b[5, 2::3] = z, x
    return matrices


def elasticity(young: float, nu: float) -> np.ndarray:
    shear = young / (2 * (1 + nu))
    d = np.diag([2 * shear] * 3 + [shear] * 3)
    d[:3, :3] += young * nu / ((1 + nu) * (1 - 2 * nu))
    return d


def restraints(points: np.ndarray, support: str) -> np.ndarray:
    left: np.ndarray = np.flatnonzero(points[:, 0] == 0)
    if support == "Clamped":
        return (left[:, None] * 3 + np.arange(3)).ravel()
    # Two transverse translation pins and one rotation pin remove rigid modes.
    anchor = int(left[0])
    same_z = points[left, 2] == points[anchor, 2]
    other = int(left[same_z][1])
    pins = np.array([3 * anchor + 1, 3 * anchor + 2, 3 * other + 2])
    fixed: np.ndarray = np.concatenate((3 * left, pins))
    if support == "Restrained":
        right: np.ndarray = np.flatnonzero(points[:, 0] == points[:, 0].max())
        fixed = np.concatenate((fixed, 3 * right))
    return fixed


def stress(p: "Thermal", result: Result, ctx: Context) -> Result:
    grid = result.volume
    if grid is None or p.stress_free is None or p.support3d is None:
        raise ValueError("Missing temperature field or support.")
    coords, cells = nodes(grid)
    owner = np.asarray(grid.parts)
    dofs = (cells[:, :, None] * 3 + np.arange(3)).reshape(-1, 24)
    n = 3 * len(coords)
    load = np.zeros(n)
    blocks = np.zeros((len(cells), 24, 24))
    dt = np.asarray(grid.fields[0].values) - p.stress_free
    groups: list[tuple[np.ndarray, np.ndarray, np.ndarray, np.ndarray, float]] = []
    for i, sec in enumerate(p.parts):
        ctx.check()
        if (
            sec.young is None
            or sec.poisson is None
            or sec.expansion is None
            or sec.strength is None
        ):
            raise ValueError("Enter all four mechanical properties for each section.")
        rows = np.flatnonzero(owner == i)
        if i:
            # A shared vertex or edge outside the bonded face would create a
            # spurious mechanical connection between the two profiles.
            before = cells[owner == i - 1][:, [1, 2, 6, 5]]
            after = cells[rows][:, [0, 3, 7, 4]]
            common = np.intersect1d(before, after)
            faces = np.intersect1d(before[:, 0], after[:, 0])
            joined = np.unique(before[np.isin(before[:, 0], faces)])
            if not np.array_equal(common, joined):
                raise ValueError(
                    "Profiles touch outside the bonded area. Use a continuous face join."
                )
        size = np.ptp(coords[cells[rows[0]]], axis=0)
        weight = size.prod() / 8
        b = strain_matrices(size)
        d = elasticity(sec.young, sec.poisson)
        bt_d = b.transpose(0, 2, 1) @ d
        blocks[rows] = (bt_d @ b).sum(axis=0) * weight
        strain = np.zeros((len(rows), 6))
        strain[:, :3] = dt[rows, None] * sec.expansion
        np.add.at(load, dofs[rows], strain @ bt_d.sum(axis=0).T * weight)
        groups.append((rows, b, d, strain, sec.strength))
    external = np.array([p.axial_force or 0.0, p.side_force or 0.0, 0.0])
    tips = cells[:, [1, 2, 6, 5]]
    tips = tips[coords[tips[:, 0], 0] == grid.x[-1]]
    np.add.at(load.reshape(-1, 3), tips, external / (4 * len(tips)))
    fixed = restraints(coords, p.support3d)
    free = np.setdiff1d(np.arange(n), fixed)
    matrix = coo_matrix(
        (blocks.ravel(), (dofs.repeat(24, axis=1).ravel(), np.tile(dofs, (1, 24)).ravel())),
        shape=(n, n),
    ).tocsr()
    ctx.check()
    u = np.zeros(n)
    u[free] = spsolve(matrix[free][:, free], load[free])
    ctx.check()
    if not np.isfinite(u).all():
        raise ValueError("The assembly is insufficiently supported.")
    residual = matrix @ u - load
    reaction = np.zeros(n)
    reaction[fixed] = residual[fixed]
    balance = np.linalg.norm(reaction.reshape(-1, 3).sum(axis=0) + external)
    scale = max(1.0, float(np.abs(load).sum()))
    if max(balance, np.max(abs(residual[free]))) > 1e-7 * scale:
        raise ValueError("Force balance failed. Check stiffness or section geometry.")
    vm = np.zeros(len(cells))
    mean = np.zeros((len(cells), 6))
    utilization = np.zeros(len(cells))
    for rows, b, d, strain, strength in groups:
        total = np.einsum("gij,nj->ngi", b, u[dofs[rows]])
        elastic = total - strain[:, None, :]
        if max(np.max(np.abs(total)), np.max(np.abs(elastic))) > 0.02:
            raise ValueError("Strain exceeds 2%. Reduce load or thermal expansion.")
        sigma = elastic @ d
        mean[rows] = sigma.mean(axis=1)
        normal = sigma[:, :, :3]
        differences = normal - np.roll(normal, 1, axis=2)
        normal_square = np.square(differences).sum(axis=2)
        shear_square = np.square(sigma[:, :, 3:]).sum(axis=2)
        equivalent = np.sqrt(normal_square / 2 + 3 * shear_square)
        vm[rows] = equivalent.max(axis=1)
        utilization[rows] = vm[rows] / strength
    displacement = u.reshape(-1, 3)
    distance = np.linalg.norm(displacement, axis=1)
    if distance.max() > 0.05 * max(grid.x[-1], p.width, p.height):
        raise ValueError("Displacement exceeds the small-motion range. Reduce the load.")
    grid.structure = Structure(
        points=coords.tolist(), cells=cells.tolist(), displacement=displacement.tolist()
    )
    grid.fields.extend(
        [
            CellField(label="Von Mises", unit="Pa", values=vm.tolist()),
            CellField(
                label="Displacement",
                unit="m",
                values=np.linalg.norm(displacement[cells].mean(axis=1), axis=1).tolist(),
            ),
            CellField(label="Yield utilization", unit="1", values=utilization.tolist()),
        ]
    )
    for i, component in enumerate(["XX", "YY", "ZZ", "XY", "YZ", "ZX"]):
        grid.fields.append(
            CellField(label="Stress " + component, unit="Pa", values=mean[:, i].tolist())
        )
    left = np.flatnonzero(coords[:, 0] == 0)
    force = reaction.reshape(-1, 3)[left].sum(axis=0)
    result.metrics[:0] = [
        Metric(label="Max von Mises", value=vm.max(), unit="Pa"),
        Metric(label="Max displacement", value=distance.max(), unit="m"),
        Metric(label="Mean end travel X", value=displacement[tips, 0].mean(), unit="m"),
    ]
    if vm.max() > 1.0:
        result.metrics.insert(
            3, Metric(label="Min yield factor", value=1 / utilization.max(), unit="1")
        )
    result.diagnostics.extend(
        [
            Metric(label="Elastic nodes", value=len(coords), unit="1"),
            Metric(label="Left reaction X", value=force[0], unit="N"),
            Metric(label="Left reaction Y", value=force[1], unit="N"),
            Metric(label="Force imbalance", value=balance, unit="N"),
        ]
    )
    if utilization.max() >= 1:
        result.warnings.append(
            "Illustrative yield reached. Linear elasticity cannot predict plastic flow."
        )
    result.warnings.append(
        "Bonded bricks. Compare meshes near joints and clamps. Peak stress and the yield factor depend on resolution and assumed properties."
    )
    ctx.check()
    return result
