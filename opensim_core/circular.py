"""Geometric and result conventions shared by axisymmetric analytical models."""

from math import pi
from typing import Self

import numpy as np
from pydantic import model_validator

from .sdk import Curve, Evidence, Metric, Strict, number


class Annulus(Strict):
    inner: float = number("Inner radius", "Circular geometry", "m", 0.02, 1e-5, 5)
    outer: float = number("Outer radius", "Circular geometry", "m", 0.04, 1e-4, 10)
    length: float = number("Length", "Circular geometry", "m", 0.25, 1e-4, 100)

    @model_validator(mode="after")
    def dimensions(self) -> Self:
        if self.inner >= self.outer:
            raise ValueError("Outer radius must exceed inner radius.")
        if (self.outer - self.inner) < 0.001 * self.outer:
            raise ValueError("The wall or gap must be at least 0.1% of the outer radius.")
        return self

    def radii(self) -> np.ndarray:
        return np.linspace(self.inner, self.outer, 101)

    def area(self) -> float:
        return pi * (self.outer**2 - self.inner**2)


def profile(name: str, unit: str, x: np.ndarray, y: np.ndarray, *, axial: bool = False) -> Curve:
    return Curve(
        title=name,
        x_label="Position" if axial else "Radius",
        x_unit="m",
        x=x.tolist(),
        y_label=name,
        y_unit=unit,
        y=y.tolist(),
    )


def metric(label: str, value: float, unit: str) -> Metric:
    return Metric(label=label, value=float(value), unit=unit)


def check(reference: str, error: float, tolerance: float, unit: str) -> Evidence:
    return Evidence(reference=reference, error=abs(float(error)), tolerance=tolerance, unit=unit)
