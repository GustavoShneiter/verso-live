@echo off
setlocal

set "INSTALL_DIR=%LOCALAPPDATA%\Programs\Verso Live"
if not exist "%INSTALL_DIR%" mkdir "%INSTALL_DIR%"

robocopy "%~dp0app" "%INSTALL_DIR%" /E /NFL /NDL /NJH /NJS /NP >nul
if errorlevel 8 exit /b 1

set "LAUNCHER=%INSTALL_DIR%\VersoLive.cmd"
set "START_MENU=%APPDATA%\Microsoft\Windows\Start Menu\Programs\Verso Live.lnk"
set "DESKTOP=%USERPROFILE%\Desktop\Verso Live.lnk"

powershell.exe -NoProfile -ExecutionPolicy Bypass -Command "$w=New-Object -ComObject WScript.Shell; $s=$w.CreateShortcut('%START_MENU%'); $s.TargetPath='%LAUNCHER%'; $s.WorkingDirectory='%INSTALL_DIR%'; $s.Description='Abrir o Verso Live'; $s.Save(); $d=$w.CreateShortcut('%DESKTOP%'); $d.TargetPath='%LAUNCHER%'; $d.WorkingDirectory='%INSTALL_DIR%'; $d.Description='Abrir o Verso Live'; $d.Save()"

start "" "%LAUNCHER%"
exit /b 0
