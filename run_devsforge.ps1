# ============================================================================
# DevsForge - Unified Build & Run Script
# Platform: Windows PowerShell 5.1+
# 
# Builds and starts ALL services as a single unified application:
#   - DevsForge Web (PHP/Apache + build tools)
#   - AI Orchestrator (FastAPI + LangGraph)
#   - Ollama (Local LLM)
#
# NOTE: Run with: powershell -ExecutionPolicy RemoteSigned -File run_devsforge.ps1
#       Or use: run_devsforge_init.cmd (recommended)
# ============================================================================

# CONFIGURATION - Modify these variables as needed
$DOCKER_PORT = "8090"                          # Web app port
$AI_PORT = "8100"                              # AI service port (internal)
$OLLAMA_PORT = "11434"                         # Ollama port (internal)
$OLLAMA_MODEL = "qwen3:8b"                     # Default LLM model
$OLLAMA_VISION_MODEL = "gemma4:12b"   # Vision model for image analysis (IBD/STM)
$SHARED_FOLDER = "C:\devsforge\code"           # Shared code folder
$ESP32_PORT = "/dev/ttyACM0"                   # ESP32 serial port (Linux path inside container)
# ============================================================================

# Function for logging with timestamp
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

# `ollama pull` fails now and then with "unexpected EOF" on the manifest; a new attempt usually works.
# Downloaded layers are kept, so a retry resumes where the previous one stopped.
function Pull-OllamaModel {
    param([string]$Model, [int]$Attempts = 3)
    for ($i = 1; $i -le $Attempts; $i++) {
        # Out-Host keeps the progress on screen and out of the function's return value
        docker exec devsforge-ollama ollama pull $Model | Out-Host
        if ($LASTEXITCODE -eq 0) { return $true }
        if ($i -lt $Attempts) {
            Log-Message "Pull of '$Model' failed (attempt $i of $Attempts). Retrying in 10 s..." "WARNING"
            Start-Sleep -Seconds 10
        }
    }
    return $false
}

Clear-Host
Write-Host ""
Write-Host "============================================================" -ForegroundColor Cyan
Write-Host "   DEVSFORGE - Build & Run (Web + AI + LLM)" -ForegroundColor Cyan
Write-Host "============================================================" -ForegroundColor Cyan
Write-Host ""

# ============================================================================
# STEP 1: Verify Docker & Docker Compose
# ============================================================================

Write-Host "============================================================" -ForegroundColor Cyan
Log-Message "STEP 1: Verifying Docker installation..." "INFO"
Write-Host "============================================================" -ForegroundColor Cyan

if (-not (Get-Command docker -ErrorAction SilentlyContinue)) {
    Log-Message "Docker is not installed or is not in the PATH" "ERROR"
    Write-Host "  Download Docker from: https://www.docker.com/products/docker-desktop" -ForegroundColor Red
    exit 1
}
Log-Message "Docker found" "SUCCESS"

# Verify docker compose (V2 plugin)
$composeCmd = $null
try {
    docker compose version 2>$null | Out-Null
    if ($LASTEXITCODE -eq 0) { $composeCmd = "docker compose" }
} catch {}

if (-not $composeCmd) {
    if (Get-Command docker-compose -ErrorAction SilentlyContinue) {
        $composeCmd = "docker-compose"
    } else {
        Log-Message "Docker Compose is not available. Please install Docker Desktop (includes Compose V2)." "ERROR"
        exit 1
    }
}
Log-Message "Docker Compose available ($composeCmd)" "SUCCESS"
Write-Host ""

# ============================================================================
# STEP 2: Navigate to project root
# ============================================================================

Write-Host "============================================================" -ForegroundColor Cyan
Log-Message "STEP 2: Navigating to project root..." "INFO"
Write-Host "============================================================" -ForegroundColor Cyan

try {
    $scriptDir = Split-Path -Parent -Path $MyInvocation.MyCommand.Definition
    Set-Location -Path $scriptDir
    Log-Message "Project root: $(Get-Location)" "SUCCESS"
} catch {
    Log-Message "Error navigating to folder: $_" "ERROR"
    exit 1
}
Write-Host ""

# ============================================================================
# STEP 3: Prepare shared folder
# ============================================================================

Write-Host "============================================================" -ForegroundColor Cyan
Log-Message "STEP 3: Preparing shared folder..." "INFO"
Write-Host "============================================================" -ForegroundColor Cyan

if (-not (Test-Path $SHARED_FOLDER)) {
    try {
        New-Item -ItemType Directory -Path $SHARED_FOLDER -Force | Out-Null
        Log-Message "Folder created: $SHARED_FOLDER" "SUCCESS"
    } catch {
        Log-Message "Error creating folder: $_" "ERROR"
        exit 1
    }
} else {
    Log-Message "Folder already exists: $SHARED_FOLDER" "SUCCESS"
}
Write-Host ""

# ============================================================================
# STEP 4: Stop previous containers (if running)
# ============================================================================

