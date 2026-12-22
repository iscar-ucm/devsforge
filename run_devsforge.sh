#!/bin/bash

# ============================================================================
# DevsForge - Unified Build & Run Script
# Platform: Linux/macOS (Bash)
#
# Builds and starts ALL services as a single unified application:
#   - DevsForge Web (PHP/Apache + build tools)
#   - AI Orchestrator (FastAPI + LangGraph)
#   - Ollama (Local LLM)
# ============================================================================

# CONFIGURATION - Modify these variables as needed
DOCKER_PORT="8090"
AI_PORT="8100"
OLLAMA_PORT="11434"
OLLAMA_MODEL="qwen3:8b"
OLLAMA_VISION_MODEL="gemma4:12b"
SHARED_FOLDER="$HOME/devsforge/code"
ESP32_PORT="/dev/ttyACM0"
# ============================================================================

# Colors
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
CYAN='\033[0;36m'
NC='\033[0m'

clear

echo -e "${CYAN}============================================================${NC}"
echo -e "${CYAN}   DEVSFORGE - Build & Run (Web + AI + LLM)${NC}"
echo -e "${CYAN}============================================================${NC}"
echo ""

# ============================================================================
# STEP 1: Verify Docker & Docker Compose
# ============================================================================

echo -e "${CYAN}============================================================${NC}"
echo -e "${CYAN}STEP 1: Verifying Docker installation...${NC}"
echo -e "${CYAN}============================================================${NC}"

if ! command -v docker &> /dev/null; then
    echo -e "${RED}ERROR: Docker is not installed${NC}"
    echo -e "${RED}  Install: https://docs.docker.com/install/${NC}"
    exit 1
fi
echo -e "${GREEN}OK: Docker found${NC}"

# Check for docker compose (V2) or docker-compose (V1)
COMPOSE_CMD=""
if docker compose version &> /dev/null; then
    COMPOSE_CMD="docker compose"
elif command -v docker-compose &> /dev/null; then
    COMPOSE_CMD="docker-compose"
else
    echo -e "${RED}ERROR: Docker Compose not found. Install Docker Desktop or docker-compose.${NC}"
    exit 1
fi
echo -e "${GREEN}OK: Docker Compose available ($COMPOSE_CMD)${NC}"
echo ""

# ============================================================================
# STEP 2: Navigate to project root
# ============================================================================

echo -e "${CYAN}============================================================${NC}"
echo -e "${CYAN}STEP 2: Navigating to project root...${NC}"
echo -e "${CYAN}============================================================${NC}"

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$SCRIPT_DIR" || exit 1
echo -e "${GREEN}OK: Project root: $(pwd)${NC}"
echo ""

# ============================================================================
# STEP 3: Prepare shared folder
# ============================================================================

echo -e "${CYAN}============================================================${NC}"
echo -e "${CYAN}STEP 3: Preparing shared folder...${NC}"
echo -e "${CYAN}============================================================${NC}"

if [ ! -d "$SHARED_FOLDER" ]; then
    mkdir -p "$SHARED_FOLDER"
    echo -e "${GREEN}OK: Folder created: $SHARED_FOLDER${NC}"
else
    echo -e "${GREEN}OK: Folder already exists: $SHARED_FOLDER${NC}"
fi
echo ""

# ============================================================================
# STEP 4: Export environment and stop previous services
# ============================================================================

echo -e "${CYAN}============================================================${NC}"
echo -e "${CYAN}STEP 4: Stopping previous DevsForge services (if any)...${NC}"
echo -e "${CYAN}============================================================${NC}"

export DOCKER_PORT AI_PORT OLLAMA_PORT OLLAMA_MODEL OLLAMA_VISION_MODEL ESP32_PORT
export HOST_CODE_PATH="$SHARED_FOLDER"
export HOST_BIN_PATH="$SCRIPT_DIR/bin"

