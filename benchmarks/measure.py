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


if __name__ == "__main__":
    measure()
