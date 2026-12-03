@echo off
cd /d "%~dp0"
echo Iniciando instalacao completa do VoxStudio Local v2.4...
node "%~dp0server\install-local.mjs" --rebuild
echo.
pause
