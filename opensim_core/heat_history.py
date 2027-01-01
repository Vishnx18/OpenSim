"""Implicit time integration on the assembled thermal conductance matrix."""

import numpy as np
from pydantic import Field
from scipy.sparse import csr_matrix, diags
from scipy.sparse.linalg import splu

from .sdk import CellField, Context, Curve, HeatFrame, HeatHistory, Metric, Result, Strict, Volume
from .surfaces import Boundary


class Stage(Strict):
    duration: float = Field(ge=0.001, le=86400, description="Seconds")
    steps: int = Field(ge=1, le=160)
    factor: float = Field(ge=-1, le=1, description="Fraction of rated voltage or manual watts")


def integrate(
    ctx: Context,
    grid: Volume,
    schedule: list[Stage],
    initial: float,
    matrix: csr_matrix,
    boundaries: list[Boundary],
    masses: np.ndarray,
    cp: np.ndarray,
    volume: np.ndarray,
    generation: np.ndarray,
    watts: np.ndarray,
    diagnostics: list[Metric],
) -> Result:
    # Solve for temperature relative to the initial state to avoid subtracting
    # large, nearly equal absolute energies on small time steps.
    capacity = masses * cp
    ambient = np.zeros_like(capacity)
    for b in boundaries:
        ambient[b.cells] += b.g * (b.target - initial)
    dc = grid.joule
    theta = np.zeros_like(capacity)
    frames: list[HeatFrame] = []
    time = energy_in = energy_out = worst = residual = 0.0
    minimum = initial
    maximum = initial
    total_capacity = capacity.sum()

    def save(stage: int, factor: float, power: float, outward: float) -> None:
        nonlocal minimum, maximum
        values = theta + initial
        minimum = min(minimum, float(values.min()))
        maximum = max(maximum, float(values.max()))
        stored = float(capacity @ theta)
        frames.append(
            HeatFrame(
                time=time,
                stage=stage,
                factor=factor,
                generated=power,
                outward=outward,
                stored=stored,
                peak=values.max(),
                mean=initial + stored / total_capacity,
                temperature=values.tolist(),
            )
        )

    save(0, 0, 0, -float(ambient.sum()))
    previous_dt = None
    factorization = None
    source = np.zeros_like(volume)
    try:
        for index, stage in enumerate(schedule, 1):
            dt = stage.duration / stage.steps
            diagonal = capacity / dt
            # Retain at most one sparse factorization, even with eight different steps.
            if dt != previous_dt or factorization is None:
                ctx.check()
                factorization = splu((matrix + diags(diagonal)).tocsc())
                previous_dt = dt
            scale = stage.factor**2 if dc else stage.factor
            source = generation * scale
            cell_watts = source * volume
            power = float(cell_watts.sum())
            start = time
            for step in range(1, stage.steps + 1):
                ctx.check()
                previous = theta
                load = diagonal * previous + ambient + cell_watts
                theta = factorization.solve(load)
                if not np.isfinite(theta).all() or theta.min() + initial < 1 - 1e-7:
                    raise ValueError("The transient solution failed the temperature check.")
                if theta.max() + initial > 3000 + 1e-8:
                    raise ValueError("A cell exceeds 3000 K. Reduce heating or increase cooling.")
                outward = absolute = 0.0
                for b in boundaries:
                    flux = b.g * (theta[b.cells] - (b.target - initial))
                    outward += float(flux.sum())
                    absolute += float(np.abs(flux).sum())
                storage = diagonal * (theta - previous)
                balance = abs(float(storage.sum()) + outward - power)
                local = np.max(np.abs(matrix @ theta + storage - ambient - cell_watts))
                # Absolute roundoff floor for steps approaching equilibrium.
                denom = max(1.0, power + absolute + float(np.abs(storage).sum()))
                worst = max(worst, balance / denom)
                residual = max(residual, float(local) / denom)
                if max(worst, residual) > 1e-7:
                    raise ValueError(
                        "Time step failed energy conservation. Check the time and material scales."
                    )
                time = start + step * dt
                energy_in += power * dt
                energy_out += outward * dt
                save(index, stage.factor, power, outward)

    finally:
        # A failed request can retain its traceback after the worker exits.
        # Release SuperLU on the thread that created it, including on errors.
        del factorization

    final = frames[-1]
    hottest = max(frames, key=lambda f: f.peak)
    error = abs(energy_in - energy_out - final.stored)
    if error > 1e-7 * max(1, energy_in, abs(energy_out), abs(final.stored)):
        raise ValueError("Stored energy differs from integrated net power. Check the time scale.")
    grid.history = HeatHistory(
        frames=frames,
        minimum=minimum,
        maximum=maximum,
        nominal_generation=generation.tolist(),
        nominal_watts=watts.tolist(),
    )
    # Volume export contains the final state. The run retains the nominal
    # DC solution separately so any frame can recover its actual watts.
    grid.fields[:0] = [
        CellField(label="Temperature", unit="K", values=final.temperature),
        CellField(label="Heat generation", unit="W/m³", values=source.tolist()),
        CellField(label="Specific heat", unit="J/(kg·K)", values=cp.tolist()),
    ]
    metrics = [
        Metric(label="Peak temperature", value=maximum, unit="K"),
        Metric(label="Time of peak", value=hottest.time, unit="s"),
        Metric(label="Final hottest cell", value=final.peak, unit="K"),
        Metric(label="Heat generated", value=energy_in, unit="J"),
        Metric(label="Net heat removed", value=energy_out, unit="J"),
        Metric(label="Stored energy change", value=final.stored, unit="J"),
        Metric(label="Mass", value=masses.sum(), unit="kg"),
    ]
    diagnostics.extend(
        [
            Metric(label="Time steps", value=len(frames) - 1, unit="1"),
            Metric(label="Heat capacity", value=total_capacity, unit="J/K"),
            Metric(label="Energy error", value=error, unit="J"),
            Metric(label="Max scaled balance error", value=worst, unit="1"),
            Metric(label="Max scaled cell residual", value=residual, unit="1"),
        ]
    )
    if dc:
        diagnostics.append(
            Metric(label="Relative DC power error", value=dc.relative_error, unit="1")
        )
    curves = []
    for key, label, unit in [
        ("peak", "Hottest cell", "K"),
        ("mean", "Capacity-weighted mean", "K"),
        ("generated", "Generated heat rate", "W"),
        ("outward", "Net outward heat rate", "W"),
        ("stored", "Stored energy change", "J"),
    ]:
        curves.append(
            Curve(
                title=label,
                x_label="Time",
                x_unit="s",
                x=[f.time for f in frames],
                y_label=label,
                y_unit=unit,
                y=[getattr(f, key) for f in frames],
            )
        )
    if dc:
        for label, rated, unit in [("Voltage", dc.voltage, "V"), ("Current", dc.current, "A")]:
            curves.append(
                Curve(
                    title=label,
                    x_label="Time",
                    x_unit="s",
                    x=[f.time for f in frames],
                    y_label=label,
                    y_unit=unit,
                    y=[rated * f.factor for f in frames],
                )
            )
    ctx.check()
    return Result(
        metrics=metrics,
        volume=grid,
        curves=curves,
        diagnostics=diagnostics,
        warnings=[
            "Rates apply over the preceding step. Time zero is before power is applied. VTU contains the final state. Refine the time steps and mesh to check peak temperatures."
        ],
    )
