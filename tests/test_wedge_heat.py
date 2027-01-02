"""Independent heat limits, converging Robin solution and field readback."""

from math import cos, cosh, fsum, hypot, pi, sin
from pathlib import Path

import meshio
import numpy as np
import pytest
from fastapi.testclient import TestClient
from scipy.optimize import brentq

from opensim_core.api import app, calculate, registry
from opensim_core.sdk import Case, Context, WedgeHeat
from opensim_core.wedge_heat import ThermalProfile, solve
from tests.test_models import sample

client = TestClient(app, base_url="http://127.0.0.1")


def extra(name: str) -> Case:
    return Case.model_validate_json(Path("docs/cases", name + ".json").read_bytes())


def field(case: Case) -> WedgeHeat:
    mesh = calculate(case).result.mesh
    assert mesh and mesh.extrusion and mesh.extrusion.heat
    return mesh.extrusion.heat


def test_contract() -> None:
    case = sample("wedgeheat")
    assert case.inputs == {k: v["example"] for k, v in registry["wedgeheat"].input_schema().items()}
    with pytest.raises(TimeoutError):
        solve(ThermalProfile.model_validate(case.inputs), Context(0))
    assert (
        client.post("/api/v1/validate", json=sample("extrude", side_h=2).model_dump()).status_code
        == 422
    )


@pytest.mark.parametrize("base,cap", [(300, 375), (400, 320), (300, 300)])
@pytest.mark.parametrize("layers,levels", [(1, 0), (2, 2), (32, 4)])
def test_insulated_patch(base: int, cap: int, layers: int, levels: int) -> None:
    c = sample(
        "wedgeheat", layers=layers, levels=levels, base_temperature=base, cap_temperature=cap
    )
    h = field(c)
    t = np.array(h.temperature).reshape(layers + 1, -1)
    assert np.max(abs(t - np.linspace(base, cap, layers + 1)[:, None])) < 1e-10
    q = (base - cap) * 16 / 0.06
    assert np.max(abs(np.asarray(h.flux) - [0, 0, q])) < 1e-8
    np.testing.assert_allclose(h.through, q * 0.0292, atol=1e-9, rtol=0)
    np.testing.assert_allclose(h.outward, [-q * 0.0292, q * 0.0292] + [0] * 6, atol=1e-9, rtol=0)


def test_quadratic_source_and_depth_convergence() -> None:
    c = extra("heated-gusset")
    errors = []
    for n in (2, 4, 8, 16):
        c.inputs["layers"] = n
        h = field(c)
        z = np.linspace(0, 0.015, n + 1)
        exact = 293.15 + 8e6 * z * (0.015 - z) / (2 * 10)
        assert np.max(abs(np.array(h.temperature).reshape(n + 1, -1) - exact[:, None])) < 1e-9
        assert (
            np.max(
                abs(
                    np.array(h.flux).reshape(n, -1, 3)[:, :, 2]
                    - 8e6 * ((z[1:] + z[:-1]) * 0.5 - 0.0075)[:, None]
                )
            )
            < 1e-6
        )
        np.testing.assert_allclose(h.outward, [324, 324, 0, 0, 0], atol=1e-8, rtol=0)
        errors.append(abs(308.15 - np.mean((np.array(h.plane_mean[1:]) + h.plane_mean[:-1]) / 2)))
    np.testing.assert_allclose(errors, [3.75, 0.9375, 0.234375, 0.05859375], rtol=1e-8)


def robin_cube_mean() -> float:
    # Even Robin modes on [-a,a], h*a/k = 1. A constant end function
    # projects onto cos(mu*x/a). Average a second time at the centre plane.
    roots = [
        brentq(lambda u: u * sin(u) - cos(u), j * pi, (j + 0.5) * pi, xtol=1e-14) for j in range(16)
    ]
    modes = [(u, (sin(u) / u) ** 2 / (0.5 + sin(2 * u) / (4 * u))) for u in roots]
    return 300 + 60 * fsum(a * b / cosh(hypot(u, v)) for u, a in modes for v, b in modes)


