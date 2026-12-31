# OpenSim local alpha · 0.1.0a1

## Current milestone
Six models are available in the desktop bundle. Added transient cooling, damped free vibration and pipe loss after the first three models. The clean Linux x86-64 Python 3.14.11 build passed 100 backend, 2 frontend unit and 8 Chromium tests. See docs/verification/six-models.txt. Package with `python scripts/bundle.py ../OpenSim.zip` from a local commit. Check a fresh extraction with `python3.14 start.py --check`. Native tests on Windows, macOS and ARM64 remain pending.

## Earlier milestones
- Started with an unborn work branch and empty origin. Plan, ADR, local setup and loopback health implemented.
- Verified the complete steady-rod workflow before adding beam and ideal Brayton. All three have an original example, equations, diagnostics, reference checks and downloadable results.
- Browser library, wizard, live solver API, SDK tutorial, security limits, documentation, CI definition and licensing are in place. Installation and startup instructions are saved in the cloud draft. No push, publication or release performed.

## Evidence
A clean export of the Git index without generated outputs passed setup and verification with Python 3.12 and Node 24 on Linux. The service ran and returned the documented sample quantities. 65 backend, 2 web unit and 5 Chromium tests passed. See [verification](docs/verification/README.md) and [.opensim/progress.json](.opensim/progress.json). Pre-commit used a writable temporary cache on this cloud machine. The dependency advisory fallback and Starlette warning are documented.

## Resume
Run `python dev.py verify` then `python dev.py run` from the root. Review ROADMAP.md. The next numerical increment is harmonically forced vibration with resonance checks. Keep unverified modules out of the registry.

Before public release, resolve the naming conflict, confirm a private reporting channel, repeat OSV and license checks, obtain independent numerical review and exercise other platforms and accessibility tools. The GitHub repository was empty during setup. Keep a copy of this source before refreshing from the remote.

## Windows 11 follow-up

Windows x64 dependency staging and Windows-targeted static checks passed on Linux. Native execution remains pending because this environment has no Windows 11 runner or VM. Use Test-Windows11.cmd from a clean Windows extraction. Record the OS build and actual suite totals from windows11-test.log before changing the compatibility claim.

The Windows test launcher now targets Python 3.14 x64. A clean Linux installation with CPython 3.14.10 passed all 72 tests. Windows CPython 3.14 wheels were staged with hash verification. The CI definition now covers Python 3.12 and 3.14 on Linux.

## Python 3.14 ready-to-run ZIP

Start-OpenSim.cmd uses the selected Python 3.14 patch in a separate environment. The prebuilt interface removes the need for Node and uv at runtime. CPython 3.14.11 passed all 72 tests on Linux. A fresh extraction installed the 16 runtime dependencies, served the interface in Chromium, and solved all three examples with Python 3.14.11. Native Windows 11 execution is still pending.

## Desktop packaging
Added a common Python 3.14 ZIP builder, Windows and POSIX launchers, packaged example checks and a CI matrix. Runtime package downloads passed on six target tags.
