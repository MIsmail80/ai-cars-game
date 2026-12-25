@echo off
rem Night Racer: starts the server and opens the game on the strongest graphics card
cd /d "%~dp0"
set "NODE=tools\node-v22.12.0-win-x64\node.exe"
if not exist "%NODE%" set "NODE=node"
"%NODE%" server.js --play %*
pause
