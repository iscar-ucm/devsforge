# DEVSFORGE - DEVS Modeling & Simulation Platform

Complete platform for building, modeling, and simulating **DEVS** (Discrete Event System Specification) systems with integrated AI-powered project generation.

**Repository**: https://github.com/iscar-ucm/devsforge

---

## Quick Start

### Clone the Repository
```bash
git clone https://github.com/iscar-ucm/devsforge.git
cd devsforge
```

### Run (one command)
- **Windows (Recommended)**: `.\run_devsforge_init.cmd`
- **Windows (PowerShell)**: `powershell -ExecutionPolicy RemoteSigned -File run_devsforge.ps1`
- **Windows (CMD)**: `run_devsforge.bat`
- **Linux/macOS**: `bash run_devsforge.sh`

### Access
```
http://localhost:8090/devsforge
```

> The script automatically builds and starts **all services**: Web App, AI Assistant, and Ollama LLM.

---

## Table of Contents

1. [Architecture](#architecture)
2. [Requirements](#requirements)
3. [Installation](#installation)
4. [Configuration](#configuration)
5. [AI Assistant](#ai-assistant)
6. [Rust No-Std Projects (ESP32) and Examples](#rust-no-std-projects-esp32-and-examples)
7. [Project Structure](#project-structure)
8. [Useful Commands](#useful-commands)
9. [Troubleshooting](#troubleshooting)

---

## Architecture

DevsForge runs as a unified multi-service application via Docker Compose:

```
┌─────────────────────────────────────────────────────────┐
│                    Docker Network                         │
│                                                          │
│  ┌──────────────┐  ┌───────────────┐  ┌─────────────┐  │
│  │ DevsForge Web│  │ AI Orchestrator│  │   Ollama    │  │
│  │ (PHP/Apache) │──│ (FastAPI)      │──│   (LLM)     │  │
│  │ Port: 8090   │  │ Port: 8100     │  │ Port: 11434 │  │
│  └──────────────┘  └───────────────┘  └─────────────┘  │
│         │                  │                  │          │
│         └──────── Shared Volume: code/ ───────┘          │
└─────────────────────────────────────────────────────────┘
```

| Service | Description | Technology |
|---------|-------------|------------|
| **DevsForge Web** | Main application (modeling, code generation, simulation) | PHP/Apache + Java + Python + Rust |
| **AI Orchestrator** | Intelligent project generation from text/image descriptions | FastAPI + LangGraph |
| **Ollama** | Local LLM server for AI reasoning | Ollama + qwen3:8b |

---

## Requirements

### Hardware
- **CPU**: Dual-core or higher
- **RAM**: 8 GB minimum (16 GB recommended for AI)
- **Disk**: 20 GB minimum (includes LLM model ~10 GB)
- **GPU**: Optional (NVIDIA recommended for faster AI inference)

### Software
- **Docker Desktop** 4.0+ (includes Docker Compose V2)
  - Windows: Requires WSL 2 or Hyper-V
  - macOS: Apple Silicon or Intel
  - Linux: Docker Engine + Docker Compose plugin

### Installing Docker

#### Windows
```powershell
winget install Docker.DockerDesktop
```
Or download from https://www.docker.com/products/docker-desktop

#### macOS
```bash
brew install --cask docker
```

#### Linux (Ubuntu/Debian)
```bash
sudo apt-get update
sudo apt-get install -y docker-ce docker-ce-cli containerd.io docker-compose-plugin
sudo usermod -aG docker $USER
```

---

## Installation

### Step 1: Clone and Run

```bash
git clone https://github.com/iscar-ucm/devsforge.git
cd devsforge
```

**Windows:**
```powershell
.\run_devsforge_init.cmd
```

**Linux/macOS:**
```bash
chmod +x run_devsforge.sh
./run_devsforge.sh
```

### What the script does automatically:

1. Verifies Docker and Docker Compose are installed
2. Creates the shared code folder (`C:\devsforge\code` or `~/devsforge/code`)
3. Stops any previous DevsForge containers
4. Builds all Docker images (Web + AI + Ollama)
5. Starts all services
6. Downloads the AI model (first run only, ~10 GB)
7. Verifies all services are running
8. Displays the access URL

### First run notes:
- Building images takes 10-20 minutes (downloads Java, Python, Rust toolchains)
- Model download takes 5-15 minutes depending on connection speed
- Subsequent runs are much faster (images and model are cached)

---

## Configuration

Edit the variables at the top of any `run_devsforge*` script:

```powershell
$DOCKER_PORT = "8090"           # Web application port
$AI_PORT = "8100"               # AI service port
$OLLAMA_PORT = "11434"          # Ollama LLM port
$OLLAMA_MODEL = "qwen3:8b"     # AI model (see alternatives below)
$SHARED_FOLDER = "C:\devsforge\code"  # Code output folder
```

### AI Model Alternatives

The AI service uses **Ollama** to run LLM models locally. The model is configured via the `OLLAMA_MODEL` variable.

#### Where to configure the model

| Location | Purpose | When it applies |
|----------|---------|----------------|
| `run_devsforge.ps1` → `$OLLAMA_MODEL` | Windows PowerShell deployment | When using the unified scripts |
| `run_devsforge.sh` → `OLLAMA_MODEL` | Linux/macOS deployment | When using the unified scripts |
| `run_devsforge.bat` → `OLLAMA_MODEL` | Windows CMD deployment | When using the unified scripts |
| `docker/docker-compose.yml` → `OLLAMA_MODEL` env | Docker Compose override | When running compose manually |
| `ai_service/config.py` → `OLLAMA_MODEL` env | Python default fallback | Only if env var is not set |

> **Note**: You only need to change it in **one place** — the script you use to deploy. The value propagates to all services via Docker environment variables.

#### Recommended models

| Model | Disk Size | RAM Required | JSON Output | Code Quality | Multilingual | Speed (CPU) | Speed (GPU) | Best For |
|-------|-----------|-------------|-------------|-------------|-------------|-------------|-------------|----------|
| `qwen3:14b` | ~10 GB | 16 GB+ | Excellent | Excellent | Excellent | Very Slow | Moderate (partial offload on 8 GB VRAM) | Higher quality if you have 16 GB+ VRAM/RAM |
| `qwen3:8b` | ~5 GB | 10 GB | Very Good | Good | Very Good | Moderate | Very Fast (fits in 8 GB VRAM) | **Default** — same results as 14b on the project examples, ~5x faster on GPU |
| `qwen3:4b` | ~3 GB | 6 GB | Good | Acceptable | Good | Fast | Very Fast | Minimum hardware, quick responses |
| `llama3.1:8b` | ~5 GB | 10 GB | Good | Good | Good | Moderate | Fast | Alternative to Qwen, good general reasoning |
| `llama3.1:70b` | ~40 GB | 48 GB+ | Excellent | Excellent | Excellent | Very Slow | Moderate | Maximum quality (requires high-end GPU) |
| `gemma2:9b` | ~6 GB | 10 GB | Good | Good | Moderate | Moderate | Fast | Google's model, strong code generation |
| `gemma2:27b` | ~17 GB | 24 GB+ | Very Good | Very Good | Good | Slow | Moderate | Better quality Gemma, needs more RAM |
| `mistral:7b` | ~4 GB | 8 GB | Acceptable | Good | Moderate | Fast | Very Fast | Lightweight, good for English-only use |
| `codellama:13b` | ~8 GB | 12 GB | Acceptable | Excellent | Poor | Moderate | Fast | Code-focused, weaker at conversation |
| `deepseek-coder-v2:16b` | ~9 GB | 14 GB | Good | Excellent | Good | Moderate | Fast | Strong at code gen, good JSON |
| `phi3:14b` | ~8 GB | 14 GB | Good | Good | Good | Moderate | Fast | Microsoft model, efficient reasoning |

#### Model selection criteria

- **JSON Output**: Critical for DevsForge. The AI must produce valid JSON for project extraction. Qwen3 models excel at this.
- **Code Quality**: Affects generated Java/Python/Rust code correctness.
- **Multilingual**: DevsForge responds in the user's language. Qwen3 and Llama3.1 support 20+ languages well.
- **RAM Required**: Total system RAM needed (model is loaded into VRAM if GPU, or RAM if CPU-only).
- **Speed (CPU)**: Response time without GPU acceleration (several minutes per response for 14b models).
- **Speed (GPU)**: Response time with NVIDIA GPU (~2-15s per response for 14b models).

#### How to change the model

**Method 1: Before first deployment** — Edit the variable in your run script:
```powershell
$OLLAMA_MODEL = "qwen3:8b"    # Change this line
```

**Method 2: After deployment** — Pull the new model and restart:
```bash
# Pull the new model
docker exec devsforge-ollama ollama pull qwen3:8b

# Update the variable in your run script, then:
docker compose -f docker/docker-compose.yml down
# Run the script again (or docker compose up -d)
```

**Method 3: Test temporarily** — Pull and set via environment:
```bash
docker exec devsforge-ollama ollama pull gemma2:9b
docker compose -f docker/docker-compose.yml down
OLLAMA_MODEL=gemma2:9b docker compose -f docker/docker-compose.yml up -d
```

#### List installed models
```bash
docker exec devsforge-ollama ollama list
```

#### Remove unused models (free disk space)
```bash
docker exec devsforge-ollama ollama rm llama3.1:8b
```

### Vision Models (Image Analysis)

When users attach **IBD/STM diagram images** in the AI Project Assistant, a separate vision-capable model is used. This is configured via `OLLAMA_VISION_MODEL`.

#### Recommended vision models

| Model | Disk Size | RAM Required | Image Understanding | JSON Output | Speed (CPU) | Speed (GPU) | Best For |
|-------|-----------|-------------|---------------------|-------------|-------------|-------------|----------|
| `gemma4:12b` | ~8 GB | 12 GB+ | Very Good | Good | Slow | Fast | **Default** — best port and connection reading in tests |
| `qwen2.5vl:7b` | ~6 GB | 8 GB | Good | Good | Moderate | Fast | Lighter alternative, less accurate on connections |
| `llama3.2-vision:11b` | ~8 GB | 12 GB+ | Excellent | Good | Slow | Fast | Needs an Ollama build with `mllama` support (fails to load in 0.40.x) |
| `llava:13b` | ~8 GB | 14 GB+ | Very Good | Good | Slow | Fast | Strong reasoning + vision |
| `llava:7b` | ~5 GB | 8 GB | Good | Acceptable | Moderate | Fast | Limited RAM, decent quality |
| `minicpm-v:8b` | ~5 GB | 8 GB | Good | Good | Moderate | Fast | Compact, good OCR capabilities |
| `llava-llama3:8b` | ~5 GB | 10 GB | Good | Acceptable | Moderate | Fast | Llama3-based vision variant |

#### Vision model selection criteria

- **Image Understanding**: Ability to read port names, state labels, and connection lines from SysML diagrams.
- **JSON Output**: The vision model must also produce valid JSON with the extracted project specification.
- **OCR Accuracy**: Critical for reading small text labels like `i_stop:Bool` or `:Job` in IBD diagrams.

#### How to change the vision model

```powershell
# Edit in run script:
$OLLAMA_VISION_MODEL = "llava:7b"

# Or pull and test:
docker exec devsforge-ollama ollama pull llava:7b
```

> **Note**: The vision model is only used when images are attached. Text-only prompts always use the main `OLLAMA_MODEL`.

### GPU Support (NVIDIA)

The `run_devsforge.*` scripts detect an NVIDIA GPU (via `nvidia-smi`) and automatically add `docker/docker-compose.gpu.yml` to the `ollama` service; without a GPU, Ollama runs on CPU. You can force it with the `USE_GPU` environment variable (`1` forces GPU, `0` forces CPU). With plain `docker compose`:

```bash
docker compose -f docker/docker-compose.yml -f docker/docker-compose.gpu.yml up -d
```

Or, once, in `docker/.env`: `COMPOSE_FILE=docker-compose.yml:docker-compose.gpu.yml` (separator `;` on Windows). With 8 GB of VRAM a 14b model is split between GPU and CPU, while an 8b model or smaller fits entirely in the GPU.

Contents of `docker-compose.gpu.yml`:
```yaml
deploy:
  resources:
    reservations:
      devices:
        - driver: nvidia
          count: all
          capabilities: [gpu]
```

---

## AI Assistant

The AI Assistant allows you to create complete DEVS projects from natural language descriptions.

### How to use

1. Open DevsForge in your browser
2. Click **"AI Assistant"** in the top menu, or select the **"AI Project"** tab at the bottom
3. Describe your simulation in the chat (in any language)
4. The AI will:
   - Extract atomic models, ports, and data types
   - Ask clarifying questions if information is missing
   - Propose behavior (states and transitions) if not specified
5. Once the specification is complete, click **"Generate Project"**
6. The project (XML + code files) is created and can be opened directly in DevsForge

### What you can describe

- **Structure**: "I need a Generator that produces jobs on port out_job (type Job), and a Processor that receives on in_job and outputs on out_result"
- **Behavior**: "The Generator alternates between idle and active states, sending a job every 5 seconds"
- **Project settings**: "Use Python, sequential simulation, project name: MySimulation"
- **Board and run mode** (Rust No-Std Real Time Blocking/Async): "on an ESP32-C6, run mode Flash" (default ESP32-C3, Simulation)
- **Open models** (root ports and Input/Output Handlers): "the controller receives i_q and i_w from an I2C sensor through an embedded-channel handler imu_in, and o_torque goes to the motor through a callback handler motor_out". The handler code is generated afterwards from the Handler tab
- **All at once**: You can provide everything in a single message

### Supported languages for code generation

| Language | Simulation Types |
|----------|-----------------|
| Java | Sequential, Parallel |
| Python | Sequential |
| Rust | Sequential, Real Time, Real Time ESP32-C3 |
| Rust No-Std | Real Time Blocking, Real Time Async (ESP32-C3 or ESP32-C6 board), Real Time Simulation (host PC) |

---

## Rust No-Std Projects (ESP32) and Examples

With the **Rust No-Std** language DevsForge generates bare-metal projects for ESP32 boards (and a host-PC variant) based on the `xdevs-no-std` framework.

### Run tab options

| Option | Values | Notes |
|--------|--------|-------|
| Simulation Type | Real Time Blocking (busy-wait), Real Time Async (Embassy), Real Time Simulation (Host PC) | The host variant needs no board |
| Target Board | ESP32-C3 (default), ESP32-C6 | Blocking/Async only; saved in the XML as `targetBoard` |
| Run Mode | Compile, Flash, Simulation (default) | Blocking/Async only; saved as `runMode`. *Flash* leaves the program running without the RTT monitor (battery) |

### Open models and handlers

In the Coupled mode, **Input/Output Handlers** connect the model with the outside world. They are not DEVS models: DevsForge creates the root ports and their EIC/EOC, and generates the handler code from the **Handler** tab (`src/<handler>.rs`, plus your `src/<handler>_imp.rs`).

| Simulation Type | Input Handler | Output Handler |
|-----------------|---------------|----------------|
| Real Time Blocking | `function` | `callback`, `function` |
| Real Time Async | `function`, `embedded-channel` | `callback`, `function` |
| Real Time Simulation (Host PC) | `function`, `csv` (replay) | `callback`, `function`, `csv` (log) |

`mqtt` can be selected for Real Time Async, but no code is generated for it yet.

### Generated files

`Cargo.toml` (extra dependencies detected from your sources), `.cargo/config.toml`, `rust-toolchain.toml`, `build.rs`, the main file in `src/bin/`, `src/hardware.rs` (only created when missing: *Generate* never overwrites your code in it) and the handler files. Flashing uses `probe-rs` through the board's USB JTAG port: see [docker/Dockerfile.md](docker/Dockerfile.md) (USB passthrough, permissions, board connection).

Details in the application: **Help > About Modeling** (section 4, Steps 5-6) and **Help > About Simulation** (sections 8.5-8.7 and 9.4).

### Example projects (`code/`)

| Project | What it shows |
|---------|---------------|
| `GPT_Java`, `GPT_Python`, `GPT_Rust`, `AI_GPT_*` | Generator-Processor-Transducer in several languages (the `AI_*` ones created with the AI Assistant) |
| `SensorLed*` | ESP32-C3-DevKitC-RUST-1 (WS2812): Rust Real Time ESP32-C3 and Rust No-Std Blocking/Async |
| `Nanosat_Sil_PD-RW`, `Nanosat_Sil_PD-RW-NO-STD` | Example PD control loop (controller and plant), software in the loop: closed model, std and no-std |
| `Nanosat_Hil_PD-RW-NO-STD_Host` / `_Async` | Hardware in the loop: open model with an I2C sensor (`embedded-channel`) and the motor driver (`callback`); the host variant replays real data from CSV |
| `Nanosat_Dt_PD-RW-NO-STD_Host` / `_Async` | Digital twin: controller, plant model, software sensor model, calibration unit (CCU) and digital-to-physical converter (DPC), with dynamic configuration |
| `Nanosat_Dt_Data-Source_PD-RW-NO-STD_Async` | Digital twin as a data source: the twin of the sensor and the CCU combine simulated and real data (adaptive sampling, outlier rejection, holdover) |
| `Nanosat_Deploy_PD-RW-NO-STD_Async` | Deployment: same model with WiFi/MQTT in user code (`hardware.rs`) and a Mosquitto + Node-RED dashboard |

---

## Project Structure

```
devsforge/
├── run_devsforge_init.cmd      # Windows initializer (recommended)
├── run_devsforge.ps1           # PowerShell script
├── run_devsforge.bat           # CMD script
├── run_devsforge.sh            # Linux/macOS script
├── index.php, config.php       # Entry point and configuration
├── docker/
│   ├── Dockerfile              # Web application image
│   ├── docker-compose.yml      # All services definition
│   └── Dockerfile.md           # Docker details (USB/JTAG passthrough, ESP32 boards)
├── ai_service/                 # AI Orchestrator service
│   ├── Dockerfile
│   ├── main.py                 # FastAPI endpoints
│   ├── orchestrator.py         # LangGraph conversation flow
│   ├── llm_client.py           # Ollama LLM client
│   ├── config.py               # Service configuration
│   ├── schemas.py              # Data models
│   ├── validators.py           # DEVS validation rules
│   ├── xml_generator.py        # DevsForge XML generation
│   ├── code_generator.py       # Code generation (all languages)
│   └── README.md               # AI service documentation
├── app/                        # PHP backend
│   ├── modeling_structure.php  # Main modeling view
│   ├── help_about_modeling.php # Help: modeling
│   ├── help_about_simulation.php # Help: simulation
│   ├── run_simulation_stream.php # Build, flash and run (streaming output)
│   ├── structure_*.php         # Project files: list, read, save, check, create folder
│   ├── ai_chat.php             # AI chat proxy
│   ├── ai_generate.php         # AI generation proxy
│   └── ai_validate.php         # AI validation proxy
├── assets/
│   ├── js/
│   │   ├── Application.js      # Main app initialization
│   │   ├── Diagram.js, DiagramManager.js  # Atomic and coupled diagrams
│   │   ├── CoupledInterface.js # Root ports, EIC/EOC and Input/Output Handlers
│   │   ├── RunSimulation.js    # Run tab: code generation and execution
│   │   ├── RustNoStdHandlers.js # Handler code for Rust No-Std
│   │   ├── FileSimulation.js   # XML save/load
│   │   ├── AiProjectWizard.js  # AI wizard module
│   │   └── ...
│   └── css/
│       └── style.css
├── bin/                        # xdevs.jar (Java)
├── code/                       # Example and generated projects (shared volume)
└── README.md, README_ES.md
```

---

## Useful Commands

### Service Management

```bash
# View all logs
docker compose -f docker/docker-compose.yml logs -f

# View specific service logs
docker logs -f devsforge-container    # Web app
docker logs -f devsforge-ai           # AI service
docker logs -f devsforge-ollama       # LLM

# Stop all services
docker compose -f docker/docker-compose.yml down

# Restart all services
docker compose -f docker/docker-compose.yml restart

# Rebuild after code changes
docker compose -f docker/docker-compose.yml up -d --build
```

### AI Model Management

```bash
# Pull a different model
docker exec devsforge-ollama ollama pull llama3.1:8b

# List available models
docker exec devsforge-ollama ollama list

# Remove a model
docker exec devsforge-ollama ollama rm qwen3:8b
```

### Shared Volume

- **Windows**: `C:\devsforge\code`
- **Linux/macOS**: `~/devsforge/code`

This folder contains all generated projects (XML files and code folders).

---

## Troubleshooting

### Docker Compose not found
Ensure Docker Desktop is installed (it includes Compose V2). On Linux, install the plugin:
```bash
sudo apt-get install docker-compose-plugin
```

### AI Assistant shows "Connection error"
The AI service may still be starting. Wait 30 seconds and retry. Check logs:
```bash
docker logs devsforge-ai
```

### Model download fails
Retry manually:
```bash
docker exec devsforge-ollama ollama pull qwen3:8b
```

### Execution Policy error (Windows)
Use the recommended initializer:
```
.\run_devsforge_init.cmd
```

### Port already in use
Change `DOCKER_PORT`, `AI_PORT`, or `OLLAMA_PORT` in the run script.

### Low memory / slow AI responses
Switch to a lighter model:
```bash
docker exec devsforge-ollama ollama pull qwen3:8b
```
Then update `OLLAMA_MODEL=qwen3:8b` in the run script and restart.

### ESP32 USB passthrough (Windows)
Use `usbipd` to pass USB devices to WSL2:
```powershell
usbipd list
usbipd bind --busid <BUS-ID>
usbipd attach --wsl --busid <BUS-ID> --auto-attach
```
Keep the `--auto-attach` window open while you flash; see [docker/Dockerfile.md](docker/Dockerfile.md) for the permissions and the verification with `probe-rs list`.

---

## License

DEVSForge is free software released under the [GNU General Public License v3.0](LICENSE) (GPL-3.0-or-later). Copyright (c) DEVSForge contributors: every contributor keeps the copyright on their own contributions, which are licensed under the same terms.

Third-party components keep their own licenses:

| Component | License |
|-----------|---------|
| [xDEVS](https://github.com/iscar-ucm/xdevs) (`bin/xdevs.jar`, sources in `code/GPT_Java`) | LGPL-3.0-or-later |
| [mxGraph](https://github.com/jgraph/mxgraph) (`assets/js/mxgraph`) | Apache-2.0 |
| [Bootstrap](https://getbootstrap.com) (`assets/css/bootstrap`, `assets/js/bootstrap`) | MIT |
| [Font Awesome Free](https://fontawesome.com/license/free) (`assets/css/fontawesome`) | Icons CC BY 4.0, fonts SIL OFL 1.1, code MIT |

Contributions are welcome under the same license.
