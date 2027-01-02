# Local API v1

Run from the root with `python dev.py run`. Use the same loopback origin as the browser. Inspect /openapi.json for transport schemas. The solver-specific field metadata and limits are at /api/v1/solvers.

```sh
curl -fsS http://127.0.0.1:8765/api/v1/health
curl -fsS -H 'Content-Type: application/json' --data-binary @examples/heat.json http://127.0.0.1:8765/api/v1/runs
```

| Method and path | Outcome |
| --- | --- |
| GET /api/v1/health | Local status and build |
| GET /api/v1/solvers | Trusted catalog, methods, assumptions, fields, units, examples and conditional controls |
| POST /api/v1/validate | Strict case echoed after schema and model checks. Output-dependent checks require solving. |
| POST /api/v1/runs | Completed Run including checks against separate reference cases |
| POST /api/v1/exports/vtu | Recompute plate, plane stress, polygon or solid case and download VTU |
| POST /api/v1/exports/dxf | Recompute polygon case and download the outline in DXF |

Send a UTF-8 object up to 16 KiB. Every case requires schema_version "1", solver ID, exact solver version "1.0.0", units "SI" and inputs. See [examples](../examples). Numeric strings and extra fields are rejected. For heat convection, set boundary to "Convection", supply h and set right to ambient K. Omit h for fixed temperature. Input enum names are case sensitive. Errors use detail, with 400 for malformed JSON, 403 for foreign origins, 413 for size, 415 for media, 422 for incompatible or invalid cases, 429 for occupied slots and 503 for deadline expiry or server saturation. Host rejection can return plain text.

Run JSON embeds normalized case, units, theory, software versions, numerical backend source SHA-256, method, elapsed solve milliseconds, metrics, SI curves, optional states, diagnostics, warnings and verification errors with absolute tolerances. Fingerprint is SHA-256 over normalized sorted compact case JSON including versions. Timings and environment are excluded. It identifies inputs, without authenticating results. Compare source digest and environment separately. Use the embedded case for replay. CSV is long-form with metadata, inputs and SI samples. It is for analysis, not reimport.

The interface shows running while awaiting a request and reports errors directly. A failed request has no new saved result. Browser cases keep only the latest successful run. No server-side persistence or background jobs. Shape or meaning changes require a version bump and explicit migration with round-trip fixtures before accepting earlier inputs.

## Fields and harmonic loads

The optional `result.grids` array contains cell-centered fields. An absent or empty array means there are no fields. Each grid has a label, a unit, increasing `x` and `y` coordinates in metres and a rectangular `values` array. Entry `values[j][i]` belongs to `(x[i], y[j])`, with the origin at the lower left. For a field run, CSV adds `y` and `y_unit` after `x_unit`. Nonfield rows leave these cells empty. Each field contributes one row per cell in ascending y and then x order.

- [Plate](../examples/plate.json) returns temperature in K and two signed flux densities in W/m². Use `sides="Fixed"` with a single `edge` temperature for the top and bottom. Omit `edge` when using `sides="Insulated"`.
- [Forced vibration](../examples/forced.json) takes cosine force amplitude in N and frequency in Hz. Positive damping adds steady response and sweep curves. Use the curve axis labels to distinguish time from frequency. The lag is in radians.

## Structural fields and ParaView

[Plane stress](../examples/elastic.json) accepts geometry in m, Young's modulus in Pa, signed forces in N and a signed end couple in N·m. The guided support requires zero vertical force. The seven element-centered fields represent von Mises, X, Y and shear stresses in Pa plus three dimensionless strain components. The optional `result.displacement` object contains nodal `x`, `y`, `ux` and `uy` in m. Arrays use the same ordering as the fields with one extra row and column. CSV section `node` gives the two displacement components separately.

`POST /api/v1/exports/vtu` accepts the same case body as a run, for `plate`, `elastic`, `mesh`, `thermal2d`, `thermal3d`, `electric3d` or `mass3d`. It recomputes the normalized case using the installed solver. Check the source digest in the original run when reproducing older cases. The response is an octet stream with a fixed attachment name, X-Case-Fingerprint and X-Meshio-Version. Geometry uses metres and counterclockwise cells. Plate and plane-stress meshes contain quadrilaterals. Polygon meshes contain triangles. Cell field names include SI units. Structural nodal vectors are named `displacement_m` with a zero z component.

