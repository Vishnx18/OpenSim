# Implementation plan
0. Inventory an empty checkout. Document design and trust boundaries. Lock tools and serve a local health route.
1. Prove the complete rod workflow with analytical checks, real browser execution and export.
2. Extend the same contract to beams and Brayton. Exercise the library, validation, reproducibility, plots and limitations.
3. Check clean installation, run all gates, document measured evidence and remaining risks. Keep publication manual.
4. Only after verification, consider transient heat. See ROADMAP.md. Resume from .opensim/progress.json.

## Eight-model increment
1. Verify a forced, single-mass oscillator against harmonic steady state, undamped resonance growth and independent time integration. Reuse the free oscillator's parameters and time view.
2. Add a rectangular steady 2D conduction solver, a typed scalar grid, SI CSV export and a navigable heat map. Require conservation and spatial refinement evidence.
3. Verify the complete desktop bundle on Python 3.14 and record results. Keep later research modules out of the catalog until verified.

## Open-source integrations

1. Check upstream licensing, runtime compatibility and locked packages for scikit-fem and meshio.
2. Implement a rectangular plane-stress solver and test constant strains, support reactions, rigid motions and mesh convergence before registration.
3. Display stress and displacement, show adjustable deformation, and export both structural and thermal meshes with their results for other tools.
4. Exercise the browser, independently inspect the exports and verify a fresh Python 3.14 bundle. Keep source local.

## Pipe network

1. Add bounded pipe connections and validate a single connected graph with NetworkX. Preserve existing scalar cases.
2. Solve total-pressure differences with laminar and Colebrook flow laws. Check series, parallel, bridge, zero flow, reversed edges and invalid networks before registration.
3. Add a pipe editor, templates, flow arrows, branch table and pressure profiles. Keep SI values in CSV and JSON.
4. Verify the app from a clean checkout and a new Python 3.14 package.

## 2D sketch and mesh

1. Verify Python 3.14 package availability and licenses for Shapely and ezdxf.
2. Validate ordered polygon vertices. Triangulate the interior and refine adjacent elements with shared nodes. Check orientation, coverage, area and quality.
3. Add a live sketch editor, presets and mesh inspection. Export closed DXF outlines and triangular VTU meshes and test both file formats.
4. Verify the full app and desktop package. Keep generated geometry separate from physical solvers.

## Configurable 3D assemblies

1. Define an ordered stack of solid sections with independent length, cross-section and physical properties. Keep dimensions and materials in saved SI cases.
2. Verify three spatial analyses against independent resistance, volume, centre and balance checks. Export hexahedra and fields for ParaView.
3. Provide an interactive 3D view for every example, distinguishing schematic views from true volume results. Add live assembly editing, splitting, reordering, presets and field inspection.
4. Test browser editing, saving and downloads, verify the clean Python 3.14 build and check the extracted package.

## End-to-end verification

1. Compare the ZIP with tracked sources, install in a fresh folder, check all references twice and run the full project suite.
2. Exercise the wizard, downloads, library, mobile layout and 3D controls for every tool. Reopen and check exported data against the calculations.
3. Test mixed cross-sections and maximum grid size. Check STL edge and vertex connectivity before download and offer separate section exports for problematic joins.
4. Rebuild and recheck the corrected archive. Record scope, measured errors and any missing platform coverage.

## Heat conduction on sketched outlines

1. Carry each original edge through refinement and solve steady conduction on the resulting triangular mesh. Include fixed temperature, inward flux, insulation, uniform generation and physical thickness.
2. Reuse saved outlines, edit edge conditions on the drawing, inspect temperature and heat flux, and export the fields in SI and the solid in mm.
3. Check an exact linear field, heat balance, refinement, exports and browser workflows. Verify the extracted Python 3.14 package and sync the source to GitHub.

## Convective cooling and circular parts

1. Integrate Robin conditions on each refined polygon side. Check equilibrium, film resistance, signed edge powers and overall heat balance.
2. Add verified models for a pin fin, pipe insulation, shaft torsion, thick cylinder, rotating disk and laminar annular flow. Give each a reproducible case, spatial view and field profiles.
3. Make the example catalog searchable. Test edits, import, field inspection and exports. Verify the packaged Python 3.14 build before syncing to GitHub.

