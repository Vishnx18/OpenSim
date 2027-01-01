"""Exposed finite-volume faces. A positive boundary rate leaves the solid."""

from dataclasses import dataclass
from typing import Literal

import numpy as np
from pydantic import Field

from .sdk import FilmSurface, Strict


class Film(Strict):
    section: int = Field(ge=1, le=8)
    face: Literal["-X", "+X", "-Y", "+Y", "-Z", "+Z"]
    h: float = Field(ge=0.1, le=100000, description="Film coefficient in W/(m²·K)")
    ambient: float = Field(ge=1, le=3000, description="Fluid temperature in K")


@dataclass(frozen=True)
class Boundary:
    cells: np.ndarray
    area: np.ndarray
    g: np.ndarray
    target: float
    axis: int
    sign: int
    film: Film | None = None

    def report(self, power: np.ndarray) -> FilmSurface:
        if self.film is None:
            raise ValueError("A fixed end has no film.")
        flux = power / self.area
        temperature = self.target + flux / self.film.h
        return FilmSurface(
            section=self.film.section,
            face=self.film.face,
            area=float(self.area.sum()),
            power=float(power.sum()),
            mean_temperature=float(np.average(temperature, weights=self.area)),
            cells=self.cells.tolist(),
            areas=self.area.tolist(),
            temperature=temperature.tolist(),
            flux=flux.tolist(),
        )


def boundaries(
    ends: tuple[float | None, float | None],
    films: list[Film],
    lookup: np.ndarray,
    cells: np.ndarray,
    ids: np.ndarray,
    sizes: np.ndarray,
    volume: np.ndarray,
    coefficient: np.ndarray,
) -> list[Boundary]:
    """Missing neighbours include cavities and steps, never occupied contact faces."""
    result = []
    for i, target in enumerate(ends):
        if target is not None:
            at = np.flatnonzero(cells[:, 0] == i * (lookup.shape[0] - 1))
            area = volume[at] / sizes[at, 0]
            g = 2 * coefficient[at] * volume[at] / sizes[at, 0] ** 2
            result.append(Boundary(at, area, g, target, 0, 2 * i - 1))
    if films:
        padded = np.pad(lookup, 1, constant_values=-1)
        for film in films:
            axis = "XYZ".index(film.face[1])
            sign = 1 if film.face[0] == "+" else -1
            at = np.flatnonzero(ids == film.section - 1)
            neighbours = cells[at] + 1
            neighbours[:, axis] += sign
            at = at[padded[tuple(neighbours.T)] < 0]
            if not len(at):
                raise ValueError(f"No exposed faces on section {film.section} {film.face}.")
            area = volume[at] / sizes[at, axis]
            g = area / (sizes[at, axis] / (2 * coefficient[at]) + 1 / film.h)
            result.append(Boundary(at, area, g, film.ambient, axis, sign, film))
    return result
