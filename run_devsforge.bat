@echo off
REM ============================================================================
REM Script to build and run Docker - devsforge
REM Platform: Windows CMD (MS-DOS)
REM ============================================================================

REM CONFIGURATION - Modify these variables as needed
set CONTAINER_NAME=devsforge-container
set IMAGE_NAME=devsforge-apache
set DOCKER_PORT=8090
set HOST_PORT=80
set SHARED_FOLDER=C:\devsforge\code
REM Change SHARED_FOLDER if necessary
set CONTAINER_PATH=/var/www/html/devsforge/code
REM ============================================================================

setlocal enabledelayedexpansion

cls
echo.
echo ============================================================
echo    DEVSFORGE - Docker Build ^& Run Script
echo ============================================================
echo.

REM Verify that Docker is installed
echo OK: Verifying that Docker is installed...
docker --version >nul 2>&1
if errorlevel 1 (
    color 0C
    echo ERROR: Docker is not installed or is not in the PATH
    echo   Download Docker from: https://www.docker.com/products/docker-desktop
    pause
    exit /b 1
)
color 0A
echo OK: Docker found correctly
echo.

REM ============================================================================
REM STEP 1: Navigate to project root folder
REM ============================================================================

echo ============================================================
echo STEP 1: Navigating to project root folder...
echo ============================================================

cd /d "%~dp0"
if errorlevel 1 (
    color 0C
    echo ERROR: Error navigating to folder
    pause
    exit /b 1
)
color 0A
echo OK: Current location: %cd%
echo.

REM ============================================================================
REM STEP 2: Build Docker image
REM ============================================================================

color 0B
echo ============================================================
echo STEP 2: Building Docker image...
echo ============================================================
echo   INFO: Name: %IMAGE_NAME%
echo   INFO: Dockerfile: docker/Dockerfile
echo   INFO: Context: %cd%
echo   INFO: Note: Build may take several minutes...
echo.

docker build -t %IMAGE_NAME% -f docker/Dockerfile .
if errorlevel 1 (
    color 0C
    echo ERROR: Error building Docker image
    pause
    exit /b 1
)
color 0A
echo OK: Docker image built successfully
echo.

REM ============================================================================
REM STEP 3: Clean devsforge folder (optional)
REM ============================================================================

color 0B
echo ============================================================
echo STEP 3: Preparing shared folder...
echo ============================================================

echo   Removing previous folder (if exists)...
rmdir /s /q "%SHARED_FOLDER%\.." >nul 2>&1
color 0A
echo   OK: Folder removed
echo   Creating folder %SHARED_FOLDER%...
mkdir %SHARED_FOLDER% >nul 2>&1
if errorlevel 1 (
    color 0C
    echo   ERROR: Error creating folder
    pause
    exit /b 1
)
color 0A
echo   OK: Folder created successfully
echo.

REM ============================================================================
REM STEP 4: Run Docker container
REM ============================================================================

color 0B
echo ============================================================
echo STEP 4: Starting Docker container...
echo ============================================================
echo   INFO: Name: %CONTAINER_NAME%
echo   INFO: Port: %DOCKER_PORT% (access: http://localhost:%DOCKER_PORT%/devsforge)
echo   INFO: Volume: %SHARED_FOLDER% - %CONTAINER_PATH%
echo.

docker run -d -p %DOCKER_PORT%:%HOST_PORT% --name %CONTAINER_NAME% -v %SHARED_FOLDER%:%CONTAINER_PATH% %IMAGE_NAME%
if errorlevel 1 (
    color 0C
    echo ERROR: Error running container
    pause
    exit /b 1
)
color 0A
echo OK: Container started successfully
echo.

REM ============================================================================
REM STEP 5: Final verification
REM ============================================================================

color 0B
echo ============================================================
echo STEP 5: Verifying container status...
echo ============================================================

timeout /t 2 /nobreak >nul

docker ps --filter "name=%CONTAINER_NAME%" --format "table"
if errorlevel 1 (
    color 0E
    echo WARNING: Error verifying container status
)

echo.

REM ============================================================================
REM Final Summary
REM ============================================================================

color 0A
echo ============================================================
echo    PROCESS COMPLETED SUCCESSFULLY
echo ============================================================
echo.
echo Access URL:
echo    http://localhost:%DOCKER_PORT%/devsforge
echo.
echo Shared folder:
echo    %SHARED_FOLDER%
echo.
echo Useful commands:
echo    View logs:    docker logs -f %CONTAINER_NAME%
echo    Stop:         docker stop %CONTAINER_NAME%
echo    Restart:      docker restart %CONTAINER_NAME%
echo    Remove:       docker stop %CONTAINER_NAME% ^&^& docker rm %CONTAINER_NAME%
echo.

pause
