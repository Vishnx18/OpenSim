# OpenSim end-to-end check

The [tested revision](https://github.com/Vishnx18/OpenSim/commit/3c8e9273e401a2f4ab1f38d7e1328f50fd50129b) passed all 442 automated tests and all [72 numerical comparisons](assembly-checks.md) across 21 tools. The local server needed a restart after earlier source updates. The distributed ZIP already contained the current engine.

## What was wrong

The process listening on the workspace loopback port 8765 was serving 14 tools. Its health endpoint returned success. Its catalog still described the earlier thermal model without section heating. The source checkout and the desktop download contained the current 21 tools.

Rebuilding the interface and restarting the local engine on the same port restored all 21 tools. All 14 served web files then matched the fresh build and the desktop package byte for byte. The engine source digest matched the clean checkout for all 28 example runs. No solver change or reset of browser storage was necessary.

## Checks performed

| Check | Result |
| --- | --- |
| Fresh clone of GitHub main at the tested revision | Git object check passed. All 187 tracked files matched the workspace and desktop ZIP. Both ZIPs passed integrity checks. |
| Local install and tests | Linux x86-64, CPython 3.14.11, Node 24.22.3. The lockfile and installed dependencies passed their consistency checks. 382 pytest, 20 Vitest and 40 Chromium tests passed. |
| Hosted checks | [All four jobs](https://github.com/Vishnx18/OpenSim/actions/runs/53134775038) passed. Windows, macOS and Ubuntu ran Python 3.14 and checked the desktop build. Ubuntu also ran Python 3.12. The [Windows job](https://github.com/Vishnx18/OpenSim/actions/runs/53134775038/job/164539054527) checked the offline launcher from a path with spaces. |
| Desktop startup | Fresh extraction to a folder with spaces on Linux. First setup used cached, hash-checked dependencies. All 21 examples passed both the initial check and a repeat with the package index disabled. |
| Live API | All 21 default cases and 7 additional cases validated and solved. Default inputs, fingerprints and results matched the two preceding sets of recorded desktop runs. |
| Packaged browser workflows | Created, ran, exported, reimported and reopened all 21 examples. Checked ordinary and spatial views at widths of 360, 390, 800, 1024 and 1280 pixels. No layout overflows or browser console errors were flagged. |
| Downloads | Checked 21 case files, 21 manifests and CSV files containing 32,447 rows in total. Reopened 7 VTU, 11 STL and 2 DXF files to check fields or geometry. |
| Heated assemblies | Both imported examples reproduced the supplied case, CSV, VTU and STL files byte for byte. Only execution time differed in the run manifests. All seven split ratios preserved total watts. |
| Additional numerical checks | 36 ordered profile pairs, 36 ordered material pairs and an eight-section 13,824-cell model passed. The largest absolute section balance error was 1.43 × 10⁻¹² W. |
| Static and dependency checks | Ruff, mypy including Windows-targeted checking of 47 files, Bandit, ESLint, Prettier, TypeScript, production build and both pre-commit hooks passed. The secret scan had no findings and npm reported no vulnerabilities. |

## Check an existing installation

Save open work and export important cases before updating. Stop the old server with Ctrl+C in its terminal. Keep the same browser profile, hostname and port to retain access to the local case library.

For a source checkout after pulling changes, run `python dev.py setup` and then `python dev.py run`. On Windows use `py -3.14` in place of `python`. For a prebuilt Windows ZIP, extract it into a fresh folder, run `.\Start-OpenSim.cmd --check` in PowerShell and then launch `.\Start-OpenSim.cmd`. Reload the browser after starting the new server.

Open **3D builder → Replace assembly → 60 W · Nichrome heater** and run the default Medium case. The generated heat and outward convection should each read **60 W** and the hottest cell should read about **40.68 °C**. Compare [the finer grid](assembly-checks.md#spatial-examples) before interpreting the local peak.

### Optional live comparison

From the project root with the server running on its default port, the following Python 3.14 check compares the live backend, case inputs and served assets with that installation. It runs only the supplied examples. Run it in a second terminal, separately from the [test suite](../../README.md#rebuild-and-verify).

```python
import hashlib
import json
from pathlib import Path
from urllib.request import Request, urlopen


def local(path, body=None):
    request = Request("http://127.0.0.1:8765" + path, data=body)
    if body is not None:
        request.add_header("Content-Type", "application/json")
    with urlopen(request, timeout=10) as response:
        return response.read()


examples = sorted(Path("examples").glob("*.json"))
extra = sorted(Path("docs/cases").glob("*.json"))
catalog = json.loads(local("/api/v1/solvers"))
assert examples and {p.stem for p in examples} == {s["id"] for s in catalog}
source = hashlib.sha256()
for file in sorted(Path("opensim_core").glob("*.py")):
    source.update(file.name.encode() + file.read_bytes())
for case in examples + extra:
    run = json.loads(local("/api/v1/runs", case.read_bytes()))
    assert run["source_digest"] == source.hexdigest(), case
    assert run["case"] == json.loads(case.read_bytes()), case
    assert run["verification"] and all(
        v["error"] <= v["tolerance"] for v in run["verification"]
    ), case
dist = Path("web/dist")
assert (dist / "index.html").is_file()
for file in dist.rglob("*"):
    if file.is_file():
        name = file.relative_to(dist).as_posix()
        assert local("/" if name == "index.html" else "/" + name) == file.read_bytes(), name
print(len(examples), "tools and", len(extra), "additional cases passed")
```

## Limits

Windows 11 desktop and Windows ARM64 execution remain unverified. The hosted Windows job uses a server image. Browser automation used Chromium. The OSV endpoint was unreachable after retrying. The fallback check read PyPI metadata for every one of the 59 pinned releases, which listed no active advisories. That check has limited coverage. Starlette warned that its current HTTPX test client integration is deprecated, and Vite flagged the size of the 3D bundle. These are maintenance items. The app remains an educational alpha requiring independent review before engineering use.
