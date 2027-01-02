import hashlib
import json
import platform
from collections.abc import Callable
from io import StringIO
from pathlib import Path
from threading import BoundedSemaphore
from time import perf_counter
from typing import Any, TypeVar

import meshio
import networkx as nx
import numpy as np
import scipy
import shapely
import skfem
from fastapi import FastAPI, HTTPException, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import FileResponse, JSONResponse
from fastapi.staticfiles import StaticFiles
from starlette.concurrency import run_in_threadpool
from starlette.middleware.trustedhost import TrustedHostMiddleware
from starlette.responses import Response
from starlette.types import ASGIApp, Message, Receive, Scope, Send

from . import (
    annular_flow,
    beam,
    brayton,
    elastic,
    extrusion,
    forced,
    heat,
    layer_heat,
    mesh,
    network,
    pipe,
    plate,
    round_heat,
    round_stress,
    solid,
    thermal2d,
    transient,
    vibration,
    vtu,
    wedge_heat,
)
from .sdk import Case, Context, Evidence, Result, Solver, Strict

ROOT = Path(__file__).resolve().parents[1]
BUILD = "0.1.0a1"
SOURCE = hashlib.sha256(
    b"".join(
        path.name.encode() + path.read_bytes()
        for path in sorted((ROOT / "opensim_core").glob("*.py"))
    )
).hexdigest()
registry: dict[str, Solver[Any]] = {
    s.id: s
    for s in (
        heat.plugin,
        plate.plugin,
        beam.plugin,
        elastic.plugin,
        brayton.plugin,
        transient.plugin,
        vibration.plugin,
        forced.plugin,
        pipe.plugin,
        network.plugin,
        mesh.plugin,
        extrusion.plugin,
        solid.thermal,
        solid.electric,
        solid.mass,
        thermal2d.plugin,
        round_heat.fin,
        round_heat.jacket,
        round_stress.shaft,
        round_stress.vessel,
        round_stress.disk,
        annular_flow.plugin,
        wedge_heat.plugin,
        layer_heat.plugin,
    )
}
slots = BoundedSemaphore(2)


class Run(Strict):
    status: str
    case: Case
    fingerprint: str
    build: str
    source_digest: str
    input_units: dict[str, str]
    theory: dict[str, str]
    environment: dict[str, str]
    elapsed_ms: float
    method: str
    result: Result
    verification: list[Evidence]


def unique_pairs(pairs: list[tuple[str, Any]]) -> dict[str, Any]:
    obj = dict(pairs)
    if len(obj) != len(pairs):
        raise ValueError("Duplicate key")
    return obj


class Guard:
    def __init__(self, app: ASGIApp):
        self.app = app

    async def __call__(self, scope: Scope, receive: Receive, send: Send) -> None:
        if scope["type"] != "http":
            return await self.app(scope, receive, send)
        req = Request(scope, receive)

        async def reject(status: int, message: str) -> None:
            await JSONResponse({"detail": message}, status_code=status)(scope, receive, send)

        origin = req.headers.get("origin")
        if origin and origin != f"{req.url.scheme}://{req.headers.get('host')}":
            return await reject(403, "Use the local application origin.")
        if req.method == "POST":
            if req.headers.get("content-type", "").split(";")[0].strip() != "application/json":
                return await reject(415, "Expected application/json.")
            data = bytearray()
            async for chunk in req.stream():
                if len(data) + len(chunk) > 16384:
                    return await reject(413, "Case exceeds 16 KiB.")
                data.extend(chunk)
            try:
                parsed = json.loads(data.decode(), object_pairs_hook=unique_pairs)
                json.dumps(parsed, ensure_ascii=False, allow_nan=False).encode()
            except (ValueError, RecursionError):
                return await reject(400, "Expected UTF-8 JSON with unique keys.")

            async def replay() -> dict[str, Any]:
                return {"type": "http.request", "body": bytes(data), "more_body": False}

            receive = replay

        async def secure(msg: Message) -> None:
            if msg["type"] == "http.response.start":
                msg["headers"].extend(
                    [
                        (b"x-content-type-options", b"nosniff"),
                        (
                            b"content-security-policy",
                            b"default-src 'self'; style-src 'self' 'unsafe-inline'; frame-ancestors 'none'; object-src 'none'; base-uri 'none'",
                        ),
                        (b"cache-control", b"no-store"),
                    ]
                )
            await send(msg)

        await self.app(scope, receive, secure)


app = FastAPI(title="OpenSim local", version=BUILD, docs_url=None, redoc_url=None)
app.add_middleware(Guard)
app.add_middleware(TrustedHostMiddleware, allowed_hosts=["localhost", "127.0.0.1", "[::1]"])


@app.exception_handler(RequestValidationError)
async def bad_request(request: Request, exc: RequestValidationError) -> Response:
    return JSONResponse(
        {"detail": "Invalid case. Check schema version 1, SI units and input types."}, 422
    )


@app.get("/api/v1/health")
def health() -> dict[str, str]:
    return {"status": "ok", "build": BUILD}


@app.get("/api/v1/solvers")
def solvers() -> list[dict[str, Any]]:
    return [s.metadata() for s in registry.values()]


