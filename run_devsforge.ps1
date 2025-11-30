# ============================================================================
# Script para construir y ejecutar Docker - devsforge
# Plataforma: Windows PowerShell 5.1+
# 
# NOTA: Ejecutar con: powershell -ExecutionPolicy RemoteSigned -File run_devsforge.ps1
#       O usar: run_devsforge_init.cmd (recomendado)
# ============================================================================

# CONFIGURACION - Modificar estas variables segun sea necesario
$CONTAINER_NAME = "devsforge-container"
$IMAGE_NAME = "devsforge-apache"
$DOCKER_PORT = "8090"
$HOST_PORT = "80"
$SHARED_FOLDER = "C:\devsforge\code"  # Cambiar esta ruta si es necesario
$CONTAINER_PATH = "/var/www/html/devsforge/code"
# ============================================================================

# Funcion para logging con timestamp
function Log-Message {
    param(
        [string]$Message,
        [string]$Type = "INFO"
    )
    $timestamp = Get-Date -Format "HH:mm:ss"
    
    switch ($Type) {
        "SUCCESS" { Write-Host "[$timestamp] OK: $Message" -ForegroundColor Green }
        "ERROR" { Write-Host "[$timestamp] ERROR: $Message" -ForegroundColor Red }
        "WARNING" { Write-Host "[$timestamp] WARNING: $Message" -ForegroundColor Yellow }
        "INFO" { Write-Host "[$timestamp] INFO: $Message" -ForegroundColor Cyan }
        default { Write-Host "[$timestamp] $Message" -ForegroundColor White }
    }
}

Log-Message "Iniciando DEVSFORGE - Docker Build & Run Script" "INFO"
Write-Host ""
Write-Host "============================================================" -ForegroundColor Cyan
Write-Host "         DEVSFORGE - Docker Build & Run Script" -ForegroundColor Cyan
Write-Host "============================================================" -ForegroundColor Cyan
Write-Host ""

# Verificar que Docker esta instalado
Log-Message "Verificando que Docker esta instalado..." "INFO"
if (-not (Get-Command docker -ErrorAction SilentlyContinue)) {
    Log-Message "Docker no esta instalado o no esta en el PATH" "ERROR"
    Write-Host "  Descarga Docker desde: https://www.docker.com/products/docker-desktop" -ForegroundColor Red
    Write-Host ""
    exit 1
}
Log-Message "Docker encontrado correctamente" "SUCCESS"
Write-Host ""

# ============================================================================
# PASO 1: Navegar a la carpeta raiz del proyecto
# ============================================================================

Write-Host "============================================================" -ForegroundColor Cyan
Log-Message "PASO 1: Navegando a la carpeta raiz del proyecto..." "INFO"
Write-Host "============================================================" -ForegroundColor Cyan

try {
    $scriptDir = Split-Path -Parent -Path $MyInvocation.MyCommand.Definition
    Set-Location -Path $scriptDir
    Log-Message "Ubicacion actual: $(Get-Location)" "SUCCESS"
}
catch {
    Log-Message "Error al navegar a la carpeta: $_" "ERROR"
    exit 1
}
Write-Host ""

# ============================================================================
# PASO 2: Construir la imagen Docker
# ============================================================================

Write-Host "============================================================" -ForegroundColor Cyan
Log-Message "PASO 2: Construyendo la imagen Docker..." "INFO"
Write-Host "============================================================" -ForegroundColor Cyan
Write-Host "  Nombre: $IMAGE_NAME" -ForegroundColor Yellow
Write-Host "  Dockerfile: docker/Dockerfile" -ForegroundColor Yellow
Write-Host "  Contexto: $(Get-Location)" -ForegroundColor Yellow
Write-Host "  Nota: La construccion puede tardar varios minutos..." -ForegroundColor Yellow
Write-Host ""

try {
    docker build -t $IMAGE_NAME -f docker/Dockerfile .
    if ($LASTEXITCODE -ne 0) {
        Log-Message "Error al construir la imagen Docker" "ERROR"
        exit 1
    }
    Log-Message "Imagen Docker construida exitosamente" "SUCCESS"
}
catch {
    Log-Message "Error durante el build: $_" "ERROR"
    exit 1
}
Write-Host ""

# ============================================================================
# PASO 3: Limpiar la carpeta devsforge
# ============================================================================

