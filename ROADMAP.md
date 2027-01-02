# Roadmap

- Delivered locally: Phase 0 foundation, Phase 1 steady rod and Phase 2 three-model workspace. Phase 3 has docs, local checks and CI definition. Confirm platform coverage, accessibility, independent review, naming and security contact before publishing.
- Delivered increments: portable desktop ZIP, transient rod cooling, free vibration, straight-pipe loss, forced vibration and 2D steady conduction, rectangular plane-stress FEM, VTU field export, steady pipe networks, editable 2D polygons, triangular meshing and DXF outline export. All tools have spatial views. The configurable assembly builder adds 3D thermal conduction, DC conduction and mass properties, STL surfaces and VTU volumes. The hosted Windows, macOS and Ubuntu jobs passed the CI recovery run. Windows 11 client and Windows ARM64 runtime checks remain pending.
- Delivered steady conduction on sketched polygon meshes with labelled edges, triangular finite elements, convergence checks and temperature and flux exports.
- Delivered convection on individual polygon edges, a searchable library, three stress models for circular parts, pin fin cooling, pipe insulation and flow through concentric annuli.
- Delivered area-specific thermal resistance at 3D joins with two-sided surface temperatures, local flux probes and a power balance on each contact patch.
- Delivered independent convection on exposed 3D face groups, surface fields, signed heat loss and power balance through the remaining shared area.
- Delivered prescribed section heating, proportional splits, hotspots and two multi-material thermal assemblies with contact and film balance checks.
- Delivered one-way DC heating with cell losses, section totals, three bridge examples and a separate editable thermal case.
- Delivered transient 3D heating and cooling with manual or electrical stages, heat capacity, time playback, a fixed temperature scale and full cell history export.
- Delivered a searchable 14-metal catalog, editable elastic constants and a mass-based cost calculator with user-supplied prices.
- Delivered bonded 3D thermoelastic bricks on aligned sections with end loads, thermal expansion, six stress components, von Mises stress, yield utilization, amplified deformation and VTU vectors.
- Delivered one-parameter batch studies, mesh and time comparisons, peak temperature screening, selection of the lightest passing sample, separate cases, undo and redo and a browser print report.
- Delivered 3D sketch extrusion with independent width and height, depth, named end faces, solid measurements, selectable face normals, layered wedge meshes and DXF, STL and VTU exports.
- Delivered steady heat flow through custom extrusions, optional uniform side convection and generation, layer inspection, face powers and SI field exports.
- Delivered two-material extrusions with a movable join, metal presets, custom conductivities and a verified series solution.

## Next increment

Add optional thermal contact resistance to the join and check the temperature jump against heat flux times area-specific resistance.

## Remaining work by discipline

These are proposals. Each addition needs an independently checked example, limits, round-trip tests and a review of any new dependencies.

| Area | Proposed work |
| --- | --- |
| CAD and meshing | Sketch constraints, revolve, sweeps, holes, threads, fillets, chamfers, booleans, drag-and-drop assemblies, joints and arbitrary material regions. STEP, IGES, OBJ, STL and DXF import, feature history, quality control and adaptive meshing. |
| Materials | Named custom alloys, measured temperature-dependent properties with traceable sources, laminate and carbon fibre orientation, graded materials, stress-strain curves and plasticity. |
| Structures | General 3D meshes, nonlinear deformation, moving contact, fasteners, welds, fatigue, fracture, buckling, impact and dynamics. Validate against patch, convergence and experimental cases. |
| Heat | Temperature feedback on electrical conductivity, radiation, phase change, thermal shock, heat exchangers, fin and heat sink optimisation, batteries, electronics and furnaces. |
| Fluids | Fittings and pumps, 2D and 3D CFD, velocity and pressure fields, streamlines, wind tunnels, turbulence, multiphase flow, valves and turbines. |
| Motion | Gears, gearboxes, bearings, shaft systems, springs, cams, linkages, pistons, robotic arms, suspension, multibody dynamics, balancing and modal analysis. |
| Energy | Verified Otto, Diesel, Rankine, refrigeration and combined cycles, real fluids, compressors, boilers, gas and steam turbines, psychrometrics, solar and wind, fuel cells and battery state of charge. |
| Electrical | Circuit schematics, AC and DC networks, electric and magnetic fields, coils, motors, generators, inductors, transformers, capacitors and PCB heating. |
| Manufacturing | CNC toolpaths, additive manufacturing, casting, mould filling, welding heat flow, sheet metal, injection moulding, cutting force, wear, finish, tolerances and process costs. |
| Design automation | Multi-parameter experiments, constrained and topology optimisation, sensitivity and uncertainty, Monte Carlo, automated convergence criteria and comparison of existing saved cases. |
| Assistance | Optional offline language models for setup, material search, theory, diagnostics, interpretation and suggestions. Require explicit confirmation of proposed inputs and numerical verification. |
| Workspace | Themes, docking, project history and recovery, measurement tools, animation export, spreadsheet workbooks, scripting, plugin management, localization and more shortcuts. |
| Platform | Signed installers and client tests for Windows, macOS and Linux, then measured multicore and GPU acceleration. |
| Coupling | Transient mechanical response, feedback between physics, conjugate heat transfer and fluid-structure interaction. Check all exchange terms for conservation. |

## Open-source integration candidates

Review licenses, binary wheels for supported systems, Python compatibility, test cases and maintenance before adoption. Keep optional engines separate if their runtimes require it. The current milestone adds no dependencies.

| Need | Candidates for evaluation |
| --- | --- |
| Solid modelling and meshing | FreeCAD, CadQuery, Open CASCADE, Gmsh |
| Fields and FEM | PyVista, ParaView, FEniCSx, MOOSE |
| Fluid and motion engines | OpenFOAM, SU2, Project Chrono |
| Fluids and energy properties | CoolProp, Cantera |
| Optimisation | OpenMDAO, Optuna |
| Units and symbolic checks | Pint, SymPy |
| Desktop integration | Tauri |
