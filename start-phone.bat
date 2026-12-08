@echo off
rem Double-click to use FretQuest on your phone over your home Wi-Fi.
rem This PC's browser opens a page with a QR code: scan it with your phone.
cd /d "%~dp0"
start "" http://127.0.0.1:8765/#/phone
node server.js --phone
