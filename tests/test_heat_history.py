"""Physical references and round trips for staged heating and cooling."""

from math import exp, pi
from pathlib import Path
from typing import Literal

import meshio
import numpy as np
import pytest
from fastapi.testclient import TestClient

from opensim_core.api import app, calculate
from opensim_core.heat_history import Stage
from opensim_core.sdk import Case, Context
from opensim_core.solid import MATERIALS, SPECIFIC_HEAT, Thermal, part, solve

client = TestClient(app, base_url="http://127.0.0.1")
ctx = Context(float("inf"))


def study(name: str = "pulse-bridge") -> Case:
    return Case.model_validate_json(Path(f"docs/cases/{name}.json").read_bytes())


def bar(grid: Literal["Coarse", "Medium", "Fine"] = "Medium", steps: int = 40) -> Thermal:
    steel = part("Steel", "Block", 0.08)
    steel.cp = 470
    return Thermal(
        parts=[steel],
        width=0.08,
        height=0.08,
        resolution=grid,
        initial=350,
        left=300,
        right=300,
        schedule=[Stage(duration=60, steps=steps, factor=0)],
    )


def test_exact_diffusion_and_refinement() -> None:
    # Spatial average from the odd sine series for an initially uniform slab.
    exact = 300 + 400 / pi**2 * sum(
        exp(-((n * pi / 0.08) ** 2) * 50 / (7850 * 470) * 60) / n**2 for n in range(1, 32, 2)
    )
    grids: list[Literal["Coarse", "Medium", "Fine"]] = ["Coarse", "Medium", "Fine"]
    errors: np.ndarray = np.asarray(
        [
            [abs(solve(bar(grid, n), ctx).curves[1].y[-1] - exact) for n in (10, 40, 120)]
            for grid in grids
        ]
    )
    assert np.all(np.diff(errors, axis=0) < 0) and np.all(np.diff(errors, axis=1) < 0)
    assert errors[-1, -1] < 0.24


@pytest.mark.parametrize("name", ["pulse-heater", "pulse-bridge"])
def test_every_step_and_vtu(name: str, tmp_path: Path) -> None:
    case = study(name)
    r = calculate(case)
    assert r.case == case and r.result.volume and r.result.volume.history
    v = r.result.volume
    hist = v.history
    assert hist
    frames = hist.frames
    assert len(frames) == 31 and frames[0].time == 0 and frames[-1].time == 300
    assert max(frames, key=lambda f: f.peak).time == 120
    assert frames[12].peak > frames[-1].peak > frames[0].peak
    assert frames[12].generated == pytest.approx(60 if name == "pulse-heater" else 57.02580381662)
    assert frames[13].generated == 0
    res = client.post("/api/v1/exports/vtu", json=case.model_dump())
    assert res.headers["x-case-fingerprint"] == r.fingerprint
    target = tmp_path / "study.vtu"
    target.write_bytes(res.content)
    mesh = meshio.read(target)
    volume = np.ptp(mesh.points[mesh.cells_dict["hexahedron"]], axis=1).prod(axis=1)
    fields = mesh.cell_data_dict
    np.testing.assert_array_equal(fields["temperature_K"]["hexahedron"], frames[-1].temperature)
    np.testing.assert_array_equal(fields["heat_generation_W_m3"]["hexahedron"], 0)
    capacities = (
        volume
        * fields["density_kg_m3"]["hexahedron"]
        * fields["specific_heat_J_kg_K"]["hexahedron"]
    )
    np.testing.assert_allclose(
        np.bincount(v.parts, weights=np.array(hist.nominal_generation) * volume), hist.nominal_watts
    )
    for prev, f in zip(frames[:-1], frames[1:], strict=True):
        stored = float((np.asarray(f.temperature) - frames[0].temperature) @ capacities)
        assert f.stored == pytest.approx(stored, abs=1e-8)
        assert stored - prev.stored == pytest.approx(
            (f.generated - f.outward) * (f.time - prev.time), abs=1e-8
        )
        assert f.mean == pytest.approx(np.average(f.temperature, weights=capacities))
    assert r.result.diagnostics[5].value < 1e-7


@pytest.mark.parametrize("material", list(MATERIALS))
def test_properties_and_constant_equilibrium(material: str) -> None:
    p = bar("Coarse", 3)
    p.parts = [part(material, "Tube")]
    p.parts[0].cp = SPECIFIC_HEAT[material]
    p.initial = 300
    v = solve(p, ctx).volume
    assert v and v.history
    assert v.history.maximum == v.history.minimum == 300
    assert all(f.stored == 0 and f.outward == 0 for f in v.history.frames)


def test_manual_and_dc_scaling() -> None:
    p = bar("Coarse", 2)
    p.initial = 300
    p.schedule = [Stage(factor=0.5, duration=10, steps=2)]
    p.parts[0].power = 768
    assert solve(p, ctx).metrics[3].value == pytest.approx(3840)
    p.parts[0].power = None
    p.dc_voltage = 0.04
    positive = solve(p, ctx)
    assert positive.metrics[3].value == pytest.approx(1920)
    p.schedule[0].factor = -0.5
    assert positive.curves[:5] == solve(p, ctx).curves[:5]
    with pytest.raises(TimeoutError):
        solve(p, Context(0))


@pytest.mark.parametrize(
    "key,value",
    [
        ("steps", 0),
        ("steps", 3.5),
        ("duration", 0),
        ("duration", 86401),
        ("factor", 1.1),
        ("factor", -0.2),
        ("steps", 155),
    ],
)
def test_invalid_stage(key: str, value: float) -> None:
    c = study("pulse-heater")
    schedule = c.inputs["schedule"]
    assert isinstance(schedule, list)
    schedule[0][key] = value
    assert client.post("/api/v1/validate", json=c.model_dump()).status_code == 422


@pytest.mark.parametrize(
    "bad", ["missing cp", "initial", "schedule", "too many", "cells", "blank", "overheat"]
)
def test_limits(bad: str) -> None:
    c = study()
    stages = c.inputs["schedule"]
    parts = c.inputs["parts"]
    assert isinstance(stages, list) and isinstance(parts, list)
    if bad == "missing cp":
        del parts[0]["cp"]
    elif bad == "too many":
        c.inputs["schedule"] = stages * 5
    elif bad == "cells":
        c.inputs["resolution"] = "Fine"
    elif bad == "blank":
        c.inputs["schedule"] = []
    elif bad == "overheat":
        c.inputs["dc_voltage"] = 2
    else:
        del c.inputs[bad]
    response = client.post("/api/v1/runs", json=c.model_dump())
    assert response.status_code == 422
