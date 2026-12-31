# OpenSim desktop and export checks

The Linux x86-64 build passed all 259 automated tests. All 14 examples ran in Chromium, and all [38 numerical comparisons](solid-checks.md) were within tolerance. The reference table gives errors and limits for each solver. See [measurements](fourteen-tools.txt) for the refinement series.

## What changed

A tube joined to an I-beam produced eight edges with four triangles per edge in a single STL. This can confuse software reading the surface. The underlying volume cells still share faces that carry heat or current.

OpenSim now checks the triangles **after** writing single-precision coordinates in millimetres. It rejects nonfinite or flat triangles, unmatched edges, inconsistent orientation and corners with disconnected groups of faces. When a joint fails, select **Section 1** or **Section 2** beside **STL · mm** and save each separately. Each section has closed ends and retains its location. **Export → ParaView VTU** keeps the complete assembly and computed fields. Section downloads ignore display cuts and exploded spacing.

The app also supplies its own tab icon. This fixes a missing favicon request during the browser run.

## Automated checks

| Check | Result |
| --- | --- |
| Backend and API | 227 pytest tests passed |
| Web calculations and surfaces | 10 Vitest tests passed |
| Chromium workflows, including the fallback with WebGL disabled | 22 Playwright tests passed |
| Static and build checks | Ruff, mypy, Bandit, ESLint, Prettier, TypeScript and Vite passed |
| Environment | CPython 3.14.11, Node 24.22.3, Chromium 156 on Linux x86-64 |

Both the working tree and a clean source export passed setup and verification. There were no skips or test failures. The STL regressions are in [solids.test.ts](../../web/src/solids.test.ts) and [volume.spec.ts](../../web/tests/volume.spec.ts). The additional checks below were run separately and are excluded from the test count.

## Additional browser and file checks

- Created each example in the wizard and compared the case fingerprint with the corresponding API run. Imported each exported case, reloaded it and checked that it persisted.
- Checked normal and 3D views at widths of 360, 390, 800, 1024 and 1280 CSS pixels. No horizontal overflow was detected across 140 layout checks.
- Read back 53 files from the example runs. The 14 case files, 14 manifests and 14 CSV files matched their inputs and results. Checked six VTU files with meshio, audited one DXF with ezdxf and checked four STL files for closed edges and signed volume.
- Tested all 36 ordered pairs of Block, Tube, Channel, I-beam, Angle and Step. Thirty exported one combined STL. Joining an I-beam to a tube, channel or angle in either order required separate downloads. All 42 files had two incident triangles per edge. Signed volume differed from the expected volume by less than 0.00001 mm³ for these two 120 mm sections in an 80 × 80 mm envelope.

## Additional numerical checks

For each ordered pair, a 120 mm copper section and an 80 mm steel section shared a 60 × 75 mm envelope. Each pair ran in both orientations for mass, heat and DC current at medium resolution, for 216 solves. Heating used 373.15 K and 293.15 K at the ends. A −0.002 V potential difference tested current direction.

| Measurement | Result |
| --- | --- |
| Integrated mass vs. area × length × density | Within 10⁻¹² relative tolerance |
| Sum of forward and reversed X centres | Within 10⁻¹² m of 0.2 m |
| Largest relative change in resistance after reversal | 3.013 × 10⁻¹³ against a 10⁻⁹ tolerance |
| Largest relative end imbalance | 3.164 × 10⁻¹³ |

At the largest grid size, eight alternating aluminium and steel blocks, each 240 × 80 × 80 mm, used 13,824 cells. For an 80 K drop the series resistance calculation gives 80 × 0.08² / (0.96 / 205 + 0.96 / 50) = 21.437908496732 W. The solver gave 21.437908496827 W, an absolute difference of 9.53 × 10⁻¹¹ W against a 10⁻⁸ W limit.

## Installation and limits

The extracted desktop build passed the startup check in a path containing spaces, then passed again with package index access disabled. The dependency lock and installed package checks passed. npm audit reported no vulnerabilities. Windows-targeted static analysis passed on 36 Python files. The 27 locked runtime wheels per target were checked for Windows, macOS and Linux on x86-64 and ARM64.

Only Linux x86-64 ran natively. Windows 11, macOS and ARM64 execution remain unverified. The Firefox browser download returned HTTP 403. No external CAD, slicing or ParaView GUI was tested. These checks cover representative educational cases. They do not certify an engineering design or guarantee printability. Starlette emitted a test-client deprecation warning, Vite flagged the size of the lazy 3D bundle and ezdxf could not write its optional cache in this environment.

## Reproduce

Extract the ZIP into a writable folder and open PowerShell in the extracted OpenSim directory. Use standard 64-bit CPython 3.14 with pip and venv. Upgrade 3.14.1 if installed because a dependency excludes that patch. The first launch needs internet access.

```powershell
py -3.14 start.py --check
.\Start-OpenSim.cmd
```

For the full Windows 11 source suite install Node.js 24 with npm and uv, then run `py -3.14 scripts/check_windows11.py`. For a Linux source checkout with the same prerequisites, run the following commands.

```sh
python3.14 dev.py setup
python3.14 dev.py verify
python3.14 dev.py bench
```
