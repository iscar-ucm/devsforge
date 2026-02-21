@echo off
REM ============================================================================
REM Initializer script for run_devsforge.ps1
REM Automatically resolves execution policy issues
REM ============================================================================

setlocal enabledelayedexpansion

cls
echo.
echo ============================================================
echo    DEVSFORGE - Execution Policy Initializer
echo ============================================================
echo.

echo Running PowerShell with adjusted execution policy...
echo.

REM Get script path
cd /d "%~dp0"

REM Run PowerShell with RemoteSigned policy
powershell -NoProfile -ExecutionPolicy RemoteSigned -Command "& '.\run_devsforge.ps1'"

REM Capture exit code
set ERRORLEVEL=%ERRORLEVEL%

if %ERRORLEVEL% neq 0 (
    color 0C
    echo.
    echo ✗ Error: Script finished with code %ERRORLEVEL%
    echo.
    pause
    exit /b %ERRORLEVEL%
)

exit /b 0
