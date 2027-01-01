"""Joined prismatic sections. Volume integration and conservative scalar transport."""

from typing import Any, Literal, Self

import numpy as np
from pydantic import Field, model_validator
from pydantic_core import to_jsonable_python
from scipy.ndimage import label as components
from scipy.sparse import coo_matrix
from scipy.sparse.linalg import spsolve

from .heat_history import Stage, integrate
from .sdk import (
    CellField,
    ContactFace,
    Context,
    Curve,
    Evidence,
    JouleHeating,
    Metric,
    Result,
    Solver,
    Strict,
    ThermalInterface,
    Volume,
    choice,
    number,
)
from .solid_stress import ELASTIC, stress
from .surfaces import Film, boundaries

# Profiles are read from bottom to top (+y), then left to right (+z).
# Every pair shares a connected contact patch on the bottom row.
PROFILES = {
    "Block": ["1111", "1111", "1111", "1111"],
    "Tube": ["1111", "1001", "1001", "1111"],
    "Channel": ["1111", "1001", "1001", "1001"],
    "I-beam": ["1111", "0110", "0110", "1111"],
    "Angle": ["1111", "1000", "1000", "1000"],
    "Step": ["1111", "1111", "0000", "0000"],
}
# Rounded teaching examples. Cases retain the actual constants used.
MATERIALS = {
    "Copper": {"density": 8960.0, "k": 400.0, "sigma": 58e6},
    "Aluminium": {"density": 2700.0, "k": 205.0, "sigma": 35e6},
    "Steel": {"density": 7850.0, "k": 50.0, "sigma": 6e6},
    "Brass": {"density": 8500.0, "k": 110.0, "sigma": 15e6},
    "Titanium": {"density": 4500.0, "k": 22.0, "sigma": 2.4e6},
    "Nichrome": {"density": 8400.0, "k": 11.0, "sigma": 909000.0},
    "Stainless 304": {"density": 8000.0, "k": 16.2, "sigma": 1.39e6},
    "Nickel": {"density": 8900.0, "k": 91.0, "sigma": 14.3e6},
    "Zinc": {"density": 7140.0, "k": 116.0, "sigma": 16.9e6},
    "Tungsten": {"density": 19300.0, "k": 174.0, "sigma": 18.2e6},
    "Silver": {"density": 10490.0, "k": 429.0, "sigma": 63e6},
    "Bronze": {"density": 8800.0, "k": 60.0, "sigma": 7.5e6},
    "Iron": {"density": 7870.0, "k": 80.0, "sigma": 10e6},
    "Magnesium": {"density": 1740.0, "k": 156.0, "sigma": 22.6e6},
}

SPECIFIC_HEAT = {
    "Copper": 385,
    "Aluminium": 900,
    "Steel": 470,
    "Brass": 380,
    "Titanium": 523,
    "Nichrome": 450,
    "Stainless 304": 500,
    "Nickel": 444,
    "Zinc": 388,
    "Tungsten": 134,
    "Silver": 235,
    "Bronze": 380,
    "Iron": 449,
    "Magnesium": 1020,
}


class Part(Strict):
    length: float = Field(ge=0.005, le=1.0)
    profile: Literal["Block", "Tube", "Channel", "I-beam", "Angle", "Step", "Custom"]
    mask: str | None = Field(default=None, pattern="^[01]{16}$")
    material: Literal[
        "Copper",
        "Aluminium",
        "Steel",
        "Brass",
        "Titanium",
        "Nichrome",
        "Stainless 304",
        "Nickel",
        "Zinc",
        "Tungsten",
        "Silver",
        "Bronze",
        "Iron",
        "Magnesium",
        "Custom",
    ]
    density: float = Field(ge=1, le=30000)
    k: float = Field(ge=0.1, le=1000)
    sigma: float = Field(ge=1e4, le=1e8)
    young: float | None = Field(default=None, ge=1e7, le=1e12)
    poisson: float | None = Field(default=None, ge=0, le=0.45)
    expansion: float | None = Field(default=None, ge=0, le=0.001)
    strength: float | None = Field(default=None, ge=1e4, le=1e10)
    cp: float | None = Field(default=None, ge=1, le=20000, description="Specific heat in J/(kg·K)")
    power: float | None = Field(default=None, ge=0, le=1e6, description="Internal heating in W")

    def face(self) -> np.ndarray:
        cells = self.mask if self.mask is not None else "".join(PROFILES[self.profile])
        return (np.array(list(cells)) == "1").reshape(4, 4)

    @model_validator(mode="after")
    def check_section(self) -> Self:
        if (self.profile == "Custom") != (self.mask is not None):
            raise ValueError(
                "Only a custom profile takes a 16-cell mask. Supply one for each custom shape."
            )
        if self.mask is not None and components(self.face())[1] != 1:
            raise ValueError("Make a single connected section. Link filled squares along edges.")
        if self.material != "Custom" and any(
            getattr(self, key) != v for key, v in MATERIALS[self.material].items()
        ):
            raise ValueError("Choose Custom for edited material properties.")
        return self


