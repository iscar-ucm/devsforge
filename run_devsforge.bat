@echo off
REM ============================================================================
REM Script para construir y ejecutar Docker - devsforge
REM Plataforma: Windows CMD (MS-DOS)
REM ============================================================================

REM CONFIGURACION - Modificar estas variables segun sea necesario
set CONTAINER_NAME=devsforge-container
set IMAGE_NAME=devsforge-apache
set DOCKER_PORT=8090
set HOST_PORT=80
set SHARED_FOLDER=C:\devsforge\code
REM Cambiar SHARED_FOLDER si es necesario
set CONTAINER_PATH=/var/www/html/devsforge/code
REM ============================================================================

setlocal enabledelayedexpansion

cls
echo.
echo ============================================================
echo    DEVSFORGE - Docker Build ^& Run Script
echo ============================================================
echo.

REM Verificar que Docker esta instalado
echo OK: Verificando que Docker esta instalado...
docker --version >nul 2>&1
if errorlevel 1 (
    color 0C
    echo ERROR: Docker no esta instalado o no esta en el PATH
    echo   Descarga Docker desde: https://www.docker.com/products/docker-desktop
    pause
    exit /b 1
)
color 0A
echo OK: Docker encontrado correctamente
echo.

REM ============================================================================
REM PASO 1: Navegar a la carpeta raiz del proyecto
REM ============================================================================

echo ============================================================
echo PASO 1: Navegando a la carpeta raiz del proyecto...
echo ============================================================

cd /d "%~dp0"
if errorlevel 1 (
    color 0C
    echo ERROR: Error al navegar a la carpeta
    pause
    exit /b 1
)
color 0A
echo OK: Ubicacion actual: %cd%
echo.

REM ============================================================================
REM PASO 2: Construir la imagen Docker
REM ============================================================================

color 0B
echo ============================================================
echo PASO 2: Construyendo la imagen Docker...
echo ============================================================
echo   INFO: Nombre: %IMAGE_NAME%
echo   INFO: Dockerfile: docker/Dockerfile
echo   INFO: Contexto: %cd%
echo   INFO: Nota: La construccion puede tardar varios minutos...
echo.

docker build -t %IMAGE_NAME% -f docker/Dockerfile .
if errorlevel 1 (
    color 0C
    echo ERROR: Error al construir la imagen Docker
    pause
    exit /b 1
)
color 0A
echo OK: Imagen Docker construida exitosamente
echo.

REM ============================================================================
REM PASO 3: Limpiar la carpeta devsforge (opcional)
REM ============================================================================

color 0B
echo ============================================================
echo PASO 3: Preparando la carpeta compartida...
echo ============================================================

echo   Eliminando carpeta anterior (si existe)...
rmdir /s /q "%SHARED_FOLDER%\.." >nul 2>&1
color 0A
echo   OK: Carpeta eliminada
echo   Creando carpeta %SHARED_FOLDER%...
mkdir %SHARED_FOLDER% >nul 2>&1
if errorlevel 1 (
    color 0C
    echo   ERROR: Error al crear la carpeta
    pause
    exit /b 1
)
color 0A
echo   OK: Carpeta creada exitosamente
echo.

REM ============================================================================
REM PASO 4: Ejecutar el contenedor Docker
REM ============================================================================

color 0B
echo ============================================================
echo PASO 4: Iniciando el contenedor Docker...
echo ============================================================
echo   INFO: Nombre: %CONTAINER_NAME%
echo   INFO: Puerto: %DOCKER_PORT% (acceso: http://localhost:%DOCKER_PORT%/devsforge)
echo   INFO: Volumen: %SHARED_FOLDER% - %CONTAINER_PATH%
echo.

docker run -d -p %DOCKER_PORT%:%HOST_PORT% --name %CONTAINER_NAME% -v %SHARED_FOLDER%:%CONTAINER_PATH% %IMAGE_NAME%
if errorlevel 1 (
    color 0C
    echo ERROR: Error al ejecutar el contenedor
    pause
    exit /b 1
)
color 0A
echo OK: Contenedor iniciado exitosamente
echo.

REM ============================================================================
REM PASO 5: Verificacion final
REM ============================================================================

color 0B
echo ============================================================
echo PASO 5: Verificando estado del contenedor...
echo ============================================================

timeout /t 2 /nobreak >nul

docker ps --filter "name=%CONTAINER_NAME%" --format "table"
if errorlevel 1 (
    color 0E
    echo WARNING: Error al verificar estado del contenedor
)

echo.

REM ============================================================================
REM Resumen Final
REM ============================================================================

color 0A
echo ============================================================
echo    PROCESO COMPLETADO EXITOSAMENTE
echo ============================================================
echo.
echo URL de acceso:
echo    http://localhost:%DOCKER_PORT%/devsforge
echo.
echo Carpeta compartida:
echo    %SHARED_FOLDER%
echo.
echo Comandos utiles:
echo    Ver logs:     docker logs -f %CONTAINER_NAME%
echo    Detener:      docker stop %CONTAINER_NAME%
echo    Reiniciar:    docker restart %CONTAINER_NAME%
echo    Eliminar:     docker stop %CONTAINER_NAME% ^&^& docker rm %CONTAINER_NAME%
echo.

pause