def validated(case: Case) -> tuple[Solver[Any], Any]:
    plugin = registry.get(case.solver)
    if not plugin:
        raise HTTPException(422, "Unknown solver.")
    try:
        return plugin, plugin.validate(case)
    except ValueError as exc:
        raise HTTPException(422, str(exc)) from exc


@app.post("/api/v1/validate")
def validate(case: Case) -> Case:
    validated(case)
    return case


def calculate(case: Case) -> Run:
    plugin, p = validated(case)
    canonical = case.model_copy(update={"inputs": p.model_dump(exclude_none=True)})
    payload = json.dumps(canonical.model_dump(), sort_keys=True, separators=(",", ":"))
    start = perf_counter()
    ctx = Context(start + 2)
    try:
        result = plugin.solve(p, ctx)
        elapsed = (perf_counter() - start) * 1000
        refs = plugin.verify()
        ctx.check()
    except TimeoutError as exc:
        raise HTTPException(503, "Calculation time limit exceeded.") from exc
    except (ArithmeticError, ValueError, np.linalg.LinAlgError) as exc:
        raise HTTPException(
            422,
            str(exc) if type(exc) is ValueError else "Numerical failure. Check parameter ranges.",
        ) from exc
    return Run(
        status="completed",
        case=canonical,
        build=BUILD,
        source_digest=SOURCE,
        input_units={
            k: v["unit"] or "1" for k, v in plugin.input_schema().items() if k in canonical.inputs
        },
        theory={
            "equations": plugin.equations,
            "assumptions": plugin.assumptions,
            "conventions": plugin.conventions,
        },
        method=plugin.method,
        environment={
            "python": platform.python_version(),
            "numpy": np.__version__,
            "scipy": scipy.__version__,
            **(
                {"shapely": shapely.__version__, "geos": shapely.geos_version_string}
                if case.solver in {"mesh", "thermal2d", "extrude", "wedgeheat", "layerheat"}
                else {}
            ),
            **({"networkx": nx.__version__} if case.solver == "network" else {}),
            **({"scikit-fem": skfem.__version__} if case.solver == "elastic" else {}),
        },
        fingerprint=hashlib.sha256(payload.encode()).hexdigest(),
        elapsed_ms=elapsed,
        result=result,
        verification=refs,
    )


T = TypeVar("T")


async def with_slot(fn: Callable[[Case], T], case: Case) -> T:
    if not slots.acquire(blocking=False):
        raise HTTPException(429, "Both local solver slots are busy. Retry shortly.")
    try:
        return await run_in_threadpool(fn, case)
    finally:
        slots.release()


@app.post("/api/v1/runs")
async def run(case: Case) -> Run:
    return await with_slot(calculate, case)


def verified_export(case: Case) -> Run:
    run = calculate(case)
    if not run.verification or any(r.error > r.tolerance for r in run.verification):
        raise HTTPException(422, "Reference checks failed. Cannot export this field.")
    return run


def export_outline(case: Case) -> Response:
    if case.solver not in {"mesh", "thermal2d", "extrude", "wedgeheat", "layerheat"}:
        raise HTTPException(422, "DXF requires a polygon mesh case.")
    run = verified_export(case)
    from ezdxf import units
    from ezdxf.filemanagement import new
    from ezdxf.version import __version__ as dxf_version

    sketch = registry[case.solver].validate(run.case)
    drawing = new("R2010", units=units.MM)
    drawing.layers.add("OUTLINE")
    drawing.modelspace().add_lwpolyline(
        [(p.x * 1000, p.y * 1000) for p in sketch.vertices],
        close=True,
        dxfattribs={"layer": "OUTLINE"},
    )
    stream = StringIO()
    drawing.write(stream)
    return Response(
        stream.getvalue().encode("utf-8"),
        media_type="application/dxf",
        headers={
            "Content-Disposition": 'attachment; filename="opensim-outline.dxf"',
            "X-Case-Fingerprint": run.fingerprint,
            "X-Ezdxf-Version": dxf_version,
        },
    )


@app.post("/api/v1/exports/dxf", response_class=Response)
async def export_dxf(case: Case) -> Response:
    return await with_slot(export_outline, case)


def export_fields(case: Case) -> Response:
    if case.solver not in {
        "plate",
        "elastic",
        "mesh",
        "extrude",
        "wedgeheat",
        "layerheat",
        "thermal2d",
        "thermal3d",
        "electric3d",
        "mass3d",
    }:
        raise HTTPException(422, "VTU requires a plate, plane-stress, solid or polygon mesh case.")
    run = verified_export(case)
    return Response(
        vtu.encode(run.case, run.result),
        media_type="application/octet-stream",
        headers={
            "Content-Disposition": 'attachment; filename="opensim-fields.vtu"',
            "X-Case-Fingerprint": run.fingerprint,
            "X-Meshio-Version": meshio.__version__,
        },
    )


@app.post("/api/v1/exports/vtu", response_class=Response)
async def export_vtu(case: Case) -> Response:
    return await with_slot(export_fields, case)


dist = ROOT / "web" / "dist"
app.mount("/assets", StaticFiles(directory=dist / "assets", check_dir=False))


@app.get("/THIRD_PARTY.txt")
def notices() -> FileResponse:
    return FileResponse(dist / "THIRD_PARTY.txt")


@app.get("/")
def index() -> FileResponse:
    return FileResponse(dist / "index.html")
