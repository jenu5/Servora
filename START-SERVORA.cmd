@echo off
setlocal
cd /d "%~dp0"
where node >nul 2>&1
if errorlevel 1 goto missing
node -e "require('node:sqlite');if(parseInt(process.versions.node)<24)process.exit(1)" 2>nul
if errorlevel 1 goto missing
node server.mjs
pause
exit /b
:missing
echo Bitte zuerst Node.js 24 oder neuer fuer Windows installieren:
echo https://nodejs.org/en/download
pause
