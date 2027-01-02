# Changelog

## 0.1.0a1 · Unreleased

Initial local workbench with bounded steady heat, beam and ideal Brayton calculations, API v1, schema-driven inputs, IndexedDB snapshots, visualizations, run manifests, verification cases, contributor exercise and local tooling.

Added a shared desktop ZIP, example check command, cross-platform CI definition, transient rod cooling with a time slider, free vibration with an interactive spring and circular pipe friction with laminar and turbulent regimes.

Added forced vibration with harmonic loading, a frequency sweep and natural-frequency tuning. Added steady 2D plate conduction with a cell probe, temperature and flux maps, profile plots, and SI field export. Existing case inputs are unchanged.

Added rectangular plane-stress analysis with scikit-fem, guided and clamped supports, three load presets, stress and strain maps, adjustable deformation and SI nodal exports. Added D3 field colors and meshio VTU export for structural and thermal cases.

Added steady pipe networks with editable junctions, signed branch flows, pipe pressure profiles and SI export. NetworkX checks connectivity and assembles the incidence matrix. The desktop launcher flags the unsupported Python 3.14.1 patch.

Added a polygon editor, four outline presets, constrained triangulation, conforming midpoint refinement and element quality inspection. Shapely checks geometry. The local export API writes CAD outlines in millimetres through ezdxf and triangular VTU files in metres through meshio.

Added 3D heat flow, DC conduction and mass properties for editable assemblies with up to eight sections, six standard profiles, a 4 × 4 custom profile editor and editable physical constants. Added spatial views to earlier examples, sketch extrusion, binary STL surfaces and hexahedral VTU fields. Existing case versions continue to work.

Fixed STL exports for mixed profiles by checking the triangles after conversion to millimetres. Invalid joins now produce a warning with options for separate section STLs and a full volume VTU. Also added a local browser tab icon.

Added steady heat conduction on custom polygon meshes with selectable edge conditions, thickness, generation, temperature and flux views, 3D extrusion and CSV and VTU field exports. Saved outlines can start a new heat case.

Added convection on individual sketch edges with ambient temperature, heat transfer coefficient and signed film power. Added pin fin cooling, pipe insulation, shaft torsion, thick cylinder stress, rotating disk stress and laminar annular flow. Each new circular model includes an interactive profile, linked chart, 3D cutaway and full-size STL export. The example catalog supports search and discipline filters.

Added independent thermal resistance at up to seven 3D joins. The contact map shows local heat flux, temperature jump and both surface temperatures. Run JSON and CSV retain the face samples. Existing thermal cases use ideal contact by default.

Added 3D convection by section and outward direction, including steps, end faces and tube walls. Surface flux and temperature views, face probes, SI downloads and two editable cases use the same boundary rates as the energy balance.

Added cell-level Joule losses and per-section watts to 3D DC conduction. Heat flow can now use a DC drive or manual watts. Added three copper and Nichrome bridge cases, separate thermal and averaged copies, power checks, 3D probes and SI field exports.

Added 3D heat histories with editable power and voltage stages, time playback and full CSV export. Expanded the materials catalog to 14 metals. Added optional bonded 3D linear thermoelasticity for steady cases, editable end loads and supports, von Mises and stress fields, displacement scaling and nodal VTU output. Added five example cases, design sweeps, mass-based cost estimates, print reports and undo and redo for inputs.

Added a separate sketch extrusion tool with dimension controls, editable end names, selectable faces and a layered wedge mesh. The 2D sketch and thermal panel can start a new solid. Export a saved SI case, DXF profile, closed STL, 3D VTU, CSV measurements or a printable report.

Added steady 3D heat flow to custom extrusions. Start a separate case from a solid or choose one of five examples. Inspect temperature, flux vectors, boundary powers, interior slices and a depth profile. Added SI field exports, printed face results and analytical checks for insulation, uniform heating and convection.

Added two-material heat studies on custom extrusions with 14 metal presets, custom conductivity, an adjustable interface and layer data in CSV and VTU.
