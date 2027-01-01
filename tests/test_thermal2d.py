from io import StringIO
from math import cos, pi, sin
from pathlib import Path
from time import perf_counter

import meshio
import numpy as np
import pytest
from ezdxf.entities.lwpolyline import LWPolyline
from ezdxf.filemanagement import read
from fastapi.testclient import TestClient
from pydantic import ValidationError

from opensim_core.api import app, calculate
from opensim_core.mesh import Vertex
from opensim_core.sdk import Context
from opensim_core.thermal2d import COLD, HOT, INSULATED, Edge, Panel, solve
from tests.test_models import sample


def rectangle(edges: list[Edge], levels: int = 2, clockwise: bool = False) -> Panel:
    corners = [(0.0, 0.0), (0.2, 0.0), (0.2, 0.1), (0.0, 0.1)]
    if clockwise:
        corners = [corners[0], *corners[:0:-1]]
        edges = edges[::-1]
    return Panel(
        vertices=[Vertex(x=x, y=y) for x, y in corners],
        edges=edges,
        thickness=0.01,
        conductivity=10,
        generation=0,
        levels=levels,
    )


def context() -> Context:
    return Context(perf_counter() + 2)


@pytest.mark.parametrize("level", range(5))
@pytest.mark.parametrize("clockwise", [True, False])
def test_patch_every_node_and_power(level: int, clockwise: bool) -> None:
    p = rectangle([INSULATED, COLD, INSULATED, HOT], level, clockwise)
    result = solve(p, context())
    grid = result.mesh
    assert grid and grid.thermal
    np.testing.assert_allclose(
        grid.thermal.temperature, 373.15 - 400 * np.asarray(grid.points)[:, 0], atol=1e-9, rtol=0
    )
    np.testing.assert_allclose(
        grid.thermal.flux, np.tile([4000, 0], (len(grid.triangles), 1)), atol=1e-7, rtol=0
    )
    assert [d.value for d in result.diagnostics[3:6]] == pytest.approx([0, 4, 4], abs=1e-9)


@pytest.mark.parametrize("flux", [-500.0, 500.0])
def test_flux_and_generation_on_concave_outline(flux: float) -> None:
    p = Panel.model_validate(sample("thermal2d").inputs)
    p.edges[1] = Edge(kind="Heat flux", value=flux)
    p.generation = 8000
    for level in range(5):
        p.levels = level
        r = solve(p, context())
        generated = 0.0292 * 0.01 * 8000
        applied = 0.08 * 0.01 * flux
        assert [d.value for d in r.diagnostics[:4]] == pytest.approx(
            [-(generated + applied), applied, generated, 0], abs=1e-9
        )


def test_refine_against_continuous_mean() -> None:
    # Exact solution with generation Q is T0 + Q x (L-x) / (2 k).
    errors = []
    for level in range(5):
        p = rectangle([INSULATED, COLD, INSULATED, COLD], level)
        p.generation = 20000
        r = solve(p, context())
        errors.append(abs(r.metrics[2].value - 293.15 - 20000 * 0.2**2 / (12 * 10)))
        assert r.diagnostics[0].value == pytest.approx(-4)
    assert all(b < 0.36 * a for a, b in zip(errors[:-1], errors[1:], strict=True))
    assert errors[-1] < 0.04


def test_diagonal_gradient_on_triangle() -> None:
    # T = 300 + 100(x+y) with the hypotenuse fixed at 310 K.
    flux = Edge(kind="Heat flux", value=-1000)
    p = Panel(
        vertices=[Vertex(x=0, y=0), Vertex(x=0.1, y=0), Vertex(x=0, y=0.1)],
        edges=[flux, Edge(kind="Temperature", value=310), flux],
        thickness=0.02,
        conductivity=10,
        generation=0,
        levels=3,
    )
    m = solve(p, context()).mesh
    assert m and m.thermal
    np.testing.assert_allclose(
        m.thermal.temperature, 300 + 100 * np.asarray(m.points).sum(axis=1), atol=1e-10, rtol=0
    )
    np.testing.assert_allclose(m.thermal.flux, -1000, atol=1e-8, rtol=0)


def test_largest_panel_and_deadline() -> None:
    p = Panel(
        vertices=[Vertex(x=cos(i * pi / 12), y=sin(i * pi / 12)) for i in range(24)],
        edges=[HOT] + [INSULATED] * 11 + [COLD] + [INSULATED] * 11,
        thickness=0.01,
        conductivity=10,
        generation=0,
        levels=4,
    )
    with pytest.raises(TimeoutError):
        solve(p, Context(0))
    r = solve(p, context())
    assert r.mesh and len(r.mesh.triangles) == 5632
    # The triangulation need not have rotational symmetry. On the same mesh,
    # interchanging the two reservoirs must give the complement at every node.
    assert r.mesh.thermal and r.diagnostics[3].value < 1e-8
    p.edges[0], p.edges[12] = COLD, HOT
    swapped = solve(p, context()).mesh
    assert swapped and swapped.thermal
    np.testing.assert_allclose(
        np.add(r.mesh.thermal.temperature, swapped.thermal.temperature),
        HOT.value + COLD.value,
        atol=1e-8,
        rtol=0,
    )


@pytest.mark.parametrize(
    ("edges", "reason"),
    [
        ([COLD] * 3, "one condition"),
        ([INSULATED] * 4, "at least one"),
        ([HOT, COLD, INSULATED, INSULATED], "vertex 2"),
        ([HOT, INSULATED, INSULATED, COLD], "vertex 1"),
    ],
)
def test_invalid_boundaries(edges: list[Edge], reason: str) -> None:
    with pytest.raises(ValidationError, match=reason):
        rectangle(edges)


