@echo off
cd /d "%~dp0"
start "NML local server (close to stop)" /min python -m http.server 8123 --bind 127.0.0.1
timeout /t 2 /nobreak >nul
start "" "http://127.0.0.1:8123/index.html"
