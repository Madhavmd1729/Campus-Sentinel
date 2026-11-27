@echo off
title Campus Sentinel AI Tunnel
powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%~dp0start-ai-tunnel.ps1"
echo.
echo The AI tunnel has stopped. Press any key to close this window.
pause >nul
