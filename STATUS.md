# OpenSim local alpha · 0.1.0a1

## Current milestone
Eight models are available. Forced vibration and steady 2D plate conduction join the six earlier solvers. The clean export and cloud checkout passed 129 backend, 2 frontend unit and 10 Chromium tests on Linux x86-64 with Python 3.14.11. See the [current results](docs/verification/README.md) and [raw data](docs/verification/eight-models.txt). Windows, macOS and ARM64 native tests are pending.

The cloud checkout now runs on Python 3.14.11. The draft installation and startup instructions use the same interpreter. The local health, eight-model catalog and plate example passed. The draft awaits user publication. The code remains local.

To package a local commit run `python scripts/bundle.py ../OpenSim.zip` with a fresh output path. From a new extraction run `python3.14 start.py --check`.

## Earlier milestones
- Started with an unborn work branch and empty origin. Plan, ADR, local setup and loopback health implemented.
- Verified the complete steady-rod workflow before adding beam and ideal Brayton. All three have an original example, equations, diagnostics, reference checks and downloadable results.
- Browser library, wizard, live solver API, SDK tutorial, security limits, documentation, CI definition and licensing are in place. Installation and startup instructions are saved in the cloud draft. No push, publication or release performed.

## Original three-model evidence
A clean export of the Git index without generated outputs passed setup and verification with Python 3.12 and Node 24 on Linux. The service ran and returned the documented sample quantities. 65 backend, 2 web unit and 5 Chromium tests passed. See [verification](docs/verification/README.md) and [.opensim/progress.json](.opensim/progress.json). Pre-commit used a writable temporary cache on this cloud machine. The dependency advisory fallback and Starlette warning are documented.

## Resume
In the cloud checkout run `.venv/bin/python dev.py verify` then `.venv/bin/python dev.py run` if the server is stopped. Review ROADMAP.md and .opensim/progress.json. The next numerical increment is plane-stress finite elements with patch and equilibrium checks. Keep unverified modules out of the registry.

Before public release, resolve the naming conflict, confirm a private reporting channel, repeat OSV and license checks, obtain independent numerical review and exercise other platforms and accessibility tools. The GitHub repository was empty during setup. Keep a copy of this source before refreshing from the remote.

## Windows 11 follow-up

Windows x64 dependency staging and Windows-targeted static checks passed on Linux. Native execution remains pending because this environment has no Windows 11 runner or VM. Use Test-Windows11.cmd from a clean Windows extraction. Record the OS build and actual suite totals from windows11-test.log before changing the compatibility claim.

The Windows test launcher now targets Python 3.14 x64. A clean Linux installation with CPython 3.14.10 passed all 72 tests. Windows CPython 3.14 wheels were staged with hash verification. The CI definition now covers Python 3.12 and 3.14 on Linux.

## Python 3.14 ready-to-run ZIP

Start-OpenSim.cmd uses the selected Python 3.14 patch in a separate environment. The prebuilt interface removes the need for Node and uv at runtime. CPython 3.14.11 passed all 72 tests on Linux. A fresh extraction installed the 16 runtime dependencies, served the interface in Chromium, and solved all three examples with Python 3.14.11. Native Windows 11 execution is still pending.

## Desktop packaging
Added a common Python 3.14 ZIP builder, Windows and POSIX launchers, packaged example checks and a CI matrix. Runtime package downloads passed on six target tags.

## Forced vibration and 2D heat

The harmonic oscillator passed 12 tests including time histories, resonant growth, limiting amplitudes and input validation. The plate passed 15 tests covering linear and sinusoidal solutions, both flux components, conservation, refinement and limits. Added browser tests for tuning, zero damping, the plate field, keyboard navigation, CSV and mobile layout. The earlier six-model results remain in docs/verification/six-models.txt.
