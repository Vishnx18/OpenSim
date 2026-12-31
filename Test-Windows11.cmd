@echo off
setlocal
cd /d "%~dp0" || exit /b 1
echo Running OpenSim tests. Details will be written to windows11-test.log.
where py >nul 2>&1
if errorlevel 1 (
    python scripts\check_windows11.py
) else (
    py -3.14 scripts\check_windows11.py
)
set "result=%errorlevel%"
if not "%result%"=="0" echo Check that Python 3.14 x64, Node 24 with npm, and uv are installed.
pause
exit /b %result%
