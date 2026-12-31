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