Write-Host "============================================================" -ForegroundColor Cyan
Log-Message "STEP 4: Stopping previous DevsForge services (if any)..." "INFO"
Write-Host "============================================================" -ForegroundColor Cyan

# Set environment variables for docker-compose
$env:DOCKER_PORT = $DOCKER_PORT
$env:AI_PORT = $AI_PORT
$env:OLLAMA_PORT = $OLLAMA_PORT
$env:OLLAMA_MODEL = $OLLAMA_MODEL
$env:OLLAMA_VISION_MODEL = $OLLAMA_VISION_MODEL
$env:HOST_CODE_PATH = $SHARED_FOLDER
$env:HOST_BIN_PATH = "$scriptDir\bin"
$env:ESP32_PORT = $ESP32_PORT

# NVIDIA GPU for Ollama: USE_GPU=1 forces it, USE_GPU=0 forces CPU, unset = auto-detect with nvidia-smi
$composeArgs = @("-f", "docker/docker-compose.yml")
$useGpu = $env:USE_GPU
if (-not $useGpu -and (Get-Command nvidia-smi -ErrorAction SilentlyContinue)) {
    nvidia-smi -L 2>$null | Out-Null
    if ($LASTEXITCODE -eq 0) { $useGpu = "1" }
}
if ($useGpu -eq "1") {
    $composeArgs += @("-f", "docker/docker-compose.gpu.yml")
    Log-Message "NVIDIA GPU enabled for Ollama" "SUCCESS"
} else {
    Log-Message "Ollama will run on CPU (no NVIDIA GPU detected or USE_GPU=0)" "INFO"
}

try {
    if ($composeCmd -eq "docker compose") {
        docker compose @composeArgs down 2>$null
    } else {
        docker-compose @composeArgs down 2>$null
    }
    Log-Message "Previous services stopped" "SUCCESS"
} catch {
    Log-Message "No previous services found (continuing)" "WARNING"
}
Write-Host ""

# ============================================================================
# STEP 5: Build all images
# ============================================================================

Write-Host "============================================================" -ForegroundColor Cyan
Log-Message "STEP 5: Building all Docker images..." "INFO"
Write-Host "  This includes:" -ForegroundColor Yellow
Write-Host "    - DevsForge Web (PHP/Apache + Java + Python + Rust)" -ForegroundColor Yellow
Write-Host "    - AI Orchestrator (FastAPI + LangGraph)" -ForegroundColor Yellow
Write-Host "    - Ollama LLM (downloaded from registry)" -ForegroundColor Yellow
Write-Host "  Note: First build may take 10-20 minutes..." -ForegroundColor Yellow
Write-Host "============================================================" -ForegroundColor Cyan
Write-Host ""

try {
    if ($composeCmd -eq "docker compose") {
        docker compose @composeArgs build
    } else {
        docker-compose @composeArgs build
    }
    if ($LASTEXITCODE -ne 0) {
        Log-Message "Error building Docker images" "ERROR"
        exit 1
    }
    Log-Message "All images built successfully" "SUCCESS"
} catch {
    Log-Message "Error during build: $_" "ERROR"
    exit 1
}
Write-Host ""

# ============================================================================
# STEP 6: Start all services
# ============================================================================

Write-Host "============================================================" -ForegroundColor Cyan
Log-Message "STEP 6: Starting all services..." "INFO"
Write-Host "============================================================" -ForegroundColor Cyan

try {
    if ($composeCmd -eq "docker compose") {
        docker compose @composeArgs up -d
    } else {
        docker-compose @composeArgs up -d
    }
    if ($LASTEXITCODE -ne 0) {
        Log-Message "Error starting services" "ERROR"
        exit 1
    }
    Log-Message "All services started" "SUCCESS"
} catch {
    Log-Message "Error starting services: $_" "ERROR"
    exit 1
}
Write-Host ""

# ============================================================================
# STEP 7: Pull LLM model (if not already available)
# ============================================================================

Write-Host "============================================================" -ForegroundColor Cyan
Log-Message "STEP 7: Checking LLM model ($OLLAMA_MODEL)..." "INFO"
Write-Host "============================================================" -ForegroundColor Cyan

# Wait for Ollama to be ready
Log-Message "Waiting for Ollama to start..." "INFO"
$maxWait = 30
$waited = 0
while ($waited -lt $maxWait) {
    try {
        $ollamaResp = Invoke-WebRequest -Uri "http://localhost:${OLLAMA_PORT}/api/tags" -UseBasicParsing -ErrorAction SilentlyContinue
        if ($ollamaResp.StatusCode -eq 200) { break }
    } catch {}
    Start-Sleep -Seconds 2
    $waited += 2
}