def part(name: str, profile: str, length: float = 0.12) -> Part:
    return Part.model_validate(
        dict(material=name, profile=profile, length=length, **MATERIALS[name])
    )


def layout(*items: Part) -> Any:
    return Field(
        title="Sections",
        min_length=1,
        max_length=8,
        json_schema_extra={
            "group": "Assembly",
            "unit": "SI",
            "example": [p.model_dump(exclude_none=True) for p in items],
            "profiles": to_jsonable_python(PROFILES),
            "materials": to_jsonable_python(MATERIALS),
            "capacities": to_jsonable_python(SPECIFIC_HEAT),
            "elastic": to_jsonable_python(ELASTIC),
        },
    )


class Assembly(Strict):
    parts: list[Part] = layout(part("Copper", "Block"), part("Aluminium", "Channel"))
    width: float = number("Width · Z", "Envelope", "m", 0.08, 0.005, 1)
    height: float = number("Height · Y", "Envelope", "m", 0.08, 0.005, 1)
    resolution: Literal["Coarse", "Medium", "Fine"] = choice(
        "Resolution", "Solver settings", "Medium"
    )

    @model_validator(mode="after")
    def proportions(self) -> Self:
        for i, p in enumerate(self.parts, 1):
            mechanical = [p.young, p.poisson, p.expansion, p.strength]
            if isinstance(self, Thermal) and self.support3d:
                if None in mechanical:
                    raise ValueError(f"Enter all mechanical properties on section {i}.")
            elif any(v is not None for v in mechanical):
                raise ValueError("Select structural analysis to use mechanical properties.")
            if p.cp is not None and not (isinstance(self, Thermal) and self.schedule):
                raise ValueError("Specific heat is only used with a time schedule.")
            if p.power is not None and not isinstance(self, Thermal):
                raise ValueError("Section heating is only available for 3D heat conduction.")
            if i > 1 and not np.any(p.face() & self.parts[i - 2].face()):
                raise ValueError(
                    f"Sections {i - 1} and {i} need a shared contact area. Align at least one filled square."
                )
            sizes = [self.height, self.width, p.length]
            if max(sizes) > 20 * min(sizes):
                raise ValueError(f"Section {i} needs length, width and height within a 20:1 ratio.")
        return self


class Contact(Strict):
    resistance: float = Field(ge=0, le=1, description="Area-specific resistance in m²·K/W")