# NVIDIA GPU for Ollama: USE_GPU=1 forces it, USE_GPU=0 forces CPU, unset = auto-detect with nvidia-smi
COMPOSE_FILES="-f docker/docker-compose.yml"
if [ "${USE_GPU:-auto}" = "1" ] || { [ "${USE_GPU:-auto}" = "auto" ] && command -v nvidia-smi &> /dev/null && nvidia-smi -L &> /dev/null; }; then
    COMPOSE_FILES="$COMPOSE_FILES -f docker/docker-compose.gpu.yml"
    echo -e "${GREEN}OK: NVIDIA GPU enabled for Ollama${NC}"
else
    echo -e "${YELLOW}INFO: Ollama will run on CPU (no NVIDIA GPU detected or USE_GPU=0)${NC}"
fi

$COMPOSE_CMD $COMPOSE_FILES down 2>/dev/null
echo -e "${GREEN}OK: Previous services stopped${NC}"
echo ""

# ============================================================================
# STEP 5: Build all images
# ============================================================================

echo -e "${CYAN}============================================================${NC}"
echo -e "${CYAN}STEP 5: Building all Docker images...${NC}"
echo -e "${YELLOW}  - DevsForge Web (PHP/Apache + Java + Python + Rust)${NC}"
echo -e "${YELLOW}  - AI Orchestrator (FastAPI + LangGraph)${NC}"
echo -e "${YELLOW}  - Ollama LLM (downloaded from registry)${NC}"
echo -e "${YELLOW}  Note: First build may take 10-20 minutes...${NC}"
echo -e "${CYAN}============================================================${NC}"
echo ""

if ! $COMPOSE_CMD $COMPOSE_FILES build; then
    echo -e "${RED}ERROR: Failed to build Docker images${NC}"
    exit 1
fi
echo -e "${GREEN}OK: All images built successfully${NC}"
echo ""

# ============================================================================
# STEP 6: Start all services
# ============================================================================

echo -e "${CYAN}============================================================${NC}"
echo -e "${CYAN}STEP 6: Starting all services...${NC}"
echo -e "${CYAN}============================================================${NC}"

if ! $COMPOSE_CMD $COMPOSE_FILES up -d; then
    echo -e "${RED}ERROR: Failed to start services${NC}"
    exit 1
fi
echo -e "${GREEN}OK: All services started${NC}"
echo ""

# ============================================================================
# STEP 7: Pull LLM model (if not already available)
# ============================================================================

echo -e "${CYAN}============================================================${NC}"
echo -e "${CYAN}STEP 7: Checking LLM model ($OLLAMA_MODEL)...${NC}"
echo -e "${CYAN}============================================================${NC}"

echo "Waiting for Ollama to start..."

# `ollama pull` fails now and then with "unexpected EOF" on the manifest; a new attempt usually works.
# Downloaded layers are kept, so a retry resumes where the previous one stopped.
pull_ollama_model() {
    local attempt
    for attempt in 1 2 3; do
        if docker exec devsforge-ollama ollama pull "$1"; then
            return 0
        fi
        if [ "$attempt" -lt 3 ]; then
            echo -e "${YELLOW}Pull of '$1' failed (attempt $attempt of 3). Retrying in 10 s...${NC}"
            sleep 10
        fi
    done
    echo -e "${YELLOW}  If the error is 'x509: certificate', the network intercepts the download: try another network or a VPN.${NC}"
    return 1
}

MAX_WAIT=30
WAITED=0
while [ $WAITED -lt $MAX_WAIT ]; do
    if curl -s "http://localhost:$OLLAMA_PORT/api/tags" > /dev/null 2>&1; then
        break
    fi
    sleep 2
    WAITED=$((WAITED + 2))
done

if [ $WAITED -ge $MAX_WAIT ]; then
    echo -e "${YELLOW}WARNING: Ollama took too long. Pull the model manually:${NC}"
    echo -e "${YELLOW}  docker exec devsforge-ollama ollama pull $OLLAMA_MODEL${NC}"
