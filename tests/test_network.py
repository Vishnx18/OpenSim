from math import inf, pi

import numpy as np
import pytest
from pydantic import ValidationError

from opensim_core import pipe
from opensim_core.network import BRIDGE, Law, Link, Network, solve, verify
from opensim_core.sdk import Context
from tests.test_models import sample


def model(**kw: object) -> Network:
    return Network.model_validate({**sample("network").inputs, **kw})


def test_bridge() -> None:
    r = solve(model(), Context(inf))
    n = r.network
    assert n is not None and n.pressures == pytest.approx({"S": 70, "A": 40, "B": 30, "T": 0})
    np.testing.assert_allclose(
        [p.flow for p in n.branches], np.array([3, 2, 2, 3, 1]) * pi / 800000, atol=1e-16, rtol=0
    )
    assert r.metrics[0].value == pytest.approx(pi / 160000)
    assert all(e.error <= e.tolerance for e in verify())


@pytest.mark.parametrize("series", [True, False])
def test_unequal_sizes(series: bool) -> None:
    links = [
        Link(start="S", end="A" if series else "T", diameter=0.02, length=12),
        Link(start="A" if series else "S", end="T", diameter=0.012, length=9),
    ]
    p = model(links=links)
    a, b = [8 * p.viscosity * edge.length / (pi * (edge.diameter / 2) ** 4) for edge in links]
    resistance = a + b if series else 1 / (1 / a + 1 / b)
    r = solve(p, Context(inf))
    assert r.metrics[0].value == pytest.approx(p.pressure / resistance, rel=1e-12, abs=0)
    assert r.network
    if series:
        assert r.network.pressures["A"] == pytest.approx(p.pressure * b / (a + b))
    else:
        assert r.network.branches[0].flow == pytest.approx(p.pressure / a)


@pytest.mark.parametrize("pressure", [70, 1e4, 1e5])
def test_balanced_zero_flow(pressure: float) -> None:
    r = solve(
        model(pressure=pressure, links=[e.model_copy(update={"length": 10.0}) for e in BRIDGE]),
        Context(inf),
    )
    assert r.network
    b = r.network.branches[-1]
    assert b.flow == b.speed == b.loss == b.reynolds == 0 and b.factor is None


@pytest.mark.parametrize("pressure", [70, 1e4, 1e5])
def test_reverse_orientations(pressure: float) -> None:
    forward = solve(model(pressure=pressure), Context(inf))
    reverse = solve(
        model(
            pressure=pressure,
            links=[e.model_copy(update={"start": e.end, "end": e.start}) for e in BRIDGE],
        ),
        Context(inf),
    )
    assert reverse.network and forward.network
    assert reverse.network.pressures == pytest.approx(forward.network.pressures)
    assert reverse.metrics[0].value == pytest.approx(forward.metrics[0].value)
    for a, b in zip(reverse.network.branches, forward.network.branches, strict=True):
        assert a.flow == pytest.approx(-b.flow)
        assert a.loss == pytest.approx(-b.loss)
        assert a.flow * a.loss > 0


@pytest.mark.parametrize("pressure,roughness", [(10000, 0), (50000, 0.00005), (1e5, 0.0004)])
def test_nonlinear_conservation(pressure: float, roughness: float) -> None:
    p = model(pressure=pressure, roughness=roughness)
    result = solve(p, Context(inf))
    n = result.network
    assert n is not None
    assert result.diagnostics[-1].value > 0
    flows = [b.flow for b in n.branches]
    assert abs(flows[0] - flows[1] - flows[4]) < 1e-13
    assert abs(flows[2] + flows[4] - flows[3]) < 1e-13
    assert max(m.value for m in result.diagnostics[:2]) < 1e-13
    assert result.diagnostics[2].value < 1e-8
    for e, b in zip(p.links, n.branches, strict=True):
        single = pipe.Pipe(
            length=e.length,
            diameter=e.diameter,
            roughness=roughness,
            density=p.density,
            viscosity=p.viscosity,
            velocity=abs(b.speed),
        )
        ref = pipe.solve(single, Context(inf))
        assert abs(b.loss) == pytest.approx(ref.metrics[0].value, rel=1e-10)


@pytest.mark.parametrize("supply", [40.0, 300.0, 10000.0, -1e5])
def test_conductance_derivative(supply: float) -> None:
    law = Law.build(model(roughness=0.00002), BRIDGE[0])
    h = abs(supply) * 1e-5
    numerical = (law.evaluate(supply + h)[0] - law.evaluate(supply - h)[0]) / (2 * h)
    assert law.evaluate(supply)[1] == pytest.approx(numerical, rel=1e-8, abs=0)


def test_mixed_regime_and_isolated_branch() -> None:
    p = model(
        pressure=2000,
        links=[Link(start="S", end="T", diameter=0.02, length=L) for L in [10, 500]] + [BRIDGE[0]],
    )
    r = solve(p, Context(inf))
    assert r.network
    a, b, c = r.network.branches
    assert a.reynolds > 4000 and 0 < b.reynolds < 2000 and c.flow == 0
    assert r.metrics[0].value == pytest.approx(a.flow + b.flow)


@pytest.mark.parametrize(
    "bad",
    [
        {"links": []},
        {"links": BRIDGE * 3},
        {"links": BRIDGE[:1]},
        {"links": [*BRIDGE, Link(start="C", end="D", length=1, diameter=0.02)]},
        {"links": [{**BRIDGE[0].model_dump(), "end": "S"}]},
        {"links": [{**BRIDGE[0].model_dump(), "end": "unknown"}]},
        {"links": [{**BRIDGE[0].model_dump(), "length": 0}]},
        {"links": [{**BRIDGE[0].model_dump(), "diameter": "0.02"}]},
        {"roughness": 0.002},
        {"pressure": -5},
        {"viscosity": 0},
    ],
)
def test_invalid_network(bad: dict[str, object]) -> None:
    with pytest.raises(ValidationError):
        model(**bad)


def test_unsupported_and_deadline() -> None:
    with pytest.raises(ValueError, match="Pipe 5 is in transition"):
        solve(model(pressure=2000), Context(inf))
    with pytest.raises(ValueError, match="exceeds"):
        solve(
            model(pressure=1e7, links=[Link(start="S", end="T", diameter=0.5, length=1)]),
            Context(inf),
        )
    with pytest.raises(TimeoutError):
        solve(model(), Context(-inf))


def test_six_nodes_ten_pipes() -> None:
    # Two independent paths of five equal-resistance stages sharing junctions.
    chain = [
        Link.model_validate(dict(start=u, end=v, length=10, diameter=0.02))
        for u, v in zip("SABCD", "ABCDT", strict=True)
    ]
    r = solve(model(links=chain * 2, pressure=100), Context(inf))
    assert r.network and len(r.network.branches) == 10
    assert r.network.pressures == pytest.approx(dict(S=100, A=80, B=60, C=40, D=20, T=0))
    assert r.metrics[0].value == pytest.approx(pi / 200000, abs=1e-14)


@pytest.mark.parametrize("re", [2000, 4000])
def test_regime_limits(re: int) -> None:
    speed = re / 20000
    p = pipe.Pipe.model_validate(sample("pipe", velocity=speed).inputs)
    dp = pipe.solve(p, Context(inf)).metrics[0].value
    r = solve(
        model(links=[Link(start="S", end="T", length=10, diameter=0.02)], pressure=dp), Context(inf)
    )
    assert r.network
    assert r.network.branches[0].reynolds == pytest.approx(re, rel=1e-11)
