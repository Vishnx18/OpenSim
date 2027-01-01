# OpenSim local alpha · 0.1.0a1

## Current milestone
The 3D heat tool supports convection by section and outward direction. Use **3D builder → Replace assembly → Steel block · cooled end** with the default dimensions and temperatures. Run it to see 128 W leaving the right surface at 60 °C. Choose **Cooled copper · aluminium channel** to explore the ledge, channel walls, end and contact together. The [two cases](docs/cases/) also import through the case library. Older thermal cases retain their original boundary conditions.

A clean Linux x86-64 build passed 355 pytest, 18 Vitest and 38 Chromium tests with CPython 3.14.11. Windows-targeted type checking passed on 46 files. Native Windows, macOS and ARM64 checks remain pending. All 21 tools passed [68 numerical references](docs/verification/cooling-checks.md). See the [measurements](docs/verification/cooling-measurements.txt) and [thermal contact study](docs/verification/contact-checks.md).

The [desktop QA report](docs/verification/desktop-checks.md) covers the earlier 14 wizard flows and every pair of standard 3D profiles. STL export now checks final triangle connectivity and supports individual sections. The browser icon is served with the app.

Source updates go to [Vishnx18/OpenSim on GitHub](https://github.com/Vishnx18/OpenSim) on the `main` branch. The project is an unreleased alpha. The cloud setup draft remains separate from the source repository.

To package a local commit run `python scripts/bundle.py ../OpenSim.zip` with a fresh output path. From a new extraction run `python3.14 start.py --check`.

## Earlier milestones
- Started with an unborn work branch and empty origin. Plan, ADR, local setup and loopback health implemented.
- Verified the complete steady-rod workflow before adding beam and ideal Brayton. All three have an original example, equations, diagnostics, reference checks and downloadable results.
- Browser library, wizard, live solver API, SDK tutorial, security limits, documentation, CI definition and licensing are in place. Installation and startup instructions are saved in the cloud draft.

## Original three-model evidence
A clean export of the Git index without generated outputs passed setup and verification with Python 3.12 and Node 24 on Linux. The service ran and returned the documented sample quantities. 65 backend, 2 web unit and 5 Chromium tests passed. See [verification](docs/verification/README.md) and [.opensim/progress.json](.opensim/progress.json). Pre-commit used a writable temporary cache on this cloud machine. The dependency advisory fallback and Starlette warning are documented.

## Resume
In the cloud checkout run `.venv/bin/python dev.py verify` then `.venv/bin/python dev.py run` if the server is stopped. Review ROADMAP.md and .opensim/progress.json. The proposed next increment is volumetric heat generation by section. Check a uniformly heated slab, different sources and energy balance with cooling and contact resistance. Keep unverified modules out of the registry.

Before public release, resolve the naming conflict, confirm a private reporting channel, repeat OSV and license checks, obtain independent numerical review and exercise other platforms and accessibility tools.

## Windows 11 follow-up

Windows x64 dependency staging and Windows-targeted static checks passed on Linux. Native execution remains pending because this environment has no Windows 11 runner or VM. Use Test-Windows11.cmd from a clean Windows extraction. Record the OS build and actual suite totals from windows11-test.log before changing the compatibility claim.

The Windows test launcher now targets Python 3.14 x64. A clean Linux installation with CPython 3.14.10 passed all 72 tests. Windows CPython 3.14 wheels were staged with hash verification. The CI definition now covers Python 3.12 and 3.14 on Linux.

## Python 3.14 ready-to-run ZIP

Start-OpenSim.cmd uses the selected Python 3.14 patch in a separate environment. The prebuilt interface removes the need for Node and uv at runtime. CPython 3.14.11 passed all 72 tests on Linux. A fresh extraction installed the 16 runtime dependencies, served the interface in Chromium, and solved all three examples with Python 3.14.11. Native Windows 11 execution is still pending.

## Desktop packaging
Added a common Python 3.14 ZIP builder, Windows and POSIX launchers, packaged example checks and a CI matrix. Runtime package downloads passed on six target tags.

## Forced vibration and 2D heat

The harmonic oscillator passed 12 tests including time histories, resonant growth, limiting amplitudes and input validation. The plate passed 15 tests covering linear and sinusoidal solutions, both flux components, conservation, refinement and limits. Added browser tests for tuning, zero damping, the plate field, keyboard navigation, CSV and mobile layout. The earlier six-model results remain in docs/verification/six-models.txt.

## Open-source integrations

The structural tests cover free rigid motion, an axial patch, bending convergence, supported loads, invalid meshes and deformation limits. The VTU tests check mesh order, values and export restrictions. GitHub projects and their licenses are recorded in docs/dependencies.md. The earlier thermal and vibration checks are preserved in docs/verification/eight-models.txt.

## Pipe networks

The pressure-driven network passed all four reference comparisons. The editor offers four templates and custom connections. The table and plot follow a selected pipe. CSV and run JSON preserve signs and SI dimensions. The upstream NetworkX dependency excludes Python 3.14.1. A newer 3.14 patch is recommended.

## Geometry

The polygon editor handles one ordered outline, up to 24 vertices and four refinement levels. The L-bracket passes area, orientation and node checks. DXF contains the closed outline in millimetres. VTU contains the mesh in metres. Automated file readbacks and browser downloads passed. Existing physical models still use their original domains.
