@echo off
setlocal
cd /d "%~dp0" || exit /b 1
echo Running OpenSim tests. Details will be written to windows11-test.log.
py -3.12 scripts\check_windows11.py
set "result=%errorlevel%"
if not "%result%"=="0" echo Check that Python 3.12 x64 with py launcher, Node 24 with npm, and uv are installed.
pause
exit /b %result%