class Thermal(Assembly):
    support3d: Literal["Sliding", "Clamped", "Restrained"] | None = Field(
        default=None,
        title="Left support",
        json_schema_extra={"group": "Solid mechanics", "unit": "", "example": "Sliding"},
    )
    stress_free: float | None = Field(
        default=None,
        ge=1,
        le=3000,
        title="Stress-free temperature",
        json_schema_extra={"group": "Solid mechanics", "unit": "K", "example": 293.15},
    )
    axial_force: float | None = Field(
        default=None,
        ge=-1e8,
        le=1e8,
        title="End force X",
        json_schema_extra={"group": "Solid mechanics", "unit": "N", "example": 0},
    )
    side_force: float | None = Field(
        default=None,
        ge=-1e8,
        le=1e8,
        title="End force Y",
        json_schema_extra={"group": "Solid mechanics", "unit": "N", "example": 0},
    )
    schedule: list[Stage] | None = Field(
        default=None,
        min_length=1,
        max_length=8,
        title="Heating schedule",
        json_schema_extra={
            "group": "Time study",
            "unit": "SI",
            "example": [
                {"duration": 120, "steps": 12, "factor": 1},
                {"duration": 180, "steps": 18, "factor": 0},
            ],
        },
    )
    initial: float | None = Field(
        default=None,
        ge=1,
        le=3000,
        title="Initial temperature",
        json_schema_extra={"group": "Time study", "unit": "K", "example": 293.15},
    )
    dc_voltage: float | None = Field(
        default=None,
        ge=-10,
        le=10,
        title="DC voltage",
        json_schema_extra={"group": "Assembly", "unit": "V", "example": 0.001},
    )
    contacts: list[Contact] | None = Field(
        default=None,
        title="Contact resistance",
        max_length=7,
        json_schema_extra={"group": "Assembly", "unit": "m²·K/W", "example": []},
    )
    films: list[Film] | None = Field(
        default=None,
        title="Surface cooling",
        max_length=48,
        json_schema_extra={"group": "Surface cooling", "unit": "SI", "example": []},
    )
    left: float | None = Field(
        default=None,
        ge=1,
        le=3000,
        title="Left temperature",
        json_schema_extra={"group": "End faces", "unit": "K", "example": 373.15},
    )
    right: float | None = Field(
        default=None,
        ge=1,
        le=3000,
        title="Right temperature",
        json_schema_extra={"group": "End faces", "unit": "K", "example": 293.15},
    )

    @model_validator(mode="after")
    def check_contacts(self) -> Self:
        if self.support3d is not None:
            if self.stress_free is None or self.schedule is not None:
                raise ValueError(
                    "Use a steady case and a stress-free temperature with structural analysis."
                )
            if self.side_force and self.support3d != "Clamped":
                raise ValueError("Select Clamped for a transverse force.")
            if self.axial_force and self.support3d == "Restrained":
                raise ValueError("Remove the axial force when restraining both ends.")
            if (
                sum(int(p.face().sum()) for p in self.parts)
                * {"Coarse": 4, "Medium": 32, "Fine": 108}[self.resolution]
                > 1600
            ):
                raise ValueError(
                    "Structural analysis supports at most 1600 cells. Reduce the resolution."
                )
        elif any(v is not None for v in [self.axial_force, self.side_force, self.stress_free]):
            raise ValueError(
                "Select a structural support to use forces or a stress-free temperature."
            )
        if (self.schedule is None) != (self.initial is None):
            raise ValueError("Set an initial temperature together with a time schedule.")
        if self.schedule:
            if any(p.cp is None for p in self.parts):
                raise ValueError("Provide specific heat in J/(kg·K) for every section.")
            if self.dc_voltage is None and any(stage.factor < 0 for stage in self.schedule):
                raise ValueError("Use a nonnegative fraction for manual heating.")
            count = sum(stage.steps for stage in self.schedule)
            if count > 160:
                raise ValueError("Use at most 160 time steps across all stages.")
            cells = (
                sum(int(p.face().sum()) for p in self.parts)
                * {"Coarse": 4, "Medium": 32, "Fine": 108}[self.resolution]
            )
            if cells > 4096 or cells * (count + 1) > 240000:
                raise ValueError(
                    "Time study too large. Reduce resolution or step count (4096 cells and 240000 saved values maximum)."
                )
        if self.dc_voltage is not None and any(part.power is not None for part in self.parts):
            raise ValueError(
                "Choose DC voltage or manual section heating. Remove the other source."
            )
        if self.contacts and len(self.contacts) != len(self.parts) - 1:
            raise ValueError("Provide one contact resistance per join, ordered from left to right.")
        seen = set()
        for film in self.films or []:
            key = (film.section, film.face)
            if key in seen:
                raise ValueError(f"Only one film is allowed on section {film.section} {film.face}.")
            seen.add(key)
            i = film.section - 1
            if i >= len(self.parts):
                raise ValueError(
                    f"Section {film.section} does not exist. Choose an existing section."
                )
            if film.face[1] == "X":
                j = i + (1 if film.face == "+X" else -1)
                if 0 <= j < len(self.parts) and not np.any(
                    self.parts[i].face() & ~self.parts[j].face()
                ):
                    raise ValueError(
                        f"No exposed faces on section {film.section} {film.face}. Choose a ledge or side."
                    )
        for end_key, value, name in [
            ((1, "-X"), self.left, "left"),
            ((len(self.parts), "+X"), self.right, "right"),
        ]:
            if (end_key in seen) == (value is not None):
                raise ValueError(
                    f"Use either a fixed {name} temperature or a film on the {name} end."
                )
        return self


class Electric(Assembly):
    parts: list[Part] = layout(part("Brass", "Tube"), part("Copper", "Block"))
    voltage: float = number("Left voltage", "End faces", "V", 0.001, -10, 10)


class Mass(Assembly):
    parts: list[Part] = layout(
        part("Steel", "Block", 0.06), part("Titanium", "I-beam"), part("Brass", "Step", 0.06)
    )


