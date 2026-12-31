"""Start the prebuilt bundle with only a standard Python 3.14 installation."""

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
    return root / ".opensim-runtime" / f"{version}-{digest}"


def prepare() -> Path:
    if sys.version_info[:2] != (3, 14) or sys.implementation.name != "cpython":
        raise SystemExit("Use CPython 3.14. On Windows try py -3.14 start.py")
    if sys.platform == "win32" and sysconfig.get_platform() != "win-amd64":
        raise SystemExit("Install the Windows x64 version of Python 3.14.")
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


if __name__ == "__main__":
    try:
        print("OpenSim with Python", sys.version.split()[0], flush=True)
        serve(prepare(), 8765)
    except KeyboardInterrupt:
        pass
    except subprocess.CalledProcessError as error:
        sys.exit(error.returncode)
