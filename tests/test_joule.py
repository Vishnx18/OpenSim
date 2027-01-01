"""Check DC half-cell losses and one-way feedback-free thermal transfer."""

from pathlib import Path

import meshio
import numpy as np
import pytest
from fastapi.testclient import TestClient

from opensim_core.api import app, calculate
from opensim_core.sdk import Case, Volume
from opensim_core.solid import part
from tests.test_models import sample

client = TestClient(app, base_url="http://127.0.0.1")
grids = ["Coarse", "Medium", "Fine"]


def example(name: str, resolution: str = "Medium") -> Case:
    case = Case.model_validate_json(Path(f"docs/cases/bridge-{name}.json").read_bytes())
    case.inputs["resolution"] = resolution
    return case


def values(v: Volume, name: str) -> np.ndarray:
    return np.array(next(f.values for f in v.fields if f.label == name))


@pytest.mark.parametrize("grid", grids)
@pytest.mark.parametrize("voltage", [0.07, -0.07, 0.0])
def test_series_materials(grid: str, voltage: float) -> None:
    case = sample("electric3d", voltage=voltage, width=0.01, height=0.01, resolution=grid)
    case.inputs["parts"] = [
        part(m, "Block", 0.1).model_dump(exclude_none=True) for m in ("Steel", "Brass")
    ]
    result = calculate(case).result
    v = result.volume
    assert v and v.joule
    j = v.joule
    resistance = np.array([1 / 6000, 1 / 15000])
    current = voltage / resistance.sum()
    assert j.voltage == voltage
    assert j.current == pytest.approx(current, abs=1e-7)
    np.testing.assert_allclose(j.section_power, current**2 * resistance, rtol=1e-9)
    assert sum(j.section_power) == pytest.approx(current * voltage, abs=1e-8)
    assert j.relative_error < 1e-8
    # Both the electrode and material interface half cells have full sources.
    expected = current**2 * resistance[np.array(v.parts)] / 1e-5
    np.testing.assert_allclose(values(v, "Joule heating"), expected, rtol=1e-8)


@pytest.mark.parametrize("grid", grids)
@pytest.mark.parametrize("voltage", [-0.04, 0.0, 0.04])
def test_uniform_dc_heat(grid: str, voltage: float) -> None:
    case = example("heating", grid)
    case.inputs.update(
        dc_voltage=voltage, parts=[part("Steel", "Block", 0.08).model_dump(exclude_none=True)]
    )
    result = calculate(case).result
    v = result.volume
    assert v and v.joule
    watts = 6e6 * 0.08 * voltage**2
    metrics = {m.label: m.value for m in result.metrics}
    assert metrics["Generated heat"] == pytest.approx(watts, abs=1e-8)
    assert metrics["Left end input"] == pytest.approx(-watts / 2, abs=1e-8)
    assert metrics["Right end input"] == pytest.approx(-watts / 2, abs=1e-8)
    assert metrics["Hottest cell"] == pytest.approx(293.15 + 6e6 * voltage**2 / (8 * 50), abs=1e-9)
    np.testing.assert_allclose(values(v, "Heat generation"), watts / 0.08**3, rtol=1e-10)


@pytest.mark.parametrize("grid", grids)
def test_constriction_cell_energy_and_transfer(grid: str) -> None:
    dc = calculate(example("dc", grid)).result.volume
    assert dc and dc.joule
    heated = calculate(example("heating", grid)).result.volume
    cooled = calculate(example("cooled", grid)).result.volume
    assert heated and cooled and heated.joule == dc.joule == cooled.joule
    generation = values(dc, "Joule heating")
    assert np.min(generation) >= 0
    for thermal in (heated, cooled):
        assert dc.cells == thermal.cells and dc.parts == thermal.parts
        np.testing.assert_array_equal(values(thermal, "Heat generation"), generation)
    assert np.ptp(generation[np.array(dc.parts) == 0]) > 500
    # Reconstruct each face drop from physical potentials and resistances.
    # All three sections in this example have a cubic mesh.
    cell_id = {tuple(cell): i for i, cell in enumerate(dc.cells)}
    h = dc.x[1]
    half_r = 1 / (2 * h * np.array([58e6, 909000, 58e6])[dc.parts])
    potential = values(dc, "Potential")
    watts = np.zeros(len(dc.cells))
    for i, cell in enumerate(dc.cells):
        for axis in range(3):
            for step in [-1, 1]:
                adjacent = cell.copy()
                adjacent[axis] += step
                other = cell_id.get(tuple(adjacent))
                if other is not None:
                    current = (potential[i] - potential[other]) / (half_r[i] + half_r[other])
                elif axis == 0 and adjacent[0] in (-1, len(dc.x) - 1):
                    voltage = 0.04 if step == -1 else 0.0
                    current = (voltage - potential[i]) / half_r[i]
                else:
                    continue
                watts[i] += current**2 * half_r[i]
    np.testing.assert_allclose(watts, generation * h**3, rtol=1e-8, atol=1e-12)
    assert watts.sum() == pytest.approx(dc.joule.current * 0.04, rel=1e-9)
    assert sum(f.power for f in cooled.surfaces) == pytest.approx(watts.sum(), rel=1e-9)
    outgoing = np.array([f.power for f in cooled.surfaces])
    joins = [0, *[j.power for j in cooled.interfaces], 0]
    np.testing.assert_allclose(
        np.diff(joins), np.bincount(dc.parts, weights=watts) - outgoing, atol=1e-8
    )
    assert max(values(cooled, "Temperature")) > max(values(heated, "Temperature"))