def test_cooled_cube_converges_to_separated_solution() -> None:
    reference = robin_cube_mean()
    assert reference == pytest.approx(331.8615955004645, abs=1e-10)
    case = extra("cooled-cube")
    errors = []
    for level in range(5):
        n = 2 ** (level + 1)
        case.inputs.update(levels=level, layers=n)
        h = field(case)
        errors.append(abs(reference - h.plane_mean[n // 2]))
        assert h.outward[0] == pytest.approx(h.outward[1], abs=1e-8)
        assert h.outward[0] < 0 and min(h.outward[2:]) > 0
        assert abs(fsum(h.outward)) < 1e-8
        assert max(abs(np.asarray(h.flux)[:, 0])) > 1000
        assert max(abs(np.asarray(h.flux)[:, 1])) > 1000
    assert all(b < a / 3 for a, b in zip(errors[:-1], errors[1:], strict=True))
    assert errors[-1] < 0.03


@pytest.mark.parametrize(
    "name", ["cooled-channel-solid", "heated-gusset", "cooled-cube", "beam-heat"]
)
def test_wedge_file_and_boundary_readback(name: str, tmp_path: Path) -> None:
    case = extra(name)
    run = calculate(case)
    assert (
        calculate(Case.model_validate_json(run.case.model_dump_json())).fingerprint
        == run.fingerprint
    )
    grid = run.result.mesh
    assert grid and grid.extrusion and grid.extrusion.heat
    solid = grid.extrusion
    heat = grid.extrusion.heat
    res = client.post("/api/v1/exports/vtu", json=case.model_dump())
    assert res.status_code == 200 and res.headers["x-case-fingerprint"] == run.fingerprint
    path = tmp_path / "fields.vtu"
    path.write_bytes(res.content)
    v = meshio.read(path)
    points = v.points[v.cells_dict["wedge"]]
    data = v.point_data["temperature_K"]
    np.testing.assert_array_equal(data, heat.temperature)
    np.testing.assert_array_equal(v.cell_data_dict["heat_flux_W_m2"]["wedge"], heat.flux)
    # Independent per-element check by integrating the mean gradients of the
    # lower and upper triangles. Use coordinates directly from the exported VTU.
    t = data[v.cells_dict["wedge"]]
    edges = points[:, 1:3, :2] - points[:, 0:1, :2]
    avg = (t[:, :3] + t[:, 3:]) / 2
    grad_xy = np.linalg.solve(edges, (avg[:, 1:] - avg[:, 0:1])[:, :, None])[:, :, 0]
    grad_z = (t[:, 3:] - t[:, :3]).mean(axis=1) / (solid.depth / solid.layers)
    np.testing.assert_allclose(
        heat.flux,
        -case.numeric("conductivity") * np.column_stack((grad_xy, grad_z)),
        atol=1e-6,
        rtol=0,
    )
    tgrid = data.reshape(solid.layers + 1, -1)
    for i, f in enumerate(solid.faces[2:], 2):
        # Midpoint-refined edges have equal lengths within each side.
        sides = tgrid[:, f.path]
        mean = (sides[:-1, :-1] + sides[:-1, 1:] + sides[1:, :-1] + sides[1:, 1:]).mean() / 4
        assert mean == pytest.approx(heat.face_mean[i], abs=1e-9)
        assert heat.outward[i] == pytest.approx(
            case.numeric("side_h") * f.area * (mean - case.numeric("ambient")), abs=1e-9
        )
    assert fsum(heat.outward) == pytest.approx(
        case.numeric("generation") * v.cell_data_dict["volume_m3"]["wedge"].sum(), abs=1e-7
    )
    assert client.post("/api/v1/exports/dxf", json=case.model_dump()).status_code == 200


def test_ambient_heating_and_equilibrium() -> None:
    c = sample("wedgeheat", base_temperature=300, cap_temperature=300, side_h=80, ambient=300)
    h = field(c)
    assert set(h.temperature) == {300} and max(map(abs, h.outward)) < 1e-10
    c.inputs["ambient"] = 350
    hot = field(c)
    assert max(hot.temperature) > 300 and min(hot.outward[:2]) > 0 and max(hot.outward[2:]) < 0
    assert abs(fsum(hot.outward)) < 1e-8


@pytest.mark.parametrize(
    "changes",
    [
        {"base_temperature": 0},
        {"conductivity": 0},
        {"generation": -10},
        {"ambient": -1},
        {"side_h": -1},
        {"layers": 1, "side_h": 10},
        {"layers": 1, "generation": 1},
        {"generation": 1e9, "conductivity": 0.01},
        {"depth": 0.00001, "layers": 32, "levels": 0},
    ],
)
def test_reject_unresolved_or_nonphysical(changes: dict[str, float]) -> None:
    c = sample("wedgeheat", **changes)
    assert client.post("/api/v1/runs", json=c.model_dump()).status_code == 422
    assert client.post("/api/v1/exports/vtu", json=c.model_dump()).status_code == 422
