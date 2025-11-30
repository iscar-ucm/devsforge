#!/bin/bash

# ============================================================================
# Script para construir y ejecutar Docker - devsforge
# Plataforma: Linux/macOS (Bash)
# ============================================================================

# CONFIGURACION - Modificar estas variables segun sea necesario
CONTAINER_NAME="devsforge-container"
IMAGE_NAME="devsforge-apache"
DOCKER_PORT="8090"
HOST_PORT="80"
SHARED_FOLDER="$HOME/devsforge/code"  # Cambiar esta ruta si es necesario
CONTAINER_PATH="/var/www/html/devsforge/code"
# ============================================================================

# Colores para output
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
CYAN='\033[0;36m'
NC='\033[0m' # No Color

clear

echo -e "${CYAN}============================================================${NC}"
echo -e "${CYAN}    DEVSFORGE - Docker Build & Run Script${NC}"
echo -e "${CYAN}============================================================${NC}"
echo ""

# Verificar que Docker esta instalado
echo -e "${YELLOW}OK: Verificando que Docker esta instalado...${NC}"
if ! command -v docker &> /dev/null; then
    echo -e "${RED}ERROR: Docker no esta instalado${NC}"
    echo -e "${RED}  Descarga Docker desde: https://docs.docker.com/install/${NC}"
    exit 1
fi
echo -e "${GREEN}OK: Docker encontrado correctamente${NC}"
echo ""

# ============================================================================
# PASO 1: Navegar a la carpeta raiz del proyecto
# ============================================================================

echo -e "${CYAN}============================================================${NC}"
echo -e "${CYAN}PASO 1: Navegando a la carpeta raiz del proyecto...${NC}"
echo -e "${CYAN}============================================================${NC}"

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$SCRIPT_DIR" || exit 1

echo -e "${GREEN}OK: Ubicacion actual: $(pwd)${NC}"
echo ""

# ============================================================================
# PASO 2: Construir la imagen Docker
# ============================================================================

echo -e "${CYAN}============================================================${NC}"
echo -e "${CYAN}PASO 2: Construyendo la imagen Docker...${NC}"
echo -e "${CYAN}============================================================${NC}"
echo -e "${YELLOW}  INFO: Nombre: $IMAGE_NAME${NC}"
echo -e "${YELLOW}  INFO: Dockerfile: docker/Dockerfile${NC}"
echo -e "${YELLOW}  INFO: Contexto: $(pwd)${NC}"
echo -e "${YELLOW}  INFO: Nota: La construccion puede tardar varios minutos...${NC}"
echo ""

if ! docker build -t $IMAGE_NAME -f docker/Dockerfile .; then
    echo -e "${RED}ERROR: Error al construir la imagen Docker${NC}"
    exit 1
fi
echo -e "${GREEN}OK: Imagen Docker construida exitosamente${NC}"
echo ""

# ============================================================================
# PASO 3: Limpiar la carpeta devsforge (opcional)
# ============================================================================

echo -e "${CYAN}============================================================${NC}"
echo -e "${CYAN}PASO 3: Preparando la carpeta compartida...${NC}"
echo -e "${CYAN}============================================================${NC}"

echo -e "${YELLOW}  Eliminando carpeta anterior (si existe)...${NC}"
rm -rf "$(dirname "$SHARED_FOLDER")" 2>/dev/null
echo -e "${GREEN}  OK: Carpeta eliminada${NC}"

echo -e "${YELLOW}  Creando carpeta $SHARED_FOLDER...${NC}"
mkdir -p "$SHARED_FOLDER"
if [ $? -ne 0 ]; then
    echo -e "${RED}  ERROR: Error al crear la carpeta${NC}"
    exit 1
fi
echo -e "${GREEN}  OK: Carpeta creada exitosamente${NC}"
echo ""

# ============================================================================
# PASO 4: Ejecutar el contenedor Docker
# ============================================================================

echo -e "${CYAN}============================================================${NC}"
echo -e "${CYAN}PASO 4: Iniciando el contenedor Docker...${NC}"
echo -e "${CYAN}============================================================${NC}"
echo -e "${YELLOW}  INFO: Nombre: $CONTAINER_NAME${NC}"
echo -e "${YELLOW}  INFO: Puerto: $DOCKER_PORT (acceso: http://localhost:$DOCKER_PORT/devsforge)${NC}"
echo -e "${YELLOW}  INFO: Volumen: $SHARED_FOLDER -> $CONTAINER_PATH${NC}"
echo ""

if ! docker run -d -p $DOCKER_PORT:$HOST_PORT --name $CONTAINER_NAME -v "$SHARED_FOLDER:$CONTAINER_PATH" $IMAGE_NAME; then
    echo -e "${RED}ERROR: Error al ejecutar el contenedor${NC}"
    exit 1
fi
echo -e "${GREEN}OK: Contenedor iniciado exitosamente${NC}"
echo ""

# ============================================================================
# PASO 5: Verificacion final
# ============================================================================

echo -e "${CYAN}============================================================${NC}"
echo -e "${CYAN}PASO 5: Verificando estado del contenedor...${NC}"
echo -e "${CYAN}============================================================${NC}"

sleep 2

CONTAINER_STATUS=$(docker ps --filter "name=$CONTAINER_NAME" --format "{{.Status}}" 2>/dev/null)
if [ -n "$CONTAINER_STATUS" ]; then
    echo -e "${GREEN}OK: Estado del contenedor: $CONTAINER_STATUS${NC}"
else
    echo -e "${YELLOW}WARNING: El contenedor no esta en ejecucion. Verificando logs...${NC}"
    docker logs $CONTAINER_NAME
    exit 1
fi
echo ""

# ============================================================================
# Resumen Final
# ============================================================================

echo -e "${GREEN}============================================================${NC}"
echo -e "${GREEN}    PROCESO COMPLETADO EXITOSAMENTE${NC}"
echo -e "${GREEN}============================================================${NC}"
echo ""
echo -e "${CYAN}URL de acceso:${NC}"
echo -e "${YELLOW}   http://localhost:$DOCKER_PORT/devsforge${NC}"
echo ""
echo -e "${CYAN}Carpeta compartida:${NC}"
echo -e "${YELLOW}   $SHARED_FOLDER${NC}"
echo ""
echo -e "${CYAN}Comandos utiles:${NC}"
echo -e "${YELLOW}   Ver logs:     docker logs -f $CONTAINER_NAME${NC}"
echo -e "${YELLOW}   Detener:      docker stop $CONTAINER_NAME${NC}"
echo -e "${YELLOW}   Reiniciar:    docker restart $CONTAINER_NAME${NC}"
echo -e "${YELLOW}   Eliminar:     docker stop $CONTAINER_NAME && docker rm $CONTAINER_NAME${NC}"
echo ""
