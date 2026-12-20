@echo off
rem FrameTimer - double-click to set up everything and start the app.
rem Options: FrameTimer.cmd [-Dev] [-SetupOnly] [-SkipFirewall] [-Rebuild]
setlocal
cd /d "%~dp0"
powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%~dp0scripts\FrameTimer.ps1" %*
if errorlevel 1 (
  echo.
  echo FrameTimer setup stopped - read the messages above.
  pause
)
endlocal
