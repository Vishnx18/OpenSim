"""Create a portable ZIP from a local commit without uploading anything."""

import argparse
import shutil
import subprocess
import tempfile
from pathlib import Path
from zipfile import ZIP_DEFLATED, ZipFile

ROOT = Path(__file__).resolve().parents[1]


def bundle(output: Path) -> None:
    if output.exists():
        raise SystemExit(f"Choose a new output path. {output} already exists.")
    npm = shutil.which("npm") or "npm"
    with tempfile.TemporaryDirectory() as tmp:
        base = Path(tmp)
        source = base / "source.zip"
        subprocess.run(
            ["git", "archive", "--format=zip", "--prefix=OpenSim/", "-o", source, "HEAD"],
            cwd=ROOT,
            check=True,
        )
        with ZipFile(source) as archive:
            archive.extractall(base)
        app = base / "OpenSim"
        web = app / "web"
        subprocess.run([npm, "ci", "--no-fund", "--no-audit"], cwd=web, check=True)
        subprocess.run([npm, "run", "build"], cwd=web, check=True)
        requirements = subprocess.check_output(
            [
                "uv",
                "export",
                "--locked",
                "--no-emit-project",
                "--no-dev",
                "--no-header",
                "--no-annotate",
            ],
            cwd=app,
        )
        with ZipFile(source, "a", compression=ZIP_DEFLATED) as archive:
            archive.writestr("OpenSim/runtime-requirements.txt", requirements)
            for file in sorted((web / "dist").rglob("*")):
                if file.is_file():
                    archive.write(file, file.relative_to(base))
        with ZipFile(source) as archive:
            for file_name in [
                "start.py",
                "Start-OpenSim.cmd",
                "Start-OpenSim.command",
                "web/dist/index.html",
                "web/dist/THIRD_PARTY.txt",
                "runtime-requirements.txt",
            ]:
                archive.getinfo("OpenSim/" + file_name)
            if archive.testzip():
                raise ValueError("Corrupt bundle")
        with source.open("rb") as src, output.open("xb") as dst:
            shutil.copyfileobj(src, dst)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("output", type=Path)
    bundle(parser.parse_args().output)
