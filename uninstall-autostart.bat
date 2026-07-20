@echo off
powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%~dp0scripts\service-manager.ps1" uninstall-autostart
