@echo off
chcp 65001 >nul
title PyongPyong Minigame Party
cd /d "%~dp0"
if not exist node_modules (
  echo Installing...
  call npm install
)
node server.js --open
pause
