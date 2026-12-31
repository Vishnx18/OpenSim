"""Start the prebuilt bundle with only a standard Python 3.14 installation."""

import argparse
import hashlib
import os
import subprocess
import sys
import sysconfig
import venv
from pathlib import Path

from dev import command, root, serve


def runtime_dir(requirements: Path) -> Path:
    # Keep runtime installations separate from development and from other patches.
    version = ".".join(map(str, sys.version_info[:3]))
    digest = hashlib.sha256(requirements.read_bytes()).hexdigest()[:12]
    return root / ".opensim-runtime" / f"{sysconfig.get_platform()}-{version}-{digest}"


def prepare() -> Path:
    if sys.version_info[:2] != (3, 14) or sys.implementation.name != "cpython":
        raise SystemExit("Use CPython 3.14. On Windows try py -3.14 start.py")
    if sys.version_info[:3] == (3, 14, 1):
        raise SystemExit("NetworkX excludes Python 3.14.1. Update to a newer Python 3.14 patch.")
    if sys.platform == "win32" and sysconfig.get_platform() not in {"win-amd64", "win-arm64"}:
        raise SystemExit("Install the Windows x64 or ARM64 version of Python 3.14.")
    requirements = root / "runtime-requirements.txt"
    if not requirements.is_file() or not (root / "web/dist/index.html").is_file():
        raise SystemExit(
            "Extract the complete prebuilt ZIP, or use dev.py run for a source checkout."
        )
    env = runtime_dir(requirements)
    python = env / ("Scripts/python.exe" if os.name == "nt" else "bin/python")
    ready = env / ".ready"
    if not python.is_file() or not ready.is_file():
        print("Preparing OpenSim. First launch requires an internet connection.", flush=True)
        venv.create(env, with_pip=True)
        command(
            python,
            "-m",
            "pip",
            "install",
            "--disable-pip-version-check",
            "--only-binary=:all:",
            "--require-hashes",
            "-r",
            requirements,
        )
        command(python, "-m", "pip", "check")
        ready.touch()
    return python


def check_examples() -> None:
    # Called in the runtime environment, where the solver dependencies live.
    from opensim_core.api import calculate, registry
    from opensim_core.sdk import Case

    for name in registry:
        case = Case.model_validate_json((root / "examples" / f"{name}.json").read_bytes())
        run = calculate(case)
        if (
            case.solver != name
            or not run.verification
            or any(test.error > test.tolerance for test in run.verification)
        ):
            raise SystemExit(f"{name}: reference checks failed")
        print(f"{name} passed | {len(run.verification)} references")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument(
        "--check",
        action="store_true",
        help="Run every example and check its references, then exit.",
    )
    args = parser.parse_args()
    try:
        print("OpenSim with Python", sys.version.split()[0], flush=True)
        interpreter = prepare()
        if args.check:
            command(interpreter, "-c", "from start import check_examples; check_examples()")
        else:
            serve(interpreter, 8765)
    except KeyboardInterrupt:
        pass
    except subprocess.CalledProcessError as error:
        sys.exit(error.returncode)