def test_geometry_change_recomputes_and_zero_voltage_allows_external_heat() -> None:
    case = example("heating")
    first = calculate(case)
    case.inputs["width"] = 0.04
    second = calculate(case)
    assert first.fingerprint != second.fingerprint
    assert first.result.metrics[0].value / 2 == pytest.approx(second.result.metrics[0].value)
    case.inputs.update(dc_voltage=0.0, left=373.15)
    result = calculate(case).result
    assert result.volume and result.volume.joule
    assert result.volume.joule.section_power == [0, 0, 0]
    assert result.metrics[2].value > 0
    assert result.metrics[3].value == pytest.approx(-result.metrics[2].value)
    cooled = example("cooled")
    cooled.inputs["dc_voltage"] = 0.0
    volume = calculate(cooled).result.volume
    assert volume
    np.testing.assert_array_equal(values(volume, "Temperature"), 293.15)


@pytest.mark.parametrize(
    ("name", "field"), [("dc", "joule_heating_W_m3"), ("cooled", "heat_generation_W_m3")]
)
def test_joule_vtu(name: str, field: str, tmp_path: Path) -> None:
    case = example(name)
    run = calculate(case)
    out = client.post("/api/v1/exports/vtu", json=case.model_dump())
    assert out.headers["x-case-fingerprint"] == run.fingerprint
    path = tmp_path / "driven.vtu"
    path.write_bytes(out.content)
    m = meshio.read(path)
    cells = m.points[m.cells_dict["hexahedron"]]
    weights = np.ptp(cells, axis=1).prod(axis=1)
    data = m.cell_data_dict
    totals = np.bincount(
        data["section"]["hexahedron"] - 1, weights=weights * data[field]["hexahedron"]
    )
    v = run.result.volume
    assert v and v.joule
    np.testing.assert_allclose(totals, v.joule.section_power, rtol=1e-11)


@pytest.mark.parametrize("name", ["electric3d", "mass3d"])
def test_driven_heat_only_for_thermal(name: str) -> None:
    c = sample(name, dc_voltage=0.001)
    assert client.post("/api/v1/validate", json=c.model_dump()).status_code == 422


@pytest.mark.parametrize("voltage", [0.0, 0.1])
def test_ambiguous_sources(voltage: float) -> None:
    c = example("heating")
    c.inputs["dc_voltage"] = voltage
    parts = c.inputs["parts"]
    assert isinstance(parts, list)
    parts[0]["power"] = 8
    response = client.post("/api/v1/validate", json=c.model_dump())
    assert response.status_code == 422
    assert "manual section heating" in response.json()["detail"]


@pytest.mark.parametrize("voltage", [-11, 11, "0.04"])
def test_invalid_voltage(voltage: str | int) -> None:
    c = example("heating")
    c.inputs["dc_voltage"] = voltage
    assert client.post("/api/v1/validate", json=c.model_dump()).status_code == 422


def test_limit_dc_heating() -> None:
    c = example("heating")
    c.inputs["dc_voltage"] = 10
    response = client.post("/api/v1/runs", json=c.model_dump())
    assert response.status_code == 422 and "1 MW" in response.json()["detail"]


def test_unequal_custom_sections() -> None:
    case = example("heating")
    parts = []
    for material, length in (("Copper", 0.035), ("Steel", 0.14)):
        section = part(material, "Block", length).model_dump(exclude_none=True)
        section.update(profile="Custom", mask="1111100010001000")
        parts.append(section)
    case.inputs.update(parts=parts, dc_voltage=0.02, height=0.04)
    volume = calculate(case).result.volume
    assert volume and volume.joule
    area = 0.08 * 0.04 * 7 / 16
    resistance = np.array([0.035 / 58e6, 0.14 / 6e6]) / area
    expected = (0.02 / resistance.sum()) ** 2 * resistance
    np.testing.assert_allclose(volume.joule.section_power, expected, rtol=1e-9)
    density = expected / (area * np.array([0.035, 0.14]))
    np.testing.assert_allclose(values(volume, "Heat generation"), density[volume.parts], rtol=1e-9)


def test_limit_dc_temperature() -> None:
    c = example("heating")
    c.inputs["dc_voltage"] = 1.0
    response = client.post("/api/v1/runs", json=c.model_dump())
    assert response.status_code == 422 and "3000 K" in response.json()["detail"]
