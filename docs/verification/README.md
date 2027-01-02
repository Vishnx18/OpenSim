# Local verification record · 0.1.0a1

## Two-material extrusions

See [100 comparisons across 24 tools](layer-checks.md) including a bonded slab and signed flux checks.

## Thermal extrusions

The [numerical report](wedge-heat-checks.md) covers 97 comparisons across 23 tools. It includes insulated and heated prisms, a Robin boundary series, depth and profile refinement, browser inspection, exports and [raw measurements](wedge-heat-measurements.txt).

## Dimensioned solids

See [90 comparisons across 22 tools](extrusion-checks.md) and [raw results](extrusion-measurements.txt). The extrusion checks cover both outline directions, a translated triangle, a concave bracket, side normals, volume mesh connectivity, geometry exports and reopening cases.

## Time studies, materials and 3D stress

See [84 numerical comparisons for all 21 registered tools](study-checks.md) and [raw results](study-measurements.txt). The new tests include a cooling slab series solution, heat balance at every frame, constant strain and rigid motion, signed axial loads, thermal expansion and restraint, cantilever refinement, VTU nodal displacements and browser exports.

## DC losses and temperature

The [Joule heating study](joule-checks.md) records 77 comparisons for 21 tools, a mesh study and checks of electrical power, local heat generation and cooling. The [raw results](joule-measurements.txt) include timings and dependency versions.

## End-to-end review

The [workspace and desktop check](workspace-review.md) covers a fresh clone, both downloads, the hosted platform matrix, all 21 browser workflows and seven additional cases. It includes a live comparison for detecting an old server after an update.

## Heated assemblies

The [assembly report](assembly-checks.md) records all 72 numerical comparisons and [raw results](assembly-measurements.txt). A clean source export with CPython 3.14.11 on Linux x86-64 passed 382 pytest, 20 Vitest and 40 Playwright Chromium tests. Windows-targeted mypy passed on 47 files. The new browser tests cover split ratios, copies, reordering, material changes, restoring heat inputs, analysis transfer, locating a hot cell, CSV and case downloads, and layouts down to 360 px.

## Hosted platforms