```sh
curl -fsS -H 'Content-Type: application/json' --data-binary @examples/elastic.json http://127.0.0.1:8765/api/v1/exports/vtu -o panel.vtu
```

## Pipe networks

See [the complete case](../examples/network.json). The scalar inputs are supply total pressure difference in Pa, density in kg/m³, viscosity in Pa·s and common roughness in m. The additional `links` input is an ordered array of 1–10 objects containing `start`, `end`, `length` and `diameter`. Both dimensions are metres in JSON. The editor converts the bore diameter to mm. S and T must be connected and the entire graph must form a single component. Endpoints A–D are optional. Repeated and reversed edges are supported. No pipe can start and end at the same node.

`result.network.pressures` maps node names to total Pa relative to T. Each entry of `result.network.branches` and `result.curves` matches a link at the same index. Branches report signed `flow` (m³/s), signed `speed` (m/s), signed `loss` (Pa), `reynolds` and Darcy `factor`. A stagnant pipe has a null factor, exported as a blank in CSV. CSV also includes each numbered connection and node pressure.

## Polygon meshes and CAD outlines

The [L-bracket case](../examples/mesh.json) supplies ordered `vertices` with numeric `x` and `y` in metres and integer `levels` from 0 to 4. Include 3–24 distinct points in either orientation. Omit the closing copy of the first point. Each coordinate lies in [−10, 10] m. The minimum edge is 10⁻⁶ m and the minimum area is 10⁻¹² m².

In `result.mesh`, `points` holds pairs in metres starting with the original vertices. Each triple in `triangles` gives zero-based node indices. `areas` in m² and dimensionless `quality` have one entry per triangle. JSON and CSV use zero-based mesh indices. The editor numbers input vertices and element probes from one. This result has no field or curve data. Different GEOS builds can select different diagonals for tied configurations. Keep the run manifest for exact ordering.

`POST /api/v1/exports/dxf` consumes a case, recomputes the mesh and requires passing references. The response has type `application/dxf`, X-Case-Fingerprint and X-Ezdxf-Version. One closed R2010 LWPOLYLINE on OUTLINE contains the original vertices scaled to mm, with $INSUNITS set to 4. VTU stores triangle cell arrays `quality` and `area_m2` on z = 0. Both exports use fixed filenames and server-generated content.

```sh
curl -fsS -H 'Content-Type: application/json' --data-binary @examples/mesh.json http://127.0.0.1:8765/api/v1/exports/dxf -o bracket.dxf
curl -fsS -H 'Content-Type: application/json' --data-binary @examples/mesh.json http://127.0.0.1:8765/api/v1/exports/vtu -o bracket.vtu
```


## Steady polygon heat flow

The [thermal2d case](../examples/thermal2d.json) extends the polygon inputs with `thickness` in m (0.00001–1), `conductivity` in W/(m·K) (0.01–5000), `generation` in W/m³ (0–10⁹) and one entry in `edges` for every vertex. Entry i connects vertex i to the next vertex, wrapping around. Each object requires `kind` and numeric `value`. Convection also requires `h` in W/(m²·K), from 0.01 to 10⁶. Omit `h` for the other conditions.

| kind | value |
| --- | --- |
| Temperature | Fixed kelvins above 0 and up to 5000 |
| Heat flux | Signed inward W/m² from −10⁸ to 10⁸ |
| Insulated | 0 |
| Convection | Ambient kelvins above 0 and up to 5000 |

At least one edge must fix temperature or exchange heat by convection. The [split-cooling case](cases/split-cooling.json) demonstrates independent film coefficients. A positive film power leaves the panel. Each film edge has an individual diagnostic in W. Two fixed temperatures at one corner must agree. Invalid absolute temperatures and triangles with quality below 10⁻⁵ are rejected. The optional `result.mesh.thermal` contains `temperature` in K by node and `flux` as pairs of x and y components in W/m² by triangle. The planar VTU adds point data `temperature_K` and a cell vector `heat_flux_W_m2` with zero z component. DXF preserves the original outline. CSV edge numbers start at 1, while mesh indices start at 0.

## Joined 3D solids

