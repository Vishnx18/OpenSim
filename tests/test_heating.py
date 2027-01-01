"""Independent checks of section loads, end losses and occupied cell volumes."""

from pathlib import Path

import meshio
import numpy as np
import pytest
from fastapi.testclient import TestClient

from opensim_core.api import app, calculate
from opensim_core.sdk import Case
from tests.test_models import sample

client = TestClient(app, base_url="http://127.0.0.1")
grids = ["Coarse", "Medium", "Fine"]


def example(name: str) -> Case:
    return Case.model_validate_json(Path(f"docs/cases/{name}.json").read_bytes())


def test_parabolic_slab_temperature_and_linear_flux() -> None:
    case = example("end-film")
    case.inputs.pop("films")
    parts = case.inputs["parts"]
    assert isinstance(parts, list)
    parts[0]["power"] = 128
    area, length, k = 0.08**2, 0.1, 50
    source = 128 / (area * length)
    for grid in grids:
        case.inputs.update(resolution=grid, right=373.15)
        result = calculate(case).result
        metrics = {m.label: m.value for m in result.metrics}
        assert metrics["Left end input"] == pytest.approx(-64, abs=1e-9)
        assert metrics["Right end input"] == pytest.approx(-64, abs=1e-9)
        assert "Resistance" not in metrics
        assert "Net convection out" not in metrics
        v = result.volume
        assert v
        dx = v.x[1]
        x = dx * (np.asarray(v.cells)[:, 0] + 0.5)
        exact = 373.15 + source * x * (length - x) / (2 * k)
        # Linear half-cell boundary gradients add a constant O(dx²) offset.
        np.testing.assert_allclose(
            np.array(v.fields[0].values) - exact, source * dx**2 / (8 * k), rtol=0, atol=1e-9
        )
        np.testing.assert_allclose(v.fields[2].values, source * (x - length / 2), rtol=0, atol=1e-7)
        assert metrics["Hottest cell"] == pytest.approx(378.15, abs=1e-9)


@pytest.mark.parametrize("grid", grids)
@pytest.mark.parametrize(
    ("left", "right", "p1", "p2"),
    [(300, 300, 0, 80), (400, 300, 10, 50), (320, 375, 25, 0), (330, 330, 100, 12)],
)
def test_two_uniform_layers(grid: str, left: float, right: float, p1: float, p2: float) -> None:
    case = example("contact")
    parts = case.inputs["parts"]
    assert isinstance(parts, list)
    parts[0]["power"], parts[1]["power"] = p1, p2
    case.inputs.update(resolution=grid, left=left, right=right)
    result = calculate(case).result
    metrics = {m.label: m.value for m in result.metrics}
    assert result.volume
    join = result.volume.interfaces[0]
    r1, rc, r2 = (x / 0.08**2 for x in (0.12 / 400, 0.0005, 0.12 / 50))
    expected = (left - right + (p1 * r1 - p2 * r2) / 2) / (r1 + rc + r2)
    assert join.power == pytest.approx(expected, abs=1e-8)
    assert join.jump == pytest.approx(expected * rc, abs=1e-9)
    assert metrics["Generated heat"] == p1 + p2
    assert metrics["Left end input"] == pytest.approx(expected - p1, abs=1e-8)
    assert metrics["Right end input"] == pytest.approx(-expected - p2, abs=1e-8)


@pytest.mark.parametrize("grid", grids)
@pytest.mark.parametrize(
    ("name", "powers", "hot"), [("nichrome-heater", [0, 60, 0], 2), ("dual-heater", [30, 0, 70], 3)]
)
def test_heated_assembly(name: str, powers: list[int], hot: int, grid: str) -> None:
    case = example(name)
    case.inputs["resolution"] = grid
    run = calculate(case)
    result = run.result
    v = result.volume
    assert v
    source = next(f for f in v.fields if f.label == "Heat generation")
    assert source.unit == "W/m³"
    weights = np.prod(
        [np.diff(a)[idx] for a, idx in zip((v.x, v.y, v.z), np.array(v.cells).T, strict=True)],
        axis=0,
    )
    generated = np.bincount(v.parts, weights=weights * source.values)
    np.testing.assert_allclose(generated, powers, atol=1e-10, rtol=0)
    # Account for each section independently using signed flows on both joins.
    films = np.zeros(len(powers))
    for surface in v.surfaces:
        films[surface.section - 1] += np.dot(surface.flux, surface.areas)
    axial = [0, *[join.power for join in v.interfaces], 0]
    np.testing.assert_allclose(generated - films, np.diff(axial), atol=1e-8, rtol=0)
    peak = int(np.argmax(v.fields[0].values))
    summary = {m.label: m.value for m in result.diagnostics + result.metrics}
    assert summary["Hottest section"] == v.parts[peak] + 1 == hot
    assert summary["Hottest cell"] == v.fields[0].values[peak]
    assert abs(summary["Net power into solid"]) < 1e-8
    for label, axis, i in zip("XYZ", (v.x, v.y, v.z), v.cells[peak], strict=True):
        assert summary["Hotspot " + label] == pytest.approx((axis[i] + axis[i + 1]) / 2)


def test_mixed_ends_and_heated_custom_mask(tmp_path: Path) -> None:
    case = example("end-film")
    parts = case.inputs["parts"]
    assert isinstance(parts, list)
    parts[0].update(profile="Custom", mask="1111100010001000", power=36)
    run = calculate(case)
    result = run.result
    v = result.volume
    assert v
    assert result.metrics[2].value + 36 == pytest.approx(v.surfaces[0].power, abs=1e-9)
    out = client.post("/api/v1/exports/vtu", json=case.model_dump())
    assert out.headers["x-case-fingerprint"] == run.fingerprint
    file = tmp_path / "assembly.vtu"
    file.write_bytes(out.content)
    fields = meshio.read(file).cell_data_dict
    np.testing.assert_allclose(
        fields["heat_generation_W_m3"]["hexahedron"], 36 / (0.1 * 0.08**2 * 7 / 16), rtol=1e-12
    )
    np.testing.assert_array_equal(fields["temperature_K"]["hexahedron"], v.fields[0].values)


def test_zero_heat_preserves_passive_solution() -> None:
    case = sample("thermal3d")
    passive = calculate(case)
    parts = case.inputs["parts"]
    assert isinstance(parts, list)
    assert "power" not in parts[0]
    parts[0]["power"] = 0.0
    assert calculate(case).result == passive.result


@pytest.mark.parametrize(
    ("name", "watts"),
    [
        ("electric3d", 2),
        ("mass3d", 1),
        ("thermal3d", -1),
        ("thermal3d", 1000001),
        ("thermal3d", "20"),
    ],
)
def test_reject_invalid_heat(name: str, watts: int | str) -> None:
    case = sample(name)
    parts = case.inputs["parts"]
    assert isinstance(parts, list)
    parts[0]["power"] = watts
    assert client.post("/api/v1/validate", json=case.model_dump()).status_code == 422


def test_overheated_assembly() -> None:
    case = example("nichrome-heater")
    parts = case.inputs["parts"]
    assert isinstance(parts, list)
    parts[1]["power"] = 1000000
    response = client.post("/api/v1/runs", json=case.model_dump())
    assert response.status_code == 422
    assert "3000 K" in response.json()["detail"]