The [CI repair run](https://github.com/Vishnx18/OpenSim/actions/runs/53107118645) on `a746631` passed all four jobs before the section-heating change. The [Windows job](https://github.com/Vishnx18/OpenSim/actions/runs/53107118645/job/164452700263) passed source setup, verification, numerical references and the npm security audit with Python 3.14 and Node.js 24. It built and extracted a fresh ZIP under a directory containing a space, installed the runtime and checked all 21 examples. It then ran `Start-OpenSim.cmd --check` with the package index disabled. The macOS and Ubuntu Python 3.14 jobs also tested the ZIP. Ubuntu additionally passed the source checks on Python 3.12. See the [original failure](#cross-platform-water-bridge-regression) and [current workflow runs](https://github.com/Vishnx18/OpenSim/actions).

Windows 11 client testing is still pending. The hosted runner uses a server image. On Linux we separately verified the hashes and dependency requirements of all 27 locked runtime wheels for each of the Windows x64 and ARM64 targets. Windows ARM64 runtime execution and double-click GUI behaviour on Windows 11 remain unverified. Reports below describe their own earlier builds.

## 3D surface cooling

The [cooling report](cooling-checks.md) records all 68 numerical comparisons and [raw measurements](cooling-measurements.txt). The clean CPython 3.14.11 build on Linux x86-64 passed 355 pytest, 18 Vitest and 38 Chromium tests. The Windows static check passed on 46 files. Browser checks cover cooling both halves independently, moving sections, a blocked surface, case restoration, SI exports, changing analysis, the surface field menu and widths down to 360 px. Native Windows, macOS and ARM64 remain unverified.

## Thermal contacts

The [thermal contact report](contact-checks.md) records all 65 numerical comparisons and [raw measurements](contact-measurements.txt). A clean source export passed 318 pytest, 15 Vitest and 35 Chromium tests on CPython 3.14.11 and Linux x86-64. The Windows static check passed on 44 files. Browser checks cover the preset, SI exports, edits, case restoration, contact maps, switching analyses and widths down to 360 px. The initial tests exposed a stale contact panel after a preset change and a misplaced probe. Both were corrected and are covered by regression tests. Native Windows, macOS and ARM64 remain unverified.

## Circular models and edge convection

The [21-tool report](circular-checks.md) records all 62 comparisons, the heat balance across a split edge and reference tests for the circular models. A clean Linux x86-64 build passed 343 automated tests on CPython 3.14.11 and Chromium. See [measurements](twenty-one-tools.txt). The Windows static check covered 43 Python files. Native Windows, macOS and ARM64 runs remain unverified. The existing optional ezdxf cache warning, test-client deprecation and Vite bundle size advisory remain.

## Polygon heat flow

The [15-tool report](polygon-checks.md) includes all 41 numerical checks, heat balance, mesh convergence, field readback and limitations. See the [benchmark log](fifteen-tools.txt).

## Desktop and export checks

The [follow-up QA report](desktop-checks.md) covers 259 automated checks and 38 numerical references, including individual section downloads, the maximum grid, all combinations of standard profiles and independent checks of the exported files.

## Configurable solids and 3D views

[All 38 live comparisons](solid-checks.md) passed on Linux x86-64 with CPython 3.14.11. The [complete measurements](fourteen-tools.txt) include solver timings and the refinement series. Both a clean source export and the checkout passed 227 pytest, 7 Vitest and 21 Chromium tests after a test helper's return type was corrected. Ruff, mypy, Bandit, ESLint, Prettier, TypeScript and Vite passed. The 3D component is loaded on demand and exceeds Vite's default 500 kB chunk advisory at approximately 613 kB before compression. The existing Starlette client deprecation and optional ezdxf cache warning persist. npm audit reported no vulnerabilities.

| Example | Coarse | Medium | Fine |
| --- | ---: | ---: | ---: |
| Heat sink, heat rate (W) | 403.660 | 406.717 | 407.545 |
| Composite busbar, current (A) | 498.091 | 499.572 | 499.976 |
| Counterweight, mass (kg) | 7.2384 | 7.2384 | 7.2384 |

The analytical two-layer test uses copper and steel blocks of lengths 0.1 and 0.2 m with 0.0032 m² common area and a 100 K drop. The computed heat rate agrees with the series resistance prediction to 7.89 × 10⁻¹² W, below 10⁻⁹ W. The hollow conductor gives −72 A and 0.072 W. The rectangular aluminium solid gives 1.728 kg, centre X of 0.1 m and Ixx of 0.001152 kg·m². Component-level tolerances are listed in the table linked above.

The varying-profile examples have no asserted analytical field solution. Refinement, end-flow balance, signed axial and transverse fluxes, a zero-drop case, and invalid or disconnected profiles are covered. At medium resolution the heat and current examples have relative end-flow imbalances below 10⁻¹³. Check refinement for each new design. Local gradients near corners can remain sensitive to cell size.

A geometry test checks that the cell overlay has four edges per quadrilateral while the surface retains two rendering triangles. Browser tests cover each earlier model's 3D view, camera rotation, custom section editing, split, reorder, property transfer, saving and reloading, small screens, fallback without WebGL, sample probes and downloads. A signed-volume integral of the extruded bracket STL matches 29,200 mm² times its 50 mm depth. meshio readback checks hexahedral ordering, positive volumes, section ownership and density for all three assemblies. No CAD, slicer or ParaView GUI was used. Check STL topology before any fabrication.

Windows-targeted mypy passed on 36 Python files. The desktop Python requirements are byte-identical to the preceding verified 27-wheel list for six target platforms. Three.js is in the prebuilt web assets. Native testing remains limited to Linux x86-64.

## Polygon mesh build

On Linux x86-64 with CPython 3.14.11, the ten physics models and mesh tool passed all 31 live reference checks. See [measurements for every case](eleven-tools.txt) and the [comparison table](reference-checks.md). Constructing and checking the default mesh took a median 2.05 ms over 20 warmed calls to `calculate` on this host, excluding HTTP transport and rendering.

| Reference | Absolute error | Tolerance |
| --- | --- | --- |
| L-bracket triangle area sum vs 0.24 × 0.18 − 0.14 × 0.10 m² | 6.94 × 10⁻¹⁸ m² | 10⁻¹² m² |
| L-bracket nodes by Euler's formula, level 2 | 0 nodes | Exact, 45 nodes |
| Equilateral quality after midpoint splitting | 1.11 × 10⁻¹⁶ | 10⁻¹² |

The bracket has a perimeter of 0.84 m. For levels 0 through 4, counts were 4, 16, 64, 256 and 1,024 triangles. The minimum shape score remained 0.665108 to six decimals. The benchmark compares the sum to the literal 0.0292, while the runtime reference subtracts two rectangle areas. Floating-point rounding explains the small difference.

Tests exercise both input orientations after translation, edge multiplicity, Euler's formula, union area, collinear boundary points, degenerate or crossing shapes, a deadline failure and the 5,632-triangle limit. DXF readback through ezdxf checked units, a single closed polyline, the vertex coordinates and the drawing audit. VTU readback through meshio checked connectivity, coordinates, quality and area. Chromium exercised the real downloads, editing, inspection, persistence and narrow screen width. CAD and ParaView GUIs remain untested.

A fresh source export passed setup, 210 pytest, 5 Vitest and 16 Playwright tests, formatting, lint, mypy, Bandit and production builds. The existing Starlette TestClient deprecation is still present. The restricted Linux home prevented ezdxf from saving its optional cache. DXF creation succeeded. Windows-targeted mypy passed on 34 files. Hash checks passed for 27 runtime wheels per target on Windows x64 and ARM64, macOS 14 x64 and ARM64 and Linux x64 and ARM64. Only Linux x86-64 ran the application. The npm audit reported zero vulnerabilities. The PyPI release metadata for 59 locked releases listed no active advisories. These automated checks cannot establish security.

## Ten-model build with pipe networks

All 28 runtime references passed on CPython 3.14.11, NumPy 2.6.0, SciPy 1.18.1 and NetworkX 3.7 on Linux x86-64. The earlier nine models retain the checks below. See [per-model errors and benchmark results](ten-models.txt).

| Network reference | Expected supply flow in m³/s | Absolute error in m³/s | Tolerance in m³/s |
| --- | --- | --- | --- |
| Two pipes in series | (70/30)π/800000 | 1.69 × 10⁻²¹ | 10⁻¹⁴ |
| Two pipes in parallel | 10.5π/800000 | 6.78 × 10⁻²¹ | 10⁻¹⁴ |
| Five-pipe bridge | 5π/800000 | 3.39 × 10⁻²¹ | 10⁻¹⁴ |
| Manufactured turbulent pair | π/2000 | 2.17 × 10⁻¹⁹ | 10⁻¹³ |

At 70 Pa, 20 mm bore and 0.001 Pa·s viscosity, the laminar flow coefficient is π/800000 m³/s per Pa/m. The series and parallel fixtures use 10 m and 20 m pipes. For the bridge, the exact junction pressures 40 and 30 Pa give pressure gradients 3, 2, 2, 3 and 1 Pa/m in entered order. This satisfies conservation at each junction. At 10,000 and 100,000 Pa, both turbulent bridge cases converged in four Newton updates. The largest observed junction residual over the three runs was 5.42 × 10⁻²⁰ m³/s.

For the turbulent pair, choose roughness to make 1/√f=5 at Re=100,000 by direct substitution into Colebrook. At 5 m/s each 10 m pipe drops 250 kPa. These tolerances allow numerical roundoff and iterative error for these fixtures only. They do not quantify uncertainty in measured friction.

A clean source export passed `python3.14 dev.py setup`, `python3.14 dev.py bench` and `python3.14 dev.py verify`. All 184 pytest, four Vitest and 14 Chromium tests passed. The Starlette test transport warning remains. Checks included the six-node and ten-pipe limit, pressure derivatives, zero and reversed flow, mixed regimes, comparisons to the existing pipe solver and rejected disconnected graphs. Chromium exercised selection by keyboard, edits, mobile layout, saved cases and SI CSV values.

Ruff, mypy, Bandit, ESLint, Prettier, TypeScript and production build passed. Windows-targeted mypy passed on 32 files. All six platform tags listed below resolved 23 runtime wheels with locked hashes. Native Windows 11, macOS and ARM64 checks are pending. NetworkX excludes Python 3.14.1. Use an updated 3.14 patch.

The npm audit reported zero vulnerabilities. All 55 public Python releases in the updated lock were checked against their PyPI JSON records and had no listed active advisories at check time.

## Nine-model build with open-source integrations

On Linux x86-64 with CPython 3.14.11, the nine models passed all 24 built-in comparisons. See [actual measurements for each solver](nine-models.txt). The preceding eight models still use the reference problems and tolerances tabulated below. The structural checks add the following.

| Structural check | Exact value | Observed absolute error | Limit |
| --- | --- | --- | --- |
| Guided axial extension | 10 µm | 2.71 × 10⁻²⁰ m | 10⁻¹³ m |
| Uniform axial stress, max over cells | 2 MPa | 1.77 × 10⁻⁸ Pa | 10⁻⁵ Pa |
| Guided pure bending, lower-right vertical motion, 32 × 8 | −192 µm | 1.465 µm | 1.92 µm |

The first two tolerances allow sparse arithmetic roundoff for an exactly representable linear field. The bending limit is 1% for this specific mesh. With L=1 m, H=0.25 m, t=0.01 m, E=200 GPa, ν=0.3 and M=−1,000 N·m, errors fell from 5.678 to 1.465, 0.372 and 0.166 µm over 16 × 4, 32 × 8, 64 × 16 and 96 × 24 elements. Tests compare successive error ratios with squared mesh spacing ratios to within 4%. See the [derivation](../theory.md).

The clamped example balances a 1,000 N vertical load with a 1,000 N reaction and a 400 N·m moment. Its force and moment imbalances measured 2.74 × 10⁻¹⁰ N and 1.66 × 10⁻¹⁰ N·m. The 44.55 MPa cell peak is mesh-dependent near the clamp.

The clean export passed `python3.14 dev.py setup`, `python3.14 dev.py bench` and `python3.14 dev.py verify` with 150 pytest, 3 Vitest and 12 Chromium tests. Lint, formatting, static typing, Bandit and the production build passed. Starlette still warns about its test transport. The browser tests exercise probing, magnification, palette selection, an invalid support combination, a tension preset, mobile layout and field downloads.

Both VTU round trips checked cell values, coordinates, connectivity and available nodal motion using meshio 5.3.5. An independent check decoded XML, base64 and zlib arrays in both sample downloads and checked counts, selected values and connectivity bounds. The ParaView GUI was not run.

`.venv/bin/mypy --platform win32 opensim_core tests benchmarks dev.py start.py scripts` passed for 30 files. The six platform tags listed below each resolved 22 runtime wheels against the updated hashes. These checks do not execute platform binaries. Native Windows 11, macOS and ARM64 tests remain pending.

`npm --prefix web audit --audit-level=high` reported zero vulnerabilities. Querying the PyPI JSON records for all 53 locked public releases returned no non-withdrawn advisories at check time. These results are source-specific and can change.

## Eight-model desktop build

On Linux x86-64, CPython 3.14.11, NumPy 2.6.0 and SciPy 1.18.1, all 21 built-in comparisons passed. The errors below apply to those reference problems, independently of the user's inputs. See [raw measurements](eight-models.txt) for individual checks, warm timings and refinement data.

| Implemented solver 1.0.0 | Reference cases | Maximum observed absolute error | Absolute tolerance |
| --- | --- | --- | --- |
| Steady rod | Linear, generated and Robin | 5.68 × 10⁻¹⁴ K | 10⁻⁹ K |
| Beam | Two supports × two loads | 0 m | 10⁻¹² m |
| Ideal Brayton | Efficiency and net work | 7.11 × 10⁻¹⁵ percentage points and 0 J/kg | 10⁻⁹ percentage points and 10⁻⁶ J/kg |
| Transient rod | Uniform and sine decay | 0 K and 0.0748745 K | 10⁻¹⁰ K and 0.08 K |
| Free vibration | Quarter cycle, critical and overdamped | 1.11 × 10⁻¹⁶ m | 10⁻¹² m |
| Pipe friction | Laminar and smooth turbulent friction factors | 0 | 10⁻¹¹ |
| Forced vibration | Resonance, off resonance and damped steady response | 3.13 × 10⁻¹⁴ m | 10⁻¹¹ m |
| Steady plate | Insulated strip and sine source | 0 K and 0.0018671 K | 10⁻⁹ K and 0.002 K |

Zeros indicate equal floating-point values for these cases. These limits check the implementation of the equations. They do not establish experimental accuracy.

### Forced vibration

For m=k=1 in SI units, F=2 N and zero damping, the exact displacement from rest at t=π/2 s is π/2 m when ω=1 rad/s and 2/3 m when ω=2 rad/s. With ζ=0.25 and ω=1 rad/s the limiting amplitude is 4 m. The 10⁻¹¹ m allowance accommodates repeated floating-point matrix products. Separate tests compare displacement and velocity with adaptive DOP853 integration within 2 × 10⁻¹⁰ in SI units at six damping and frequency combinations including near resonance. Chromium checks tuning to full precision and the zero-damping warning.

### Steady plate

The 21 × 21 strip reproduces the 350 K linear midpoint. The fixed-edge unit square with G=2π² W/m³ and k=1 W/(m·K) has an exact center of 301 K. For this sine mode the centered operator predicts a relative rise error of [π/(2n sin(π/(2n)))]²−1 on n × n cells, just below 0.002 at n=21. The strip tolerance allows sparse-solve roundoff.

A second case sets G=40π² W/m³, k=20 W/(m·K) and all edges to 293.15 K. Maximum cell temperature errors were 0.0102161, 0.00252304, 0.000633653 and 0.000158595 K on 9, 18, 36 and 72 cells per axis. Tests require successive ratios within 2.5% of four and check both flux components against analytical derivatives. The supplied rectangular example balances energy within 2.55 × 10⁻¹¹ W/m. Its center error of 0.03155 K illustrates why conservation alone cannot establish spatial accuracy.

The plate browser test probes cells with the keyboard, changes the plotted quantity, toggles the mesh, counts 5,355 field rows in the CSV, checks the center coordinates and kelvin value, switches to insulation and checks mobile layout.

### Reproduction

Run these commands from a clean source export with uv, npm, Node 24 and Chromium available.

```sh
python3.14 dev.py setup
python3.14 dev.py bench
python3.14 dev.py verify
.venv/bin/mypy --platform win32 opensim_core tests benchmarks dev.py start.py scripts
```

Both the clean export and cloud checkout passed 129 pytest, 2 Vitest and 10 Chromium tests. Ruff, formatting, mypy, Bandit, ESLint, Prettier, TypeScript and the production build passed. A benchmark variable shared between 1D and 2D coordinates initially failed static checking. Separate names fixed that before the successful rerun. The Starlette TestClient deprecation warning remains. Windows-targeted static checking passed for 26 files. Native Windows 11, macOS and ARM64 runs are pending. Use `Test-Windows11.cmd` for a Windows 11 x64 test log.

## Earlier three-model build

Linux x86-64, Python 3.12.14, uv 0.13.9, Node 24.22.3, npm 11.19.1, Chromium 156.0.8078.79. See [measured data](measurements.txt). These are comparisons within specified equations. No experimental validation or professional certification is implied.

| Implemented solver | Independent references | Largest observed reference error | Absolute limit |
| --- | --- | --- | --- |
| Heat 1.0.0 | Linear midpoint 340 K, generated midpoint 390 K, convective surface 340 K | 5.68×10⁻¹⁴ K | 10⁻⁹ K |
| Beam 1.0.0 | Simple point and uniform, cantilever point and uniform | 0 m in these four binary64 comparisons | 10⁻¹² m |
| Brayton 1.0.0 | r=2^(7/2), k=1.4, T₁=300 K, T₃=1400 K | 7.11×10⁻¹⁵ percentage points, 0 J/kg | 10⁻⁹ percentage points, 10⁻⁶ J/kg |

The rod references use L=2 m, k=4 W/(m·K), 380 and 300 K, 11 nodes. The generated case adds 400 W/m³. The Robin reference uses h=2 W/(m²·K) without generation. In the latter, film and conductive resistances are equal. At 3, 11, 101 and 1001 nodes the independent profile tests allow 10⁻⁷ K and 10⁻⁶ W/m² for differentiated flux and energy imbalance, allowing extra roundoff as spacing shrinks. The midpoint interpolation error for the quadratic fell from 12.5 to 3.125 to 0.78125 K over 3, 5 and 9 nodes. The 1001-node maximum nodal error was 9.38×10⁻¹² K. Nodal roundoff need not decrease. The refinement test checks a factor of four through 65 nodes.

For the 2 m, 1,200 N, EI=1.6×10⁶ N·m² beam, peak values are 0.000125, 0.000078125, 0.002 and 0.00075 m in table order. Additional checks use a 3 m span, 800 N, zero load, shear jumps, slope, reactions and moment equilibrium. For Brayton, the reference doubles absolute temperature in compression. Expected net work is 402,000 J/kg and efficiency is 50%. Five additional ratios from 1.01 to 100 check paths, first law and analytical efficiency. Closed-form reference limits allow floating-point operation ordering while remaining small relative to the quantities. These limits apply to fixtures only.

## Commands from the repository root

- `python dev.py setup` installed uv.lock and web/package-lock.json and built the web assets.
- `python dev.py verify` passed Ruff lint and format, strict mypy (untyped library imports ignored), 65 pytest cases, Bandit on opensim_core, ESLint and Prettier, 2 Vitest cases, TypeScript production build and 5 Chromium tests. No test skips. Starlette issued a deprecation warning about the httpx TestClient transport. Reassess before upgrading Starlette.
- `CAPTURE=1 python dev.py verify` refreshed the actual browser screenshot during the successful rod test on Linux.
- `python dev.py bench` produced measurements.txt. Timings are medians of 20 warmed calculate calls per example including verification, excluding network and plotting. No performance threshold was applied.
- `npm --prefix web audit --audit-level=high` reported zero vulnerabilities. OSV failed at the proxy during `uv audit --locked`. A fallback check of the 51 version-specific public PyPI JSON records reported no non-withdrawn advisories. These records can change. Rerun audits before release.

Earlier corrections covered a quadratic reference arithmetic error, a JSX typo, font import, Vitest picking up browser specs and ambiguous browser locators. All affected suites were rerun. Remote CI, other operating systems, unrelated browsers and screen-reader behavior remain unverified.

A fresh export using `git checkout-index --all --prefix=<empty-directory>/` passed setup and verification without a pre-existing virtual environment, node_modules or web build. Download caches were reused. Both local pre-commit hooks passed after setting PRE_COMMIT_HOME to a writable temporary directory. The detect-secrets scan of tracked files reported no matches.

## Python 3.14 compatibility

On Linux x86-64, a fresh source export using CPython 3.14.10 passed `python3.14 dev.py setup` and `python3.14 dev.py verify` with 65 pytest, 2 Vitest and 5 Chromium tests. The Windows host guard rejected Linux and accepted simulated Windows 11 x64 metadata under Python 3.14. Native Windows execution remains pending. The earlier measurements above remain specific to Python 3.12.

## Windows 11 x64 preflight

**Native run pending.** This workspace offers Linux without a Windows installation or runner. On Linux, the following checks targeted CPython 3.14 and Windows x64. Use empty staging directories separate from installed dependencies.

```bash
stage=$(mktemp -d)
uv export --frozen --no-emit-project -o "$stage/requirements.txt"
uv pip install --target "$stage/python" --require-hashes --only-binary=:all: --python-version 3.14 --python-platform x86_64-pc-windows-msvc -r "$stage/requirements.txt"
mkdir "$stage/web"
cp web/package*.json "$stage/web/"
(cd "$stage/web" && npm ci --os=win32 --cpu=x64 --ignore-scripts --no-fund --no-audit)
.venv/bin/mypy --platform win32 opensim_core tests benchmarks dev.py scripts
```

49 Python distributions and 187 npm packages staged. NumPy, SciPy, Pydantic Core, esbuild and Rollup contained x86-64 PE binaries. Static typing passed for 15 files. The Windows helper exited with status 1 on Linux before installing or running anything, as intended. These checks do not execute the Windows binaries, npm lifecycle scripts or browser. Use Test-Windows11.cmd on a Windows 11 PC to collect actual results.

## Python 3.14.11 bundle

CPython 3.14.11 was the newest stable 3.14 patch listed by uv 0.14.0 and the Python Software Foundation's Windows NuGet package at packaging time. Clean Linux x64 setup and verification with this interpreter passed 65 pytest, 2 Vitest and 5 Playwright tests. A Windows-targeted pip download verified all 16 runtime wheels against lockfile hashes. Native Windows testing remains pending.

To assemble the prebuilt download, use the tracked source files, add web/dist from a clean production build, and include the output of `uv export --frozen --no-dev --no-emit-project --no-header --no-annotate -o runtime-requirements.txt`. Exclude local environments and node_modules.

## Desktop platform checks

Python 3.14.11 pip downloaded 16 runtime wheels per target, enforcing the SHA-256 hashes exported from uv.lock. The selected platform tags were win_amd64, win_arm64, macosx_14_0_arm64, macosx_14_0_x86_64, manylinux_2_28_x86_64 and manylinux_2_28_aarch64. Linux also allowed the matching manylinux2014 compatibility tag. This checks distribution availability only. Linux x86-64 is the sole native runtime tested here. CI now specifies Ubuntu, macOS and Windows hosted runners for Python 3.14 plus a Linux 3.12 source regression. Windows hosted CI is not a Windows 11 desktop test. No remote CI run is claimed.

Run `python scripts/bundle.py ../OpenSim.zip` with Git, uv, Node and npm available. The script archives committed HEAD, builds web assets in temporary storage, adds hash-locked runtime requirements and checks archive integrity. Choose a new output filename each time. No publishing is performed.

## Six-model desktop build

From a clean source export on Linux x86-64 and CPython 3.14.11, `python3.14 dev.py setup`, `python3.14 dev.py bench` and `python3.14 dev.py verify` passed. The expanded suite includes 100 pytest, 2 Vitest and 8 Chromium tests, with the existing Starlette warning. Lint, formatting, static checks, Bandit and production build passed. [Measurements](six-models.txt) include all six examples. The earlier three-model checks and measurements above describe the previous milestone.

| Additional solver | Independent checks | Largest live reference error | Limit for those fixtures |
| --- | --- | --- | --- |
| Transient rod 1.0.0 | Isothermal and first sine mode at 40 s | 0.0748745 K | 0.08 K for the pulse, 10⁻¹⁰ K for zero amplitude |
| Free vibration 1.0.0 | Quarter period, critical decay, two exponential modes | 1.11×10⁻¹⁶ m | 10⁻¹² m |
| Pipe friction 1.0.0 | Laminar f=0.064 and smooth turbulent f≈0.01798977308427 | 0 in these binary64 comparisons | 10⁻¹¹ dimensionless |

For the pulse, the exact center is 20 + 80 exp(−π²/10) °C, and the reported 49.8915 °C differs by under 0.1% of the initial rise. The discrete heat imbalance was 6.78×10⁻⁷ J/m² over 1.276×10⁷ J/m² removed. At fixed 101 nodes the time error relative to continuous-time discrete-space evolution dropped from 0.57139 K to 0.03626 K over 25 to 400 steps. At fixed 200 steps the spatial error compared with backward Euler on the continuous spatial mode dropped from 0.24161 K to 0.000943 K over 11 to 161 nodes. Tests require refinement ratios within 2% of 2 and 4 respectively for the selected meshes.

Vibration checks compare x and v against a separate state-matrix exponential across eight damping ratios with 2×10⁻¹² absolute tolerance. Mechanical energy must be nonincreasing within 10⁻¹² J. Pipe tests separately use Hagen–Poiseuille flow and choose roughness to yield known 1/√f values of 4, 5, 6 and 7. The near-roundoff limits check the algebra and scalar root, not measured material or friction accuracy. The browser tests include the transient field slider, rejected grids, a damping change, a run export, mobile pipe flow and rejected transitional flow.

## Cross-platform water bridge regression

In [the diagnostic run](https://github.com/Vishnx18/OpenSim/actions/runs/53106676210), macOS and Windows both failed the literal CSV comparison for 40 Pa at node A after reversing pipe 5. Both Ubuntu jobs passed. The linear solve can retain different final digits across platforms. The export keeps them. The browser check now verifies one row for each of nodes A and B and the reversed branch loss, matching the run fingerprint, units and unrounded API value. It checks the analytical pressures 40, 30 and −10 Pa with absolute error below 10⁻¹⁰ Pa. No production calculation or export precision changed.