## Thermal contact in the 3D builder

1. Keep ideal contact as the default and add one optional area-specific resistance per join, applied only on overlapping faces.
2. Reconstruct temperatures on both sides and check power across each join. Verify the two-layer solution, equal and reversed temperatures, stepped profiles and multiple interfaces.
3. Expose the settings, patch map, local probes and exports. Exercise editing, import, analysis transfer, packaging and numerical regression checks on Python 3.14.

## Convection on exposed 3D surfaces

1. Select exposed faces by section and outward normal, including step ledges. Keep the original insulated defaults and exclude shared interfaces.
2. Apply a heat-transfer coefficient and ambient temperature to each chosen group. Account for external power on both sides of each join and verify the single-film solution, equilibrium, mixed heating and cooling and area conservation.
3. Add an editor, spatial surface fields, local samples and SI exports. Test editing, saved cases, package startup and desktop workflows before syncing.

## CI, Windows and multi-material assemblies

1. Isolate failures in the operating-system matrix. Report failing checks in GitHub annotations and exercise the packaged Windows launcher from a path with spaces.
2. Fix reproduced failures without dropping checks. Verify the supported Windows Python 3.14 path on the hosted runner and separate this evidence from Windows 11 client testing.
3. Extend the 3D builder with editable multi-material cases, per-section heat sources and hotspot inspection. Verify conservation, exported fields and assembly editing on the full matrix.

## One-way Joule heating

1. Recover local DC losses from the signed face currents. Check integrated watts against terminal power and verify separate materials with a series conductor.
2. Start a separate thermal case with the same geometry and voltage. Recompute the DC field on the same grid when editing the thermal case. Keep manual sources available separately.
3. Inspect losses in the viewer and exports. Test reversal, zero bias, energy conservation, transfer and restoration, desktop startup and the hosted matrix.

## Time-dependent 3D assembly studies

1. Reuse the steady conductance matrix and DC field. Add a bounded backward Euler time integrator, per-section heat capacities, staged power or voltage and energy accounting. Verify decay and forcing with independent references.
2. Add searchable material properties and comparison, editable stage inputs, playback on a fixed temperature scale and SI history downloads. Preserve prior saved cases.
3. Run the existing tools and new examples through the API, browser, portable build and platform matrix. Keep subsequent disciplines on the roadmap until each has verification evidence.
4. With the time solver and material workflow verified, extend steady assemblies with a bounded, bonded 3D thermoelastic calculation. Check analytical traction, free expansion, restrained stress, equilibrium and export geometry before exposing the controls.
5. Run bounded comparisons of assembly variants and export the actual results. Each sampled design must use the same validated service as an individual run.

## Dimensioned extrusion
1. Turn an existing outline into a separate 3D case. Keep the original coordinates, add depth, layers and end names and allow independent X and Y resizing.
2. Generate upright wedges and outward faces. Check their area, signed volume and centroid independently. Bound work, flag slender elements and reject invalid outlines.
3. Show selectable faces, dimensions and mesh quality. Round-trip the case, DXF, STL, VTU and CSV through the actual UI.
4. Verify fresh reference cases, the full workspace and the portable Python 3.14 application before delivery.

## Heat flow through a custom extrusion
1. Extend the validated prism geometry in a separate steady thermal case with constant conductivity, fixed end temperatures and insulated sides. Support uniform generation and optional convection on the sides.
2. Verify the linear field, signed end powers, source balance, convection and refinement before registration. Reject unresolved or invalid states.
3. Show temperature and flux through successive layers, inspect boundary powers and export complete nodal and cell data. Preserve the original solid and end names.
4. Check browser workflows, package a clean checkout and verify the GitHub platform matrix.

## Two-material extrusion
Use the exact series solution for two perfectly bonded sections of one profile. Keep the join on a mesh plane. Verify total resistance, interface temperature, flux continuity and exports before delivery.
