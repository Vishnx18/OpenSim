#!/bin/sh
# macOS Terminal and Linux shells
set -eu
cd "$(dirname "$0")"
for interpreter in python3.14 python3 python; do
    if command -v "$interpreter" >/dev/null 2>&1 &&
        "$interpreter" -c 'import sys; sys.exit(sys.version_info[:2] != (3, 14))'
    then
        exec "$interpreter" start.py "$@"
    fi
done
echo "Install standard CPython 3.14 with venv and pip, then start OpenSim again." >&2
exit 1
