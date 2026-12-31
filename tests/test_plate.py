from math import inf, pi

import numpy as np
import pytest
from pydantic import ValidationError

from opensim_core.plate import Plate, solve, verify
from opensim_core.sdk import Context
from tests.test_models import sample


def plate(**kw: object) -> Plate:
    params: dict[str, object] = dict(sample("plate").inputs)
    params.update(kw)
    if params["sides"] == "Insulated":
        del params["edge"]
    return Plate.model_validate(params)


@pytest.mark.parametrize("nx,ny", [(5, 5), (16, 10), (23, 31), (81, 81)])
def test_strip(nx: int, ny: int) -> None:
    p = plate(nx=nx, ny=ny, left=320, right=410, sides="Insulated", pattern="Uniform", generation=0)
    result = solve(p, Context(inf))
    T, qx, qy = result.grids
    assert np.shape(T.values) == (ny, nx)
    np.testing.assert_allclose(
        T.values, np.tile(320 + 150 * np.array(T.x), (ny, 1)), atol=1e-9, rtol=0
    )
    np.testing.assert_allclose(qx.values, -3000, atol=1e-7, rtol=0)
    np.testing.assert_allclose(qy.values, 0, atol=1e-7)
    assert result.diagnostics[0].value < 1e-7


def test_sine_refinement() -> None:
    errors = []
    for n in (9, 18, 36, 72):
        p = plate(nx=n, ny=n, width=1, height=1, generation=40 * pi * pi)
        result = solve(p, Context(inf))
        temp, qx, qy = result.grids
        x, y = np.meshgrid(temp.x, temp.y)
        exact = np.sin(pi * x) * np.sin(pi * y)
        err = np.max(abs(temp.values - (293.15 + exact)))
        errors.append(err)
        assert result.diagnostics[0].value < 1e-9
        assert result.diagnostics[1].value < 1e-10
        assert result.metrics[2].value == pytest.approx(160, rel=1.1 / n**2)
        np.testing.assert_allclose(
            qx.values, -20 * pi * np.cos(pi * x) * np.sin(pi * y), atol=55 / n**2, rtol=0
        )
        np.testing.assert_allclose(
            qy.values, -20 * pi * np.cos(pi * y) * np.sin(pi * x), atol=55 / n**2, rtol=0
        )
    np.testing.assert_allclose(np.array(errors[:-1]) / errors[1:], 4, rtol=0.025)
    assert all(e.error <= e.tolerance for e in verify())


@pytest.mark.parametrize("sides", ["Fixed", "Insulated"])
def test_uniform_balance(sides: str) -> None:
    result = solve(plate(sides=sides, pattern="Uniform"), Context(inf))
    assert result.metrics[3].value == pytest.approx(24000, abs=1e-7)
    assert result.diagnostics[0].value < 1e-7
    field = np.array(result.grids[0].values)
    np.testing.assert_allclose(field, field[::-1, ::-1], atol=1e-9, rtol=0)
    assert field[17, 25] == pytest.approx(field.max())


def test_corner_and_temperature_cap() -> None:
    assert solve(plate(left=320.0), Context(inf)).warnings
    with pytest.raises(ValueError, match="Temperature"):
        solve(plate(generation=1e8), Context(inf))


@pytest.mark.parametrize(
    "kw",
    [
        {"nx": 82},
        {"ny": 4},
        {"width": 10, "height": 0.001},
        {"conductivity": 0},
        {"edge": None},
        {"sides": "Insulated", "edge": 300.0},
        {"pattern": "unknown"},
    ],
)
def test_limits(kw: dict[str, object]) -> None:
    with pytest.raises(ValidationError):
        Plate.model_validate({**sample("plate").inputs, **kw})
