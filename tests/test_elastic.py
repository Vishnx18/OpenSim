from math import inf

import numpy as np
import pytest
from pydantic import ValidationError

from opensim_core.elastic import Panel, solve, stiffness, verify
from opensim_core.sdk import Context
from tests.test_models import sample


def panel(**kw: float | str) -> Panel:
    return Panel.model_validate(sample("elastic", **kw).inputs)


def test_no_rigid_body_stiffness() -> None:
    basis, matrix = stiffness(panel(nx=8, ny=3))
    x, y = basis.mesh.p
    # Two translations and an infinitesimal rotation must all do zero work.
    for a, b in [(1, 0), (0, 1), (-y, x)]:
        u = np.zeros(basis.N)
        u[basis.nodal_dofs[0]] = a
        u[basis.nodal_dofs[1]] = b
        assert np.max(abs(matrix @ u)) < 1e-5
    assert np.max(abs((matrix - matrix.T).data), initial=0.0) < 1e-5


@pytest.mark.parametrize("nx,ny,nu", [(4, 2, 0.0), (15, 5, 0.3), (32, 11, -0.1), (96, 40, 0.49)])
def test_axial_patch(nx: int, ny: int, nu: float) -> None:
    p = panel(nx=nx, ny=ny, support="Guided", axial=2500, shear=0, poisson=nu)
    r = solve(p, Context(inf))
    u = r.displacement
    assert u is not None
    x, y = np.meshgrid(u.x, u.y)
    # 2500 N over 500 mm², E = 200 GPa
    np.testing.assert_allclose(u.ux, 2.5e-5 * x, atol=1e-14, rtol=0)
    np.testing.assert_allclose(u.uy, -nu * 2.5e-5 * y, atol=1e-14, rtol=0)
    for grid, expected in zip(r.grids, (5e6, 5e6, 0, 0, 2.5e-5, -nu * 2.5e-5, 0), strict=True):
        np.testing.assert_allclose(
            grid.values, expected, atol=1e-3 if grid.unit == "Pa" else 1e-14, rtol=0
        )
    assert r.diagnostics[3].value == pytest.approx(0.0125, rel=1e-9)


def test_bending_convergence() -> None:
    errors = []
    for n in (4, 8, 16, 24):
        p = panel(
            width=1,
            height=0.25,
            thickness=0.01,
            nx=4 * n,
            ny=n,
            support="Guided",
            shear=0,
            moment=-1000,
        )
        r = solve(p, Context(inf))
        u = r.displacement
        assert u is not None
        errors.append(abs(u.uy[0][-1] + 0.000192))
        assert r.metrics[5].value == pytest.approx(1000, abs=1e-6)
        assert r.diagnostics[0].value < 1e-6
    np.testing.assert_allclose(np.array(errors[:-1]) / errors[1:], [4, 4, 2.25], rtol=0.04)
    assert errors[-1] < 0.001 * 0.000192
    assert all(e.error <= e.tolerance for e in verify())


@pytest.mark.parametrize("axial,shear,moment", [(0, -1000, 0), (-150, 400, 70), (0, 0, 0)])
def test_clamped_equilibrium(axial: float, shear: float, moment: float) -> None:
    r = solve(panel(axial=axial, shear=shear, moment=moment), Context(inf))
    assert r.displacement is not None
    np.testing.assert_array_equal(np.array(r.displacement.ux)[:, 0], 0)
    np.testing.assert_array_equal(np.array(r.displacement.uy)[:, 0], 0)
    np.testing.assert_allclose(
        [m.value for m in r.metrics[3:]], [-axial, -shear, -moment - 0.4 * shear], atol=1e-6, rtol=0
    )
    assert max(m.value for m in r.diagnostics[:3]) < 1e-6
    if shear < 0:
        assert r.metrics[2].value < 0
        np.testing.assert_allclose(r.grids[0].values, np.flipud(r.grids[0].values), rtol=1e-8)
    if not (axial or shear or moment):
        assert r.metrics[0].value == r.metrics[1].value == 0


@pytest.mark.parametrize(
    "kw",
    [
        {"poisson": 0.5},
        {"thickness": 0.1},
        {"nx": 97},
        {"ny": 1},
        {"support": "Guided"},
        {"young": 0},
        {"nx": 2, "ny": 40},
    ],
)
def test_limits(kw: dict[str, float | str]) -> None:
    with pytest.raises(ValidationError):
        panel(**kw)


def test_outside_linear_regime() -> None:
    with pytest.raises(ValueError, match="small-deformation"):
        solve(panel(shear=1e7), Context(inf))
    with pytest.raises(TimeoutError):
        solve(panel(), Context(-inf))
