# Roadmap

- Delivered locally: Phase 0 foundation, Phase 1 steady rod and Phase 2 three-model workspace. Phase 3 has docs, local checks and CI definition. Confirm platform coverage, accessibility, independent review, naming and security contact before publishing.
- Delivered increments: portable desktop ZIP, transient rod cooling, free vibration, straight-pipe loss, forced vibration and 2D steady conduction, rectangular plane-stress FEM, VTU field export, steady pipe networks, editable 2D polygons, triangular meshing and DXF outline export. All tools have spatial views. The configurable assembly builder adds 3D thermal conduction, DC conduction and mass properties, STL surfaces and VTU volumes. The hosted Windows, macOS and Ubuntu jobs passed the CI recovery run. Windows 11 client and Windows ARM64 runtime checks remain pending.
- Delivered steady conduction on sketched polygon meshes with labelled edges, triangular finite elements, convergence checks and temperature and flux exports.
- Delivered convection on individual polygon edges, a searchable library, three stress models for circular parts, pin fin cooling, pipe insulation and flow through concentric annuli.
- Delivered area-specific thermal resistance at 3D joins with two-sided surface temperatures, local flux probes and a power balance on each contact patch.
- Delivered independent convection on exposed 3D face groups, surface fields, signed heat loss and power balance through the remaining shared area.
- Delivered prescribed section heating, proportional splits, hotspots and two multi-material thermal assemblies with contact and film balance checks.
- Delivered one-way DC heating with cell losses, section totals, three bridge examples and a separate editable thermal case.
- Next proposal — Add time-dependent heating for assemblies with explicit heat capacity and a voltage schedule. Verify stored energy against electrical input and heat removal.
- Later proposals require individual decisions and evidence. Consider multi-mode vibrations, developing flows and fitting losses, constrained sweeps and uncertainty-aware calibration. Require validated properties before more cycles. Geometry adapters must distinguish imported surfaces from computational meshes. No general CAD solver, GPU numerical solver, digital twins or distributed service is currently provided.