else
    # Check if model already exists
    MODEL_EXISTS=$(curl -s "http://localhost:$OLLAMA_PORT/api/tags" | grep -c "$OLLAMA_MODEL" 2>/dev/null)
    if [ "$MODEL_EXISTS" -gt 0 ]; then
        echo -e "${GREEN}OK: Model '$OLLAMA_MODEL' already available${NC}"
    else
        echo -e "${YELLOW}Pulling model '$OLLAMA_MODEL'... (may take several minutes on first run)${NC}"
        if pull_ollama_model "$OLLAMA_MODEL"; then
            echo -e "${GREEN}OK: Model '$OLLAMA_MODEL' downloaded${NC}"
        else
            echo -e "${YELLOW}WARNING: Model pull failed. Retry with:${NC}"
            echo -e "${YELLOW}  docker exec devsforge-ollama ollama pull $OLLAMA_MODEL${NC}"
        fi
    fi

    # Pull vision model for image analysis (IBD/STM diagrams)
    VISION_EXISTS=$(curl -s "http://localhost:$OLLAMA_PORT/api/tags" | grep -c "$OLLAMA_VISION_MODEL" 2>/dev/null)
    if [ "$VISION_EXISTS" -gt 0 ]; then
        echo -e "${GREEN}OK: Vision model '$OLLAMA_VISION_MODEL' already available${NC}"
    else
        echo -e "${YELLOW}Pulling vision model '$OLLAMA_VISION_MODEL'... (needed for image-based project creation)${NC}"
        if pull_ollama_model "$OLLAMA_VISION_MODEL"; then
            echo -e "${GREEN}OK: Vision model '$OLLAMA_VISION_MODEL' downloaded${NC}"
        else
            echo -e "${YELLOW}WARNING: Vision model pull failed. Image analysis will not work. Retry with:${NC}"
            echo -e "${YELLOW}  docker exec devsforge-ollama ollama pull $OLLAMA_VISION_MODEL${NC}"
        fi
    fi
fi
echo ""

# ============================================================================
# STEP 8: Verify all services
# ============================================================================

echo -e "${CYAN}============================================================${NC}"
echo -e "${CYAN}STEP 8: Verifying services...${NC}"
echo -e "${CYAN}============================================================${NC}"

sleep 3

SERVICES=("devsforge-container:DevsForge Web" "devsforge-ai:AI Orchestrator" "devsforge-ollama:Ollama LLM")
for svc in "${SERVICES[@]}"; do
    CONTAINER="${svc%%:*}"
    NAME="${svc##*:}"
    STATUS=$(docker ps --filter "name=$CONTAINER" --format "{{.Status}}" 2>/dev/null)
    if [ -n "$STATUS" ]; then
        echo -e "${GREEN}OK: $NAME: Running ($STATUS)${NC}"
    else
        echo -e "${RED}ERROR: $NAME: NOT RUNNING${NC}"
    fi
done
echo ""

# ============================================================================
# Final Summary
# ============================================================================

echo -e "${GREEN}============================================================${NC}"
echo -e "${GREEN}   DEVSFORGE - ALL SERVICES RUNNING${NC}"
echo -e "${GREEN}============================================================${NC}"
echo ""
echo -e "${CYAN}  Application URL:${NC}"
echo -e "${YELLOW}    http://localhost:$DOCKER_PORT/devsforge${NC}"
echo ""
echo -e "${CYAN}  Services:${NC}"
echo -e "    Web App:      http://localhost:$DOCKER_PORT/devsforge"
echo -e "    AI Service:   http://localhost:$AI_PORT/health (internal)"
echo -e "    Ollama LLM:   http://localhost:$OLLAMA_PORT (internal)"
echo -e "    Model:        $OLLAMA_MODEL"
echo ""
echo -e "${CYAN}  Shared code folder:${NC}"
echo -e "${YELLOW}    $SHARED_FOLDER${NC}"
echo ""
echo -e "${CYAN}  Useful commands:${NC}"
echo -e "    Logs (all):   $COMPOSE_CMD -f docker/docker-compose.yml logs -f"
echo -e "    Stop all:     $COMPOSE_CMD -f docker/docker-compose.yml down"
echo -e "    Restart all:  $COMPOSE_CMD -f docker/docker-compose.yml restart"
echo ""
echo -e "${GREEN}DevsForge is ready!${NC}"
echo ""
