"""Independent prism integrals, face winding and interoperable geometry."""

import io
from pathlib import Path

import meshio
import numpy as np
import pytest
from ezdxf.entities.lwpolyline import LWPolyline
from ezdxf.filemanagement import read
from fastapi.testclient import TestClient

from opensim_core.api import app, calculate, registry
from opensim_core.extrusion import Profile, solve
from opensim_core.mesh import BRACKET
from opensim_core.sdk import Case, Context
from tests.test_models import sample

client = TestClient(app, base_url="http://127.0.0.1")


def test_contract() -> None:
    case = sample("extrude")
    assert case.inputs == {k: f["example"] for k, f in registry["extrude"].input_schema().items()}
    with pytest.raises(TimeoutError):
        solve(Profile.model_validate(case.inputs), Context(0))
    assert calculate(sample("mesh")).result.mesh is not None
    assert (
        client.post("/api/v1/validate", json=sample("mesh", depth=0.02).model_dump()).status_code
        == 422
    )


@pytest.mark.parametrize("clockwise", [True, False])
@pytest.mark.parametrize("levels", [0, 2, 4])
def test_slanted_triangle(clockwise: bool, levels: int) -> None:
    # 3-4-5 triangle translated away from the origin, extruded 2 metres.
    case = sample("extrude", levels=levels, layers=4, depth=2.0)
    corners = [(-1.0, -2.0), (2.0, -2.0), (-1.0, 2.0)]
    if clockwise:
        corners.reverse()
    case.inputs["vertices"] = [{"x": x, "y": y} for x, y in corners]
    run = calculate(case)
    assert {"shapely", "geos"} <= run.environment.keys()
    np.testing.assert_allclose(
        [m.value for m in run.result.metrics[:5]], [12, 36, 0, -2 / 3, 1], atol=1e-12, rtol=0
    )
    grid = run.result.mesh
    assert grid and grid.extrusion
    faces = grid.extrusion.faces
    assert [f.name for f in faces] == ["Base", "Cap", "Side 1", "Side 2", "Side 3"]
    assert sum(f.area for f in faces) == pytest.approx(36)
    pts = np.asarray(grid.points)
    for i, face in enumerate(faces[2:]):
        assert len(face.path) == 2**levels + 1
        assert {face.path[0], face.path[-1]} == {i, (i + 1) % 3}
        # Every exterior quadrilateral is wound outwards even for a reversed sketch.
        diff = np.diff(pts[face.path], axis=0)
        normal = np.cross(np.column_stack((diff, np.zeros(len(diff)))), [0, 0, 0.5])
        np.testing.assert_allclose(
            normal.sum(axis=0) * 4, np.asarray(face.normal) * face.area, atol=1e-12
        )
        assert np.dot(face.normal, np.asarray(face.center) - [0, -2 / 3, 1]) > 0
    assert any(np.allclose(f.normal, [0.8, 0.6, 0]) for f in faces)


@pytest.mark.parametrize("layers", [1, 3, 7])
def test_wedge_vtu_and_dxf(tmp_path: Path, layers: int) -> None:
    case = sample("extrude", layers=layers, base_name="Support", cap_name="Load pad", depth=0.0475)
    run = calculate(case)
    reloaded = Case.model_validate_json(run.case.model_dump_json())
    assert calculate(reloaded).fingerprint == run.fingerprint
    grid = run.result.mesh
    assert grid and grid.extrusion
    assert [f.name for f in grid.extrusion.faces[:2]] == ["Support", "Load pad"]
    for ext in ("vtu", "dxf"):
        response = client.post("/api/v1/exports/" + ext, json=case.model_dump())
        assert response.status_code == 200
        assert response.headers["x-case-fingerprint"] == run.fingerprint
        if ext == "dxf":
            doc = read(io.StringIO(response.text))
            assert doc.units == 4 and not doc.audit().errors
            (poly,) = doc.modelspace()
            assert isinstance(poly, LWPolyline) and poly.closed
            np.testing.assert_allclose(poly.get_points("xy"), np.asarray(BRACKET) * 1000)
            continue
        path = tmp_path / "wedge.vtu"
        path.write_bytes(response.content)
        m = meshio.read(path)
        assert len(m.points) == 45 * (layers + 1)
        np.testing.assert_array_equal(
            m.point_data["end_face"], [1] * 45 + [0] * (45 * (layers - 1)) + [2] * 45
        )
        indices = m.cells_dict["wedge"]
        assert indices.shape == (64 * layers, 6)
        np.testing.assert_array_equal(indices[:64, :3], grid.triangles)
        np.testing.assert_array_equal(indices[:, 3:] - indices[:, :3], 45)
        points = m.points[indices]
        # Wedge volumes from independently computed triple products.
        volumes = np.linalg.det(points[:, 1:4] - points[:, 0:1]) / 2
        assert np.all(volumes > 0)
        assert volumes.sum() == pytest.approx(0.0292 * 0.0475, abs=1e-13)
        np.testing.assert_allclose(
            np.average(points.mean(axis=1), weights=volumes, axis=0),
            [0.096027397260274, 0.070821917808219, 0.02375],
            atol=1e-12,
            rtol=0,
        )
        fields = m.cell_data_dict
        np.testing.assert_allclose(fields["volume_m3"]["wedge"], volumes, rtol=1e-12, atol=0)
        np.testing.assert_array_equal(
            fields["layer"]["wedge"], np.repeat(np.arange(1, layers + 1), 64)
        )
        np.testing.assert_array_equal(
            fields["aspect_ratio"]["wedge"], np.tile(grid.extrusion.aspect, layers)
        )
        assert np.min(fields["aspect_ratio"]["wedge"]) >= 1


@pytest.mark.parametrize(
    ("field", "value"),
    [
        ("depth", 0),
        ("depth", -1),
        ("depth", 11),
        ("layers", 0),
        ("layers", 33),
        ("layers", 1.5),
        ("base_name", "cap"),
        ("cap_name", "Side 3"),
        ("base_name", "=BAD"),
        ("cap_name", "end\n"),
        ("cap_name", "a" * 25),
        ("base_name", "load "),
        ("cap_name", ""),
    ],
)
def test_limits(field: str, value: str | float) -> None:
    case = sample("extrude")
    case.inputs[field] = value
    assert client.post("/api/v1/validate", json=case.model_dump()).status_code == 422


def test_mesh_budget_and_thin_layers() -> None:
    case = sample("extrude", levels=4, layers=32)
    assert calculate(case).result.metrics[5].value == 32768
    vertices = case.inputs["vertices"]
    assert isinstance(vertices, list)
    vertices.insert(1, {"x": 0.12, "y": 0})
    r = client.post("/api/v1/validate", json=case.model_dump())
    assert r.status_code == 422 and "32,768" in r.text
    r = calculate(sample("extrude", depth=0.0001, layers=1))
    assert any("Slender wedges" in w for w in r.result.warnings)
    extreme = sample("extrude", depth=0.00001, layers=32, levels=0)
    extreme.inputs["vertices"] = [{"x": 0, "y": 0}, {"x": 1, "y": 0}, {"x": 1, "y": 1}]
    r = client.post("/api/v1/runs", json=extreme.model_dump())
    assert r.status_code == 422 and "aspect ratio" in r.text
