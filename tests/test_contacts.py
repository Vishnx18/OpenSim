"""Independent checks of thermal joins, from analytical limits to patch balances."""

from pathlib import Path

import numpy as np
import pytest
from fastapi.testclient import TestClient

from opensim_core.api import app, calculate, registry
from opensim_core.sdk import Case
from tests.test_models import sample

client = TestClient(app, base_url="http://127.0.0.1")


def example(name: str = "contact") -> Case:
    return Case.model_validate_json(Path(f"docs/cases/{name}.json").read_bytes())


@pytest.mark.parametrize("resolution", ["Coarse", "Medium", "Fine"])
@pytest.mark.parametrize(("left", "right"), [(373.15, 293.15), (293.15, 373.15), (350, 350)])
def test_two_layers(resolution: str, left: float, right: float) -> None:
    case = example()
    case.inputs.update(resolution=resolution, left=left, right=right)
    result = calculate(case).result
    assert result.volume
    (join,) = result.volume.interfaces
    area = 0.08**2
    resistance = (0.12 / 400 + 0.0005 + 0.12 / 50) / area
    power = (left - right) / resistance
    assert result.metrics[1].value == pytest.approx(0.5, rel=1e-9)
    assert result.metrics[0].value == pytest.approx(power, rel=1e-9)
    assert join.x == pytest.approx(0.12)
    assert join.area == pytest.approx(area)
    assert join.power == pytest.approx(power, rel=1e-9)
    assert join.relative_imbalance < 1e-9
    assert join.jump == pytest.approx(power * 0.0005 / area, rel=1e-9)
    for face in join.faces:
        assert face.left == pytest.approx(left - power * 0.12 / (400 * area), abs=1e-8)
        assert face.right == pytest.approx(right + power * 0.12 / (50 * area), abs=1e-8)
        assert face.jump == pytest.approx(face.left - face.right, abs=1e-9)
        assert face.flux == pytest.approx(power / area, rel=1e-9)


def test_ideal_limit_and_single_section() -> None:
    case = sample("thermal3d")
    original = calculate(case)
    assert "contacts" not in original.case.inputs
    case.inputs["contacts"] = [{"resistance": 0.0}]
    explicit = calculate(case)
    assert original.result == explicit.result
    assert original.result.volume
    (join,) = original.result.volume.interfaces
    assert join.jump == 0
    assert all(abs(f.left - f.right) < 1e-10 for f in join.faces)
    case.inputs["contacts"] = [{"resistance": 1e-13}]
    close = calculate(case)
    assert close.result.metrics[0].value == pytest.approx(
        original.result.metrics[0].value, rel=1e-9
    )
    assert close.fingerprint != original.fingerprint
    case.inputs.pop("contacts")
    parts = case.inputs["parts"]
    assert isinstance(parts, list)
    parts.pop()
    v = calculate(case).result.volume
    assert v and not v.interfaces


@pytest.mark.parametrize("resolution", ["Coarse", "Medium", "Fine"])
def test_partial_overlap_and_power_from_both_sides(resolution: str) -> None:
    case = example("stepped-contact")
    case.inputs["resolution"] = resolution
    result = calculate(case).result
    v = result.volume
    assert v and len(v.interfaces) == 2
    n = len(v.y) - 1
    face_area = 0.08**2 / n**2
    temperatures = {tuple(c): t for c, t in zip(v.cells, v.fields[0].values, strict=True)}
    lengths = [0.08, 0.1, 0.06]
    conductivities = [400, 205, 50]
    for i, joint in enumerate(v.interfaces):
        x = (i + 1) * n
        overlap = {
            (y, z) for ix, y, z in temperatures if ix == x and (ix - 1, y, z) in temperatures
        }
        assert len(joint.faces) == len(overlap) == 10 * n * n // 16
        assert overlap == {(f.y, f.z) for f in joint.faces}
        assert joint.x == pytest.approx(sum(lengths[: i + 1]))
        assert joint.area == pytest.approx(face_area * len(overlap))
        assert joint.resistance == [0.00025, 0.0007][i]
        assert joint.jump == pytest.approx(joint.resistance * joint.power / joint.area)
        assert joint.left == pytest.approx(np.mean([f.left for f in joint.faces]))
        assert joint.right == pytest.approx(np.mean([f.right for f in joint.faces]))
        assert joint.power == pytest.approx(result.metrics[0].value, rel=1e-9)
        assert np.ptp([f.flux for f in joint.faces]) > 1
        rates = np.zeros(3)
        for f in joint.faces:
            low = temperatures[x - 1, f.y, f.z]
            high = temperatures[x, f.y, f.z]
            # Recover Fourier heat flow independently on each half-cell and across the film.
            fluxes = np.array(
                [
                    (low - f.left) * 2 * n * conductivities[i] / lengths[i],
                    (f.left - f.right) / joint.resistance,
                    (f.right - high) * 2 * n * conductivities[i + 1] / lengths[i + 1],
                ]
            )
            np.testing.assert_allclose(fluxes, f.flux, rtol=1e-9)
            rates += face_area * fluxes
        np.testing.assert_allclose(rates, joint.power, rtol=1e-9)


@pytest.mark.parametrize("bad", [-0.01, 1.001, "0.1", None, True, {"r": 0.1}])
def test_reject_bad_resistance(bad: object) -> None:
    body = example().model_dump()
    body["inputs"]["contacts"][0]["resistance"] = bad
    assert client.post("/api/v1/runs", json=body).status_code == 422


def test_contact_count_schema_and_solver_scope() -> None:
    spec = registry["thermal3d"].input_schema()["contacts"]
    assert spec["anyOf"][0]["items"]["properties"]["resistance"]["maximum"] == 1
    for name in ["thermal3d", "electric3d", "mass3d"]:
        case = sample(name)
        case.inputs["contacts"] = [{"resistance": 0.001}] * 2
        assert client.post("/api/v1/validate", json=case.model_dump()).status_code == 422
    short = example("stepped-contact")
    short.inputs["contacts"] = [{"resistance": 0.001}]
    response = client.post("/api/v1/validate", json=short.model_dump())
    assert response.status_code == 422
    assert "one contact resistance per join" in response.json()["detail"]


def test_seven_joins_in_series() -> None:
    case = example()
    parts = case.inputs["parts"]
    assert isinstance(parts, list)
    rs = [i * 0.0001 for i in range(7)]
    case.inputs.update(
        parts=parts * 4, contacts=[{"resistance": s} for s in rs], resolution="Coarse"
    )
    r = calculate(case).result
    assert r.volume and len(r.volume.interfaces) == 7
    expected = 80 * 0.08**2 / (4 * (0.12 / 400 + 0.12 / 50) + sum(rs))
    for s, joint in zip(rs, r.volume.interfaces, strict=True):
        assert joint.power == pytest.approx(expected, rel=1e-9)
        assert joint.jump == pytest.approx(s * expected / 0.08**2, rel=1e-9)
