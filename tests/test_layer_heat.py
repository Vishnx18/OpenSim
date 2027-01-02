from pathlib import Path

import meshio
import numpy as np
import pytest
from fastapi.testclient import TestClient

from opensim_core.api import app, calculate, registry
from tests.test_models import sample

client = TestClient(app, base_url="http://127.0.0.1")


@pytest.mark.parametrize("layers,split", [(2, 1), (7, 2), (8, 7), (32, 16)])
@pytest.mark.parametrize("base,cap", [(373.15, 293.15), (300, 360), (350, 350)])
def test_flux_continuity(layers: int, split: int, base: float, cap: float) -> None:
    c = sample("layerheat", layers=layers, split=split, base_temperature=base, cap_temperature=cap)
    r = calculate(c).result
    assert r.mesh and r.mesh.extrusion and r.mesh.extrusion.heat
    field = r.mesh.extrusion.heat
    left = 400 / split
    right = 50 / (layers - split)
    joint = (base * left + cap * right) / (left + right)
    assert field.plane_mean[split] == pytest.approx(joint, abs=1e-10)
    dz = 0.06 / layers
    flux = -np.diff(field.plane_mean) * np.array([400] * split + [50] * (layers - split)) / dz
    np.testing.assert_allclose(flux * 0.0292, field.through, rtol=1e-10, atol=1e-8)
    assert field.outward == [-field.through[0], field.through[0]] + [0.0] * 6
    assert field.plane_mean[0] == base and field.plane_mean[-1] == cap


def test_layer_export(tmp_path: Path) -> None:
    c = sample("layerheat")
    assert c.inputs == {k: f["example"] for k, f in registry["layerheat"].input_schema().items()}
    response = client.post("/api/v1/exports/vtu", json=c.model_dump())
    assert response.status_code == 200
    file = tmp_path / "layers.vtu"
    file.write_bytes(response.content)
    v = meshio.read(file)
    data = v.cell_data_dict
    np.testing.assert_array_equal(data["section"]["wedge"], [1] * 256 + [2] * 256)
    np.testing.assert_array_equal(data["conductivity_W_mK"]["wedge"], [400] * 256 + [50] * 256)
    np.testing.assert_allclose(data["heat_flux_W_m2"]["wedge"][:, 2], 80 / (0.03 / 400 + 0.03 / 50))


@pytest.mark.parametrize(
    "change", [{"split": 0}, {"layers": 1}, {"split": 8}, {"base_k": 0}, {"cap_k": -1}]
)
def test_bad_sections(change: dict[str, int]) -> None:
    c = sample("layerheat", **change)
    assert client.post("/api/v1/runs", json=c.model_dump()).status_code == 422
