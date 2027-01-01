"""Portable bootstrap, local server and verification entry point."""

import os
import shutil
import subprocess
import sys
from pathlib import Path

root = Path(__file__).resolve().parent
web = root / "web"
python = root / ".venv" / ("Scripts/python.exe" if os.name == "nt" else "bin/python")
npm = shutil.which("npm") or "npm"


def command(*args: str | Path, cwd: Path = root) -> None:
    if os.getenv("GITHUB_ACTIONS") and sys.argv[1:2] == ["verify"]:
        # Preserve normal output and expose the failing stage in the Checks tab.
        tail: list[str] = []
        with subprocess.Popen(
            args,
            cwd=cwd,
            stdout=subprocess.PIPE,
            stderr=subprocess.STDOUT,
            text=True,
            errors="replace",
        ) as process:
            if process.stdout is None:
                raise RuntimeError("Missing command output")
            for line in process.stdout:
                print(line, end="", flush=True)
                tail.append(line)
                if len(tail) > 32:
                    tail.pop(0)
        if process.returncode:
            stage = " ".join(str(a) for a in args[1:3])
            detail = (
                "".join(tail)[-3000:].replace("%", "%25").replace("\r", "%0D").replace("\n", "%0A")
            )
            print(f"::error title=Verification {stage}::{detail}")
            raise subprocess.CalledProcessError(process.returncode, args)
    else:
        subprocess.run(args, check=True, cwd=cwd)


def setup() -> None:
    command("uv", "sync", "--frozen", "--python", sys.executable)
    command(npm, "ci", "--no-audit", "--no-fund", cwd=web)
    command(npm, "run", "build", cwd=web)


def serve(interpreter: Path, port: int) -> None:
    command(
        interpreter,
        "-m",
        "uvicorn",
        "opensim_core.api:app",
        "--host",
        "127.0.0.1",
        "--port",
        str(port),
        "--no-access-log",
        "--no-proxy-headers",
        "--limit-concurrency",
        "32",
    )


def main() -> None:
    mode = sys.argv[1] if len(sys.argv) > 1 else "run"
    if mode not in {"setup", "run", "verify", "bench", "serve"}:
        raise SystemExit("Choose setup, run, serve, verify or bench.")
    if mode == "setup" or not python.exists() or not (web / "dist/index.html").exists():
        setup()
    if mode in ("run", "serve"):
        serve(python, 8765 if mode == "run" else 8766)
    if mode == "verify":
        for args in [
            ["ruff", "check", "."],
            ["ruff", "format", "--check", "."],
            ["mypy", "opensim_core", "tests", "benchmarks", "dev.py", "start.py"],
            ["pytest", "-q"],
            ["bandit", "-q", "-r", "opensim_core"],
        ]:
            command(python, "-m", *args)
        for action in ["lint", "test", "build", "e2e"]:
            command(npm, "run", action, cwd=web)
    if mode == "bench":
        command(python, "-m", "benchmarks.measure")


if __name__ == "__main__":
    try:
        main()
    except KeyboardInterrupt:
        pass
    except subprocess.CalledProcessError as error:
        sys.exit(error.returncode)
