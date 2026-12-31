"""Single-frequency forcing with a finite-time response even at zero damping."""

from math import atan2, ceil, hypot, inf, pi, sqrt, tau

import numpy as np
from pydantic import field_validator
from scipy.linalg import expm

from .sdk import Context, Curve, Evidence, Metric, Result, Solver, number
from .vibration import Oscillator


class Driven(Oscillator):
    displacement: float = number("Displacement", "Initial conditions", "m", 0, -10, 10)
    amplitude: float = number("Force amplitude", "Harmonic load", "N", 2, 1e-6, 1e6)
    frequency: float = number("Drive frequency", "Harmonic load", "Hz", 1.5, 1e-5, 1e6)

    @field_validator("damping")
    @classmethod
    def resolve_damping(cls, z: float) -> float:
        if 0 < z < 1e-8:
            raise ValueError("Choose zero damping or a damping ratio of at least 1e-8.")
        return z

    def intervals(self) -> int:
        return max(super().intervals(), ceil(40 * self.frequency * self.duration))


def solve(p: Driven, context: Context) -> Result:
    wn = sqrt(p.stiffness / p.mass)
    fn = wn / tau
    ratio = p.frequency / fn
    z = p.damping
    static = p.amplitude / p.stiffness
    count = p.intervals()
    t = np.linspace(0, p.duration, count + 1)
    # Nondimensional time wn*t. The last pair represents (F/k)(cos, sin).
    # This avoids cancellation between large forced and free terms near resonance.
    generator = np.array(
        [
            [0.0, 1.0, 0.0, 0.0],
            [-1.0, -2 * z, 1.0, 0.0],
            [0.0, 0.0, 0.0, -ratio],
            [0.0, 0.0, ratio, 0.0],
        ]
    )
    step = expm(generator * (wn * t[1]))
    history = np.empty((len(t), 4))
    history[0] = [p.displacement, p.velocity / wn, static, 0.0]
    for i in range(count):
        if i % 64 == 0:
            context.check()
        history[i + 1] = step @ history[i]
    x = history[:, 0]
    v = wn * history[:, 1]
    force = p.amplitude * np.cos(tau * p.frequency * t)
    acceleration = force / p.mass - 2 * z * wn * v - wn**2 * x
    metrics = [
        Metric(label="Natural frequency", value=fn, unit="Hz"),
        Metric(label="Frequency ratio", value=ratio, unit="1"),
        Metric(label="Sampled peak |x|", value=np.max(np.abs(x)), unit="m"),
    ]
    curves = [
        Curve(
            title=label,
            x_label="Time",
            x_unit="s",
            x=t.tolist(),
            y_label=label,
            y_unit=unit,
            y=values.tolist(),
        )
        for label, unit, values in [
            ("Displacement", "m", x),
            ("Velocity", "m/s", v),
            ("Acceleration", "m/s²", acceleration),
            ("Applied force", "N", force),
        ]
    ]
    warnings = []
    if z == 0:
        if ratio == 1:
            warnings.append(
                "At undamped resonance the response grows without bound. This plot covers only the requested duration."
            )
        else:
            warnings.append(
                "With zero damping the free component persists. There is no unique attracting steady response."
            )
    else:
        steady = static / hypot(1 - ratio**2, 2 * z * ratio)
        lag = atan2(2 * z * ratio, 1 - ratio**2)
        metrics.extend(
            [
                Metric(label="Steady amplitude", value=steady, unit="m"),
                Metric(label="Steady phase lag", value=lag, unit="rad"),
            ]
        )
        peak = sqrt(max(0.0, 1 - 2 * z * z))
        if peak > 0:
            metrics.append(Metric(label="Peak response at", value=peak * fn, unit="Hz"))
        if z * wn * p.duration < 5:
            warnings.append(
                "The time trace may still contain transients. The frequency response is the limiting harmonic amplitude."
            )
        # Include the exact peak and natural frequency in a sweep of 0–3 fn.
        ratios = np.unique(np.r_[np.linspace(0.0, 3.0, 601), peak, 1.0, min(3.0, ratio)])
        gain = static / np.hypot(1 - ratios**2, 2 * z * ratios)
        curves.append(
            Curve(
                title="Frequency response",
                x_label="Drive frequency",
                x_unit="Hz",
                y_label="Steady amplitude",
                y_unit="m",
                x=(fn * ratios).tolist(),
                y=gain.tolist(),
            )
        )
        curves.append(
            Curve(
                title="Steady response",
                x_label="Time",
                x_unit="s",
                y_label="Displacement",
                y_unit="m",
                x=t.tolist(),
                y=(steady * np.cos(tau * p.frequency * t - lag)).tolist(),
            )
        )
    return Result(
        metrics=metrics,
        curves=curves,
        diagnostics=[
            Metric(label="Sample interval", value=t[1], unit="s"),
            Metric(
                label="Drive error",
                value=np.max(np.abs(force - p.stiffness * history[:, 2])),
                unit="N",
            ),
        ],
        warnings=warnings,
    )


def verify() -> list[Evidence]:
    records = []
    # m=k=1, F=2. At omega=1 the resonant solution from rest is t sin(t).
    for label, z, frequency, expected in [
        ("Undamped resonance", 0.0, 1 / tau, pi / 2),
        ("Off-resonance from rest", 0.0, 2 / tau, 2 / 3),
        ("Damped harmonic amplitude", 0.25, 1 / tau, 4.0),
    ]:
        p = Driven(
            mass=1,
            stiffness=1,
            damping=z,
            displacement=0,
            velocity=0,
            duration=pi / 2,
            amplitude=2,
            frequency=frequency,
        )
        out = solve(p, Context(inf))
        actual = out.metrics[3].value if z else out.curves[0].y[-1]
        records.append(
            Evidence(reference=label, error=abs(actual - expected), tolerance=1e-11, unit="m")
        )
    return records


plugin = Solver(
    "forced",
    "1.0.0",
    "Vibrations",
    "Forced vibration",
    "Harmonic drive",
    "Matrix exponential",
    "m x″ + 2ζmωₙ x′ + k x = F cos(2πft). For r = f/fₙ, X = (F/k) / √[(1−r²)² + (2ζr)²].",
    "Linear spring, viscous damping and one moving mass. Cosine loading starts at maximum positive force. A constant state transition includes the initial conditions and drive. No travel stops or nonlinearities.",
    "Rightward displacement and force are positive. The sampled peak covers the time window. For ζ > 0 the frequency response spans 0–3 times the natural frequency, independent of initial conditions. Phase lag is in radians.",
    Driven,
    solve,
    verify,
)
