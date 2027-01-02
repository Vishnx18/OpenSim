# OpenSim local alpha · 0.1.0a1

## Current milestone

Open **Examples → Heat through a solid**, then choose a case in **Heat examples**. To study your own profile, open **3D builder → Sketch extrusion**, build a solid and choose **Apply 3D heat**. The new case keeps the end names and dimensions. The steady solver uses a single conductivity, two fixed end temperatures and optional uniform side convection and heat generation. See the [walkthrough](README.md#simulate-heat-through-a-custom-solid).

Linux x86-64 with CPython 3.14.11 passed 521 pytest, 25 Vitest and 59 Chromium tests. Windows-targeted type checking passed on 56 files. The [verification report](docs/verification/wedge-heat-checks.md) covers all 97 reference comparisons across 23 tools. See [raw measurements](docs/verification/wedge-heat-measurements.txt). The local service matched the checkout and passed 23 defaults and 22 additional cases.

[Platform checks](https://github.com/Vishnx18/OpenSim/actions) cover Windows Server, macOS and Ubuntu. The [geometry milestone](https://github.com/Vishnx18/OpenSim/actions/runs/53273546423) passed all four jobs. Windows 11 client testing remains open. See [remaining work](ROADMAP.md).

Source updates go to [Vishnx18/OpenSim on GitHub](https://github.com/Vishnx18/OpenSim) on the `main` branch. The project is an unreleased alpha. The cloud setup draft remains separate from the source repository.

To package a local commit run `python scripts/bundle.py ../OpenSim.zip` with a fresh output path. From a new extraction run `python3.14 start.py --check`.

## Earlier milestones
- Started with an unborn work branch and empty origin. Plan, ADR, local setup and loopback health implemented.
- Verified the complete steady-rod workflow before adding beam and ideal Brayton. All three have an original example, equations, diagnostics, reference checks and downloadable results.
- Browser library, wizard, live solver API, SDK tutorial, security limits, documentation, CI definition and licensing are in place. Installation and startup instructions are saved in the cloud draft.

## Original three-model evidence
A clean export of the Git index without generated outputs passed setup and verification with Python 3.12 and Node 24 on Linux. The service ran and returned the documented sample quantities. 65 backend, 2 web unit and 5 Chromium tests passed. See [verification](docs/verification/README.md) and [.opensim/progress.json](.opensim/progress.json). Pre-commit used a writable temporary cache on this cloud machine. The dependency advisory fallback and Starlette warning are documented.

## Resume
In the cloud checkout run `.venv/bin/python dev.py verify` then `.venv/bin/python dev.py run` if the server is stopped. Review ROADMAP.md and .opensim/progress.json. Support different materials along the depth of a custom extrusion. Split at a layer boundary, assign a conductivity to each section and verify interface temperatures, flux continuity and total resistance against a two-material slab.

Before public release, resolve the naming conflict, confirm a private reporting channel, repeat OSV and license checks, obtain independent numerical review and exercise other platforms and accessibility tools.

## Windows 11 follow-up

Windows x64 dependency staging and Windows-targeted static checks passed on Linux. The hosted Windows job checks Python 3.14 with Chromium and the packaged runtime. This environment has no Windows 11 client runner or VM. Use Test-Windows11.cmd from a clean Windows extraction. Record the OS build and actual suite totals from windows11-test.log before changing the compatibility claim.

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
