"""Verify the actual Windows 11 x64 installation and save a local test log."""

import os
import subprocess
import sys
import sysconfig
from pathlib import Path
from typing import TextIO

ROOT = Path(__file__).resolve().parents[1]


def check_host() -> str:
    if sys.platform != "win32":
        raise RuntimeError("Windows 11 required. This host is " + sys.platform)
    version = sys.getwindowsversion()
    if version.product_type != 1 or version.major != 10 or version.build < 22000:
        raise RuntimeError(f"Expected Windows 11 client. Detected {version}")
    if sysconfig.get_platform() != "win-amd64" or sys.version_info[:2] not in {(3, 12), (3, 14)}:
        raise RuntimeError("Use 64-bit x86 Python 3.14 or 3.12 for this test.")
    return f"Windows 11 client build {version.build}, x64, Python {sys.version.split()[0]}"


def record(log: TextIO, text: str) -> None:
    print(text, flush=True)
    print(text, file=log, flush=True)


def main() -> int:
    with (ROOT / "windows11-test.log").open("w", encoding="utf-8") as log:
        try:
            record(log, check_host())
            for args in [
                ["uv", "--version"],
                ["node", "--version"],
                [sys.executable, "dev.py", "setup"],
                ["node", "web/node_modules/@playwright/test/cli.js", "install", "chromium"],
                [sys.executable, "dev.py", "verify"],
            ]:
                record(log, "Running " + " ".join([Path(args[0]).name, *args[1:]]))
                subprocess.run(
                    args,
                    cwd=ROOT,
                    check=True,
                    env={**os.environ, "PYTHONUTF8": "1"},
                    stdout=log,
                    stderr=subprocess.STDOUT,
                )
        except (RuntimeError, OSError, subprocess.CalledProcessError) as exc:
            record(log, f"Verification incomplete. {exc}")
            return 1
        record(log, "Windows 11 verification passed.")
        return 0


if __name__ == "__main__":
    sys.exit(main())
