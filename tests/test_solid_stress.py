"""Independent patch, compatibility, equilibrium and file checks for 3D elasticity."""

from pathlib import Path

import meshio
import numpy as np
import pytest
from fastapi.testclient import TestClient

from opensim_core.api import app, calculate
from opensim_core.sdk import Case
from opensim_core.solid_stress import CORNERS, strain_matrices

client = TestClient(app, base_url="http://127.0.0.1")


def example(name: str = "clamped") -> Case:
    return Case.model_validate_json(Path("docs/cases", name + ".json").read_bytes())


def uniform() -> Case:
    c = example()
    c.inputs.update(support3d="Sliding", side_force=0, axial_force=0)
    return c


def test_rigid_body_and_constant_strains() -> None:
    sizes = np.array([0.02, 0.07, 0.052])
    pts = CORNERS * sizes
    b = strain_matrices(sizes)
    for axis in np.eye(3):
        motion = np.cross(axis, pts) + np.array([0.1, -0.2, 0.4])
        np.testing.assert_allclose(b @ motion.ravel(), 0, atol=1e-13)
    distortion = np.array([[1, 2, 3], [4, 5, 6], [7, 8, 9]])
    np.testing.assert_allclose(
        b @ (pts @ distortion).ravel(), np.tile([1, 5, 9, 6, 14, 10], (8, 1)), atol=1e-12
    )


@pytest.mark.parametrize("load", [-16000, 16000, 24000])
@pytest.mark.parametrize("grid", ["Coarse", "Medium"])
def test_patch(grid: str, load: int) -> None:
    c = uniform()
    c.inputs.update(axial_force=load, resolution=grid)
    result = calculate(c).result
    assert result.volume and result.volume.structure
    v = result.volume
    f = {field.label: np.array(field.values) for field in v.fields}
    sigma = load / 0.04**2
    np.testing.assert_allclose(f["Stress XX"], sigma, atol=0.01)
    for key in ("YY", "ZZ", "XY", "YZ", "ZX"):
        np.testing.assert_allclose(f["Stress " + key], 0, atol=0.01)
    np.testing.assert_allclose(f["Von Mises"], abs(sigma), atol=0.01)
    metric = {m.label: m.value for m in result.metrics + result.diagnostics}
    assert metric["Mean end travel X"] == pytest.approx(0.2 * sigma / 200e9, abs=1e-12)
    assert metric["Min yield factor"] == pytest.approx(250e6 / abs(sigma))
    assert metric["Left reaction X"] == pytest.approx(-load, abs=1e-6)


@pytest.mark.parametrize("temperature", [250, 350])
@pytest.mark.parametrize("support", ["Sliding", "Restrained"])
def test_thermal(temperature: float, support: str) -> None:
    c = uniform()
    c.inputs.update(support3d=support, left=temperature, right=temperature)
    r = calculate(c).result
    assert r.volume
    xx = next(f.values for f in r.volume.fields if f.label == "Stress XX")
    strain = (temperature - 300) * 12e-6
    locked = support == "Restrained"
    np.testing.assert_allclose(xx, -200e9 * strain if locked else 0, atol=0.01)
    assert r.metrics[2].value == pytest.approx(0 if locked else 0.2 * strain, abs=1e-10)
    assert any(m.label == "Min yield factor" for m in r.metrics) == locked


@pytest.mark.parametrize("name", ["clamped", "hot-joint", "bridge-stress"])
def test_vtu_and_equilibrium(name: str, tmp_path: Path) -> None:
    c = example(name)
    run = calculate(c)
    v = run.result.volume
    assert v and v.structure
    metrics = {m.label: m.value for m in run.result.diagnostics}
    assert metrics["Force imbalance"] < 1e-5
    assert metrics["Left reaction Y"] == pytest.approx(500 if name == "clamped" else 0, abs=1e-6)
    res = client.post("/api/v1/exports/vtu", json=c.model_dump())
    assert res.headers["x-case-fingerprint"] == run.fingerprint
    file = tmp_path / "loaded.vtu"
    file.write_bytes(res.content)
    mesh = meshio.read(file)
    np.testing.assert_array_equal(mesh.points, v.structure.points)
    np.testing.assert_array_equal(mesh.cells_dict["hexahedron"], v.structure.cells)
    np.testing.assert_array_equal(mesh.point_data["displacement_m"], v.structure.displacement)
    np.testing.assert_array_equal(
        mesh.cell_data_dict["von_mises_Pa"]["hexahedron"],
        next(f.values for f in v.fields if f.label == "Von Mises"),
    )


def test_bending_refines() -> None:
    c = example()
    c.inputs["resolution"] = "Coarse"
    coarse = calculate(c).result.metrics[1].value
    c.inputs["resolution"] = "Medium"
    medium = calculate(c).result.metrics[1].value
    beam = 500 * 0.2**3 / (3 * 200e9 * (0.04**4 / 12))
    assert 0 < coarse < medium < beam
    assert abs(medium / beam - 1) < 0.15


@pytest.mark.parametrize(
    "change",
    [
        {"axial_force": 1e8},
        {"support3d": "Restrained", "axial_force": 1},
        {"side_force": 100},
        {"initial": 300, "schedule": [{"steps": 1, "duration": 1, "factor": 1}]},
        {"resolution": "Fine"},
        {"stress_free": 0},
    ],
)
def test_rejections(change: dict[str, object]) -> None:
    case = uniform().model_dump()
    case["inputs"].update(change)
    assert client.post("/api/v1/runs", json=case).status_code == 422
