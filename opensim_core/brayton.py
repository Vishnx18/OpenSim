from math import inf, log
from typing import Self

import numpy as np
from pydantic import model_validator

from .sdk import Context, Curve, Evidence, Metric, Result, Solver, Strict, number


class Cycle(Strict):
    ratio: float = number("Pressure ratio", "Cycle", "", 8, 1.01, 100)
    pressure: float = number("Inlet pressure", "Cycle", "Pa", 100000, 1000, 1e7)
    k: float = number("Heat ratio k", "Properties", "", 1.4, 1.2, 1.5)
    cp: float = number("Specific heat cp", "Properties", "J/(kg·K)", 1005, 800, 2000)
    cold: float = number("Minimum temp.", "Boundary conditions", "K", 300, 100, 1500)
    hot: float = number("Maximum temp.", "Boundary conditions", "K", 1400, 200, 4000)

    @model_validator(mode="after")
    def compatible(self) -> Self:
        if not 280 <= self.cp * (self.k - 1) / self.k <= 295:
            raise ValueError(
                "Incompatible air properties. Require R = cp(k−1)/k between 280 and 295 J/(kg·K)."
            )
        if self.cold * self.ratio ** ((self.k - 1) / self.k) >= self.hot - 1e-6:
            raise ValueError(
                "Increase maximum temperature or reduce pressure ratio. Heating requires T3 > T2."
            )
        return self


def solve(p: Cycle, context: Context) -> Result:
    a = (p.k - 1) / p.k
    cp = p.cp
    factor = p.ratio**a
    t1, t3 = p.cold, p.hot
    t2, t4 = t1 * factor, t3 / factor
    p1, p2 = p.pressure, p.pressure * p.ratio
    r = cp * a
    wc, wt = cp * (t2 - t1), cp * (t3 - t4)
    qin, qout = cp * (t3 - t2), cp * (t4 - t1)
    net = wt - wc
    ds = cp * log(t3 / t2)
    states = [
        {"T_K": t, "p_Pa": pressure, "v_m3_kg": r * t / pressure, "s_J_kgK": s}
        for t, pressure, s in [(t1, p1, 0.0), (t2, p2, 0.0), (t3, p2, ds), (t4, p1, ds)]
    ]
    pressure_path = np.concatenate(
        [np.geomspace(p1, p2, 41), np.full(40, p2), np.geomspace(p2, p1, 41)[1:], np.full(40, p1)]
    )

    def ramp(start: float, end: float) -> list[float]:
        return np.linspace(start, end, 41)[1:].tolist()

    ts = [t1] + ramp(t1, t2) + ramp(t2, t3) + ramp(t3, t4) + ramp(t4, t1)
    # Parameterize the two isentropes by pressure.
    ts[:41] = (t1 * (pressure_path[:41] / p1) ** a).tolist()
    ts[80:121] = (t3 * (pressure_path[80:121] / p2) ** a).tolist()
    entropy = cp * np.log(np.array(ts) / t1) - r * np.log(pressure_path / p1)
    context.check()
    return Result(
        states=states,
        metrics=[Metric(label="Thermal efficiency", value=100 * net / qin, unit="%")]
        + [
            Metric(label=name, value=value, unit="J/kg")
            for name, value in [
                ("Net work", net),
                ("Compressor input", wc),
                ("Turbine output", wt),
                ("Heat added", qin),
                ("Heat rejected", qout),
            ]
        ],
        diagnostics=[
            Metric(label="First law residual", value=abs(qin - qout - net), unit="J/kg"),
            Metric(label="Efficiency error", value=abs(net / qin - (1 - 1 / factor)), unit="1"),
        ],
        warnings=["Constant specific heats are an idealization, especially at high temperatures."],
        curves=[
            Curve(
                title="T–s diagram",
                x_label="Specific entropy",
                x_unit="J/(kg·K)",
                x=entropy.tolist(),
                y_label="Temperature",
                y_unit="K",
                y=ts,
            ),
            Curve(
                title="P–v diagram",
                x_label="Specific volume",
                x_unit="m³/kg",
                x=(r * np.array(ts) / pressure_path).tolist(),
                y_label="Pressure",
                y_unit="Pa",
                y=pressure_path.tolist(),
            ),
        ],
    )


def verify() -> list[Evidence]:
    # r = 2^(7/2) doubles the absolute temperature for k=1.4.
    c = Cycle(ratio=2**3.5, pressure=100000.0, k=1.4, cp=1005.0, cold=300.0, hot=1400.0)
    out = solve(c, Context(inf))
    return [
        Evidence(
            reference="2× compression temperature",
            error=abs(out.metrics[0].value - 50),
            tolerance=1e-9,
            unit="%",
        ),
        Evidence(
            reference="Net work at 50% efficiency",
            error=abs(out.metrics[1].value - 402000),
            tolerance=1e-6,
            unit="J/kg",
        ),
    ]


plugin = Solver(
    "brayton",
    "1.0.0",
    "Thermodynamics",
    "Ideal Brayton cycle",
    "Air-standard cycle",
    "Ideal gas relations",
    "a = (k−1)/k · T₂/T₁ = T₃/T₄ = rₚᵃ · η = 1 − rₚ⁻ᵃ · R = cp a. Absolute temperatures in K.",
    "Ideal air with constant specific heats. Isentropic compressor and turbine, constant-pressure heat exchange. No losses. Closed form, 40 intervals per path.",
    "s₁ = 0. s = cp ln(T/T₁) − R ln(p/p₁). Heat and work listed as positive specific amounts, not power. Net work = turbine output − compressor input.",
    Cycle,
    solve,
    verify,
)
