from pathlib import Path

import meshio
import numpy as np
import pytest
from fastapi.testclient import TestClient
from pydantic import ValidationError

from opensim_core.api import app, calculate
from opensim_core.sdk import Context
from opensim_core.solid import Electric, Mass, Thermal, part, solve
from tests.test_models import sample

ctx = Context(float("inf"))
client = TestClient(app, base_url="http://127.0.0.1")


@pytest.mark.parametrize(
    ("shape", "ratio"),
    [
        ("Block", 1),
        ("Tube", 0.75),
        ("I-beam", 0.75),
        ("Channel", 0.625),
        ("Step", 0.5),
        ("Angle", 7 / 16),
    ],
)
def test_constant_profile(shape: str, ratio: float) -> None:
    p = Thermal(
        parts=[part("Copper", shape, 0.08), part("Steel", shape, 0.24)],
        width=0.04,
        height=0.02,
        left=300,
        right=400,
        resolution="Medium",
    )
    r = solve(p, ctx)
    assert r.volume
    expected = -100 * 0.04 * 0.02 * ratio / (0.08 / 400 + 0.24 / 50)
    assert r.metrics[0].value == pytest.approx(expected, rel=1e-10)
    f = r.volume.fields
    np.testing.assert_allclose(f[2].values, expected / (0.04 * 0.02 * ratio), rtol=1e-10)
    np.testing.assert_allclose(f[3].values + f[4].values, 0, atol=1e-6)
    assert r.metrics[-1].value == pytest.approx(0.04 * 0.02 * ratio * (0.08 * 8960 + 0.24 * 7850))
    assert r.diagnostics[-2].value < 1e-10


def test_spreading_and_refinement() -> None:
    flows = []
    for res in ["Coarse", "Medium", "Fine"]:
        r = calculate(sample("thermal3d", resolution=res)).result
        assert r.volume
        assert max(np.abs(r.volume.fields[3].values)) > 100
        assert max(np.abs(r.volume.fields[4].values)) > 100
        assert r.diagnostics[-2].value < 1e-10
        flows.append(r.metrics[0].value)
    assert 0 < abs(flows[1] - flows[2]) < abs(flows[0] - flows[1])


def test_sign_and_power() -> None:
    for voltage in (-0.002, 0, 0.002):
        p = Electric(
            parts=[part("Steel", "Block", 0.15), part("Brass", "Block", 0.15)],
            width=0.1,
            height=0.1,
            resolution="Coarse",
            voltage=voltage,
        )
        r = solve(p, ctx)
        current = voltage * 0.01 / (0.15 / 6e6 + 0.15 / 15e6)
        assert r.metrics[0].value == pytest.approx(current)
        assert r.metrics[2].value == pytest.approx(current * voltage)
        assert r.metrics[1].value > 0


def test_reorder_and_step_centres() -> None:
    p = Mass(
        parts=[part("Steel", "Step", 0.1), part("Copper", "Step", 0.3)],
        height=0.12,
        width=0.04,
        resolution="Coarse",
    )
    m, x, y, z = [v.value for v in solve(p, ctx).metrics]
    assert m == pytest.approx(0.06 * 0.04 * (0.1 * 7850 + 0.3 * 8960))
    assert x == pytest.approx((0.05 * 0.1 * 7850 + 0.25 * 0.3 * 8960) / (0.1 * 7850 + 0.3 * 8960))
    assert y == pytest.approx(0.03) and z == pytest.approx(0.02)
    p.parts.reverse()
    assert solve(p, ctx).metrics[1].value == pytest.approx(0.4 - x)
    with pytest.raises(TimeoutError):
        solve(p, Context(0))


def test_solid_limits() -> None:
    with pytest.raises(ValidationError):
        Mass(parts=[part("Steel", "Tube")] * 9, width=0.05, height=0.1, resolution="Coarse")
    p = sample("thermal3d").model_dump()
    for key, bad in [
        ("density", 0),
        ("profile", "Unknown"),
        ("length", 0),
        ("k", 100),
        ("sigma", -1),
        ("material", "=2+2"),
    ]:
        body = p["inputs"]["parts"][0] | {key: bad}
        assert (
            client.post(
                "/api/v1/runs", json=p | {"inputs": p["inputs"] | {"parts": [body]}}
            ).status_code
            == 422
        )
    p["inputs"]["parts"][0].update(material="Custom", k=42)
    assert client.post("/api/v1/runs", json=p).status_code == 200


@pytest.mark.parametrize("name", ["thermal3d", "electric3d", "mass3d"])
def test_hexahedra(name: str, tmp_path: Path) -> None:
    case = sample(name)
    run = calculate(case)
    v = run.result.volume
    assert v is not None
    out = client.post("/api/v1/exports/vtu", json=case.model_dump())
    assert out.headers["x-case-fingerprint"] == run.fingerprint
    path = tmp_path / "volume.vtu"
    path.write_bytes(out.content)
    data = meshio.read(path)
    points = data.points[data.cells_dict["hexahedron"]]
    dx, dy, dz = (points[:, j] - points[:, 0] for j in (1, 3, 4))
    volumes = np.sum(np.cross(dx, dy) * dz, axis=1)
    assert volumes.min() > 0 and volumes.sum() == pytest.approx(run.result.diagnostics[2].value)
    np.testing.assert_array_equal(
        data.cell_data_dict["section"]["hexahedron"], np.asarray(v.parts) + 1
    )
    np.testing.assert_array_equal(
        data.cell_data_dict["density_kg_m3"]["hexahedron"], v.fields[-1].values
    )


def test_custom_profile_and_missing_contact() -> None:
    body = sample("mass3d").model_dump()
    first = body["inputs"]["parts"][0]

    def section(bits: str) -> dict[str, object]:
        return dict(first, profile="Custom", mask=bits)

    def validate(*masks: str) -> int:
        return int(
            client.post(
                "/api/v1/validate",
                json=body | {"inputs": body["inputs"] | {"parts": [section(m) for m in masks]}},
            ).status_code
        )

    for bad in ["1", "0" * 16, "1000000000000001", "2" * 16]:
        assert validate(bad) == 422
    assert validate("1111000000000000", "0000111100000000") == 422
    assert validate("1111000000000000", "1000111100000000") == 200
    body["inputs"]["parts"] = [section("1000111100000000")]
    result = client.post("/api/v1/runs", json=body).json()["result"]
    assert result["metrics"][0]["value"] == pytest.approx(0.08 * 0.08 * 0.06 * 7850 * 5 / 16)
