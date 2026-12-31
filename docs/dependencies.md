# Dependency inventory and notices

The top-level Apache license applies to original source. Keep upstream notices and review obligations before distributing artifacts. There are no vendored competitor assets or data. Web runtime notices are copied with whitespace normalized from installed packages to [THIRD_PARTY.txt](../web/public/THIRD_PARTY.txt) and shipped in the bundle. Refresh this file on updates.

| Runtime | Installed on Linux | License |
| --- | --- | --- |
| FastAPI, Pydantic | 0.170.8, 2.14.4 | MIT |
| Uvicorn, Starlette | 0.58.0, 1.11.2 | BSD-3-Clause |
| NumPy, SciPy | 2.6.0, 1.18.1 | BSD-3-Clause with additional component notices including bundled numerical libraries |
| [NetworkX](https://github.com/networkx/networkx) | 3.7 | BSD-3-Clause |
| [scikit-fem](https://github.com/kinnala/scikit-fem) | 13.1.0 | BSD-3-Clause |
| [Shapely](https://github.com/shapely/shapely) | 2.2.0 | BSD-3-Clause |
| [GEOS](https://github.com/libgeos/geos) in Shapely wheel | 3.14.1 | LGPL v2.1, see LICENSE_GEOS in the wheel |
| [ezdxf](https://github.com/mozman/ezdxf) | 1.4.5 | MIT |
| fontTools, pyparsing | 4.69.1, 3.3.4 | MIT, see also fontTools LICENSE.external |
| [meshio](https://github.com/nschloe/meshio) | 5.3.5 | MIT |
| Rich, markdown-it-py, mdurl, Pygments | 15.0.0, 4.4.0, 0.1.2, 2.21.1 | MIT, MIT, MIT, BSD-2-Clause |
| [Three.js](https://github.com/mrdoob/three.js), including OrbitControls, SVGRenderer and STLExporter | 0.188.0 | MIT |
| [D3 Scale Chromatic](https://github.com/d3/d3-scale-chromatic) | 3.1.1 | ISC with ColorBrewer Apache-2.0 notice |
| D3 support libraries and InternMap | See THIRD_PARTY.txt | ISC |
| React, React DOM, scheduler | 19.3.1, 19.3.1, 0.28.0 | MIT |
| Lucide React, idb | 0.540.0, 8.0.4 | ISC, with MIT attribution for Feather portions of Lucide |
| Inter via Fontsource | 6.0.2 | SIL OFL 1.1 |

[uv.lock](../uv.lock) and [web/package-lock.json](../web/package-lock.json) inventory transitive versions and integrity data. Python wheels are installed separately. Preserve their dist-info licenses, including bundled BLAS/LAPACK and runtime notices if ever redistributing binaries. Browser tooling includes Vite and Vitest (MIT), TypeScript and Playwright (Apache-2.0), ESLint and Prettier (MIT). Developer Python tools include pytest and mypy (MIT), Ruff (MIT), Bandit and detect-secrets (Apache-2.0), pre-commit (MIT). Browser software is separately installed. This inventory does not constitute legal clearance.


The plane-stress solver calls scikit-fem's public tensor mesh, vector element and plane-stress elasticity assembly APIs. OpenSim specifies the support and edge loads and recovers center stresses and reactions. The VTU adapter calls meshio's writer with trusted numerical results. Version 5.3.5 dates from 2024. Recheck compatibility and upstream maintenance when changing NumPy or Python. The frontend uses D3 interpolators for magnitude and signed fields. Versions are pinned through package registries and lockfiles. Launch does not fetch code from repository branches.


The network solver uses NetworkX for connectedness and the oriented incidence matrix of a multigraph. The lock selects 3.7 on the tested Python 3.14.11 interpreter and 3.6.1 for the older Python 3.11 source environment. The Python 3.14.1 patch is excluded by NetworkX metadata. The desktop launcher explains how to update.

The polygon plugin calls Shapely for constrained triangulation and coverage tests. Source builds need GEOS 3.12 or newer. The desktop ZIP installs the pinned Shapely wheel separately. It contains the GEOS shared library and its license. Review LGPL source and relinking obligations before redistributing that library. The DXF endpoint uses ezdxf only to create a drawing from verified numeric inputs.

Three.js is installed through the npm lock and bundled locally. Its MIT license is in the browser notices. The 3D component loads on demand. The matching @types/three package is a development dependency. There are no remote textures, fonts, CAD assets or remote requests from the viewer.
