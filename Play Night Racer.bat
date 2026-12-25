@echo off
setlocal
title Night Racer - Close this window to stop the server
cd /d "%~dp0"
set "NODE=tools\node-v22.12.0-win-x64\node.exe"
if not exist "%NODE%" set "NODE=node"
"%NODE%" server.js --play %*
if errorlevel 1 pause