Use [thermal3d](../examples/thermal3d.json), [electric3d](../examples/electric3d.json) or [mass3d](../examples/mass3d.json) as a version 1.0.0 case. The three tools share `parts`, `height` (Y), `width` (Z) and `resolution`. Lengths in cases are metres. Each length and envelope dimension must be 0.005–1 m. Within a section the largest dimension can be at most 20 times the smallest. Thermal cases use `left` and `right` in K at fixed ends. Omit the temperature at any end assigned a film. Electrical cases add `voltage` in V at the left end, relative to the grounded right face.

An ordered list of 1–8 sections runs in +X. Each section stores `length`, `material`, `profile`, `density` (kg/m³), `k` (W/(m·K)) and `sigma` (S/m). Preset property values must match the catalog. For other constants set material to Custom. A custom profile requires a 16-character `mask` of zeros and ones. Read the four rows from bottom to top, each row in ascending Z. A one fills a square. Omit mask on preset profiles. The catalog publishes `fields.parts.materials`, `fields.parts.profiles` and per-property bounds. Contact requires a nonzero shared face.

For `thermal3d`, the optional input `contacts` is an ordered list of objects such as `[{"resistance": 0.00025}, {"resistance": 0.0007}]` for three sections. Values are finite numbers from 0 through 1 in m²·K/W. An omitted or empty list means ideal contact everywhere. A nonempty list must give exactly one entry per adjacent pair. For a mixture of ideal and resistive joins, supply zero explicitly at each ideal join. DC and mass cases reject this field. See the [three-section case](cases/stepped-contact.json).

The thermal response contains one `result.volume.interfaces` entry per join ordered from left to right. Each includes position `x` (m), shared `area` (m²), area-specific `resistance` (m²·K/W), area means `left`, `right`, `jump` (K), signed `power` (W) and `relative_imbalance` (dimensionless). Each entry in `faces` has zero-based cell indices `y`, `z`, the two surface temperatures, jump (left minus right) and signed axial `flux` in W/m². The indices refer to intervals on the volume axes. Positive power and flux go toward +X. A single section has no joins. Inspect interface samples in the run manifest or SI CSV. The CSV uses face centres and one-based join numbers. VTU continues to describe volume cells.

#### Time studies

For a [transient case](cases/pulse-bridge.json), set `initial` in K (1–3000), each part's `cp` in J/(kg·K) (1–20000) and `schedule` to one through eight stages. Each stage has `duration` in seconds (0.001–86400), an integer `steps` (1–160) and a `factor` in [0, 1] for manual watts or [−1, 1] for DC voltage. Total steps ≤ 160, occupied cells ≤ 4096 and cells × (steps + 1) ≤ 240000. Omit these inputs together for steady state.

`result.volume.history.frames` starts before power application at stage zero. Each subsequent entry uses a one-based stage and contains `time` in s, `factor`, `generated` and net `outward` rates in W, `stored` energy relative to the start in J, and `temperature`, `peak` and capacity-weighted `mean` in K. A positive outward rate removes energy. `nominal_watts`, `nominal_generation` and the optional `joule` summary refer to the full drive. VTU has final cell temperature and generation, density and specific heat. The history replaces the steady flux and interface tables.

#### Steady thermoelasticity

Use `support3d` of `Sliding`, `Clamped` or `Restrained` together with `stress_free` in K (1–3000). Optional signed `axial_force` and `side_force` are total +X and +Y forces on the right face, bounded by ±10⁸ N. A transverse force requires a clamp. Axial loading is excluded for two restrained ends. Omit all structural inputs in a time study. Add four constants to each part as in the [cantilever](cases/clamped.json).

| Part field | SI unit | Range |
| --- | --- | --- |
| `young` | Pa | 10⁷–10¹² |
| `poisson` | 1 | 0–0.45 |
| `expansion` | 1/K | 0–0.001 |
| `strength` | Pa | 10⁴–10¹⁰ |

The browser shows GPa, dimensionless ratio, µm/(m·K) and MPa respectively. Catalog presets in `fields.parts.elastic` use these display units. The actual case always stores SI. `result.volume.structure` holds `points` and `displacement` vectors in m and zero-based VTK hexahedron `cells`. VTU carries nodal `displacement_m` and cell fields. The CSV includes nodal displacement and reference coordinates. The 1600-cell cap applies before matrix assembly.

#### Joule heating

