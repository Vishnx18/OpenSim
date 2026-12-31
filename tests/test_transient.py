from math import exp, inf, pi, sin

import numpy as np
import pytest
from pydantic import ValidationError

from opensim_core.sdk import Context
from opensim_core.transient import CoolingRod, solve, verify
from tests.test_models import sample


def rod(**kw: float | str) -> CoolingRod:
    return CoolingRod.model_validate(sample("transient", **kw).inputs)


def test_cooling() -> None:
    result = solve(rod(), Context(inf))
    assert all(e.error <= e.tolerance for e in verify())
    history = result.curves[0]
    assert all(np.diff(history.y) < 0)
    assert result.diagnostics[1].value < 1e-5
    for i, c in enumerate(result.curves[2:]):
        assert c.y[0] == c.y[-1] == 293.15
        assert c.y[50] == history.y[20 * i]
        target = 293.15 + 80 * exp(-(pi**2) * i / 100) * np.sin(pi * np.array(c.x) / 0.2)
        np.testing.assert_allclose(c.y, target, atol=0.08, rtol=0)
    q = result.curves[1].y
    assert q[0] < 0 and q[-1] > 0
    np.testing.assert_allclose(q, -np.array(q[::-1]), atol=1e-7)


def test_refinement() -> None:
    # Compare to the continuous-time discrete-space amplitude to isolate time error.
    z = 4 * 100**2 * 0.1 * sin(pi / 200) ** 2
    errors = []
    for steps in (25, 50, 100, 200):
        center = solve(rod(steps=steps), Context(inf)).curves[0].y[-1]
        errors.append(abs(center - 293.15 - 80 * exp(-z)))
    np.testing.assert_allclose(np.array(errors[:-1]) / errors[1:], 2, rtol=0.02)
    # Compare to backward Euler on the exact spatial mode to isolate space error.
    errors = []
    for nodes in (11, 21, 41, 81):
        center = solve(rod(nodes=nodes), Context(inf)).curves[0].y[-1]
        errors.append(abs(center - 293.15 - 80 * (1 + pi**2 / 2000) ** (-200)))
    np.testing.assert_allclose(np.array(errors[:-1]) / errors[1:], 4, rtol=0.02)


@pytest.mark.parametrize(
    "bad", [{"nodes": 10}, {"nodes": 303}, {"steps": 2001}, {"duration": 1e6}, {"density": 0}]
)
def test_invalid_rod(bad: dict[str, float]) -> None:
    with pytest.raises(ValidationError):
        rod(**bad)
