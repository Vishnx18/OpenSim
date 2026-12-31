import io
from collections import Counter
from math import cos, pi, sin
from pathlib import Path

import meshio
import numpy as np
import pytest
import shapely as sh
from ezdxf.entities.lwpolyline import LWPolyline
from ezdxf.filemanagement import read
from fastapi.testclient import TestClient
from pydantic import ValidationError

from opensim_core.api import app, calculate, slots
from opensim_core.mesh import BRACKET, Point, Sketch, Vertex, solve
from opensim_core.sdk import Context
from tests.test_models import sample

client = TestClient(app, base_url="http://127.0.0.1")


def sketch(points: list[Point], levels: int = 2) -> Sketch:
    return Sketch(vertices=[Vertex(x=x, y=y) for x, y in points], levels=levels)


@pytest.mark.parametrize("level", range(5))
@pytest.mark.parametrize("reverse", [False, True])
def test_concave(level: int, reverse: bool) -> None:
    outline = [(x - 0.1, y + 0.2) for x, y in BRACKET]
    if reverse:
        outline.reverse()
    result = solve(sketch(outline, level), Context(float("inf")))
    grid = result.mesh
    assert grid is not None
    assert grid.points[:6] == [list(v) for v in outline]
    assert len(grid.triangles) == 4 * 4**level
    assert sum(grid.areas) == pytest.approx(0.0292, abs=1e-12)
    assert result.metrics[1].value == pytest.approx(0.84, abs=1e-12)
    assert 0 < min(grid.quality) <= max(grid.quality) <= 1
    edges: Counter[tuple[int, int]] = Counter()
    for i, j, k in grid.triangles:
        for a, b in ((i, j), (j, k), (k, i)):
            edges[min(a, b), max(a, b)] += 1
    assert set(edges.values()) == {1, 2}
    assert sum(n == 1 for n in edges.values()) == 6 * 2**level
    assert len(grid.points) - len(edges) + len(grid.triangles) == 1
    assert len(set(map(tuple, grid.points))) == len(grid.points)
    polys = sh.polygons(np.asarray(grid.points)[grid.triangles])
    assert all(poly.exterior.is_ccw for poly in polys)
    assert sh.union_all(polys).symmetric_difference(sh.Polygon(outline)).area < 1e-12


@pytest.mark.parametrize(
    "points",
    [
        [(0, 0), (1, 0)],
        [(0, 0), (1, 1), (0, 1), (1, 0)],
        [(0, 0), (1, 0), (2, 0)],
        [(0, 0), (1, 0), (1, 1), (0, 0)],
        [(0, 0), (1, 0), (0.5, 0), (0, 1)],
        [(0, 0), (1e-7, 0), (1, 1)],
        [(0, 0), (11, 0), (0, 1)],
        [(0, 0), (1, float("nan")), (0, 1)],
        [(i / 5, 0) for i in range(24)] + [(0, 1)],
    ],
)
def test_bad_outline(points: list[Point]) -> None:
    with pytest.raises(ValidationError):
        sketch(points)


def test_bounds_and_deadline() -> None:
    points = [(cos(i * pi / 12), sin(i * pi / 12)) for i in range(24)]
    with pytest.raises(ValidationError):
        sketch(points, 5)
    with pytest.raises(TimeoutError):
        solve(sketch(points, 4), Context(0))
    case = sample("mesh")
    case.inputs.update(sketch(points, 4).model_dump())
    run = calculate(case)
    assert {"shapely", "geos"} <= run.environment.keys()
    assert run.result.mesh and len(run.result.mesh.triangles) == 5632


def test_collinear_insert_and_slivers() -> None:
    r = solve(sketch([(0, 0), (0.5, 0), (1, 0), (1, 0.01), (0, 0.01)], 0), Context(float("inf")))
    assert r.warnings and r.mesh and len(r.mesh.triangles) == 3
    assert set(sum(r.mesh.triangles, [])) == set(range(5))


def test_outline_dxf() -> None:
    case = sample("mesh")
    response = client.post("/api/v1/exports/dxf", json=case.model_dump())
    assert response.status_code == 200
    assert response.headers["x-case-fingerprint"] == calculate(case).fingerprint
    doc = read(io.StringIO(response.text))
    assert doc.units == 4 and not doc.audit().errors
    (poly,) = doc.modelspace()
    assert isinstance(poly, LWPolyline)
    assert poly.dxftype() == "LWPOLYLINE" and poly.closed and poly.dxf.layer == "OUTLINE"
    np.testing.assert_allclose(poly.get_points("xy"), np.asarray(BRACKET) * 1000)


def test_vtu(tmp_path: Path) -> None:
    case = sample("mesh")
    response = client.post("/api/v1/exports/vtu", json=case.model_dump())
    assert response.status_code == 200
    run = calculate(case)
    assert response.headers["x-case-fingerprint"] == run.fingerprint
    path = tmp_path / "bracket.vtu"
    path.write_bytes(response.content)
    data = meshio.read(path)
    grid = run.result.mesh
    assert grid is not None
    np.testing.assert_array_equal(data.points[:, :2], grid.points)
    np.testing.assert_array_equal(data.points[:, 2], 0)
    np.testing.assert_array_equal(data.cells_dict["triangle"], grid.triangles)
    np.testing.assert_array_equal(data.cell_data_dict["quality"]["triangle"], grid.quality)
    np.testing.assert_array_equal(data.cell_data_dict["area_m2"]["triangle"], grid.areas)


@pytest.mark.parametrize("extension", ["dxf", "vtu"])
def test_export_validation(extension: str) -> None:
    route = "/api/v1/exports/" + extension
    data = sample("mesh").model_dump()
    assert client.post(route, json=sample("heat").model_dump()).status_code == 422
    assert client.post(route, json=sample("mesh", levels=-1).model_dump()).status_code == 422
    assert client.post(route, json=data | {"filename": "temp"}).status_code == 422
    with slots, slots:
        assert client.post(route, json=data).status_code == 429
