@echo off
cd /d "%~dp0"
set HOST=127.0.0.1
set PORT=3082
start "" /b node server.js
timeout /t 2 /nobreak >nul
start "" http://127.0.0.1:3082
:refresh
python refresh.py
timeout /t 10800 /nobreak >nul
goto refresh
