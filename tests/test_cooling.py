"""Surface areas and powers checked independently of the finite-volume assembly."""

from pathlib import Path

import numpy as np
import pytest
from fastapi.testclient import TestClient

from opensim_core.api import app, calculate
from opensim_core.sdk import Case
from tests.test_models import sample

client = TestClient(app, base_url="http://127.0.0.1")


def example(name: str = "end-film") -> Case:
    return Case.model_validate_json(Path(f"docs/cases/{name}.json").read_bytes())


@pytest.mark.parametrize("resolution", ["Coarse", "Medium", "Fine"])
@pytest.mark.parametrize("end", ["left", "right"])
@pytest.mark.parametrize("ambient", [293.15, 373.15, 453.15])
def test_exact_end_film(resolution: str, end: str, ambient: float) -> None:
    case = example()
    face = "+X" if end == "right" else "-X"
    if end == "left":
        case.inputs["right"] = case.inputs.pop("left")
    case.inputs.update(
        resolution=resolution, films=[dict(section=1, face=face, ambient=ambient, h=500)]
    )
    run = calculate(case)
    result = run.result
    assert result.volume
    (film,) = result.volume.surfaces
    power = 0.0064 * (373.15 - ambient) / (0.1 / 50 + 1 / 500)
    assert end not in run.case.inputs
    assert film.power == pytest.approx(power, abs=1e-8)
    assert result.metrics[0].value == pytest.approx(power, abs=1e-8)
    assert all(m.label != "Resistance" for m in result.metrics)
    np.testing.assert_allclose(film.temperature, (373.15 + ambient) / 2, atol=1e-9, rtol=0)
    np.testing.assert_allclose(film.flux, power / 0.0064, atol=1e-6, rtol=0)
    sign = 1 if end == "right" else -1
    np.testing.assert_allclose(
        result.volume.fields[2].values, sign * power / 0.0064, atol=1e-6, rtol=0
    )


@pytest.mark.parametrize("resolution", ["Coarse", "Medium", "Fine"])
def test_channel_ledge_and_join(resolution: str) -> None:
    case = example("cooled-channel")
    case.inputs["resolution"] = resolution
    result = calculate(case).result
    v = result.volume
    assert v and len(v.surfaces) == 4
    occupied = set(map(tuple, v.cells))
    params = case.inputs["films"]
    assert isinstance(params, list)
    # The channel has a 40 mm slot, 60 mm deep. +Z includes an inner wall.
    expected = [0.04 * 0.06, 0.08 * 0.12, (0.08 + 0.06) * 0.12, 0.0064 - 0.04 * 0.06]
    powers = []
    for surface, condition, area in zip(v.surfaces, params, expected, strict=True):
        assert surface.area == pytest.approx(area)
        axis = "XYZ".index(surface.face[1])
        boundary = set()
        for i, cell in enumerate(v.cells):
            other = cell.copy()
            other[axis] += 1
            if v.parts[i] == surface.section - 1 and tuple(other) not in occupied:
                boundary.add(i)
        assert boundary == set(surface.cells)
        h = float(condition["h"])
        temp = float(condition["ambient"])
        # Recover flux on the fluid and solid sides from exported temperatures.
        flux = h * (np.array(surface.temperature) - temp)
        centre = np.asarray(v.fields[0].values)[surface.cells]
        k = 400 if surface.section == 1 else 205
        step = [0.12, 0.08, 0.08][axis] / (len(v.y) - 1)
        np.testing.assert_allclose(2 * k * (centre - surface.temperature) / step, flux, rtol=1e-9)
        np.testing.assert_allclose(surface.flux, flux, rtol=1e-10)
        assert sum(surface.areas) == pytest.approx(area)
        power = float(flux.mean() * area)
        powers.append(power)
        assert surface.power == pytest.approx(power, rel=1e-10)
        assert surface.mean_temperature == pytest.approx(np.mean(surface.temperature))
    assert result.metrics[0].value == pytest.approx(sum(powers), rel=1e-9)
    assert result.metrics[1].value == pytest.approx(sum(powers), rel=1e-9)
    assert v.interfaces[0].power == pytest.approx(sum(powers[1:]), rel=1e-9)
    assert v.interfaces[0].relative_imbalance < 1e-9