if ($waited -ge $maxWait) {
    Log-Message "Ollama took too long to start. You can pull the model manually later:" "WARNING"
    Write-Host "  docker exec devsforge-ollama ollama pull $OLLAMA_MODEL" -ForegroundColor Yellow
} else {
    # Check if model exists
    $models = (Invoke-WebRequest -Uri "http://localhost:${OLLAMA_PORT}/api/tags" -UseBasicParsing).Content | ConvertFrom-Json
    $modelExists = $false
    foreach ($m in $models.models) {
        if ($m.name -like "$OLLAMA_MODEL*") {
            $modelExists = $true
            break
        }
    }

    if ($modelExists) {
        Log-Message "Model '$OLLAMA_MODEL' already available" "SUCCESS"
    } else {
        Log-Message "Pulling model '$OLLAMA_MODEL'... (this may take several minutes on first run)" "INFO"
        Write-Host "  The model is ~8-10 GB. Download progress:" -ForegroundColor Yellow
        Write-Host ""
        if (Pull-OllamaModel $OLLAMA_MODEL) {
            Log-Message "Model '$OLLAMA_MODEL' downloaded successfully" "SUCCESS"
        } else {
            Log-Message "Model download failed. Retry later with:" "WARNING"
            Write-Host "  docker exec devsforge-ollama ollama pull $OLLAMA_MODEL" -ForegroundColor Yellow
            Write-Host "  If the error is 'x509: certificate', the network intercepts the download: try another network or a VPN." -ForegroundColor Yellow
        }
    }

    # Pull vision model for image analysis (IBD/STM diagrams)
    $visionExists = $false
    foreach ($m in $models.models) {
        if ($m.name -like "$OLLAMA_VISION_MODEL*") {
            $visionExists = $true
            break
        }
    }

    if ($visionExists) {
        Log-Message "Vision model '$OLLAMA_VISION_MODEL' already available" "SUCCESS"
    } else {
        Log-Message "Pulling vision model '$OLLAMA_VISION_MODEL'... (needed for image-based project creation)" "INFO"
        Write-Host "  The vision model is ~7-8 GB. Download progress:" -ForegroundColor Yellow
        Write-Host ""
        if (Pull-OllamaModel $OLLAMA_VISION_MODEL) {
            Log-Message "Vision model '$OLLAMA_VISION_MODEL' downloaded successfully" "SUCCESS"
        } else {
            Log-Message "Vision model download failed. Image analysis will not work. Retry with:" "WARNING"
            Write-Host "  docker exec devsforge-ollama ollama pull $OLLAMA_VISION_MODEL" -ForegroundColor Yellow
            Write-Host "  If the error is 'x509: certificate', the network intercepts the download: try another network or a VPN." -ForegroundColor Yellow
        }
    }
}
Write-Host ""

# ============================================================================
# STEP 8: Verify all services
# ============================================================================

Write-Host "============================================================" -ForegroundColor Cyan
Log-Message "STEP 8: Verifying services..." "INFO"
Write-Host "============================================================" -ForegroundColor Cyan

Start-Sleep -Seconds 3

$services = @(
    @{Name="DevsForge Web"; Container="devsforge-container"},
    @{Name="AI Orchestrator"; Container="devsforge-ai"},
    @{Name="Ollama LLM"; Container="devsforge-ollama"}
)

foreach ($svc in $services) {
    $status = docker ps --filter "name=$($svc.Container)" --format "{{.Status}}" 2>$null
    if ($status) {
        Log-Message "$($svc.Name): Running ($status)" "SUCCESS"
    } else {
        Log-Message "$($svc.Name): NOT RUNNING" "ERROR"
    }
}
Write-Host ""

# ============================================================================
# Final Summary
# ============================================================================

Write-Host "============================================================" -ForegroundColor Green
Write-Host "         DEVSFORGE - ALL SERVICES RUNNING" -ForegroundColor Green
Write-Host "============================================================" -ForegroundColor Green
Write-Host ""
Write-Host "  Application URL:" -ForegroundColor Cyan
Write-Host "    http://localhost:$DOCKER_PORT/devsforge" -ForegroundColor Yellow
Write-Host ""
Write-Host "  Services:" -ForegroundColor Cyan
Write-Host "    Web App:    http://localhost:$DOCKER_PORT/devsforge" -ForegroundColor Gray
Write-Host "    AI Service: http://localhost:${AI_PORT}/health (internal)" -ForegroundColor Gray
Write-Host "    Ollama LLM: http://localhost:${OLLAMA_PORT} (internal)" -ForegroundColor Gray
Write-Host "    Model:      $OLLAMA_MODEL" -ForegroundColor Gray
Write-Host ""
Write-Host "  Shared code folder:" -ForegroundColor Cyan
Write-Host "    $SHARED_FOLDER" -ForegroundColor Yellow
Write-Host ""
Write-Host "  Useful commands:" -ForegroundColor Cyan
Write-Host "    Logs (all):    docker compose -f docker/docker-compose.yml logs -f" -ForegroundColor Gray
Write-Host "    Logs (web):    docker logs -f devsforge-container" -ForegroundColor Gray
Write-Host "    Logs (AI):     docker logs -f devsforge-ai" -ForegroundColor Gray
Write-Host "    Stop all:      docker compose -f docker/docker-compose.yml down" -ForegroundColor Gray
Write-Host "    Restart all:   docker compose -f docker/docker-compose.yml restart" -ForegroundColor Gray
Write-Host ""
Log-Message "DevsForge is ready!" "SUCCESS"
Write-Host ""