def geometry(p: Assembly) -> Volume:
    n = {"Coarse": 4, "Medium": 8, "Fine": 12}[p.resolution]
    x = [0.0]
    masks = []
    for sec in p.parts:
        x.extend(np.linspace(x[-1], x[-1] + sec.length, n + 1)[1:].tolist())
        face = sec.face()
        masks.append(np.broadcast_to(np.kron(face, np.ones((n // 4, n // 4), bool)), (n, n, n)))
    cells = np.argwhere(np.concatenate(masks))
    return Volume(
        x=x,
        y=np.linspace(0, p.height, n + 1).tolist(),
        z=np.linspace(0, p.width, n + 1).tolist(),
        cells=cells.tolist(),
        parts=(cells[:, 0] // n).tolist(),
        fields=[],
    )


def measure(name: str, value: float, unit: str) -> Metric:
    return Metric(label=name, value=float(value), unit=unit)


def profile(grid: Volume, label: str, unit: str, values: np.ndarray, total: bool = False) -> Curve:
    ids = np.asarray(grid.cells)[:, 0]
    y = np.bincount(ids, weights=values)
    if not total:
        y /= np.bincount(ids)
    return Curve(
        title=label,
        x_label="Axial position",
        x_unit="m",
        y_label=label,
        y_unit=unit,
        x=(np.asarray(grid.x[:-1]) + np.diff(grid.x) / 2).tolist(),
        y=y.tolist(),
    )


def interface_results(
    grid: Volume,
    cells: np.ndarray,
    ids: np.ndarray,
    axial: tuple[np.ndarray, np.ndarray, np.ndarray, np.ndarray],
    resistance: np.ndarray,
    half: np.ndarray,
    u: np.ndarray,
    expected: np.ndarray,
    scale: float,
    delta: float,
    right: float,
) -> list[ThermalInterface]:
    """Reconstruct both surface temperatures, excluding insulated ledges."""
    a, b, g, area = axial
    results = []
    cross = ids[a] != ids[b]
    for i, r in enumerate(resistance):
        patch = cross & (ids[a] == i)
        lo, hi = a[patch], b[patch]
        weights = area[patch]
        rate = g[patch] * (u[lo] - u[hi])
        net = float(rate.sum())
        imbalance = abs(net - expected[i]) / scale
        if not np.isfinite(imbalance) or imbalance > 1e-7:
            raise ValueError(f"Power balance failed at join {i + 1}. Reduce property contrast.")
        flux = delta * rate / weights
        left_t = right + delta * u[lo] - flux * half[lo]
        right_t = right + delta * u[hi] + flux * half[hi]
        # The constitutive drop avoids subtracting nearly equal surface temperatures.
        jump = flux * r
        faces = [
            ContactFace(y=y, z=z, left=t_left, right=t_right, jump=drop, flux=q)
            for (_, y, z), t_left, t_right, drop, q in zip(
                cells[lo].tolist(), left_t, right_t, jump, flux, strict=True
            )
        ]
        results.append(
            ThermalInterface(
                x=grid.x[cells[hi[0], 0]],
                area=float(weights.sum()),
                resistance=r,
                left=float(np.average(left_t, weights=weights)),
                right=float(np.average(right_t, weights=weights)),
                jump=float(np.average(jump, weights=weights)),
                power=delta * net,
                relative_imbalance=imbalance,
                faces=faces,
            )
        )
    return results


JOULE_FIELD = "Joule heating"


def solve(p: Assembly, ctx: Context) -> Result:
    drive = None
    if isinstance(p, Thermal) and p.dc_voltage is not None:
        electric_case = Electric(
            parts=[
                section.model_copy(
                    update={
                        "cp": None,
                        "young": None,
                        "poisson": None,
                        "expansion": None,
                        "strength": None,
                    }
                )
                for section in p.parts
            ],
            width=p.width,
            height=p.height,
            resolution=p.resolution,
            voltage=p.dc_voltage,
        )
        drive = solve_solid(electric_case, ctx).volume
        if drive is None or drive.joule is None:
            raise ValueError("DC losses are missing.")
        if max(drive.joule.section_power) > 1e6:
            raise ValueError("DC heating exceeds 1 MW in a section. Lower the DC voltage.")
    result = solve_solid(p, ctx, drive)
    if isinstance(p, Thermal) and p.support3d:
        return stress(p, result, ctx)
    return result


def solve_solid(p: Assembly, ctx: Context, drive: Volume | None = None) -> Result:
    ctx.check()
    grid = geometry(p)
    ids = np.asarray(grid.parts)
    cells = np.asarray(grid.cells)
    faces = [np.asarray(axis) for axis in (grid.x, grid.y, grid.z)]
    sizes = np.column_stack([np.diff(axis)[cells[:, d]] for d, axis in enumerate(faces)])
    centers = np.column_stack([axis[cells[:, d]] for d, axis in enumerate(faces)]) + sizes / 2
    volume = sizes.prod(axis=1)
    rho = np.array([s.density for s in p.parts])[ids]
    masses = rho * volume
    mass = float(masses.sum())
    grid.fields.append(CellField(label="Density", unit="kg/m³", values=rho.tolist()))
    diagnostics = [
        measure("Cells", len(ids), "1"),
        measure("Length", grid.x[-1], "m"),
        measure("Volume", volume.sum(), "m³"),
    ]
    if isinstance(p, Mass):
        centroid = (centers * masses[:, None]).sum(axis=0) / mass
        # Integral of coordinate squared about the centroid, including each cell's own spread.
        second = (((centers - centroid) ** 2 + sizes**2 / 12) * masses[:, None]).sum(axis=0)
        moments = second.sum() - second
        ctx.check()
        return Result(
            volume=grid,
            metrics=[measure("Mass", mass, "kg")]
            + [measure("Centre " + axis, centroid[i], "m") for i, axis in enumerate("XYZ")],
            diagnostics=diagnostics
            + [measure("I" + axis + axis, moments[i], "kg·m²") for i, axis in enumerate("xyz")],
            curves=[
                profile(grid, "Mass per length", "kg/m", masses / sizes[:, 0], True),
                profile(grid, "Mean density", "kg/m³", rho),
            ],
        )

    if isinstance(p, Thermal):
        left, right = p.left, p.right
        coefficient = np.array([s.k for s in p.parts])[ids]
        label, unit, rate, rate_unit, flux_unit = "Temperature", "K", "Heat flow", "W", "W/m²"
    elif isinstance(p, Electric):
        left, right = p.voltage, 0.0
        coefficient = np.array([s.sigma for s in p.parts])[ids]
        label, unit, rate, rate_unit, flux_unit = "Potential", "V", "Current", "A", "A/m²"
    else:
        raise ValueError("Select a solid analysis.")

    # Each internal face joins two cell centres through half-cell resistances in series.
    lookup = np.full(tuple(len(a) - 1 for a in faces), -1, dtype=int)
    lookup[tuple(cells.T)] = np.arange(len(ids))
    resistance = np.zeros(len(p.parts) - 1)
    if isinstance(p, Thermal) and p.contacts:
        resistance[:] = [c.resistance for c in p.contacts]
    half = sizes[:, 0] / (2 * coefficient)
    links = []
    for d in range(3):
        index = np.moveaxis(lookup, d, 0)
        a, b = index[:-1].ravel(), index[1:].ravel()
        connected = (a >= 0) & (b >= 0)
        a, b = a[connected], b[connected]
        area = volume[a] / sizes[a, d]
        g = 2 * area / (sizes[a, d] / coefficient[a] + sizes[b, d] / coefficient[b])
        if d == 0 and resistance.any():
            cross = ids[a] != ids[b]
            lo, hi = a[cross], b[cross]
            g[cross] = area[cross] / (half[lo] + resistance[ids[lo]] + half[hi])
        links.append((a, b, g, area))
    a, b, g = [np.concatenate([link[j] for link in links]) for j in range(3)]
    films = (p.films or []) if isinstance(p, Thermal) else []
    exterior = boundaries((left, right), films, lookup, cells, ids, sizes, volume, coefficient)
    ends = np.concatenate([f.cells for f in exterior])
    exterior_g = np.concatenate([f.g for f in exterior])
    matrix = coo_matrix(
        (np.r_[g, g, -g, -g, exterior_g], (np.r_[a, b, a, b, ends], np.r_[a, b, b, a, ends])),
        shape=(len(ids), len(ids)),
    ).tocsr()
    # For generated heat, solve directly for temperature above the coldest bath.
    # The occupied volume excludes slots and cavities, even on a custom profile.
    watts = np.array([s.power or 0.0 for s in p.parts], dtype=float)
    timed = isinstance(p, Thermal) and p.schedule is not None
    heated = drive is not None or bool(watts.any()) or timed
    distributed = heated or bool(films)
    rhs = np.zeros(len(ids))
    if heated:
        if drive is not None:
            if (drive.x, drive.y, drive.z, drive.cells, drive.parts) != (
                grid.x,
                grid.y,
                grid.z,
                grid.cells,
                grid.parts,
            ) or drive.joule is None:
                raise ValueError("DC and thermal cells must coincide.")
            grid.joule = drive.joule
            watts = np.asarray(drive.joule.section_power)
            generation = np.asarray(next(f.values for f in drive.fields if f.label == JOULE_FIELD))
        else:
            generation = (watts / np.bincount(ids, weights=volume))[ids]
        if isinstance(p, Thermal) and p.schedule and p.initial is not None:
            capacities = np.array([section.cp for section in p.parts], dtype=float)[ids]
            return integrate(
                ctx,
                grid,
                p.schedule,
                p.initial,
                matrix,
                exterior,
                masses,
                capacities,
                volume,
                generation,
                watts,
                diagnostics,
            )
        rhs = generation * volume
        grid.fields.insert(
            0, CellField(label="Heat generation", unit="W/m³", values=generation.tolist())
        )
    if distributed:
        temperatures = [f.target for f in exterior]
        base = min(temperatures)
        delta = 1.0 if watts.any() else max(temperatures) - base
        targets = [(t - base) / delta if delta else 0.0 for t in temperatures]
    else:
        # Preserve the two-terminal resistance even at equal end temperatures.
        base = exterior[1].target
        delta = exterior[0].target - base
        targets = [1.0, 0.0]
    for boundary, target in zip(exterior, targets, strict=True):
        rhs[boundary.cells] += boundary.g * target
    ctx.check()
    u = spsolve(matrix, rhs)
    ctx.check()
    if not np.isfinite(u).all() or u.min() < -1e-8 or (not heated and u.max() > 1 + 1e-8):
        raise ValueError("Conduction failed the bounded solution check. Check property contrasts.")
    values = base + delta * u
    if heated and values.max() > 3000:
        if drive is not None:
            raise ValueError("A cell exceeds 3000 K. Lower the DC voltage or increase cooling.")
        raise ValueError("A cell exceeds 3000 K. Reduce section heating or increase cooling.")
    flux = np.zeros((len(ids), 3))
    # A face carries j through half of each neighbouring cell. Its local
    # volumetric loss is j²/(2σ) on each side, including the electrode ends.
    # Square before averaging to retain current spreading at steps.
    loss = np.zeros(len(ids)) if isinstance(p, Electric) else None
    for d, (a, b, g, area) in enumerate(links):
        q = g * (u[a] - u[b]) / area
        flux[a, d] += q
        flux[b, d] += q
        if loss is not None:
            face_square = q**2
            loss[a] += face_square
            loss[b] += face_square

    # Each boundary contributes once, including different faces on the same corner cell.
    # In heated runs delta is one, so the normalized loads here are in watts.
    incoming = watts.copy()
    throughput = float(watts.sum()) / 2
    conductance = 0.0
    metrics = []
    for boundary, target in zip(exterior, targets, strict=True):
        indices = boundary.cells
        outward = boundary.g * (u[indices] - target)
        throughput += float(np.abs(outward).sum()) / 2
        incoming -= np.bincount(ids[indices], weights=outward, minlength=len(incoming))
        flux[indices, boundary.axis] += boundary.sign * outward / boundary.area
        if loss is not None:
            loss[indices] += (outward / boundary.area) ** 2
        if boundary.film:
            grid.surfaces.append(boundary.report(delta * outward))
        elif not distributed and boundary.sign < 0:
            conductance = -float(outward.sum())
        elif distributed:
            side = "Left" if boundary.sign < 0 else "Right"
            metrics.append(measure(side + " end input", -delta * outward.sum(), "W"))
    flux *= delta / 2
    scale = throughput if distributed else conductance
    if distributed and delta == 0:
        scale = 1.0  # All normalized loads are exactly zero.
    if not np.isfinite(scale) or scale <= 0:
        raise ValueError("Conduction failed the flow check. Check property contrasts.")
    balance = float(abs(incoming.sum())) / scale
    residual = float(np.max(np.abs(matrix @ u - rhs))) / scale
    if max(balance, residual) > 1e-7:
        raise ValueError("Flow balance failed. Reduce aspect ratios or material contrast.")
    if isinstance(p, Thermal):
        grid.interfaces = interface_results(
            grid, cells, ids, links[0], resistance, half, u, incoming.cumsum(), scale, delta, base
        )
    if loss is not None:
        # Use the full applied voltage for both the terminal and local powers.
        generation = loss * (delta**2 / (2 * coefficient))
        section_power = np.bincount(ids, weights=generation * volume)
        current = conductance * delta
        terminal = current * delta
        error = float(abs(section_power.sum() - terminal) / terminal) if terminal else 0.0
        if not np.isfinite(error) or error > 1e-7:
            raise ValueError(
                "DC losses do not balance terminal power. Reduce conductivity contrast."
            )
        grid.joule = JouleHeating(
            voltage=delta,
            current=current,
            section_power=section_power.tolist(),
            relative_error=error,
        )
        grid.fields.insert(0, CellField(label=JOULE_FIELD, unit="W/m³", values=generation.tolist()))
    if grid.joule:
        diagnostics.append(measure("Relative DC power error", grid.joule.relative_error, "1"))
    magnitude = np.linalg.norm(flux, axis=1)
    density = "Heat flux" if isinstance(p, Thermal) else "Current density"
    grid.fields = (
        [
            CellField(label=label, unit=unit, values=values.tolist()),
            CellField(label=density, unit=flux_unit, values=magnitude.tolist()),
        ]
        + [
            CellField(label=density + " " + axis, unit=flux_unit, values=flux[:, d].tolist())
            for d, axis in enumerate("XYZ")
        ]
        + grid.fields
    )
    if heated:
        peak = int(values.argmax())
        metrics[:0] = [
            measure("Generated heat", watts.sum(), "W"),
            measure("Hottest cell", values[peak], "K"),
        ]
        diagnostics.append(measure("Hottest section", int(ids[peak]) + 1, "1"))
        diagnostics.extend(
            measure("Hotspot " + axis, centers[peak, i], "m") for i, axis in enumerate("XYZ")
        )
    if films:
        metrics.extend(
            [
                measure("Net convection out", sum(surface.power for surface in grid.surfaces), "W"),
                measure("Film area", sum(surface.area for surface in grid.surfaces), "m²"),
            ]
        )
    if distributed:
        diagnostics.append(measure("Net power into solid", delta * incoming.sum(), "W"))
    else:
        flow = conductance * delta
        metrics = [
            measure(rate, flow, rate_unit),
            measure("Resistance", 1 / conductance, "K/W" if isinstance(p, Thermal) else "Ω"),
        ]
    if isinstance(p, Electric):
        metrics.append(measure("Power dissipated", flow * delta, "W"))
    metrics.append(measure("Mass", mass, "kg"))
    ctx.check()
    return Result(
        volume=grid,
        metrics=metrics,
        diagnostics=diagnostics
        + [
            measure("Relative balance error", balance, "1"),
            measure("Relative cell residual", residual, "1"),
        ],
        curves=[
            profile(grid, "Mean " + label.lower(), unit, values),
            profile(grid, "Mean " + density.lower(), flux_unit, magnitude),
        ],
    )


def reference(name: str, actual: float, target: float, unit: str, tolerance: float) -> Evidence:
    return Evidence(reference=name, error=abs(actual - target), unit=unit, tolerance=tolerance)


def verify_heat() -> list[Evidence]:
    p = Thermal(
        parts=[part("Copper", "Block", 0.1), part("Steel", "Block", 0.2)],
        width=0.08,
        height=0.04,
        left=400,
        right=300,
        resolution="Coarse",
    )
    r = solve(p, Context(float("inf")))
    q = 100 * 0.0032 / (0.1 / 400 + 0.2 / 50)
    p.contacts = [Contact(resistance=0.00075)]
    finite = solve(p, Context(float("inf")))
    if not finite.volume:
        raise ValueError("Missing thermal volume.")
    join = finite.volume.interfaces[0]
    block = Thermal(
        parts=[part("Steel", "Block", 0.1)],
        width=0.08,
        height=0.08,
        left=373.15,
        resolution="Coarse",
        films=[Film(section=1, face="+X", h=500, ambient=293.15)],
    )
    cooled = solve(block, Context(float("inf")))
    if not cooled.volume:
        raise ValueError("Missing cooling surface.")
    film = cooled.volume.surfaces[0]
    # Uniform 128 W slab. Equal end temperatures give a 5 K centre rise.
    slab = block.model_copy(deep=True, update={"films": None, "right": block.left})
    slab.parts[0].power = 128
    heated = solve(slab, Context(float("inf")))
    # Two sources with equal fixed ends. The hotter steel feeds the copper.
    p.left = p.right
    p.parts[0].power, p.parts[1].power = 80, 20
    mixed = solve(p, Context(float("inf")))
    if not mixed.volume:
        raise ValueError("Missing heated assembly.")
    ends = {m.label: m.value for m in mixed.metrics}
    # Uniform steel bar. Peak rise σ ΔV²/(8k) = 24 K at 40 mV.
    driven = solve(
        Thermal(
            parts=[part("Steel", "Block", 0.08)],
            width=0.08,
            height=0.08,
            left=300,
            right=300,
            dc_voltage=0.04,
            resolution="Coarse",
        ),
        Context(float("inf")),
    )
    # Exact volume mean of a slab cooling to two fixed 300 K baths.
    bar = part("Steel", "Block", 0.08)
    bar.cp = 470
    history = Thermal(
        parts=[bar],
        width=0.08,
        height=0.08,
        left=300,
        right=300,
        initial=350,
        resolution="Medium",
        schedule=[Stage(factor=0, duration=60, steps=40)],
    )
    decay = solve(history, Context(float("inf")))
    modes = np.arange(1, 32, 2) * np.pi
    exact = 300 + 400 * np.sum(np.exp(-(modes**2) * 50 * 60 / (7850 * 470 * 0.08**2)) / modes**2)
    history.initial = 300
    history.dc_voltage = 0.04
    history.schedule = [
        Stage(factor=1, duration=5, steps=5),
        Stage(factor=-0.5, duration=10, steps=5),
    ]
    pulse = solve(history, Context(float("inf")))
    energies = {m.label: m.value for m in pulse.metrics}
    # 40 mm square, free lateral contraction. Uniform uniaxial stress.
    steel = part("Steel", "Block", 0.2)
    steel.young, steel.poisson, steel.expansion, steel.strength = 200e9, 0.3, 12e-6, 250e6
    structural = Thermal(
        parts=[steel],
        width=0.04,
        height=0.04,
        resolution="Coarse",
        support3d="Sliding",
        stress_free=300,
        left=300,
        right=300,
        axial_force=16000,
    )
    pull = solve(structural, Context(float("inf")))
    structural.axial_force = 0
    structural.stress_free = 250
    free = solve(structural, Context(float("inf")))
    structural.support3d = "Restrained"
    fixed = solve(structural, Context(float("inf")))
    return [
        reference("Brick tensile stress", pull.metrics[0].value, 1e7, "Pa", 0.01),
        reference("Brick axial elongation", pull.metrics[2].value, 1e-5, "m", 1e-12),
        reference("Free thermal expansion", free.metrics[2].value, 0.00012, "m", 1e-11),
        reference("Restrained thermal stress", fixed.metrics[0].value, 120e6, "Pa", 0.01),
        reference("Cooling slab mean at 60 s", decay.curves[1].y[-1], exact, "K", 0.65),
        reference("Two-stage DC energy", energies["Heat generated"], 5760, "J", 1e-7),
        reference(
            "Stored plus removed heat",
            energies["Stored energy change"] + energies["Net heat removed"],
            5760,
            "J",
            1e-7,
        ),
        reference("DC to heat transfer", driven.metrics[0].value, 768, "W", 1e-8),
        reference("DC heated slab peak", max(driven.curves[0].y), 324, "K", 1e-9),
        reference("Two layers in series", r.metrics[0].value, q, "W", 1e-9),
        reference(
            "First slice temperature",
            r.curves[0].y[0],
            400 - q * 0.0125 / (400 * 0.0032),
            "K",
            1e-9,
        ),
        reference("Two layers with contact", finite.metrics[0].value, 64, "W", 1e-9),
        reference("Surface temperature jump", join.left - join.right, 15, "K", 1e-9),
        reference("Interface power balance", join.power, finite.metrics[0].value, "W", 1e-9),
        reference("End film heat loss", film.power, 128, "W", 1e-9),
        reference("End film surface temperature", film.mean_temperature, 333.15, "K", 1e-9),
        reference("Film power balance", film.power, cooled.metrics[0].value, "W", 1e-9),
        reference("Uniform slab peak", max(heated.curves[0].y), 378.15, "K", 1e-9),
        reference("Two heaters through contact", mixed.volume.interfaces[0].power, -6, "W", 1e-9),
        reference("Copper end loss", -ends["Left end input"], 86, "W", 1e-9),
        reference("Steel end loss", -ends["Right end input"], 14, "W", 1e-9),
    ]


def verify_electric() -> list[Evidence]:
    p = Electric(
        parts=[part("Steel", "Tube", 0.2)],
        width=0.08,
        height=0.04,
        voltage=-0.001,
        resolution="Coarse",
    )
    r = solve(p, Context(float("inf")))
    # Series resistances 1/6000 and 1/15000 ohm give 300 A at 70 mV.
    series = Electric(
        parts=[part("Steel", "Block", 0.1), part("Brass", "Block", 0.1)],
        width=0.01,
        height=0.01,
        voltage=0.07,
        resolution="Coarse",
    )
    result = solve(series, Context(float("inf")))
    if not result.volume or not result.volume.joule:
        raise ValueError("Missing section losses.")
    steel, brass = result.volume.joule.section_power
    return [
        reference("Series current", result.metrics[0].value, 300, "A", 1e-8),
        reference("Steel Joule loss", steel, 15, "W", 1e-9),
        reference("Brass Joule loss", brass, 6, "W", 1e-9),
        reference("Hollow steel conductor", r.metrics[0].value, -72, "A", 1e-8),
        reference("Ohmic dissipation", r.metrics[2].value, 0.072, "W", 1e-10),
    ]


def verify_mass() -> list[Evidence]:
    p = Mass(parts=[part("Aluminium", "Block", 0.2)], width=0.08, height=0.04, resolution="Coarse")
    r = solve(p, Context(float("inf")))
    return [
        reference("Solid prism mass", r.metrics[0].value, 1.728, "kg", 1e-12),
        reference("Prism centre X", r.metrics[1].value, 0.1, "m", 1e-12),
        reference(
            "Centroidal inertia X",
            r.diagnostics[3].value,
            1.728 * (0.08**2 + 0.04**2) / 12,
            "kg·m²",
            1e-12,
        ),
    ]


DIRECTIONS = "Sections join along +X. Y points up and Z spans the width. Origin at the lower corner of the first envelope."
CONTACT = " Perfect contact on shared faces. Other surfaces insulated except prescribed ends. Constant isotropic properties. Illustrative materials."
METHOD = "3D cell-centred finite volumes with series face resistance"

thermal = Solver[Thermal](
    id="thermal3d",
    version="1.0.0",
    discipline="3D assemblies",
    name="3D heat conduction",
    example="Two-part heat sink",
    method=METHOD + " · backward Euler for time studies · trilinear bricks for elasticity",
    equations="ρ cₚ ∂T/∂t = ∇·(k∇T) + qᵥ. Steady state has ∂T/∂t = 0. Manual qᵥ = P/V per section. DC qᵥ = |J|²/σ, q = −k∇T. At each join, T_left − T_right = qₓ R″. Surface flux qₙ = h(Tₛ − T∞). Optional stress σ = C : (ε − α(T − T₀)I), ∇·σ = 0.",
    assumptions="Time studies start at a uniform temperature. Optional steady mechanical results assume linear small strain, perfectly bonded interfaces and uniform end loads. Stresses are sampled at eight Gauss points per cell. No plasticity, buckling or failure prediction. Each time stage scales manual watts or DC voltage, with constant boundary conditions. Manual heating is uniform in each section. DC heating uses local losses with ideal electrical contacts. Thermal contact resistance affects heat flow only. Ends are fixed unless assigned a film. Unassigned sides are insulated. Uniform film per section and normal, including cavity walls. No radiation or electrical feedback. Constant isotropic properties. Uniform contact resistance per join on overlapping faces only. Illustrative materials.",
    conventions=DIRECTIONS
    + " Axial heat flow is positive to the right. Film power is positive outwards. Fixed end power is positive inwards. R″ in m²·K/W defaults to zero (ideal contact).",
    model=Thermal,
    solve=solve,
    verify=verify_heat,
)
electric = Solver[Electric](
    id="electric3d",
    version="1.0.0",
    discipline="3D assemblies",
    name="3D DC conduction",
    example="Composite busbar",
    method=METHOD,
    equations="∇·(σ∇V) = 0, J = −σ∇V. Power = I ΔV. Joule heating qᵥ = |J|²/σ.",
    assumptions="Steady ohmic conduction without temperature feedback or current limits." + CONTACT,
    conventions=DIRECTIONS + " Right end grounded. Positive current goes to the right.",
    model=Electric,
    solve=solve,
    verify=verify_electric,
)
mass = Solver[Mass](
    id="mass3d",
    version="1.0.0",
    discipline="3D assemblies",
    name="3D mass properties",
    example="Stepped counterweight",
    method="Exact integration over rectangular volume cells",
    equations="Mass = ΣρV. Centre = Σ(m r) / Σm. Each moment includes cell inertia and the parallel-axis shift.",
    assumptions="Uniform density in each section. No gaps or fasteners. Illustrative materials.",
    conventions=DIRECTIONS + " Moments through the centre of mass, parallel to X, Y and Z.",
    model=Mass,
    solve=solve,
    verify=verify_mass,
)
