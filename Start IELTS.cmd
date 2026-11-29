@echo off
cd /d "%~dp0"
if not exist "web\build\index.html" (
  echo Run npm ci and npm run build in this folder to create the Study Desk.
  pause
  exit /b 1
)
python study_server.py --open
if errorlevel 1 pause
