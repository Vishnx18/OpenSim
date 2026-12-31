from math import cos, inf, pi, sqrt, tau

import numpy as np
import pytest
from pydantic import ValidationError
from scipy.integrate import solve_ivp

from opensim_core.forced import Driven, solve, verify
from opensim_core.sdk import Context
from tests.test_models import sample


def model(**changes: float) -> Driven:
    return Driven.model_validate(sample("forced", **changes).inputs)


@pytest.mark.parametrize(
    "z,ratio", [(0, 1), (0, 1 + 1e-11), (0.05, 0.8), (0.3, 1.0), (1.0, 1.2), (2.0, 0.6)]
)
def test_initial_value_problem(z: float, ratio: float) -> None:
    p = model(damping=z, frequency=ratio * 10 / tau, displacement=0.013, velocity=-0.17)
    result = solve(p, Context(inf))
    x, v, a, f = result.curves[:4]

    def derivative(t: float, u: list[float]) -> list[float]:
        return [u[1], cos(10 * ratio * t) - 100 * u[0] - 20 * z * u[1]]

    ref = solve_ivp(
        derivative, [0, 3], [0.013, -0.17], method="DOP853", t_eval=x.x, rtol=1e-12, atol=1e-14
    )
    assert ref.success and len(ref.t) == len(x.x)
    np.testing.assert_allclose([x.y, v.y], ref.y, atol=2e-10, rtol=0)
    np.testing.assert_allclose(
        2 * np.array(a.y) + 40 * z * np.array(v.y) + 200 * np.array(x.y), f.y, atol=2e-12, rtol=0
    )
    assert result.diagnostics[1].value < 1e-10


def test_resonant_growth() -> None:
    result = solve(model(damping=0, frequency=10 / tau), Context(inf))
    c = result.curves[0]
    t = np.array(c.x)
    np.testing.assert_allclose(c.y, t * np.sin(10 * t) / 20, atol=1e-12, rtol=0)
    assert len(result.curves) == 4 and "without bound" in result.warnings[0]
    assert all(e.error < e.tolerance for e in verify())


def test_pure_steady_state_and_peak() -> None:
    # x=0.02 sin(10t) satisfies the damped equation for ζ=0.25.
    result = solve(model(damping=0.25, frequency=10 / tau, velocity=0.2), Context(inf))
    c = result.curves[0]
    np.testing.assert_allclose(c.y, 0.02 * np.sin(10 * np.array(c.x)), atol=1e-12, rtol=0)
    np.testing.assert_allclose(c.y, result.curves[-1].y, atol=1e-12, rtol=0)
    assert result.metrics[4].value == pytest.approx(pi / 2)
    response = result.curves[4]
    assert response.x[np.argmax(response.y)] == pytest.approx(sqrt(0.875) * 10 / tau)
    assert max(response.y) == pytest.approx(0.02 / sqrt(1 - 0.25**2))


@pytest.mark.parametrize(
    "bad", [{"frequency": 0}, {"amplitude": -1}, {"frequency": 5000}, {"damping": 1e-10}]
)
def test_invalid(bad: dict[str, float]) -> None:
    with pytest.raises(ValidationError):
        model(**bad)
