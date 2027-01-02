# ADR 001 · Local modular application (accepted for 0.1)
Phase 0 uses a single loopback FastAPI process for the versioned API and built React app. No accounts, telemetry, database server or worker service. A local Python launcher and two lockfiles keep the build portable.
Phase 1 uses a typed Python registration contract alongside the core. JSON Schema drives web inputs. SciPy uses a banded solve. SVG provides precise units, interaction, text alternatives and printable plots without a second numerical engine.
Phase 2 adds trusted registrations and browser IndexedDB case and run snapshots. Storage is per origin and can be cleared, so export important work. Short bounded solves run synchronously per request with admission control. No simulated queue. Hard process isolation must precede longer workloads.
Phase 3 adds reproducibility gates. Phase 4 requires a new ADR for workers, migrations or remote storage.

    browser ─┬─ IndexedDB / JSON / CSV
             └─ /api/v1 → Pydantic → trusted registry → NumPy/SciPy → run envelope

## ADR 002 · Geometry as a separate registry tool

A sketch is an ordered list of vertices in metres. Reuse the local run, limits, reference checks, storage and provenance. The optional triangle payload fits alongside existing field results. The web editor previews the outline and renders server-generated connectivity. The backend validates coverage after refinement. CAD output uses the original outline and ParaView output uses the computed elements. Neither operation imports files. The polygon heat solver reuses this geometry and the ordered chains of refined boundary nodes. It stores temperatures at nodes and Fourier flux vectors on cells. Opening an outline as a thermal case leaves the source sketch intact.

## ADR 003 · Configurable volume models

Thermal conduction, DC conduction and mass properties share an ordered assembly schema and occupancy grid. The first two use the same conservative scalar operator with different constitutive constants and boundary units. Each solver has its own example, references and assumptions. A run stores explicit material constants. Profiles and illustrative material presets are published through the catalog. Editing uses a coarse browser preview. Once solved, the server's occupied cells drive the field view, inspector and solid surface export.

The browser loads the Three.js viewer on demand with local assets. An orthographic camera supports orbit, preset directions and zoom. A software SVG projection handles unavailable WebGL. The scene renders on changes. Previous tools gain spatial representations without changing their governing equations. The physical boundary conditions remain independent of camera, cutaway and exploded display settings.

## ADR 004 · Circular profiles

Six analytical models return ordinary SI curves through the existing solver contract. Each curve uses radius or axial position. The section renderer, profile chart and cutaway share a field selection and display conversion. The circular geometry helper uses the requested length and radii for export independently of any display shortening. The WebGL view samples the field in 25 bands, and the complete STL uses a regular 96-sided circumference. The exported shape represents the fluid for annular flow and the jacket alone for insulation.

Convection extends the existing thermal polygon case with a new edge kind and an optional coefficient that is required only for that kind. Cases without convection retain their original fields. Each refined side inherits the coefficient and ambient temperature. The local model assembles the segment matrices in SciPy and accumulates power by original edge.

## ADR 005 · Thermal interfaces

Keep contact properties in the thermal case, ordered by join from left to right. Material presets and the shared geometry remain independent of the quality of a joint. Omitted settings preserve existing ideal-contact cases. Use the same finite-volume face conductance in the matrix, flux reconstruction and patch output. Store interface samples separately from cell-centred fields so that a temperature jump retains both limiting values at one physical coordinate. The browser displays the server samples and exports them without a second solver.

## ADR 006 · Surface cooling

Store optional film conditions in the 3D thermal case, indexed by section and outward normal. The server finds exposed faces on the occupied volume grid. A film replaces the fixed temperature at a selected end. For each shared patch keep the section contact law unchanged. Use a separate boundary sample collection for surface temperature and normal flux so the spatial viewer can colour actual faces even when a cut or exploded gap reveals a previously hidden cell. Retain the unit-drop solve for cases with two prescribed ends and no films or sources.

## ADR 007 · Prescribed heat in a material section

