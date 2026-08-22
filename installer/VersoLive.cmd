@echo off
setlocal
cd /d "%~dp0"

powershell.exe -NoProfile -ExecutionPolicy Bypass -Command "$p=Get-CimInstance Win32_Process -Filter 'Name = ''node.exe''' | Where-Object { $_.CommandLine -like '*server.js*' }; if ($p) { exit 1 } else { exit 0 }"
if errorlevel 1 exit /b 0

start "Verso Live Server" /min "%~dp0node.exe" "%~dp0server.js"
timeout /t 1 /nobreak >nul
start "" "http://localhost:3000/control.html"
start "" "http://localhost:3000/display.html"
exit /b 0
