@echo off
cd /d "%~dp0"
where py >nul 2>&1
if errorlevel 1 (
  python start.py
) else (
  py -3 start.py
)
if errorlevel 1 (
  echo Please check Python 3 installation and extract the full ZIP.
  pause
)