def test_validation_and_temperature_range() -> None:
    with pytest.raises(ValidationError, match="above 0 K"):
        Edge(kind="Temperature", value=0)
    with pytest.raises(ValidationError, match="zero flux"):
        Edge(kind="Insulated", value=1)
    p = rectangle([COLD, INSULATED, Edge(kind="Heat flux", value=-100000), INSULATED])
    with pytest.raises(ValueError, match="absolute temperature"):
        solve(p, context())


def test_api_round_trip_and_geometry(tmp_path: Path) -> None:
    client = TestClient(app, base_url="http://127.0.0.1")
    case = sample("thermal2d")
    r = calculate(case)
    assert r.result.mesh and r.result.mesh.thermal
    assert {"geos", "shapely"} <= r.environment.keys()
    body = case.model_dump()
    for fmt in ("vtu", "dxf"):
        resp = client.post("/api/v1/exports/" + fmt, json=body)
        assert resp.status_code == 200 and resp.headers["X-Case-Fingerprint"] == r.fingerprint
        if fmt == "vtu":
            path = tmp_path / "polygon.vtu"
            path.write_bytes(resp.content)
            m = meshio.read(path)
            np.testing.assert_array_equal(
                m.point_data["temperature_K"], r.result.mesh.thermal.temperature
            )
            q = m.cell_data_dict["heat_flux_W_m2"]["triangle"]
            np.testing.assert_array_equal(q[:, :2], r.result.mesh.thermal.flux)
            np.testing.assert_array_equal(q[:, 2], 0)
        else:
            doc = read(StringIO(resp.text))
            assert not doc.audit().errors
            (poly,) = doc.modelspace()
            assert isinstance(poly, LWPolyline)
            np.testing.assert_allclose(
                poly.get_points("xy"), np.asarray(r.result.mesh.points[:6]) * 1000
            )
    body["inputs"]["edges"].pop()
    assert client.post("/api/v1/runs", json=body).status_code == 422


@pytest.mark.parametrize("level", range(5))
@pytest.mark.parametrize("clockwise", [True, False])
def test_convection_strip(level: int, clockwise: bool) -> None:
    f = Edge(kind="Convection", value=293.15, h=50)
    p = rectangle([INSULATED, f, INSULATED, HOT], level, clockwise)
    r = solve(p, context())
    assert r.mesh and r.mesh.thermal
    x = np.array(r.mesh.points)[:, 0]
    np.testing.assert_allclose(r.mesh.thermal.temperature, 373.15 - 200 * x, atol=1e-9, rtol=0)
    assert r.diagnostics[0].value == pytest.approx(2)
    assert r.metrics[-1].value == pytest.approx(2)
    assert r.diagnostics[3].value < 1e-9


def test_distinct_ambients_and_signed_power() -> None:
    hot = Edge(kind="Convection", value=373.15, h=100)
    cold = Edge(kind="Convection", value=293.15, h=50)
    p = rectangle([INSULATED, cold, INSULATED, hot])
    r = solve(p, context())
    assert [m.value for m in r.diagnostics[-2:]] == pytest.approx([1.6, -1.6])
    assert r.metrics[0].value == pytest.approx(357.15)
    assert r.metrics[1].value == pytest.approx(325.15)
    assert r.metrics[-1].value == pytest.approx(0, abs=1e-10)


def test_film_on_split_irregular_outline() -> None:
    p = Panel.model_validate(sample("thermal2d").inputs)
    p.edges = [Edge(kind="Convection", value=333, h=10 + 30 * i) for i in range(6)]
    r = solve(p, context())
    assert r.mesh and r.mesh.thermal and set(r.mesh.thermal.temperature) == {333}
    p.edges[4] = Edge(kind="Heat flux", value=2000)
    p.generation = 30000
    r = solve(p, context())
    assert r.metrics[-1].value == pytest.approx(30000 * 0.0292 * 0.01 + 2000 * 0.10 * 0.01)
    assert r.diagnostics[3].value < 1e-8


@pytest.mark.parametrize("h", [None, 0, -2, 1e7])
def test_invalid_film(h: float | None) -> None:
    with pytest.raises(ValidationError):
        Edge(kind="Convection", value=300, h=h)
    with pytest.raises(ValidationError):
        Edge(kind="Insulated", value=0, h=5)


def test_split_cooling_case_and_energy() -> None:
    from opensim_core.sdk import Case

    case = Case.model_validate_json(Path("docs/cases/split-cooling.json").read_bytes())
    original = calculate(case)
    assert original.case == case
    data = original.result
    mesh = data.mesh
    assert mesh and mesh.thermal
    # Independently integrate the two halves using physical node positions.
    q = []
    for i, h in enumerate((120, 65)):
        samples = sorted(
            (y, t - 288.15)
            for (x, y), t in zip(mesh.points, mesh.thermal.temperature, strict=True)
            if x == 0.24 and i * 0.04 <= y <= (i + 1) * 0.04
        )
        assert len(samples) == 5
        pos, delta = zip(*samples, strict=True)
        q.append(float(np.trapezoid(delta, pos) * 0.01 * h))
    assert [m.value for m in data.diagnostics[-2:]] == pytest.approx(q)
    assert data.metrics[-1].value == pytest.approx(sum(q))
    assert data.diagnostics[0].value == pytest.approx(sum(q))
    client = TestClient(app, base_url="http://127.0.0.1")
    assert (
        client.post("/api/v1/runs", json=case.model_dump()).json()["fingerprint"]
        == original.fingerprint
    )
