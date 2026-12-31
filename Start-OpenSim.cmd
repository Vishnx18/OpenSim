@echo off
setlocal
cd /d "%~dp0" || exit /b 1
py -3.14 -V >nul 2>&1
if errorlevel 1 (
    python start.py
) else (
    py -3.14 start.py
)
set "result=%errorlevel%"
if not "%result%"=="0" (
    echo OpenSim could not start. Check the message above and your Python 3.14 x64 installation.
    pause
)
exit /b %result%
