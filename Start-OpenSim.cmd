@echo off
setlocal
cd /d "%~dp0" || exit /b 1
set "mode="
if /i "%~1"=="--check" set "mode=--check"
py -3.14 -V >nul 2>&1
if errorlevel 1 (
    python start.py %mode%
) else (
    py -3.14 start.py %mode%
)
set "result=%errorlevel%"
if not "%result%"=="0" (
    echo OpenSim could not start. Check the message above and your Python 3.14 x64 installation.
    if not defined mode pause
)
exit /b %result%
