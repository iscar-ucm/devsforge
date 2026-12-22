@echo off
REM ============================================================================
REM DevsForge - Unified Build & Run Script
REM Platform: Windows CMD (MS-DOS)
REM
REM Builds and starts ALL services as a single unified application:
REM   - DevsForge Web (PHP/Apache + build tools)
REM   - AI Orchestrator (FastAPI + LangGraph)
REM   - Ollama (Local LLM)
REM ============================================================================

REM CONFIGURATION - Modify these variables as needed
set DOCKER_PORT=8090
set AI_PORT=8100
set OLLAMA_PORT=11434
set OLLAMA_MODEL=qwen3:8b
set OLLAMA_VISION_MODEL=gemma4:12b
set SHARED_FOLDER=C:\devsforge\code
set ESP32_PORT=/dev/ttyACM0
REM ============================================================================

setlocal enabledelayedexpansion

cls
echo.
echo ============================================================
echo    DEVSFORGE - Build ^& Run (Web + AI + LLM)
echo ============================================================
echo.

REM ============================================================================
REM STEP 1: Verify Docker
REM ============================================================================

echo ============================================================
echo STEP 1: Verifying Docker installation...
echo ============================================================

docker --version >nul 2>&1
if errorlevel 1 (
    color 0C
    echo ERROR: Docker is not installed or is not in the PATH
    echo   Download Docker from: https://www.docker.com/products/docker-desktop
    pause
    exit /b 1
)

docker compose version >nul 2>&1
if errorlevel 1 (
    color 0C
    echo ERROR: Docker Compose not available. Install Docker Desktop.
    pause
    exit /b 1
)

color 0A
echo OK: Docker and Docker Compose found
echo.

REM ============================================================================
REM STEP 2: Navigate to project root
REM ============================================================================

echo ============================================================
echo STEP 2: Navigating to project root...
echo ============================================================

cd /d "%~dp0"
echo OK: Current location: %cd%
echo.

REM ============================================================================
REM STEP 3: Prepare shared folder
REM ============================================================================

echo ============================================================
echo STEP 3: Preparing shared folder...
echo ============================================================

if not exist "%SHARED_FOLDER%" (
    mkdir "%SHARED_FOLDER%" >nul 2>&1
    echo OK: Folder created: %SHARED_FOLDER%
) else (
    echo OK: Folder already exists: %SHARED_FOLDER%
)
echo.

REM ============================================================================
REM STEP 4: Set environment and stop previous services
REM ============================================================================

echo ============================================================
echo STEP 4: Stopping previous DevsForge services (if any)...
echo ============================================================

set HOST_CODE_PATH=%SHARED_FOLDER%
set HOST_BIN_PATH=%cd%\bin

REM NVIDIA GPU for Ollama: USE_GPU=1 forces it, USE_GPU=0 forces CPU, unset = auto-detect with nvidia-smi
set "GPU_FILE="
if "%USE_GPU%"=="" (
    nvidia-smi -L >nul 2>&1
    if not errorlevel 1 set "GPU_FILE=-f docker/docker-compose.gpu.yml"
)
if "%USE_GPU%"=="1" set "GPU_FILE=-f docker/docker-compose.gpu.yml"
if defined GPU_FILE (echo OK: NVIDIA GPU enabled for Ollama) else (echo INFO: Ollama will run on CPU - no NVIDIA GPU detected or USE_GPU=0)

docker compose -f docker/docker-compose.yml %GPU_FILE% down >nul 2>&1
echo OK: Previous services stopped
echo.

REM ============================================================================
REM STEP 5: Build all images
REM ============================================================================

color 0B
echo ============================================================
echo STEP 5: Building all Docker images...
echo   - DevsForge Web (PHP/Apache + Java + Python + Rust)
echo   - AI Orchestrator (FastAPI + LangGraph)
echo   - Ollama LLM (downloaded from registry)
echo   Note: First build may take 10-20 minutes...
echo ============================================================
echo.