Write-Host "============================================================" -ForegroundColor Cyan
Log-Message "PASO 3: Preparando la carpeta compartida..." "INFO"
Write-Host "============================================================" -ForegroundColor Cyan

Log-Message "Eliminando carpeta anterior (si existe)..." "INFO"
try {
    $parentFolder = Split-Path -Parent -Path $SHARED_FOLDER
    Remove-Item -Path $parentFolder -Recurse -Force -ErrorAction SilentlyContinue
    Log-Message "Carpeta eliminada" "SUCCESS"
}
catch {
    Log-Message "Error al eliminar (continuando): $_" "WARNING"
}

Log-Message "Creando carpeta $SHARED_FOLDER..." "INFO"
try {
    New-Item -ItemType Directory -Path $SHARED_FOLDER -Force | Out-Null
    Log-Message "Carpeta creada exitosamente" "SUCCESS"
}
catch {
    Log-Message "Error al crear la carpeta: $_" "ERROR"
    exit 1
}
Write-Host ""

# ============================================================================
# PASO 4: Ejecutar el contenedor Docker
# ============================================================================

Write-Host "============================================================" -ForegroundColor Cyan
Log-Message "PASO 4: Iniciando el contenedor Docker..." "INFO"
Write-Host "============================================================" -ForegroundColor Cyan
Write-Host "  Nombre: $CONTAINER_NAME" -ForegroundColor Yellow
Write-Host "  Puerto: $DOCKER_PORT (acceso: http://localhost:$DOCKER_PORT/devsforge)" -ForegroundColor Yellow
Write-Host "  Volumen: $SHARED_FOLDER -> $CONTAINER_PATH" -ForegroundColor Yellow
Write-Host ""

try {
    docker run -d -p ${DOCKER_PORT}:${HOST_PORT} --name $CONTAINER_NAME -v "${SHARED_FOLDER}:${CONTAINER_PATH}" $IMAGE_NAME
    if ($LASTEXITCODE -ne 0) {
        Log-Message "Error al ejecutar el contenedor" "ERROR"
        exit 1
    }
    Log-Message "Contenedor iniciado exitosamente" "SUCCESS"
}
catch {
    Log-Message "Error al ejecutar el contenedor: $_" "ERROR"
    exit 1
}
Write-Host ""

# ============================================================================
# PASO 5: Verificacion final
# ============================================================================

Write-Host "============================================================" -ForegroundColor Cyan
Log-Message "PASO 5: Verificando estado del contenedor..." "INFO"
Write-Host "============================================================" -ForegroundColor Cyan

Start-Sleep -Seconds 2

try {
    $containerStatus = docker ps --filter "name=$CONTAINER_NAME" --format "{{.Status}}"
    if ($containerStatus) {
        Log-Message "Estado del contenedor: $containerStatus" "SUCCESS"
    }
    else {
        Log-Message "El contenedor no esta en ejecucion. Verificando logs..." "WARNING"
        docker logs $CONTAINER_NAME
        exit 1
    }
}
catch {
    Log-Message "Error al verificar estado: $_" "WARNING"
}
Write-Host ""

# ============================================================================
# Resumen Final
# ============================================================================

Write-Host "============================================================" -ForegroundColor Green
Write-Host "         PROCESO COMPLETADO EXITOSAMENTE" -ForegroundColor Green
Write-Host "============================================================" -ForegroundColor Green
Write-Host ""
Write-Host "URL de acceso:" -ForegroundColor Cyan
Write-Host "   http://localhost:$DOCKER_PORT/devsforge" -ForegroundColor Yellow
Write-Host ""
Write-Host "Carpeta compartida:" -ForegroundColor Cyan
Write-Host "   $SHARED_FOLDER" -ForegroundColor Yellow
Write-Host ""
Write-Host "Comandos utiles:" -ForegroundColor Cyan
Write-Host "   Ver logs:     docker logs -f $CONTAINER_NAME" -ForegroundColor Gray
Write-Host "   Detener:      docker stop $CONTAINER_NAME" -ForegroundColor Gray
Write-Host "   Reiniciar:    docker restart $CONTAINER_NAME" -ForegroundColor Gray
Write-Host "   Eliminar:     docker stop $CONTAINER_NAME && docker rm $CONTAINER_NAME" -ForegroundColor Gray
Write-Host ""
Log-Message "Finalizado exitosamente" "SUCCESS"
