from pathlib import Path

import numpy as np
import pytest

from opensim_core.api import calculate, registry
from opensim_core.sdk import Case


def sample(name: str, **kw: float | str) -> Case:
    case = Case.model_validate_json(Path(f"examples/{name}.json").read_text())
    case.inputs.update(kw)
    return case


@pytest.mark.parametrize("name", list(registry))
def test_examples(name: str) -> None:
    p = sample(name)
    a, b = calculate(p), calculate(p)
    assert a.fingerprint == b.fingerprint and a.result == b.result
    assert a.verification and all(v.error <= v.tolerance for v in a.verification)
    assert set(p.inputs) == set(a.input_units)
    assert registry[name].export(a.result) == a.result.model_dump()
    assert Case.model_validate_json(a.case.model_dump_json()) == p
    for c in a.result.curves:
        assert len(c.x) == len(c.y) > 1


@pytest.mark.parametrize("support", ["Cantilever", "Simply supported"])
@pytest.mark.parametrize("load", ["Uniform", "Point"])
def test_beam(support: str, load: str) -> None:
    f = 800.0
    length = 3.0
    ei = 1.6e6
    out = calculate(sample("beam", support=support, load=load, force=f, length=length)).result
    fixed = support == "Cantilever"
    single = load == "Point"
    coeff = (1 / 3 if single else 1 / 8) if fixed else (1 / 48 if single else 5 / 384)
    v, r, m, q = [c.y for c in out.curves]
    assert max(v) == pytest.approx(coeff * f * length**3 / ei, rel=1e-12)
    assert v[0] == 0 and m[-1] == 0
    if fixed:
        assert r[0] == 0
        assert r[-1] == pytest.approx(f * length**2 / ei / (2 if single else 6))
        assert m[0] == -f * length / (1 if single else 2)
        assert q[0] == f
    else:
        assert v[-1] == 0 and m[0] == 0
        np.testing.assert_allclose(r, -np.array(r[::-1]), atol=1e-14)
        assert max(m) == f * length / (4 if single else 8)
        assert q[0] == -q[-1] == f / 2
        if single:
            assert q[50] - q[51] == f
    left, right, couple = [m.value for m in out.metrics[2:]]
    assert left + right == f
    assert right * length + couple == f * length / (1 if fixed and single else 2)


def test_unloaded() -> None:
    assert all(not any(c.y) for c in calculate(sample("beam", force=0)).result.curves)


@pytest.mark.parametrize("ratio", [1.01, 2.0, 8.0, 30.0, 100.0])
def test_cycle(ratio: float) -> None:
    out = calculate(sample("brayton", ratio=ratio)).result
    eta, net, wc, wt, added, rejected = [m.value for m in out.metrics]
    assert eta / 100 == pytest.approx(1 - ratio ** (-2 / 7), abs=1e-12)
    assert net == pytest.approx(added - rejected, abs=1e-8)
    assert net == pytest.approx(wt - wc, abs=1e-8)
    ts, pv = out.curves
    assert len(ts.x) == len(pv.x) == 161
    for i, state in enumerate(out.states + [out.states[0]]):
        np.testing.assert_allclose(
            [ts.y[i * 40], ts.x[i * 40], pv.y[i * 40], pv.x[i * 40]],
            [state["T_K"], state["s_J_kgK"], state["p_Pa"], state["v_m3_kg"]],
            atol=1e-9,
            rtol=1e-12,
        )
    for j in (0, 80):
        np.testing.assert_allclose(ts.x[j : j + 41], ts.x[j], atol=1e-9)
        p, v = np.array(pv.y[j : j + 41]), np.array(pv.x[j : j + 41])
        np.testing.assert_allclose(p * v**1.4, p[0] * v[0] ** 1.4, rtol=1e-12)
    assert out.states[0]["v_m3_kg"] == pytest.approx(0.86142857142857)


@pytest.mark.parametrize(
    "name,values",
    [
        ("heat", {"nodes": 2}),
        ("heat", {"nodes": 1002}),
        ("heat", {"conductivity": 0}),
        ("heat", {"left": -10}),
        ("heat", {"length": 0}),
        ("heat", {"h": 5}),
        ("heat", {"boundary": "Convection"}),
        ("heat", {"boundary": "Convection", "h": 0}),
        ("heat", {"generation": 1e8}),
        ("heat", {"extra": 0}),
        ("heat", {"nodes": 3.5}),
        ("beam", {"modulus": 0}),
        ("beam", {"support": "Free"}),
        ("beam", {"force": -1}),
        ("beam", {"inertia": 1e-12}),
        ("brayton", {"ratio": 1}),
        ("brayton", {"hot": 400}),
        ("brayton", {"cp": 1800}),
        ("brayton", {"k": 1.1}),
    ],
)
def test_invalid(name: str, values: dict[str, float | str]) -> None:
    from fastapi import HTTPException

    with pytest.raises(HTTPException) as exc:
        calculate(sample(name, **values))
    assert exc.value.status_code == 422