@pytest.mark.parametrize("ambient", [293.15, 373.15])
def test_only_films_and_resistive_join(ambient: float) -> None:
    case = example("contact")
    case.inputs.pop("left")
    case.inputs.pop("right")
    case.inputs.update(
        films=[
            dict(section=1, face="-X", h=100, ambient=373.15),
            dict(section=2, face="+X", h=400, ambient=ambient),
        ]
    )
    result = calculate(case).result
    v = result.volume
    assert v
    q = (373.15 - ambient) * 0.0064 / (1 / 100 + 0.12 / 400 + 0.0005 + 0.12 / 50 + 1 / 400)
    assert v.surfaces[0].power == pytest.approx(-q, abs=1e-9)
    assert v.surfaces[1].power == pytest.approx(q, abs=1e-9)
    assert v.interfaces[0].power == pytest.approx(q, abs=1e-9)
    assert result.metrics[0].value == pytest.approx(0, abs=1e-9)


def test_tube_equilibrium_all_normals_and_corner_coverage() -> None:
    case = example()
    parts = case.inputs["parts"]
    assert isinstance(parts, list)
    parts[0]["profile"] = "Tube"
    case.inputs.pop("left")
    case.inputs["films"] = [
        dict(section=1, face=face, h=25, ambient=320)
        for face in ["-X", "+X", "-Y", "+Y", "-Z", "+Z"]
    ]
    v = calculate(case).result.volume
    assert v
    np.testing.assert_array_equal(v.fields[0].values, 320)
    assert all(s.power == 0.0 for s in v.surfaces)
    assert sum(s.area for s in v.surfaces) == pytest.approx(
        2 * (0.08**2 - 0.04**2) + 4 * (0.08 + 0.04) * 0.1
    )


def test_signed_losses_two_fixed_ends_and_two_side_films() -> None:
    case = example()
    case.inputs.update(
        right=373.15,
        films=[
            dict(section=1, face="-Y", h=500, ambient=293.15),
            dict(section=1, face="+Y", h=500, ambient=453.15),
        ],
    )
    result = calculate(case).result
    assert result.volume
    bottom, top = result.volume.surfaces
    assert bottom.power > 0 and bottom.power == pytest.approx(-top.power)
    assert all(abs(m.value) < 1e-8 for m in result.metrics[:3])
    assert max(result.volume.fields[3].values) < 0


@pytest.mark.parametrize(
    ("key", "invalid"),
    [
        ("face", "X"),
        ("section", 0),
        ("section", 2),
        ("h", 0),
        ("h", -1),
        ("h", 100001),
        ("ambient", 0),
        ("ambient", 3001),
        ("ambient", "300"),
        ("ambient", None),
        ("extra", 1),
    ],
)
def test_bad_inputs(key: str, invalid: object) -> None:
    case = example().model_dump()
    case["inputs"]["films"][0][key] = invalid
    assert client.post("/api/v1/validate", json=case).status_code == 422


def test_duplicate_missing_and_hidden_boundaries() -> None:
    def check(case: Case) -> int:
        return int(client.post("/api/v1/validate", json=case.model_dump()).status_code)

    case = example()
    case.inputs["right"] = 300
    assert check(case) == 422
    case.inputs.pop("right")
    films = case.inputs["films"]
    assert isinstance(films, list)
    case.inputs["films"] = films * 2
    assert check(case) == 422
    case.inputs.pop("films")
    assert check(case) == 422
    for name in ("thermal3d", "mass3d", "electric3d"):
        case = sample(name)
        case.inputs["films"] = [dict(section=2, face="-X", h=40, ambient=300)]
        assert check(case) == 422