Store an optional total power in each thermal part. This keeps the load attached when a user reorders parts or edits a profile. A split divides both watts and length in the selected ratio and a copy carries the original power. Mass and electrical cases exclude thermal loads. Omitted powers keep older case fingerprints stable.

Integrate the source on occupied volume cells using the existing conservative operator and use signed per-section balances to verify joins. Keep the unit-drop calculation for passive two-terminal cases. Hotspot inspection reads the saved temperatures and adds a display-only cut and marker. The STL exporter always builds a separate full mesh or closed section. The implementation uses the existing local solver and Three.js stack without new dependencies, external services or additional file permissions.

## ADR 008 · One-way DC heating

Keep the existing DC and thermal case types. An optional voltage on the thermal case requests a DC solve on the identical grid before the heat solve. The case retains the geometry, conductivities, voltage and thermal boundary conditions. Recomputing the source on each run avoids storing a large client-supplied array that could fall out of alignment after an edit. A manual section load and a DC drive are mutually exclusive.

The scalar finite-volume operator already evaluates the signed normal current at every cell face. Use each material's own half-cell resistance to allocate the loss. This preserves variations near a constriction. A separate summary carries per-section watts and the power residual for the UI and exports. Both solves share the original request deadline. Conductivity stays constant throughout.

## ADR 009 · Thermal histories on the existing assembly grid

An optional time schedule extends the thermal case. Omitting it retains the existing steady equations and case fingerprints. Each section stores a specific heat for time studies. The heat capacity of each occupied cell is its mass times that value. Use the same assembled conductances, including exposed faces and imperfect joins. A piecewise constant step multiplier scales either manual source watts or DC voltage. With fixed conductivities, cell losses scale with the square of applied voltage and require one electrical solve.

Factor the shifted sparse matrix for each distinct time step and check the existing deadline throughout. Store temperatures only at calculated steps, plus energy and boundary rates. Bound saved cells and steps to limit memory. Keep animation and presentation independent of the numerical time step. Export the final volume for VTU and the history with the run.

## ADR 010 · Bonded solid mechanics

For the steady heat case, use an optional small-strain linear elastic analysis on the same occupied hexahedra. Share the VTK node order between the finite element calculation and the exporter. Use full integration and stress-free thermal strains at cell temperatures. Restrict the mesh and boundary choices to reproducible, bounded cases. Keep nodal displacement separate from the display scale. The transient mode retains a separate temperature history and has no quasi-static or dynamic stress results.

## Decision · Store extrusions as a separate geometry case

The planar mesh preview has no saved depth. Keep its file contract and give the new extrude tool its own case. Share the validated polygon triangulation and keep layer count, depth, boundary chains and face properties with the mesh. Repeat the positive triangles in Z for a conforming wedge mesh. The viewer, CSV and VTU writer use the same ordering. Coordinates in the case are authoritative. Resizing changes them about the minimum X or Y without a second scale transform on reload. The existing solvers accept aligned blocks, so they cannot analyze these wedges. This increment adds no dependencies.

## Decision · Solve the layered heat equation on the extrusion mesh

Keep the existing geometry case immutable. The thermal solver reuses the validated triangle mesh and equal depth intervals as a tensor product of linear triangle and line bases. Applying a discrete sine transform along the depth direction diagonalizes both interior line matrices. Sparse solves then use the profile nodes only. No unbounded 3D factorization or new dependency is needed. This relies on constant material and side film coefficients through the depth. The solver computes face powers from boundary reactions and checks total generation against outward power. Case and VTU ordering match the geometry tool.

## Two bonded sections

The layerheat plugin reuses the validated extrusion geometry, layer-major fields, slice controls and export path. The insulated constant-area problem has an exact piecewise linear solution. Evaluate it at the existing planes and repeat the signed axial flux across each profile. Material presets populate numeric conductivities so saved inputs remain reproducible. No new dependencies or network services are involved.
