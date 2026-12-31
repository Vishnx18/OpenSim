"""One bounded polygon, constrained triangulation and conforming midpoint refinement."""

from math import dist, sqrt
from time import perf_counter

import numpy as np
import shapely as sh
from pydantic import Field, model_validator
from shapely.errors import GEOSException

from .sdk import Context, Evidence, Metric, Result, Solver, Strict, TriangleMesh, number

BRACKET = [(0, 0), (0.24, 0), (0.24, 0.08), (0.10, 0.08), (0.10, 0.18), (0, 0.18)]
Point = tuple[float, float]


class Vertex(Strict):
    x: float = Field(ge=-10, le=10)
    y: float = Field(ge=-10, le=10)


class Sketch(Strict):
    vertices: list[Vertex] = Field(
        min_length=3,
        max_length=24,
        title="Vertices",
        json_schema_extra={
            "group": "Outline",
            "unit": "m",
            "example": [{"x": x, "y": y} for x, y in BRACKET],
        },
    )
    levels: int = number("Refinement levels", "Solver settings", "", 2, 0, 4)

    def coordinates(self) -> list[Point]:
        return [(p.x, p.y) for p in self.vertices]

    @model_validator(mode="after")
    def simple_polygon(self) -> "Sketch":
        points = self.coordinates()
        if len(set(points)) != len(points):
            raise ValueError("Each vertex must be distinct. The outline closes automatically.")
        if any(dist(a, b) < 1e-6 for a, b in zip(points, points[1:] + points[:1], strict=True)):
            raise ValueError("Each edge must be at least 0.001 mm long.")
        poly = sh.Polygon(points)
        if not poly.is_valid or poly.area < 1e-12:
            raise ValueError(
                "Draw a simple outline without crossings or overlaps, area ≥ 0.000001 mm²."
            )
        return self


def triangulate(
    points: list[Point], outline: sh.Polygon, levels: int, ctx: Context
) -> tuple[TriangleMesh, list[list[int]]]:
    # Preserve the input order for CAD and append new nodes once per shared edge.
    paths = [[i, (i + 1) % len(points)] for i in range(len(points))]
    indices = {p: i for i, p in enumerate(points)}
    cells: list[list[int]] = []
    for shape in sh.constrained_delaunay_triangles(outline).geoms:
        a, b, c = [indices[p] for p in shape.exterior.coords[:-1]]
        cells.append([a, b, c] if shape.exterior.is_ccw else [a, c, b])
    if len(cells) != len(points) - 2:
        raise ValueError("Triangulation lost outline vertices. Check closely spaced corners.")

    def midpoint(i: int, j: int) -> int:
        edge = min(i, j), max(i, j)
        if edge not in midpoints:
            x, y = points[i]
            u, v = points[j]
            midpoints[edge] = len(points)
            points.append(((x + u) / 2, (y + v) / 2))
        return midpoints[edge]

    for _ in range(levels):
        ctx.check()
        midpoints: dict[tuple[int, int], int] = {}
        refined: list[list[int]] = []
        for a, b, c in cells:
            ab, bc, ca = midpoint(a, b), midpoint(b, c), midpoint(c, a)
            refined.extend([[a, ab, ca], [ab, b, bc], [ca, bc, c], [ab, bc, ca]])
        cells = refined
        # Follow each labelled outline edge through the same conforming splits.
        for i, path in enumerate(paths):
            chain = [path[0]]
            for a, b in zip(path[:-1], path[1:], strict=True):
                chain.extend((midpoints[min(a, b), max(a, b)], b))
            paths[i] = chain

    ctx.check()
    triangles = np.asarray(points)[cells]
    edges = np.roll(triangles, -1, axis=1) - triangles
    areas = (edges[:, 0, 0] * edges[:, 1, 1] - edges[:, 0, 1] * edges[:, 1, 0]) / 2
    tol = 1e-9 * outline.area
    if np.any(areas <= 0) or abs(areas.sum() - outline.area) > tol:
        raise ValueError("Mesh area or orientation check failed. Increase the smallest dimensions.")
    pieces = sh.polygons(triangles)
    if (
        not sh.coverage_is_valid(pieces)
        or sh.coverage_union_all(pieces).symmetric_difference(outline).area > tol
    ):
        raise ValueError("Mesh coverage check failed. Check the outline for narrow features.")
    ctx.check()
    q = np.minimum(1.0, 4 * sqrt(3) * areas / (edges**2).sum(axis=(1, 2)))
    return TriangleMesh(
        points=[list(p) for p in points], triangles=cells, areas=areas.tolist(), quality=q.tolist()
    ), paths