The [DC bridge](cases/bridge-dc.json) uses `electric3d` with `voltage` in V. Its `result.volume.fields` includes `Joule heating` in W/m³ (`joule_heating_W_m3` in VTU). To solve the [driven thermal case](cases/bridge-heating.json), keep the same sections, envelope and resolution. Select `thermal3d`, replace `voltage` with `dc_voltage`, and supply thermal end conditions. See [bridge-cooled.json](cases/bridge-cooled.json) for films and thermal contact resistance.

`dc_voltage` accepts −10 to 10 V relative to the grounded right end. Omit all part powers in this mode. Any numeric part power, including zero, conflicts with a drive. Each run recomputes the source on its own grid and reports `Heat generation` in W/m³, including an all-zero field at 0 V. The thermal solve rejects more than 1 MW per section or a cell above 3000 K.

Both runs return `result.volume.joule` containing signed `voltage` (V), signed `current` (A), ordered nonnegative `section_power` (W) and dimensionless `relative_error` against terminal power. CSV includes terminal current and power, one Joule loss row per section with a one-based `section_id`, and the volumetric field at cell centres. Older stored runs may omit this summary.

#### Internal heating

Only `thermal3d` accepts an optional `power` in each part. Use a finite number between 0 and 1,000,000 W per section. In manual mode, omission or zero means no internal heating in that section. A heated result with a cell above 3000 K is rejected. The [Nichrome case](cases/nichrome-heater.json) and [dual heater](cases/dual-heater.json) use prescribed powers and films on both ends. The new illustrative Nichrome preset uses density 8400 kg/m³, k = 11 W/(m·K) and σ = 909000 S/m.

Any positive power adds a `Heat generation` cell field in W/m³ (`heat_generation_W_m3` in VTU). The result gives generated watts, the hottest cell temperature in K, signed inputs at any fixed ends and net film output if applicable. A negative end input means heat leaves there. A passive two-terminal resistance is defined only for fixed ends without heating or films. Diagnostics report the hottest section (one-based), one maximizing cell centre in metres and net power into the solid including sources. Symmetric cases can have multiple equally hot cells. Inspect the full temperature field for ties.

#### Surface films

`thermal3d` accepts an optional `films` array. For example, the [steel block](cases/end-film.json) has one entry `{"section":1,"face":"+X","h":500,"ambient":293.15}` and no `right` value. Sections start at 1. Choose one of `-X`, `+X`, `-Y`, `+Y`, `-Z`, `+Z`. Supply h between 0.1 and 100000 W/(m²·K) and ambient between 1 and 3000 K. A section and direction may occur only once. The maximum is 48 groups. The API rejects nonexistent sections, entirely covered groups and fixed temperatures conflicting with end films. Each end must have one condition. Omitted or empty `films` preserves insulated sides and two fixed ends.

Each item in `result.volume.surfaces` follows the corresponding input film. It contains `section`, `face`, total `area` (m²), `power` (W outward) and `mean_temperature` (K). The aligned arrays `cells`, `areas`, `temperature` and `flux` give zero-based volume cell IDs, face areas in m², surface temperatures in K and signed outward fluxes in W/m². A corner can contribute multiple faces. CSV records the physical face centres, section and direction. VTU stores volume fields, while the run JSON preserves both boundary and contact samples.

The `result.volume` payload contains the face coordinates `x`, `y` and `z` in metres, occupied `cells` as triples of lower-corner indices and `parts` as corresponding section indices, all zero based. Each field has a label, SI unit and one value per occupied cell. CSV includes cell centres and a one-based section_id. VTU stores hexahedra, one-based section numbers and scalar field arrays including individual flux components. The browser creates binary STL locally using millimetres as the coordinate convention. STL has no unit, material or field metadata.

```sh
curl -fsS -H 'Content-Type: application/json' --data-binary @examples/thermal3d.json http://127.0.0.1:8765/api/v1/exports/vtu -o assembly.vtu
```


The STL selector defaults to the whole assembly. Choosing a section closes both ends and retains coordinates in the common assembly frame. Before download, the browser checks the generated millimetre coordinates for degenerate triangles, consistently paired edges and one connected ring of triangles around each vertex. An invalid surface stops that STL download. Solve results, CSV, case files and VTU remain available.


## Circular analytical models

