# Local verification record · 0.1.0a1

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
