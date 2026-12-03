@echo off
cd /d "%~dp0"
echo Bitte zuerst ein laufendes SERVORA-Serverfenster schliessen.
node server.mjs --recover
pause
