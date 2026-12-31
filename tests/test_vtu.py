from pathlib import Path

import meshio
import numpy as np
import pytest
from fastapi.testclient import TestClient

from opensim_core.api import app, calculate, slots
from tests.test_models import sample

client = TestClient(app, base_url="http://127.0.0.1")
route = "/api/v1/exports/vtu"


@pytest.mark.parametrize("name", ["elastic", "plate"])
def test_mesh_roundtrip(name: str, tmp_path: Path) -> None:
    case = sample(name, nx=9, ny=5)
    result = calculate(case)
    response = client.post(route, json=case.model_dump())
    assert response.status_code == 200
    assert response.headers["x-case-fingerprint"] == result.fingerprint
    assert response.headers["x-meshio-version"] == meshio.__version__
    assert 'filename="opensim-fields.vtu"' in response.headers["content-disposition"]
    path = tmp_path / "case.vtu"
    path.write_bytes(response.content)
    mesh = meshio.read(path)
    assert mesh.points.shape == (60, 3)
    q = mesh.cells_dict["quad"]
    assert q.shape == (45, 4)
    np.testing.assert_array_equal(q[0], [0, 1, 11, 10])
    centers = mesh.points[q].mean(axis=1)
    for g in result.result.grids:
        x, y = np.meshgrid(g.x, g.y)
        np.testing.assert_allclose(centers[:, :2], np.column_stack((x.ravel(), y.ravel())))
        label = g.label.lower().replace(" ", "_") + "_" + g.unit.replace("W/m²", "W_m2")
        np.testing.assert_array_equal(mesh.cell_data_dict[label]["quad"], np.ravel(g.values))
    u = result.result.displacement
    if u:
        vector = mesh.point_data["displacement_m"]
        np.testing.assert_array_equal(vector[:, 0], np.ravel(u.ux))
        np.testing.assert_array_equal(vector[:, 1], np.ravel(u.uy))
        np.testing.assert_array_equal(vector[:, 2], 0)
    else:
        assert not mesh.point_data


def test_export_limits() -> None:
    data = sample("elastic").model_dump()
    assert client.post(route, json=sample("pipe").model_dump()).status_code == 422
    assert client.post(route, json=sample("plate", nx=9999).model_dump()).status_code == 422
    assert client.post(route, json=data | {"filename": "example.vtu"}).status_code == 422
    assert (
        client.post(route, json=data, headers={"Origin": "https://example.org"}).status_code == 403
    )
    with slots, slots:
        assert client.post(route, json=data).status_code == 429
