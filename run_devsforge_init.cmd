@echo off
REM ============================================================================
REM Initializer script for run_devsforge.ps1
REM Automatically resolves execution policy issues on Windows.
REM ============================================================================

setlocal enabledelayedexpansion

cls
echo.
echo ============================================================
echo    DEVSFORGE - Initializer (recommended for Windows)
echo ============================================================
echo.
echo This will build and start all DevsForge services:
echo   - Web Application (PHP/Apache)
echo   - AI Assistant (FastAPI + LangGraph)
echo   - Ollama LLM (Local AI model)
echo.
echo Running PowerShell with adjusted execution policy...
echo.

REM Get script path
cd /d "%~dp0"

REM Run PowerShell with RemoteSigned policy
powershell -NoProfile -ExecutionPolicy RemoteSigned -Command "& '.\run_devsforge.ps1'"

REM Capture exit code
set EXIT_CODE=%ERRORLEVEL%

if %EXIT_CODE% neq 0 (
    color 0C
    echo.
    echo ERROR: Script finished with code %EXIT_CODE%
    echo.
    pause
    exit /b %EXIT_CODE%
)

exit /b 0
