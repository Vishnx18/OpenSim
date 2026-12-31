from math import inf, pi

import numpy as np
import pytest
from pydantic import ValidationError
from scipy.linalg import expm

from opensim_core import pipe, vibration
from opensim_core.sdk import Context
from tests.test_models import sample


@pytest.mark.parametrize("z", [0.0, 0.08, 0.99, 1.0 - 1e-10, 1.0, 1.0 + 1e-10, 1.25, 5.0])
def test_motion(z: float) -> None:
    case = vibration.Oscillator.model_validate(
        sample("vibration", damping=z, velocity=-0.2, duration=1.0).inputs
    )
    result = vibration.solve(case, Context(inf))
    x, v, a, energy = result.curves
    matrix = np.array([[0.0, 1.0], [-100.0, -20.0 * z]])
    for i in [0, len(x.x) // 5, len(x.x) // 2, -1]:
        expected = expm(matrix * x.x[i]) @ np.array([0.05, -0.2])
        np.testing.assert_allclose([x.y[i], v.y[i]], expected, atol=2e-12, rtol=0)
        assert a.y[i] == pytest.approx((matrix @ expected)[1], abs=2e-10)
    assert max(np.diff(energy.y)) < 1e-12
    if z == 0:
        np.testing.assert_allclose(energy.y, 0.29, atol=1e-12, rtol=0)
    else:
        assert energy.y[-1] < energy.y[0]


def test_rest() -> None:
    p = vibration.Oscillator.model_validate(sample("vibration", velocity=0, displacement=0).inputs)
    assert all(not any(c.y) for c in vibration.solve(p, Context(inf)).curves)


@pytest.mark.parametrize("speed", [0.001, 0.05, 0.1])
def test_poiseuille(speed: float) -> None:
    p = pipe.Pipe.model_validate(sample("pipe", velocity=speed).inputs)
    result = pipe.solve(p, Context(inf))
    dp, re, f, q, power = [m.value for m in result.metrics]
    assert re == pytest.approx(20000 * speed)
    assert dp == pytest.approx(8 * 0.001 * 10 * q / (pi * 0.01**4), rel=1e-12)
    assert f * re == pytest.approx(64)
    assert power == pytest.approx(q * dp)
    pressure, velocity = result.curves
    assert pressure.y[0] == velocity.y[0] == velocity.y[-1] == 0
    assert velocity.y[50] == 2 * speed
    assert pressure.y[50] == pytest.approx(dp / 2)
    assert result.diagnostics[0].value == pytest.approx(4 * 0.001 * speed / 0.01)


@pytest.mark.parametrize("y", [4.0, 5.0, 6.0, 7.0])
def test_manufactured_colebrook(y: float) -> None:
    # Choose relative roughness so the Colebrook log argument is exactly 10^(-y/2).
    eps = 0.02 * 3.7 * (10 ** (-y / 2) - 2.51 * y / 100000)
    p = pipe.Pipe.model_validate(sample("pipe", roughness=eps, velocity=5).inputs)
    result = pipe.solve(p, Context(inf))
    assert result.metrics[2].value == pytest.approx(1 / y**2, abs=1e-12)
    assert result.diagnostics[-1].value < 1e-11
    assert len(result.curves) == 1


@pytest.mark.parametrize(
    "name,kw",
    [
        ("pipe", {"viscosity": 0}),
        ("pipe", {"velocity": 0.15}),
        ("pipe", {"velocity": 0}),
        ("pipe", {"roughness": 0.002}),
        ("pipe", {"diameter": 10, "velocity": 100}),
        ("vibration", {"mass": 0}),
        ("vibration", {"stiffness": 0}),
        ("vibration", {"damping": -1}),
        ("vibration", {"duration": 1000}),
    ],
)
def test_bounds(name: str, kw: dict[str, float]) -> None:
    model = pipe.Pipe if name == "pipe" else vibration.Oscillator
    with pytest.raises(ValidationError):
        model.model_validate(sample(name, **kw).inputs)
