"""Reproducible refinement and wall time observations, no speed gates."""

import json
import platform
import statistics
from math import exp, pi, sin
from pathlib import Path
from time import perf_counter

import numpy as np

from opensim_core.api import calculate, registry
from opensim_core.sdk import Case


def measure() -> None:
    print(platform.platform(), platform.machine(), platform.processor() or "processor unspecified")
    for name in registry:
        sample = Case.model_validate_json(Path(f"examples/{name}.json").read_text())
        run = calculate(sample)
        print(name, run.environment)
        timings = []
        for _ in range(20):
            start = perf_counter()
            calculate(sample)
            timings.append((perf_counter() - start) * 1000)
        print("20 warm calculate() calls, median ms", statistics.median(timings))
        print(json.dumps([e.model_dump() for e in run.verification]))
        print("diagnostics", run.result.diagnostics)
    pulse = Case.model_validate_json(Path("examples/transient.json").read_text())
    print("time steps | nodal amplitude time error K | final continuous error K (101 nodes)")
    exact_discrete = 80 * exp(-4000 * sin(pi / 200) ** 2)
    for steps in [25, 50, 100, 200, 400]:
        pulse.inputs.update(steps=steps)
        result = calculate(pulse).result
        print(
            steps,
            abs(result.metrics[0].value - 293.15 - exact_discrete),
            result.diagnostics[0].value,
        )
    print("nodes | spatial error K vs backward Euler with exact spatial mode (200 steps)")
    for nodes in [11, 21, 41, 81, 161]:
        pulse.inputs.update(steps=200, nodes=nodes)
        result = calculate(pulse).result
        print(nodes, abs(result.metrics[0].value - 293.15 - 80 * (1 + pi**2 / 2000) ** (-200)))
    print("nodes | max nodal K | max midpoint interpolation K | max flux W/m² | balance W/m²")
    rod = Case.model_validate_json(Path("examples/heat.json").read_text())
    rod.inputs.update(length=2, conductivity=4, generation=400, left=380, right=300)
    for nodes in [3, 5, 9, 17, 33, 65, 129, 257, 513, 1001]:
        rod.inputs["nodes"] = nodes
        result = calculate(rod).result
        t, q = result.curves
        x = np.array(t.x)
        mid = (x[1:] + x[:-1]) / 2
        interp = (np.array(t.y[1:]) + t.y[:-1]) / 2
        print(
            nodes,
            max(abs(t.y - (380 + 60 * x - 50 * x * x))),
            max(abs(interp - (380 + 60 * mid - 50 * mid * mid))),
            max(abs(q.y - (400 * x - 240))),
            result.diagnostics[0].value,
        )

    plate = Case.model_validate_json(Path("examples/plate.json").read_text())
    plate.inputs.update(width=1.0, height=1.0, generation=40 * pi**2)
    print("cells per axis | max temperature error K | energy imbalance W/m (sine plate)")
    for n in [9, 18, 36, 72]:
        plate.inputs.update(nx=n, ny=n)
        result = calculate(plate).result
        field = result.grids[0]
        grid_x, grid_y = np.meshgrid(field.x, field.y)
        exact = 293.15 + np.sin(pi * grid_x) * np.sin(pi * grid_y)
        print(n, np.max(abs(field.values - exact)), result.diagnostics[0].value)

    panel = Case.model_validate_json(Path("examples/elastic.json").read_bytes())
    panel.inputs.update(
        width=1.0, height=0.25, thickness=0.01, support="Guided", shear=0.0, moment=-1000.0
    )
    print(
        "elements nx ny | lower-right uy m | absolute error m | force residual N | moment residual N·m"
    )
    for rows in (4, 8, 16, 24):
        panel.inputs.update(nx=4 * rows, ny=rows)
        result = calculate(panel).result
        motion = result.displacement
        if motion is None:
            raise ValueError("Missing displacement field")
        tip = motion.uy[0][-1]
        print(
            4 * rows,
            rows,
            tip,
            abs(tip + 0.000192),
            result.diagnostics[0].value,
            result.diagnostics[1].value,
        )

    bridge = Case.model_validate_json(Path("examples/network.json").read_bytes())
    print("bridge Pa | flow m³/s | A Pa | B Pa | max junction m³/s | power residual W | steps")
    for pressure in (70, 10000, 100000):
        bridge.inputs["pressure"] = pressure
        result = calculate(bridge).result
        if result.network is None:
            raise ValueError("Missing network data")
        pressures = result.network.pressures
        print(
            pressure,
            result.metrics[0].value,
            pressures["A"],
            pressures["B"],
            result.diagnostics[0].value,
            result.diagnostics[2].value,
            result.diagnostics[3].value,
        )

    bracket = Case.model_validate_json(Path("examples/mesh.json").read_bytes())
    print("bracket levels | nodes | triangles | absolute area error m² | minimum quality")
    for level in range(5):
        bracket.inputs["levels"] = level
        mesh = calculate(bracket).result.mesh
        if mesh is None:
            raise ValueError("Missing triangular mesh")
        print(
            level,
            len(mesh.points),
            len(mesh.triangles),
            abs(sum(mesh.areas) - 0.0292),
            min(mesh.quality),
        )

    panel = Case.model_validate_json(Path("examples/thermal2d.json").read_bytes())
    panel.inputs.update(
        vertices=[dict(x=x, y=y) for x, y in [(0, 0), (0.2, 0), (0.2, 0.1), (0, 0.1)]],
        edges=[dict(kind="Insulated", value=0), dict(kind="Temperature", value=293.15)] * 2,
        conductivity=10,
        generation=20000,
        thickness=0.01,
    )
    print("Generated panel | level | triangles | mean absolute error K | imbalance W")
    for level in range(5):
        panel.inputs["levels"] = level
        result = calculate(panel).result
        print(
            level,
            2 * 4**level,
            abs(result.metrics[2].value - 293.15 - 20000 * 0.2**2 / (12 * 10)),
            result.diagnostics[3].value,
        )
    for name in ("thermal3d", "electric3d", "mass3d"):
        solid = Case.model_validate_json(Path(f"examples/{name}.json").read_bytes())
        print(name, "resolution | occupied cells | primary result SI | final diagnostic")
        for resolution in ("Coarse", "Medium", "Fine"):
            solid.inputs["resolution"] = resolution
            result = calculate(solid).result
            print(
                resolution,
                int(result.diagnostics[0].value),
                result.metrics[0].value,
                result.diagnostics[-1].value,
            )

    for name in ("contact", "stepped-contact"):
        assembly = Case.model_validate_json(Path(f"docs/cases/{name}.json").read_bytes())
        print(name, "resolution | flow W | mean jumps K | max relative power imbalance")
        for resolution in ("Coarse", "Medium", "Fine"):
            assembly.inputs["resolution"] = resolution
            result = calculate(assembly).result
            if not result.volume:
                raise ValueError("Missing thermal volume.")
            joins = result.volume.interfaces
            print(
                resolution,
                result.metrics[0].value,
                [j.jump for j in joins],
                max(j.relative_imbalance for j in joins),
            )

    for name in ("end-film", "cooled-channel"):
        assembly = Case.model_validate_json(Path(f"docs/cases/{name}.json").read_bytes())
        print(name, "resolution | input W | losses W | join powers W | absolute imbalance W")
        for resolution in ("Coarse", "Medium", "Fine"):
            assembly.inputs["resolution"] = resolution
            result = calculate(assembly).result
            if not result.volume:
                raise ValueError("Missing cooling surface data.")
            losses = [f.power for f in result.volume.surfaces]
            supplied = result.metrics[0].value
            print(
                resolution,
                supplied,
                losses,
                [j.power for j in result.volume.interfaces],
                abs(supplied - sum(losses)),
            )

    for name in ("bridge-dc", "bridge-heating", "bridge-cooled"):
        assembly = Case.model_validate_json(Path(f"docs/cases/{name}.json").read_bytes())
        print(name, "resolution | current A | section W | relative power error | peak K | film W")
        for resolution in ("Coarse", "Medium", "Fine"):
            assembly.inputs["resolution"] = resolution
            result = calculate(assembly).result
            if not result.volume or not result.volume.joule:
                raise ValueError("Missing DC section losses.")
            drive = result.volume.joule
            metrics = {m.label: m.value for m in result.metrics}
            print(
                resolution,
                drive.current,
                drive.section_power,
                drive.relative_error,
                metrics.get("Hottest cell"),
                [f.power for f in result.volume.surfaces],
            )


if __name__ == "__main__":
    measure()
