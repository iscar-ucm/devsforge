@echo off
REM ============================================================================
REM Script inicializador para run_devsforge.ps1
REM Resuelve el problema de política de ejecución automáticamente
REM ============================================================================

setlocal enabledelayedexpansion

cls
echo.
echo ============================================================
echo    DEVSFORGE - Inicializador de Politica de Ejecucion
echo ============================================================
echo.

echo Ejecutando PowerShell con politica de ejecucion ajustada...
echo.

REM Obtener la ruta del script
cd /d "%~dp0"

REM Ejecutar PowerShell con política RemoteSigned
powershell -NoProfile -ExecutionPolicy RemoteSigned -Command "& '.\run_devsforge.ps1'"

REM Capturar el código de salida
set ERRORLEVEL=%ERRORLEVEL%

if %ERRORLEVEL% neq 0 (
    color 0C
    echo.
    echo ✗ Error: El script finalizó con código %ERRORLEVEL%
    echo.
    pause
    exit /b %ERRORLEVEL%
)

exit /b 0
