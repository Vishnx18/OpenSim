"""Steady total-pressure solution for a small graph of circular pipes."""

from dataclasses import dataclass
from math import copysign, inf, log, log10, pi, sqrt, ulp
from typing import Literal, Self

import networkx as nx
import numpy as np
from pydantic import Field, model_validator

from .pipe import colebrook
from .sdk import (
    Branch,
    Context,
    Curve,
    Evidence,
    Hydraulics,
    Metric,
    Result,
    Solver,
    Strict,
    number,
)

Node = Literal["S", "T", "A", "B", "C", "D"]


class Link(Strict):
    start: Node
    end: Node
    length: float = Field(ge=0.5, le=5000)
    diameter: float = Field(ge=0.005, le=0.5)


BRIDGE = [
    Link(start="S", end="A", length=10, diameter=0.02),
    Link(start="A", end="T", length=20, diameter=0.02),
    Link(start="S", end="B", length=20, diameter=0.02),
    Link(start="B", end="T", length=10, diameter=0.02),
    Link(start="A", end="B", length=10, diameter=0.02),
]


class Network(Strict):
    pressure: float = number("Supply Δp", "Boundary conditions", "Pa", 70, 0.01, 1e7)
    density: float = number("Density", "Fluid", "kg/m³", 1000, 1, 20000)
    viscosity: float = number("Dynamic viscosity", "Fluid", "Pa·s", 0.001, 1e-6, 10)
    roughness: float = number("Wall roughness", "Fluid", "m", 0, 0, 0.01)
    links: list[Link] = Field(
        min_length=1,
        max_length=10,
        title="Connections",
        json_schema_extra={
            "group": "Pipes",
            "unit": "length m, diameter m",
            "example": [e.model_dump() for e in BRIDGE],
        },
    )

    def graph(self) -> nx.MultiDiGraph:
        graph = nx.MultiDiGraph()
        graph.add_nodes_from(["S", "T"])
        for i, edge in enumerate(self.links):
            graph.add_edge(edge.start, edge.end, key=i)
        return graph

    @model_validator(mode="after")
    def topology(self) -> Self:
        for i, edge in enumerate(self.links, 1):
            if edge.start == edge.end:
                raise ValueError(f"Pipe {i} must connect two different nodes.")
            if self.roughness / edge.diameter > 0.05:
                raise ValueError(f"Pipe {i} has relative roughness above 0.05.")
        if not nx.is_weakly_connected(self.graph()):
            raise ValueError("Disconnected network. Connect every pipe, supply S and outlet T.")
        return self


@dataclass
class Law:
    """Flow and its pressure derivative. The transition segment is for iteration only."""

    area: float
    linear: float
    h2: float
    h4: float
    a: float
    b: float
    c: float

    @classmethod
    def build(cls, p: Network, edge: Link) -> Self:
        d = edge.diameter
        rel = p.roughness / d
        area = pi * d * d / 4
        speed2 = 2000 * p.viscosity / (p.density * d)
        linear = area * d**2 / (32 * p.viscosity * edge.length)
        h2 = speed2 * area / linear
        factor, _ = colebrook(4000, rel)
        c = 2 * d / (p.density * edge.length)
        h4 = factor * (2 * speed2) ** 2 / c
        return cls(area, linear, h2, h4, rel / 3.7, 2.51 * p.viscosity / (p.density * d), c)

    def evaluate(self, drop: float) -> tuple[float, float]:
        h = abs(drop)
        if h <= self.h2:
            return self.linear * drop, self.linear
        if h < self.h4:
            slope = self.linear * self.h2 / (self.h4 - self.h2)
            return copysign(self.linear * self.h2 + slope * (h - self.h2), drop), slope
        # w = speed * sqrt(f). Substituting into Colebrook eliminates the inner root.
        w = sqrt(self.c * h)
        z = self.a + self.b / w
        y = -2 * log10(z)
        slope = self.area * (w * y + 2 * self.b / (z * log(10))) / (2 * h)
        return copysign(self.area * w * y, drop), slope


def balance(
    p: Network, laws: list[Law], context: Context
) -> tuple[dict[str, float], np.ndarray, np.ndarray, int]:
    graph = p.graph()
    nodes = ["S", "T", *sorted(set(graph) - {"S", "T"})]
    edges = [(e.start, e.end, i) for i, e in enumerate(p.links)]
    # Positive columns point out of a node, following the entered pipe orientation.
    B = -nx.incidence_matrix(graph, nodelist=nodes, edgelist=edges, oriented=True).toarray()
    interior = B[2:]
    pressure = np.zeros(len(nodes))
    pressure[0] = p.pressure
    # Start with pipe secant conductances at the full pressure difference.
    g = np.array([law.evaluate(p.pressure)[0] / p.pressure for law in laws])
    if len(interior):
        pressure[2:] = np.linalg.solve(
            (interior * g) @ interior.T, -interior @ (g * (pressure @ B))
        )

    def evaluate(heads: np.ndarray) -> tuple[np.ndarray, np.ndarray, np.ndarray]:
        pairs = [law.evaluate(float(dp)) for law, dp in zip(laws, heads @ B, strict=True)]
        flows, slopes = np.asarray(pairs).T
        return flows, slopes, B @ flows

    for iteration in range(41):
        context.check()
        q, derivative, residual = evaluate(pressure)
        error = np.linalg.norm(residual[2:])
        if error <= 1e-11 * np.max(abs(q)) and residual[0] > 0:
            # Suppress roundoff on balanced cross-links without masking appreciable flow.
            quiet = (abs(pressure @ B) <= 8 * ulp(p.pressure)) & (abs(q) <= 1e-13 * np.max(abs(q)))
            q[quiet] = 0.0
            return dict(zip(nodes, pressure.tolist(), strict=True)), q, B @ q, iteration
        if iteration == 40:
            break
        step = np.linalg.solve((interior * derivative) @ interior.T, residual[2:])
        # Damping prevents overshoot when a pipe changes direction.
        trial = pressure.copy()
        for k in range(20):
            trial[2:] = pressure[2:] - step / (2**k)
            if np.linalg.norm(evaluate(trial)[2][2:]) < error:
                pressure = trial
                break
        else:
            break
    raise ValueError("Flow balance did not converge. Check extreme lengths and diameters.")


