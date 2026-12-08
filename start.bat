@echo off
rem Double-click to start FretQuest and open it in your browser.
cd /d "%~dp0"
start "" http://127.0.0.1:8765
node server.js