docker compose -f docker/docker-compose.yml %GPU_FILE% build
if errorlevel 1 (
    color 0C
    echo ERROR: Error building Docker images
    pause
    exit /b 1
)
color 0A
echo OK: All images built successfully
echo.

REM ============================================================================
REM STEP 6: Start all services
REM ============================================================================

color 0B
echo ============================================================
echo STEP 6: Starting all services...
echo ============================================================

docker compose -f docker/docker-compose.yml %GPU_FILE% up -d
if errorlevel 1 (
    color 0C
    echo ERROR: Error starting services
    pause
    exit /b 1
)
color 0A
echo OK: All services started
echo.

REM ============================================================================
REM STEP 7: Pull LLM model
REM ============================================================================

color 0B
echo ============================================================
echo STEP 7: Checking LLM model (%OLLAMA_MODEL%)...
echo ============================================================

echo Waiting for Ollama to start...
timeout /t 10 /nobreak >nul

echo Pulling text model '%OLLAMA_MODEL%' (may take several minutes on first run)...
call :pull_model %OLLAMA_MODEL%
if errorlevel 1 (
    color 0E
    echo WARNING: Text model pull failed. Retry later with:
    echo   docker exec devsforge-ollama ollama pull %OLLAMA_MODEL%
) else (
    color 0A
    echo OK: Text model ready
)
echo.

echo Pulling vision model '%OLLAMA_VISION_MODEL%' (for image analysis)...
call :pull_model %OLLAMA_VISION_MODEL%
if errorlevel 1 (
    color 0E
    echo WARNING: Vision model pull failed. Retry later with:
    echo   docker exec devsforge-ollama ollama pull %OLLAMA_VISION_MODEL%
) else (
    color 0A
    echo OK: Vision model ready
)
echo.

REM ============================================================================
REM STEP 8: Verify services
REM ============================================================================

color 0B
echo ============================================================
echo STEP 8: Verifying services...
echo ============================================================

timeout /t 3 /nobreak >nul
docker ps --filter "name=devsforge" --format "table {{.Names}}\t{{.Status}}\t{{.Ports}}"
echo.

REM ============================================================================
REM Final Summary
REM ============================================================================

color 0A
echo ============================================================
echo    DEVSFORGE - ALL SERVICES RUNNING
echo ============================================================
echo.
echo   Application URL:
echo     http://localhost:%DOCKER_PORT%/devsforge
echo.
echo   Services:
echo     Web App:      http://localhost:%DOCKER_PORT%/devsforge
echo     AI Service:   http://localhost:%AI_PORT%/health (internal)
echo     Ollama LLM:   http://localhost:%OLLAMA_PORT% (internal)
echo     Text Model:   %OLLAMA_MODEL%
echo     Vision Model: %OLLAMA_VISION_MODEL%
echo.
echo   Shared code folder:
echo     %SHARED_FOLDER%
echo.
echo   Useful commands:
echo     Logs (all):   docker compose -f docker/docker-compose.yml logs -f
echo     Stop all:     docker compose -f docker/docker-compose.yml down
echo     Restart all:  docker compose -f docker/docker-compose.yml restart
echo.

pause
exit /b 0

REM ----------------------------------------------------------------------------
REM :pull_model <model> - `ollama pull` with up to 3 attempts. It fails now and then
REM with "unexpected EOF" on the manifest; downloaded layers are kept between attempts.
REM ----------------------------------------------------------------------------
:pull_model
for /l %%i in (1,1,3) do (
    docker exec devsforge-ollama ollama pull %1
    if not errorlevel 1 exit /b 0
    if %%i lss 3 (
        echo WARNING: Pull of '%1' failed ^(attempt %%i of 3^). Retrying in 10 s...
        timeout /t 10 /nobreak >nul
    )
)
echo   If the error is 'x509: certificate', the network intercepts the download: try another network or a VPN.
exit /b 1
