from math import pi

import numpy as np
import pytest
from fastapi import HTTPException
from scipy.integrate import quad, simpson

from opensim_core.api import calculate, registry
from opensim_core.sdk import Context
from tests.test_models import sample

TOOLS = ("fin", "insulation", "torsion", "cylinder", "disk", "annulus")


@pytest.mark.parametrize("name", TOOLS)
def test_catalog_round_trip_and_timeout(name: str) -> None:
    solver = registry[name]
    case = sample(name)
    assert case.inputs == {k: f["example"] for k, f in solver.input_schema().items()}
    with pytest.raises(TimeoutError):
        solver.solve(solver.validate(case), Context(0))
    for c in calculate(case).result.curves:
        assert len(c.x) == len(c.y) == 101
        assert c.x_label in ("Radius", "Position")
        assert np.all(np.diff(c.x) > 0) and np.all(np.isfinite(c.y))


@pytest.mark.parametrize(
    ("name", "key", "value", "reason"),
    [
        ("fin", "h", 100000, "Biot"),
        ("torsion", "torque", 1e8, "strain"),
        ("insulation", "outer", 0.01, "exceed"),
        ("disk", "length", 0.09, "thin"),
        ("cylinder", "inner", 0.03999, "gap"),
        ("annulus", "drop", 1e6, "2000"),
    ],
)
def test_invalid_domain(name: str, key: str, value: float, reason: str) -> None:
    with pytest.raises(HTTPException) as error:
        calculate(sample(name, **{key: value}))
    assert error.value.status_code == 422 and reason in error.value.detail


@pytest.mark.parametrize("ambient", [270.0, 373.15, 450.0])
def test_fin_power_integrates_sidewall(ambient: float) -> None:
    p = sample("fin", ambient=ambient)
    r = calculate(p).result
    t, q = r.curves
    area_per_length = 2 * pi * p.numeric("outer")
    integral = simpson(np.asarray(t.y) - ambient, x=t.x) * area_per_length * p.numeric("h")
    assert q.y[0] == pytest.approx(integral, abs=1e-8)
    assert t.y[0] == pytest.approx(p.numeric("base"))
    assert q.y[-1] == 0
    assert 0 < r.metrics[2].value <= 100


def test_fin_large_decay_constant() -> None:
    r = calculate(sample("fin", outer=0.00001, length=8, conductivity=1, h=1000)).result
    assert r.metrics[1].value == pytest.approx(293.15)
    assert r.warnings and r.diagnostics[2].value < 1e-9


def test_insulation_critical_radius_and_power() -> None:
    # k/h=0.04 m is the maximum heat loss for a fixed inner temperature.
    results = [
        calculate(sample("insulation", conductivity=0.4, h=10, outer=b)).result
        for b in [0.035, 0.04, 0.045]
    ]
    powers = [r.metrics[0].value for r in results]
    assert powers[0] < powers[1] > powers[2]
    assert all(r.warnings for r in results)
    flux = results[1].curves[1]
    np.testing.assert_allclose(2 * pi * 0.25 * np.asarray(flux.x) * flux.y, powers[1], rtol=1e-12)


@pytest.mark.parametrize("bore", [0, 0.01, 0.019])
def test_torque_integrates_and_reverses(bore: float) -> None:
    r = calculate(sample("torsion", inner=bore, torque=-80)).result
    c = r.curves[0]
    assert simpson(2 * pi * np.asarray(c.x) ** 2 * c.y, x=c.x) == pytest.approx(-80)
    assert r.metrics[1].value < 0 and r.metrics[2].value > 0
    assert r.curves[2].y[-1] == pytest.approx(r.metrics[1].value)


def test_cylinder_open_closed_and_hydrostatic() -> None:
    r = calculate(sample("cylinder", internal=1e6, external=1e6)).result
    np.testing.assert_allclose(r.curves[0].y, -1e6)
    np.testing.assert_allclose(r.curves[1].y, -1e6)
    assert r.metrics[2].value == 0
    r = calculate(sample("cylinder", internal=0, external=1e6, ends="Open")).result
    assert r.metrics[1].value == 0 and r.warnings
    hoop = r.curves[0]
    assert simpson(hoop.y, x=hoop.x) == pytest.approx(-40000, rel=1e-7)


def test_disk_diametral_force_balance_and_square_law() -> None:
    r = calculate(sample("disk")).result
    hoop = r.curves[0]
    # Integrate tensile stress on a radial cut against the half-disk centrifugal load.
    expected = 7800 * 300**2 * (0.12**3 - 0.02**3) / 3
    assert simpson(hoop.y, x=hoop.x) == pytest.approx(expected, rel=1e-5)
    assert r.curves[1].y[0] == r.curves[1].y[-1] == 0
    double = calculate(sample("disk", speed=600)).result
    np.testing.assert_allclose(np.asarray(hoop.y) * 4, double.curves[0].y)


@pytest.mark.parametrize("radius", [0.005, 0.01, 0.018])
def test_annular_flow_independent_integral(radius: float) -> None:
    r = calculate(sample("annulus", inner=radius)).result
    velocity, shear = r.curves
    integral = simpson(np.array(velocity.y) * 2 * pi * velocity.x, x=velocity.x)
    assert integral == pytest.approx(r.metrics[0].value, rel=1e-7)
    assert shear.y[0] > 0 > shear.y[-1]
    assert velocity.y[0] == velocity.y[-1] == 0
    assert r.diagnostics[-1].value < 1e-10
    # Independent quadrature of shear stress gives zero across the gap.
    a, b = radius, 0.02
    gradient = 1000
    integration_constant = gradient * (b * b - a * a) / (4 * np.log(b / a))
    integrated_shear = quad(lambda x: integration_constant / x - gradient * x / 2, a, b)[0]
    assert abs(integrated_shear) < 1e-12
