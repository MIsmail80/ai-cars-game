@echo off
rem Night Racer server launcher (portable Node.js, no system install)
cd /d "%~dp0"
"tools\node-v22.12.0-win-x64\node.exe" server.js %*
pause