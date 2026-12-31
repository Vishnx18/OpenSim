"""Minimal contributor registration, deliberately absent from the installed catalog."""

from math import inf

import pytest
from fastapi.testclient import TestClient

from opensim_core.api import app, registry
from opensim_core.sdk import Context, Curve, Evidence, Metric, Result, Solver, Strict, number


class Spring(Strict):
    stiffness: float = number("Stiffness", "Model", "N/m", 100, 1, 1e6)
    travel: float = number("Travel", "Model", "m", 0.01, 0.001, 0.1)


def solve(s: Spring, ctx: Context) -> Result:
    ctx.check()
    force = s.travel * s.stiffness
    return Result(
        metrics=[Metric(label="Force", value=force, unit="N")],
        curves=[
            Curve(
                title="Force",
                x_label="Travel",
                x_unit="m",
                y_label="Force",
                y_unit="N",
                x=[0.0, s.travel],
                y=[0.0, force],
            )
        ],
        diagnostics=[],
    )


def verify() -> list[Evidence]:
    f = solve(Spring(stiffness=100.0, travel=0.01), Context(inf)).metrics[0]
    return [Evidence(reference="One centimetre", error=abs(f.value - 1), tolerance=1e-12, unit="N")]


spring = Solver(
    "spring",
    "1.0.0",
    "Mechanics",
    "Spring",
    "Tutorial spring",
    "Closed form",
    "F = kx",
    "Ideal linear spring",
    "Extension positive",
    Spring,
    solve,
    verify,
)


def test_tutorial(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setitem(registry, spring.id, spring)
    client = TestClient(app, base_url="http://localhost")
    assert client.get("/api/v1/solvers").json()[-1]["fields"]["travel"]["unit"] == "m"
    case = {
        "schema_version": "1",
        "solver": "spring",
        "version": "1.0.0",
        "units": "SI",
        "inputs": {"stiffness": 250, "travel": 0.02},
    }
    run = client.post("/api/v1/runs", json=case).json()
    assert run["result"]["metrics"][0]["value"] == 5
    assert run["verification"][0]["error"] <= 1e-12