def solve(p: Network, context: Context) -> Result:
    context.check()
    laws = [Law.build(p, e) for e in p.links]
    heads, flows, residual, iterations = balance(p, laws, context)
    branches = []
    curves = []
    short = []
    for i, (e, law, q) in enumerate(zip(p.links, laws, flows, strict=True), 1):
        drop = heads[e.start] - heads[e.end] if q else 0.0
        speed = q / law.area
        re = p.density * abs(speed) * e.diameter / p.viscosity
        if 2000 * (1 + 1e-10) < re < 4000 * (1 - 1e-10):
            raise ValueError(
                f"Pipe {i} is in transition (Re ≈ {re:.1f}). Change supply Δp or geometry for Re ≤ 2000 or ≥ 4000."
            )
        if re > 1e7 or abs(speed) > 100:
            raise ValueError(f"Pipe {i} exceeds Re 10⁷ or 100 m/s. Reduce supply pressure.")
        if speed == 0:
            factor = None
        elif re < 3000:
            factor = 64 / re
        else:
            factor, _ = colebrook(re, p.roughness / e.diameter)
        if e.length / e.diameter < (0.05 * re if re < 3000 else 60):
            short.append(str(i))
        branches.append(Branch(flow=q, speed=speed, reynolds=re, loss=drop, factor=factor))
        curves.append(
            Curve(
                title=f"Pipe {i} · {e.start} → {e.end}",
                x_label="Distance",
                x_unit="m",
                y_label="Total pressure",
                y_unit="Pa",
                x=np.linspace(0, e.length, 41).tolist(),
                y=np.linspace(heads[e.start], heads[e.end], 41).tolist(),
            )
        )
    total = residual[0]
    power = total * p.pressure
    wasted = sum(e.flow * e.loss for e in branches)
    return Result(
        metrics=[
            Metric(label="Supply flow", value=total, unit="m³/s"),
            Metric(label="Pressure drop", value=p.pressure, unit="Pa"),
            Metric(label="Hydraulic power", value=power, unit="W"),
            Metric(label="Max speed", value=max(abs(b.speed) for b in branches), unit="m/s"),
            Metric(label="Max Reynolds", value=max(b.reynolds for b in branches), unit="1"),
        ],
        diagnostics=[
            Metric(
                label="Junction residual", value=np.max(abs(residual[2:]), initial=0.0), unit="m³/s"
            ),
            Metric(label="Flow imbalance", value=abs(total + residual[1]), unit="m³/s"),
            Metric(label="Power imbalance", value=abs(wasted - power), unit="W"),
            Metric(label="Newton steps", value=iterations, unit="1"),
        ],
        curves=curves,
        network=Hydraulics(pressures=heads, branches=branches),
        warnings=["Check entrance length for short pipes " + ", ".join(short) + "."]
        if short
        else [],
    )


def verify() -> list[Evidence]:
    # At 70 Pa the bridge has junction pressures 40 and 30 Pa. With 20 mm
    # bores, the Hagen–Poiseuille flow per Pa/m is pi / 800000.
    check = []
    for title, links, gradient in [
        ("Series", BRIDGE[:2], 70 / 30),
        (
            "Parallel",
            [Link(start="S", end="T", length=size, diameter=0.02) for size in [10, 20]],
            10.5,
        ),
        ("Bridge", BRIDGE, 5.0),
    ]:
        p = Network(pressure=70, density=1000, viscosity=0.001, roughness=0, links=links)
        r = solve(p, Context(inf))
        check.append(
            Evidence(
                reference=title,
                error=abs(r.metrics[0].value - gradient * pi / 800000),
                tolerance=1e-14,
                unit="m³/s",
            )
        )
    # Prescribe 1/sqrt(f) = 5 at Re = 100000. Two equal pipes in series,
    # each at 5 m/s, require 2 * (1/25) * 500 * 1000 * 25/2 Pa.
    roughness = 0.02 * 3.7 * (10**-2.5 - 2.51 * 5 / 100000)
    pair = [BRIDGE[0], Link(start="A", end="T", length=10, diameter=0.02)]
    turbo = Network(pressure=500000, density=1000, viscosity=0.001, roughness=roughness, links=pair)
    actual = solve(turbo, Context(inf)).metrics[0].value
    check.append(
        Evidence(
            reference="Turbulent pair", error=abs(actual - pi / 2000), tolerance=1e-13, unit="m³/s"
        )
    )
    return check


plugin = Solver(
    "network",
    "1.0.0",
    "Fluid mechanics",
    "Pipe network",
    "Water bridge",
    "Nodal pressure",
    "Σ Q = 0 at junctions. Δp = f (L/D) ρ U|U|/2. Q = πD²U/4. Darcy f uses 64/Re or Colebrook.",
    "Steady incompressible Newtonian flow in horizontal circular pipes. Fixed total pressures at S and T. Ideal lossless junctions. No pumps, fittings or elevation changes. Transitional flow is excluded.",
    "S is the supply, T the zero total-pressure reference. The entered order sets the sign of flow, speed and pressure drop. Negative values indicate reverse flow. Relative pressure cannot establish cavitation safety.",
    Network,
    solve,
    verify,
)
