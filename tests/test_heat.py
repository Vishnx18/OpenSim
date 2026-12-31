from pathlib import Path

import numpy as np
import pytest
from fastapi.testclient import TestClient

from opensim_core.api import app
from opensim_core.heat import plugin
from opensim_core.sdk import Case

client = TestClient(app, base_url="http://localhost")
sample = Case.model_validate_json(Path("examples/heat.json").read_text())


@pytest.mark.parametrize("nodes", [3, 11, 101, 1001])
@pytest.mark.parametrize("g", [0, 400])
@pytest.mark.parametrize("robin", [False, True])
def test_rod(nodes: int, g: int, robin: bool) -> None:
    inputs = dict(
        sample.inputs, length=2, conductivity=4, left=380, right=300, nodes=nodes, generation=g
    )
    if robin:
        inputs.update(boundary="Convection", h=2)
    reply = client.post("/api/v1/runs", json=sample.model_dump() | {"inputs": inputs})
    assert reply.status_code == 200, reply.text
    result = reply.json()["result"]
    x = np.linspace(0, 2, nodes)
    # Superposition of fixed-end solution and a linear correction for convection.
    t = 380 - 40 * x + g * x * (2 - x) / 8
    q = 160 + g * (x - 1)
    if robin:
        t += x * (160 + g) / 8
        q -= (160 + g) / 2
    np.testing.assert_allclose(result["curves"][0]["y"], t, rtol=0, atol=1e-7)
    np.testing.assert_allclose(result["curves"][1]["y"], q, rtol=0, atol=1e-6)
    assert result["diagnostics"][0]["value"] < 1e-6


def test_reference() -> None:
    assert all(v.error <= v.tolerance for v in plugin.verify())
    reply = client.post("/api/v1/runs", json=sample.model_dump()).json()
    assert reply["result"]["metrics"][2]["value"] == pytest.approx(16400)


def test_isothermal() -> None:
    data = sample.model_dump()
    data["inputs"].update(length=0.001, nodes=1001, right=373.15, conductivity=5000)
    result = client.post("/api/v1/runs", json=data).json()["result"]
    assert not any(result["curves"][1]["y"])


def test_midpoint_interpolation_refines() -> None:
    errors = []
    for n in [3, 5, 9, 17, 33, 65]:
        data = sample.model_dump()
        data["inputs"].update(
            length=2, conductivity=4, generation=400, left=380, right=300, nodes=n
        )
        t = client.post("/api/v1/runs", json=data).json()["result"]["curves"][0]
        y = np.array(t["y"])
        mid = (np.arange(n - 1) + 0.5) * 2 / (n - 1)
        errors.append(max(abs((y[1:] + y[:-1]) / 2 - (380 + 60 * mid - 50 * mid**2))))
    np.testing.assert_allclose(np.array(errors[:-1]) / errors[1:], 4, rtol=1e-8)