The solver IDs are `fin`, `insulation`, `torsion`, `cylinder`, `disk` and `annulus`. Each uses the existing case and run endpoints. The catalog exposes the full numeric bounds. See the [six examples](../README.md#explore-the-21-tools) for input names. Use SI in stored cases and requests, including metres for all geometry, Pa for stresses, moduli and pressures, K for temperatures and rad/s for disk speed. The disk uses `length` for axial thickness. Only torsion accepts a zero inner radius. A pin has no bore input.

Profiles in `result.curves` contain 101 uniformly spaced stations from bore to rim or from x = 0 to the specified length. Each curve declares its own position and value units. The viewer converts geometry to mm, mechanical stress to MPa and temperatures to °C. The CSV and run manifest preserve the original units. Reported analytical peaks can occur between sample points. The client generates STL geometry from the case dimensions. VTU and DXF remain specific to the mesh-based tools.

## Sketch extrusion

Use [extrude 1.0.0](../examples/extrude.json). Inputs include 3–24 ordered vertices in metres, levels 0–4, depth 0.00001–10 m, layers 1–32 and distinct base_name and cap_name. Names start with an ASCII letter and contain up to 24 letters, digits, spaces, underscores or hyphens. Trailing spaces and the prefix `Side ` are reserved. Names compare case-insensitively. The product (vertices − 2) × 4^levels × layers is limited to 32,768 wedges.

The result uses mesh.points and mesh.triangles for the refined profile. mesh.extrusion contains depth, layers, one aspect ratio per profile triangle and ordered faces. Faces 0 and 1 are the base and cap. Each later face corresponds to one input edge. Its path contains indices into the profile in the direction that keeps the interior on the left. All faces contain a name, outward normal, area in square metres and centroid in metres.

For layer k starting at 0, offset each triangle index by k times the profile node count. Add the node count once more for the upper three vertices. VTU contains those six-node wedges, one-based layer numbers, volume_m3, triangle_quality and aspect_ratio. Point field end_face equals 1 on the base, 2 on the cap and 0 elsewhere. Match the two numbers to the case names. DXF and STL are in millimetres and omit the face labels. The case, run, CSV and print report preserve them.

## Steady extrusion heat

Use [wedgeheat 1.0.0](../examples/wedgeheat.json). Supply the geometry inputs above and the six thermal inputs below. The geometry-only solver retains its own schema. Thermal runs with side cooling or generation need at least two layers.

| Input | SI range | Meaning |
| --- | --- | --- |
| base_temperature | 1–3000 K | Fixed at Z = 0 |
| cap_temperature | 1–3000 K | Fixed at Z = depth |
| conductivity | 0.01–5000 W/(m·K) | Uniform, isotropic |
| generation | 0–10⁹ W/m³ | Uniform volumetric source |
| side_h | 0–10⁵ W/(m²·K) | All side faces, zero for insulation |
| ambient | 1–3000 K | Prescribed fluid temperature |

In result.mesh.extrusion.heat, temperature holds nodal kelvins by plane then profile node. Flux vectors in flux are in W/m² by layer then profile triangle, in XYZ order. For N layers, plane_mean contains N + 1 area means in K from base to cap. Through powers in through are N values in W along +Z at layer centres. The face_mean (K) and outward (W) arrays use the same order as faces. Negative power enters the solid. Face powers and centre powers are distinct quantities.

VTU adds point data temperature_K and wedge cell data heat_flux_W_m2. CSV includes the full fields and the depth profile. For volume node, wedge and depth profile rows, the x column holds Z in metres. Node and wedge IDs in these CSV rows are zero-based. Divide by the profile node or triangle count to obtain the plane or layer index and use the remainder as the profile index. The visual probe and CSV face labels count from one. A display slice never crops an export.

## Two-material extrusion

The [layerheat case](../examples/layerheat.json) uses the extrusion schema with 2–32 layers. Set split to the number of base layers, from 1 through layers − 1. Both base_k and cap_k are in W/(m·K), from 0.01 to 5000. Both base_temperature and cap_temperature are in K, from 1 to 3000. Geometry limits apply unchanged.

The heat object uses the same ordering as wedgeheat. It adds split and conductivity, one value per layer. The VTU cell arrays section and conductivity_W_mK identify the base (1) and cap (2) regions and their conductivities. CSV stores conductivity at each layer centre. STL remains the closed outer surface.
