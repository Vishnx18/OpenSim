"""Straight, positive-Z extrusions of a single closed polygon, in SI units."""

from math import fsum, hypot
from time import perf_counter
from typing import Self

import numpy as np
import shapely as sh
from pydantic import Field, model_validator

from .mesh import BRACKET, Sketch, Vertex, generate
from .sdk import Context, Evidence, Extrusion, Metric, PrismFace, Result, Solver, number

MAX_WEDGES = 32768
LABEL = r"^[A-Za-z][A-Za-z0-9 _-]{0,23}$"


class Profile(Sketch):
    depth: float = number("Extrusion depth", "Extrusion", "m", 0.06, 1e-5, 10)
    layers: int = number("Depth layers", "Extrusion", "", 3, 1, 32)
    base_name: str = Field(
        title="Base face",
        pattern=LABEL,
        json_schema_extra={"group": "End faces", "unit": "", "example": "Base"},
    )
    cap_name: str = Field(
        title="Cap face",
        pattern=LABEL,
        json_schema_extra={"group": "End faces", "unit": "", "example": "Cap"},
    )

    @model_validator(mode="after")
    def limits(self) -> Self:
        if (len(self.vertices) - 2) * 4**self.levels * self.layers > MAX_WEDGES:
            raise ValueError("At most 32,768 wedges. Reduce depth layers or refinement levels.")
        names = [self.base_name, self.cap_name]
        if any(n != n.strip() or n.lower().startswith("side ") for n in names):
            raise ValueError("Remove trailing spaces and reserve Side labels for outline edges.")
        if names[0].lower() == names[1].lower():
            raise ValueError("Choose distinct names for the base and cap.")
        return self


def solve(p: Profile, ctx: Context) -> Result:
    result, paths = generate(p, ctx)
    grid = result.mesh
    if grid is None:
        raise ValueError("Missing profile mesh.")
    outline = sh.Polygon(p.coordinates())
    h = p.depth
    dz = h / p.layers
    points = np.asarray(grid.points)
    triangles = points[grid.triangles]
    areas = np.asarray(grid.areas)
    total = fsum(grid.areas)
    volume = total * h
    # Integrate the wedge centroids relative to a nearby origin for translated profiles.
    xy = points[0] + np.average((triangles - points[0]).mean(axis=1), axis=0, weights=areas)
    center = np.array([*xy, h / 2])
    faces = [
        PrismFace(name=p.base_name, area=total, normal=[0, 0, -1], center=[*xy, 0]),
        PrismFace(name=p.cap_name, area=total, normal=[0, 0, 1], center=[*xy, h]),
    ]
    ccw = outline.exterior.is_ccw
    for i, path in enumerate(paths):
        oriented = path if ccw else path[::-1]
        a, b = points[oriented[0]], points[oriented[-1]]
        dx, dy = b - a
        length = hypot(dx, dy)
        faces.append(
            PrismFace(
                name=f"Side {i + 1}",
                area=length * h,
                normal=[dy / length, -dx / length, 0],
                center=[*((a + b) / 2), h / 2],
                path=oriented,
            )
        )
    # A closed shell has zero net area vector. The divergence of (x - center) is 3.
    vectors = np.asarray([f.normal for f in faces]) * np.asarray([f.area for f in faces])[:, None]
    offsets = np.asarray([f.center for f in faces]) - center
    surface = fsum(f.area for f in faces)
    closure = float(np.linalg.norm(vectors.sum(axis=0)) / surface)
    error = abs(float((offsets * vectors).sum()) / 3 - volume) / volume
    centroid_error = hypot(xy[0] - outline.centroid.x, xy[1] - outline.centroid.y)
    if max(closure, error) > 1e-8 or centroid_error > 1e-8 * outline.length:
        raise ValueError(
            "Extrusion balance failed. Move the sketch nearer the origin or widen narrow features."
        )
    lengths = np.linalg.norm(np.roll(triangles, -1, axis=1) - triangles, axis=2)
    longest = lengths.max(axis=1)
    # The smallest triangle altitude is perpendicular to its longest edge.
    aspect = np.maximum(longest, dz) / np.minimum(2 * areas / longest, dz)
    if not np.isfinite(aspect).all() or aspect.max() > 1e6:
        raise ValueError("Extreme wedge aspect ratio. Adjust depth, layers or narrow corners.")
    if aspect.max() > 20:
        result.warnings.append(
            "Slender wedges exceed 20:1. Adjust the outline, refinement or layer count."
        )
    grid.extrusion = Extrusion(depth=h, layers=p.layers, faces=faces, aspect=aspect.tolist())
    result.diagnostics.extend(result.metrics)
    result.diagnostics.extend(
        [
            Metric(label="Layer height", value=dz, unit="m"),
            Metric(label="Minimum wedge volume", value=areas.min() * dz, unit="m³"),
            Metric(label="Maximum aspect ratio", value=aspect.max(), unit="1"),
            Metric(label="Relative shell volume error", value=error, unit="1"),
            Metric(label="Relative normal imbalance", value=closure, unit="1"),
            Metric(label="Centroid error", value=centroid_error, unit="m"),
        ]
    )
    result.metrics = [
        Metric(label="Solid volume", value=volume, unit="m³"),
        Metric(label="Surface area", value=surface, unit="m²"),
        *[
            Metric(label="Centroid " + axis, value=float(value), unit="m")
            for axis, value in zip("XYZ", center, strict=True)
        ],
        Metric(label="Wedges", value=len(grid.triangles) * p.layers, unit="1"),
        Metric(label="Mesh nodes", value=len(grid.points) * (p.layers + 1), unit="1"),
    ]
    ctx.check()
    return result