def generate(p: Sketch, ctx: Context) -> tuple[Result, list[list[int]]]:
    ctx.check()
    if sh.geos_version < (3, 12, 0):
        raise ValueError("Mesh coverage requires GEOS 3.12 or newer. Use the locked Shapely wheel.")
    points = p.coordinates()
    outline = sh.Polygon(points)
    try:
        grid, paths = triangulate(points, outline, p.levels, ctx)
    except GEOSException as exc:
        raise ValueError("Cannot mesh this outline. Check the spacing between edges.") from exc
    least = min(grid.quality)
    return Result(
        mesh=grid,
        metrics=[
            Metric(label="Outline area", value=outline.area, unit="m²"),
            Metric(label="Perimeter", value=outline.length, unit="m"),
            Metric(label="Nodes", value=len(grid.points), unit="1"),
            Metric(label="Triangles", value=len(grid.triangles), unit="1"),
            Metric(label="Minimum quality", value=least, unit="1"),
        ],
        diagnostics=[
            Metric(
                label="Relative area error",
                value=abs(float(np.sum(grid.areas)) - outline.area) / outline.area,
                unit="1",
            ),
            Metric(label="Smallest element", value=min(grid.areas), unit="m²"),
            Metric(label="Largest element", value=max(grid.areas), unit="m²"),
        ],
        warnings=[
            "Slender triangles (quality below 0.30). Adjust the outline. Uniform refinement preserves triangle shape."
        ]
        if least < 0.30
        else [],
        curves=[],
    ), paths


def solve(p: Sketch, ctx: Context) -> Result:
    return generate(p, ctx)[0]


def verify() -> list[Evidence]:
    ctx = Context(perf_counter() + 2)
    bracket = Sketch(vertices=[Vertex(x=x, y=y) for x, y in BRACKET], levels=2)
    equilateral = Sketch(
        vertices=[Vertex(x=0, y=0), Vertex(x=1, y=0), Vertex(x=0.5, y=sqrt(3) / 2)], levels=1
    )
    grid = solve(bracket, ctx).mesh
    regular = solve(equilateral, ctx).mesh
    if grid is None or regular is None:
        raise ValueError("Missing mesh verification data.")
    return [
        Evidence(
            reference="L-bracket area by rectangle subtraction",
            error=abs(sum(grid.areas) - (0.24 * 0.18 - 0.14 * 0.10)),
            unit="m²",
            tolerance=1e-12,
        ),
        Evidence(
            reference="L-bracket shared nodes at level 2",
            error=abs(len(grid.points) - 45),
            unit="1",
            tolerance=0,
        ),
        Evidence(
            reference="Equilateral triangle quality",
            error=max(abs(1 - q) for q in regular.quality),
            unit="1",
            tolerance=1e-12,
        ),
    ]


plugin = Solver(
    id="mesh",
    version="1.0.0",
    discipline="Geometry",
    name="2D polygon mesh",
    example="L-bracket",
    method="Constrained Delaunay triangulation with uniform midpoint refinement",
    equations="Quality q = 4√3 A / (a² + b² + c²) for side lengths a, b, c and area A. An equilateral triangle scores 1. Each level splits every triangle into four.",
    assumptions="One simple polygon with straight edges and no holes. Geometry only. No loads, materials or field solution.",
    conventions="Enter ordered vertices in either direction. The final edge closes automatically. +x right, +y up. SI metres in cases and VTU, millimetres in the editor and DXF. Counterclockwise triangles.",
    model=Sketch,
    solve=solve,
    verify=verify,
)
