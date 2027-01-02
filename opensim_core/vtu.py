"""Write bounded solver output for ParaView. No uploaded meshes or filenames."""

from pathlib import Path
from tempfile import TemporaryDirectory

import meshio
import numpy as np

from .sdk import Case, Extrusion, Result, TriangleMesh, Volume
from .solid_stress import nodes as solid_nodes


def _rectangular(case: Case, result: Result) -> meshio.Mesh:
    nx, ny = int(case.numeric("nx")), int(case.numeric("ny"))
    x, y = np.meshgrid(
        np.linspace(0, float(case.numeric("width")), nx + 1),
        np.linspace(0, float(case.numeric("height")), ny + 1),
    )
    points = np.column_stack((x.ravel(), y.ravel(), np.zeros(x.size)))
    # Counterclockwise from each cell's lower-left corner. X varies fastest.
    start = np.arange(x.size).reshape(x.shape)[:-1, :-1].ravel()
    quads = np.column_stack((start, start + 1, start + nx + 2, start + nx + 1))
    cells = {}
    for g in result.grids:
        unit = {"W/m²": "W_m2", "K": "K", "Pa": "Pa", "1": "1"}[g.unit]
        name = g.label.lower().replace(" ", "_") + "_" + unit
        cells[name] = [np.asarray(g.values).ravel()]
    nodes = {}
    if result.displacement is not None:
        d = result.displacement
        nodes["displacement_m"] = np.column_stack(
            (np.ravel(d.ux), np.ravel(d.uy), np.zeros(x.size))
        )
    return meshio.Mesh(points, [("quad", quads)], point_data=nodes, cell_data=cells)


def _solid(grid: Volume) -> meshio.Mesh:
    points, cells = solid_nodes(grid)
    units = {
        "Pa": "Pa",
        "m": "m",
        "1": "1",
        "J/(kg·K)": "J_kg_K",
        "kg/m³": "kg_m3",
        "V": "V",
        "K": "K",
        "A/m²": "A_m2",
        "W/m²": "W_m2",
        "W/m³": "W_m3",
    }
    fields: dict[str, list[np.ndarray]] = {
        f.label.lower().replace(" ", "_") + "_" + units[f.unit]: [np.asarray(f.values)]
        for f in grid.fields
    }
    fields["section"] = [np.asarray(grid.parts, dtype=np.int64) + 1]
    vectors = {"displacement_m": np.asarray(grid.structure.displacement)} if grid.structure else {}
    return meshio.Mesh(points, [("hexahedron", cells)], point_data=vectors, cell_data=fields)


def _wedges(grid: TriangleMesh, solid: Extrusion) -> meshio.Mesh:
    xy = np.asarray(grid.points)
    n = len(xy)
    triangles = np.asarray(grid.triangles, dtype=np.int64)
    layers = solid.layers
    z = np.linspace(0.0, solid.depth, layers + 1)
    points = np.column_stack((np.tile(xy, (layers + 1, 1)), np.repeat(z, n)))
    bottom = triangles[None, :, :] + n * np.arange(layers)[:, None, None]
    cells = np.concatenate((bottom, bottom + n), axis=2).reshape((-1, 6))
    output = meshio.Mesh(
        points,
        [("wedge", cells)],
        cell_data={
            "layer": [np.repeat(np.arange(1, layers + 1), len(triangles))],
            "volume_m3": [np.tile(np.asarray(grid.areas) * (solid.depth / layers), layers)],
            "aspect_ratio": [np.tile(solid.aspect, layers)],
            "triangle_quality": [np.tile(grid.quality, layers)],
        },
        point_data={
            "end_face": np.repeat(np.where(z == 0, 1, np.where(z == solid.depth, 2, 0)), n)
        },
    )
    if solid.heat:
        output.point_data["temperature_K"] = np.asarray(solid.heat.temperature)
        if solid.heat.conductivity and solid.heat.split:
            output.cell_data["conductivity_W_mK"] = [
                np.repeat(solid.heat.conductivity, len(grid.triangles))
            ]
            output.cell_data["section"] = [
                np.repeat(np.where(np.arange(layers) < solid.heat.split, 1, 2), len(grid.triangles))
            ]
        output.cell_data["heat_flux_W_m2"] = [np.asarray(solid.heat.flux)]
    return output


def encode(case: Case, result: Result) -> bytes:
    grid = result.mesh
    if result.volume is not None:
        mesh = _solid(result.volume)
    elif grid is None:
        mesh = _rectangular(case, result)
    elif grid.extrusion:
        mesh = _wedges(grid, grid.extrusion)
    else:
        points = np.column_stack((grid.points, np.zeros(len(grid.points))))
        mesh = meshio.Mesh(
            points,
            [("triangle", np.asarray(grid.triangles, dtype=np.int64))],
            cell_data={"quality": [np.asarray(grid.quality)], "area_m2": [np.asarray(grid.areas)]},
        )
        if grid.thermal:
            mesh.point_data["temperature_K"] = np.asarray(grid.thermal.temperature)
            mesh.cell_data["heat_flux_W_m2"] = [
                np.column_stack((grid.thermal.flux, np.zeros(len(grid.triangles))))
            ]
    # meshio's XML writer requires a path. Limit lifetime to this request.
    with TemporaryDirectory(prefix="opensim-") as directory:
        output = Path(directory) / "fields.vtu"
        mesh.write(output, file_format="vtu", binary=True)
        return output.read_bytes()