def verify() -> list[Evidence]:
    # Remove the upper-right rectangle from a solid block, independently of triangulation.
    case = Profile(
        vertices=[Vertex(x=x, y=y) for x, y in BRACKET],
        levels=1,
        depth=0.06,
        layers=3,
        base_name="Base",
        cap_name="Cap",
    )
    result = solve(case, Context(perf_counter() + 2))
    full, cut = 0.24 * 0.18, 0.14 * 0.10
    a = full - cut
    expected = [
        ("L-bracket volume", a * 0.06, "m³"),
        ("L-bracket surface", 2 * a + 0.84 * 0.06, "m²"),
        ("L-bracket centroid X", (0.12 * full - 0.17 * cut) / a, "m"),
        ("L-bracket centroid Y", (0.09 * full - 0.13 * cut) / a, "m"),
        ("L-bracket centroid Z", 0.03, "m"),
    ]
    checks = [
        Evidence(
            reference=name, error=abs(result.metrics[i].value - target), tolerance=1e-12, unit=unit
        )
        for i, (name, target, unit) in enumerate(expected)
    ]
    if result.mesh is None or result.mesh.extrusion is None:
        raise ValueError("Missing extrusion verification data.")
    normals = [
        [0, 0, -1],
        [0, 0, 1],
        [0, -1, 0],
        [1, 0, 0],
        [0, 1, 0],
        [1, 0, 0],
        [0, 1, 0],
        [-1, 0, 0],
    ]
    actual = np.asarray([f.normal for f in result.mesh.extrusion.faces])
    checks.append(
        Evidence(
            reference="Outward face normals",
            error=np.abs(actual - normals).max(),
            tolerance=1e-12,
            unit="1",
        )
    )
    return checks


plugin = Solver(
    id="extrude",
    version="1.0.0",
    discipline="Geometry",
    name="3D sketch extrusion",
    example="Extruded bracket",
    method="Constrained polygon triangulation and layered six-node wedges",
    equations="V = A d, S = 2 A + P d. The solid centroid is the area-weighted triangle centroid at z = d/2. Each wedge has volume Aᵢ d / layers. Check 3 V = Σ Aⱼ nⱼ · (cⱼ − c) on all exterior faces.",
    assumptions="Geometry only. One closed straight-edged profile, no holes, taper through depth or intersecting edges. Uniform layers. No material or field solution.",
    conventions="X right, Y up. Extrude along +Z from base to cap. Side i follows entered edge i. Unit normals point outwards. Cases and VTU use metres, DXF and STL use mm.",
    model=Profile,
    solve=solve,
    verify=verify,
)
