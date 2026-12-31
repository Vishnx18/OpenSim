# Dependency inventory and notices

The top-level Apache license applies to original source. Keep upstream notices and review obligations before distributing artifacts. There are no vendored competitor assets or data. Web runtime notices are copied with whitespace normalized from installed packages to [THIRD_PARTY.txt](../web/public/THIRD_PARTY.txt) and shipped in the bundle. Refresh this file on updates.

| Runtime | Installed on Linux | License |
| --- | --- | --- |
| FastAPI, Pydantic | 0.170.8, 2.14.4 | MIT |
| Uvicorn, Starlette | 0.58.0, 1.11.2 | BSD-3-Clause |
| NumPy, SciPy | 2.6.0, 1.18.1 | BSD-3-Clause with additional component notices including bundled numerical libraries |
| React, React DOM, scheduler | 19.3.1, 19.3.1, 0.28.0 | MIT |
| Lucide React, idb | 0.540.0, 8.0.4 | ISC, with MIT attribution for Feather portions of Lucide |
| Inter via Fontsource | 6.0.2 | SIL OFL 1.1 |

[uv.lock](../uv.lock) and [web/package-lock.json](../web/package-lock.json) inventory transitive versions and integrity data. Python wheels are installed separately. Preserve their dist-info licenses, including bundled BLAS/LAPACK and runtime notices if ever redistributing binaries. Browser tooling includes Vite and Vitest (MIT), TypeScript and Playwright (Apache-2.0), ESLint and Prettier (MIT). Developer Python tools include pytest and mypy (MIT), Ruff (MIT), Bandit and detect-secrets (Apache-2.0), pre-commit (MIT). Browser software is separately installed. This inventory does not constitute legal clearance.
