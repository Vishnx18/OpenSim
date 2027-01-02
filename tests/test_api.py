import json
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from opensim_core.api import app, slots

client = TestClient(app, base_url="http://127.0.0.1")
route = "/api/v1/runs"
sample = json.loads(Path("examples/heat.json").read_text())


def test_catalog() -> None:
    assert client.get("/api/v1/health").json()["status"] == "ok"
    assert set(s["id"] for s in client.get("/api/v1/solvers").json()) == {
        "heat",
        "plate",
        "beam",
        "elastic",
        "brayton",
        "transient",
        "vibration",
        "forced",
        "pipe",
        "network",
        "mesh",
        "extrude",
        "wedgeheat",
        "layerheat",
        "thermal2d",
        "fin",
        "insulation",
        "torsion",
        "cylinder",
        "disk",
        "annulus",
        "thermal3d",
        "electric3d",
        "mass3d",
    }
    assert route in client.get("/openapi.json").json()["paths"]
    result = client.post(route, json=sample).json()
    assert client.post("/api/v1/validate", json=result["case"]).json() == sample
    assert result["fingerprint"] == client.post(route, json=result["case"]).json()["fingerprint"]


@pytest.mark.parametrize("key", ["extra", "version", "schema_version", "solver", "units"])
def test_versioned(key: str) -> None:
    assert client.post(route, json=sample | {key: "unknown"}).status_code == 422


@pytest.mark.parametrize(
    "body", [b'{"x":1,"x":2}', b'["x"', b'{"x":NaN}', b'{"x":1e999}', b'["\\ud800"]']
)
def test_invalid_json(body: bytes) -> None:
    assert (
        client.post(route, content=body, headers={"content-type": "application/json"}).status_code
        == 400
    )


def test_limits() -> None:
    assert client.post(route, json={"name": "x" * 16384}).status_code == 413
    assert client.post(route, content="bad").status_code == 415
    assert (
        client.post(route, json=sample, headers={"Origin": "https://example.org"}).status_code
        == 403
    )
    assert client.post(route, json=sample, headers={"Host": "example.org"}).status_code == 400
    with slots, slots:
        assert client.post(route, json=sample).status_code == 429


def test_deadline(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr("opensim_core.sdk.perf_counter", lambda: float("inf"))
    assert client.post(route, json=sample).status_code == 503


def test_network_data_contract() -> None:
    case = json.loads(Path("examples/network.json").read_text())
    schemas = client.get("/api/v1/solvers").json()
    fields = next(s["fields"] for s in schemas if s["id"] == "network")["links"]
    assert fields["items"]["properties"]["diameter"]["minimum"] == 0.005
    assert fields["example"] == case["inputs"]["links"]
    r = client.post(route, json=case)
    assert r.status_code == 200
    data = r.json()
    assert "networkx" in data["environment"]
    assert data["result"]["network"]["pressures"]["A"] == pytest.approx(40)
    assert client.post(route, json=data["case"]).json()["fingerprint"] == data["fingerprint"]
    case["inputs"]["links"][0]["extra"] = 1
    assert client.post(route, json=case).status_code == 422
