@echo off
setlocal
cd /d "%~dp0"
where.exe node.exe >nul 2>&1
if errorlevel 1 (
  echo ClusterLab requires Node.js 22 or later.
  pause
  exit /b 1
)
node.exe -e "if(Number(process.versions.node.split('.')[0])<22)process.exit(1)"
if errorlevel 1 (
  echo ClusterLab requires Node.js 22 or later. See README.md.
  pause
  exit /b 1
)
node.exe runtime\setup.cjs --launch
if errorlevel 2 goto failed
if errorlevel 1 exit /b 0
node.exe runtime\server.cjs --open
if not errorlevel 1 exit /b 0
:failed
pause
exit /b 1

