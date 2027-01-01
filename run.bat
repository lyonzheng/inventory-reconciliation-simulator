@echo off
cd /d "%~dp0"
py -3 app.py
if errorlevel 1 (
  echo.
  echo Unable to launch via Python launcher. Trying python...
  python app.py
)
pause
