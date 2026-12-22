# 🐳 Docker - DevsForge

# Architecture Overview

DevsForge uses **Docker Compose** to deploy 3 integrated services:

| Service | Container | Description |
|---------|-----------|-------------|
| `devsforge-web` | `devsforge-container` | PHP/Apache web app + Java/Python/Rust build tools |
| `ai-orchestrator` | `devsforge-ai` | FastAPI AI service (LangGraph + Ollama client) |
| `ollama` | `devsforge-ollama` | Local LLM server for AI text generation |

All services are managed via the `docker/docker-compose.yml` file, which is invoked automatically by the `run_devsforge*` scripts.

---

## 🚀 Recommended Deployment (Unified Scripts)

The simplest way to deploy is using the provided scripts from the project root:

| Platform | Script |
|----------|--------|
| Windows (PowerShell) | `.\run_devsforge.ps1` |
| Windows (CMD) | `run_devsforge_init.cmd` |
| Linux / macOS | `./run_devsforge.sh` |

These scripts automatically:
1. Verify Docker and Docker Compose are installed
2. Build all 3 service images
3. Start all containers
4. Pull the configured LLM model into Ollama
5. Verify service health

---

## 🏗️ Manual Build (Advanced)

If you prefer to run Docker Compose manually:

### Step 1: Navigate to the project root folder

```powershell
cd c:\path\to\devsforge
```

### Step 2: Build and start all services

```powershell
docker compose -f docker/docker-compose.yml build
docker compose -f docker/docker-compose.yml up -d
```

### Step 3: Pull the LLM model

```powershell
docker exec devsforge-ollama ollama pull qwen3:8b
```

### Step 4: Verify services

```powershell
# Web app
curl http://localhost:8090

# AI service health
curl http://localhost:8100/health

# Ollama
curl http://localhost:11434/api/tags
```

---

## ⚙️ Configuration (Environment Variables)

These can be set before running the scripts or `docker compose`:

| Variable | Default | Description |
|----------|---------|-------------|
| `DOCKER_PORT` | `8090` | Host port for the web app |
| `AI_PORT` | `8100` | Host port for the AI service API |
| `OLLAMA_PORT` | `11434` | Host port for Ollama |
| `OLLAMA_MODEL` | `qwen3:8b` | LLM model to use (see README.md for full comparison) |
| `OLLAMA_VISION_MODEL` | `gemma4:12b` | Vision model for image analysis (IBD/STM diagrams) |
| `OLLAMA_TIMEOUT` | `900` | Timeout (seconds) for each LLM request |
| `HOST_CODE_PATH` | `../code` | Path to shared code directory |
| `HOST_BIN_PATH` | `../bin` | Path to binary/JAR directory |
| `ESP32_PORT` | `/dev/ttyACM0` | ESP32 serial device |

---

## 📂 Docker Files Structure

```
docker/
├── Dockerfile              # Web service image (Ubuntu + Apache + PHP + Java + Python + Rust)
├── docker-compose.yml      # All 3 services definition
├── Dockerfile.md           # This documentation (English)
└── Dockerfile_ES.md        # This documentation (Spanish)
ai_service/
└── Dockerfile              # AI orchestrator image (Python 3.12 + FastAPI)
```

---

## 🔌 ESP32 USB Passthrough

### With ESP32 Serial (for ESP-IDF Real Time simulation)

#### Linux:
```bash
# Add device flag before running, or edit docker-compose.yml
docker compose -f docker/docker-compose.yml up -d
docker exec devsforge-container ls /dev/ttyACM0
```

To pass the USB device, add to the `devsforge-web` service in `docker-compose.yml`:
```yaml
devices:
  - "/dev/ttyACM0:/dev/ttyACM0"
```

#### Windows (WSL2 + usbipd):
```powershell
# 1. Install usbipd (one time)
winget install usbipd

# 2. List USB devices and find the ESP32 bus ID
usbipd list

# 3. Attach the ESP32 to WSL2 (run each time you connect)
usbipd bind --busid <BUS_ID>
usbipd attach --wsl --busid <BUS_ID>
```

### With USB JTAG (for Rust No-Std bare-metal via probe-rs)

Rust No-Std simulations use `probe-rs` to flash via the board's built-in USB JTAG interface (ESP32-C3 or ESP32-C6, both VID:PID `303a:1001`). This requires full USB bus access. On the ESP32-C6-DevKit use the USB-C port labelled **USB** (native USB-Serial-JTAG), not the one labelled **UART**.

#### Linux:
Add to `docker-compose.yml` under `devsforge-web`:
```yaml
privileged: true
volumes:
  - /dev/bus/usb:/dev/bus/usb
```

#### Windows (WSL2 + usbipd):
```powershell
# 1. Attach the board's USB JTAG interface to WSL2 (PowerShell as administrator)
usbipd list                                   # "USB JTAG/serial debug unit" (303a:1001)
usbipd bind --busid <BUS_ID>                  # first time only
usbipd attach --wsl --busid <BUS_ID> --auto-attach
```

> **Note**: Unlike ESP-IDF simulations that use serial (`/dev/ttyACM0` with `--device`), Rust No-Std uses JTAG and needs `--privileged -v /dev/bus/usb:/dev/bus/usb`.

> **Permissions**: when the board is attached (and on every chip reset while flashing) a new root-only node appears under `/dev/bus/usb`. There is no udev in the container, so the start script keeps a loop that grants read/write on `/dev/bus/usb` every second, letting `probe-rs` (running as `www-data`) open the board. Keep the `usbipd attach ... --auto-attach` window open: if it is closed, the board leaves WSL after the first reset and you get `Failed to open probe ... device disconnected`.

Check from the container:

```powershell
docker exec devsforge-container probe-rs list    # must list the board's "ESP JTAG"
```

### HIL test with an ESP32-C6 board

1. Rebuild the image so it includes the latest changes (target `riscv32imac-unknown-none-elf` and the **Target Board** selector): `.\run_devsforge.ps1` or `docker compose -f docker/docker-compose.yml build --no-cache devsforge-web`. If you use the AI Project, rebuild its service too (`ai_service` has its own image): `docker compose -f docker/docker-compose.yml build ai-orchestrator`.
2. Connect the board through its **USB** port and run `usbipd attach` (above); restart the container if it was already running.
3. Copy your project (without `target/`) to `code/MyHilProject` and its `MyHilProject.xml` to `code/`.
4. In DEVSForge, open `MyHilProject.xml`. **Run** shows *Rust No-Std* · *Real Time Async (Embassy)* · **Target Board = ESP32-C6** and the **Run Mode**.
5. Without regenerating `main` (it is user code), depending on the **Run Mode**:
   * **Run Compile**: only `cargo build --release`.
   * **Run Flash**: builds, flashes with `probe-rs download --chip esp32c6` and resets the board; the program keeps running without the monitor (to unplug USB and go on battery).
   * **Run Simulation**: builds with `cargo run --release`, flashes with `probe-rs --chip=esp32c6` and streams RTT into the modal.
6. To test generation, use another code folder: *Generate new simulation file* writes `Cargo.toml` with the `esp32c6` feature, `.cargo/config.toml` with `--chip=esp32c6` and `rust-toolchain.toml` with `riscv32imac-unknown-none-elf`.

> ⚠️ If the circuit is powered from battery cell 1 into the 3V3 pin, disconnect it **before** plugging in USB: never both supplies at once.

---

## 🛑 Stopping and Cleaning

```powershell
# Stop all services
docker compose -f docker/docker-compose.yml down

# Stop and remove volumes (deletes downloaded LLM models)
docker compose -f docker/docker-compose.yml down -v

# Remove built images
docker compose -f docker/docker-compose.yml down --rmi all
```

---

## 🐛 Troubleshooting

| Problem | Solution |
|---------|----------|
| AI service not responding | Check `docker logs devsforge-ai` |
| Ollama model not found | Run `docker exec devsforge-ollama ollama pull qwen3:8b` |
| Port conflict | Change `DOCKER_PORT`, `AI_PORT`, or `OLLAMA_PORT` env vars |
| Build fails on Rust | Ensure network access for `rustup` and crate downloads |
| PHP curl errors | Verify `php-curl` is installed in the web container |

**Additional ESP32 parameters:**
- `--device=/dev/ttyACM0:/dev/ttyACM0`: Passes the USB serial device to the container
- `-e ESP32_PORT=/dev/ttyACM0`: Sets the serial port environment variable

> **⚠️ Important**: The `--device` flag only works at container creation time (`docker run`). If you connect the ESP32 **after** the container is already running, you must stop, remove, and recreate the container. There is no hot-plug support in Docker.

#### macOS (Alternative: Native Flash):
> **⚠️ macOS does NOT support** USB passthrough inside Docker (HyperKit/Apple Virtualization VMs lack `--device` support).
>
> **Alternative**: DevsForge compiles the ESP32 binary inside Docker. The compiled binary is accessible from macOS via the shared `code/` volume. Install `espflash` natively (`cargo install espflash`) and flash directly:
> ```bash
> espflash flash --monitor -p /dev/cu.usbmodem* code/<Project>/target/riscv32imc-esp-espidf/release/<binary>
> ```
> All other simulation types (Java, Python, Rust Sequential, Rust Real Time) work normally without any workaround.

**Command explanations:**
- `Remove-Item`: Recursively deletes the entire folder and its contents
- `-Force`: Forces deletion without confirmation
- `-ErrorAction SilentlyContinue`: Does not show error if folder doesn't exist
- `Test-Path`: Verifies if the path exists
- `New-Item`: Creates a new empty folder

**Important note**: Docker will automatically copy the pre-populated files from the image when you mount the volume. On every start, the container runs an initialization script that adds to the shared folder the example projects it is missing, copying them from an internal backup of the image **without overwriting** existing files.

### For Linux

```bash
docker run -d -p 8090:80 --name devsforge-container -v /path/to/devsforge/code:/var/www/html/devsforge/code devsforge-apache
```

---

## 🌐 Access the Application

Once the container is running, open your browser and access:

```
http://localhost:8090/devsforge
```

---

## 🛠️ Useful Commands

### View running containers
```powershell
docker ps
```

### View all containers (including stopped ones)
```powershell
docker ps -a
```

### View container logs
```powershell
docker logs devsforge-container
```

### View logs in real time
```powershell
docker logs -f devsforge-container
```

### Stop the container
```powershell
docker stop devsforge-container
```

### Start the stopped container
```powershell
docker start devsforge-container
```

### Restart the container
```powershell
docker restart devsforge-container
```

### Remove the container
```powershell
docker stop devsforge-container
docker rm devsforge-container
```

### Remove the image
```powershell
docker rmi devsforge-apache
```

### Completely clean code folder

```powershell
# Remove EVERYTHING (including the devsforge folder)
Remove-Item -Path C:\devsforge -Recurse -Force -ErrorAction SilentlyContinue

# Create empty folder
New-Item -ItemType Directory -Path C:\devsforge\code -Force

# Verify it's empty
Get-ChildItem -Path C:\devsforge\code
```

---

## 🔍 Debugging

### Enter the container (interactive mode)
```powershell
docker exec -it devsforge-container bash
```

### Verify installed versions
```powershell
# PHP
docker exec devsforge-container php -v

# Python
docker exec devsforge-container python3 --version

# Java
docker exec devsforge-container java -version

# Maven
docker exec devsforge-container mvn -version

# xDEVS for Java (verify JAR - only if provided manually)
docker exec devsforge-container ls -lh /var/www/html/devsforge/bin/xdevs.jar 2>/dev/null || echo "xdevs.jar not found - must be provided manually"

# Rust
docker exec devsforge-container rustc --version

# Cargo
docker exec devsforge-container cargo --version

# ESP32 toolchain
docker exec devsforge-container espflash --version
docker exec devsforge-container ldproxy --version

# Rust No-Std toolchain (bare-metal)
docker exec devsforge-container probe-rs --version
docker exec devsforge-container rustup target list --installed | grep unknown-none-elf   # riscv32imc (C3) and riscv32imac (C6)

# xdevs.py
docker exec devsforge-container pip list | grep xdevs

# xdevs.rs (verify the crate is in the cargo cache)
docker exec devsforge-container ls /var/www/.cargo/registry/cache
```

### View files in the container
```powershell
# List files in devsforge
docker exec devsforge-container ls -la /var/www/html/devsforge

# List files in code folder
docker exec devsforge-container ls -la /var/www/html/devsforge/code
```

### Verify code folder permissions
```powershell
docker exec devsforge-container ls -la /var/www/html/devsforge/code
```

### View Apache status
```powershell
docker exec devsforge-container service apache2 status
```

---

## 🔄 Rebuild After Changes

If you modify project files:

```powershell
# 1. Stop and remove the current container
docker stop devsforge-container
docker rm devsforge-container

# 2. Remove the previous image (optional)
docker rmi devsforge-apache

# 3. Rebuild the image from the project root folder
cd c:\xampp\htdocs\devsforge
docker build -t devsforge-apache -f docker/Dockerfile .

# 4. Run the new container with shared volume
docker run -d -p 8090:80 --name devsforge-container -v C:\devsforge\code:/var/www/html/devsforge/code devsforge-apache
```

**Important**: Step 4 includes the volume bind (`-v C:\devsforge\code:/var/www/html/devsforge/code`). Without this option, the `code` folder will not be synchronized with your host machine.

---

## 📦 Image Contents

The Docker image includes:

- **Operating System**: Ubuntu 22.04
- **Web Server**: Apache 2
- **PHP**: Latest version with extensions:
  - php-cli
  - php-mbstring
  - php-xml
  - libapache2-mod-php
- **Java**: OpenJDK (default-jdk) + Maven
- **xDEVS for Java**: DEVS Framework for Java
  - ✅ **INCLUDED in the repository**: `bin/xdevs.jar`
  - The repository https://github.com/iscar-ucm/xdevs does not have `pom.xml` at the root (cannot be compiled automatically)
  - The JAR is automatically copied during Docker build from `bin/`
  - Container location: `/var/www/html/devsforge/bin/xdevs.jar`
  - See `bin/README.md` for more details
- **Python 3**: With pip
- **xdevs.py**: DEVS Framework installed from GitHub
- **Rust**: Latest stable version with Cargo (rustup)
- **xdevs.rs**: DEVS Framework for Rust, pulled from crates.io and kept in the cargo cache volume
  - ⚠️ **Important note**: xdevs.rs is cloned but NOT compiled during image build to avoid SSL issues with crates.io in corporate environments
  - **Supports three simulation types**:
    * **Sequential**: Uses basic xdevs (single dependency)
    * **Real Time**: Uses xdevs[rt] + tokio + tracing + tracing-subscriber
    * **Real Time ESP32-C3-DevKitC-RUST-1 WS2812**: Cross-compiles for ESP32-C3 and flashes via USB
  - Compilation occurs automatically on first execution of a Rust project (cargo run)
  - First Sequential execution: ~2-3 minutes (xdevs download + compilation)
  - First Real Time execution: ~3-4 minutes (more dependencies: tokio, tracing)
  - First ESP32 execution: ~5-10 minutes (downloads ESP-IDF components)
  - Subsequent executions: < 5 seconds (both types)
- **ESP32-C3 Rust Toolchain** (for Real Time ESP32-C3 simulation):
  - `espup`: ESP32 Rust toolchain manager (installs riscv32imc-esp-espidf target + Xtensa LLVM)
  - `espflash 3.2.0`: Flash and monitor tool for ESP32 devices
  - `ldproxy`: Linker proxy required by ESP-IDF build system
  - `libudev-dev`: System dependency for USB serial device access
  - Target: `riscv32imc-esp-espidf` (RISC-V for ESP32-C3)
  - Build command: `cargo build --release --target riscv32imc-esp-espidf`
  - Flash command: `espflash flash --monitor -p /dev/ttyACM0 target/riscv32imc-esp-espidf/release/<name>`
- **Rust No-Std Bare-Metal Toolchain** (for Rust No-Std simulations on ESP32-C3 and ESP32-C6):
  - `probe-rs`: Flash and RTT monitor tool for bare-metal targets via JTAG
  - Targets: `riscv32imc-unknown-none-elf` (ESP32-C3) and `riscv32imac-unknown-none-elf` (ESP32-C6), RISC-V bare-metal, no OS. Installed in the image because `www-data` cannot write the toolchain
  - Component: `rust-src` (required for `build-std = ["core"]`)
  - `xdevs-no-std`: no_std DEVS framework using `xdevs::component!()` macro (crates.io, `=0.3.0`)
  - Build command: `cargo build --release` (target defined in `.cargo/config.toml` from the **Target Board**)
  - Flash command: `cargo run --release --bin <name>` (runner `probe-rs run --chip=esp32c3` or `--chip=esp32c6`). With **Run Mode = Flash**: `probe-rs download --chip <chip> <elf>` + `probe-rs reset`
  - **Supports two simulation types**:
    * **Real Time Blocking**: Uses `simulate_rt()` with busy-wait loop
    * **Real Time Async**: Uses `simulate_rt_async()` with Embassy framework
  - Docker requires: `--privileged -v /dev/bus/usb:/dev/bus/usb` for JTAG access
  - First execution: ~2-3 minutes (download dependencies + compile)
  - Subsequent executions: < 30 seconds
- **Build tools**: build-essential, pkg-config, libssl-dev (required for tokio)
- **Tools**: git, curl, wget, unzip

---

## 📁 Folders and Permissions

### Container structure:
```
/var/www/html/devsforge/
├── app/
├── assets/
├── bin/            # Contains xdevs.jar for Java
├── code/           # VOLUME - Synchronized with host machine (pre-populated with initial files)
├── layout/
├── lib/
└── *.php
```

### `code` folder as VOLUME:
- **Type**: Docker Volume (bidirectional synchronization)
- **Path in container**: `/var/www/html/devsforge/code`
- **Path on Windows**: `C:\devsforge\code` (or your configured path)
- **Path on Linux**: `/path/to/devsforge/code` (or your configured path)
- **Initial content**: Copied with all source files during image construction (Generator.java, generator.py, etc.)
- **Synchronization**: Bidirectional (files shared in real time)
- **Permissions**: Full (777) for read, write and execution
- **Usage**: 
  - Save files from the application
  - Edit files
  - Delete files
  - Execute Java and Python commands
  - Create log files
  - Create compiled files (.class)

---

## 🐛 Troubleshooting

### Container won't start
```powershell
# View error logs
docker logs devsforge-container

# Verify port 8090 is not in use
netstat -ano | findstr :8090
```

### Cannot access http://localhost:8090/devsforge
1. Verify the container is running: `docker ps`
2. Check the logs: `docker logs devsforge-container`
3. Try accessing just: `http://localhost:8090`
4. Restart the container: `docker restart devsforge-container`

### Permission errors in code folder
```powershell
# Manually adjust permissions
docker exec devsforge-container chmod -R 777 /var/www/html/devsforge/code
docker exec devsforge-container chown -R www-data:www-data /var/www/html/devsforge/code
```

### Apache not responding
```powershell
# Restart Apache inside the container
docker exec devsforge-container service apache2 restart
```

### SSL certificate error during build (Rust)

**Expected error (old Dockerfile versions):**
```
curl: (60) SSL certificate problem: self-signed certificate in certificate chain
error: failed to download from `https://index.crates.io/config.json`
[77] Problem with the SSL CA cert (path? access rights?)
```

**Cause:** The Dockerfile attempted to compile xdevs.rs during build (`cargo build --release`), which requires downloading dependencies from crates.io. Corporate proxies with self-signed certificates block these downloads.

**Implemented solution (current version):**

The Dockerfile **NO longer compiles xdevs.rs during build**. The current strategy is:

1. **During build**: Only clone the xdevs.rs repository from GitHub
   - `git clone` works correctly with `http.sslVerify false`
   - `cargo build` is NOT executed → NO SSL issues
   
2. **During first execution**: Compilation occurs automatically
   - When you run a Rust project for the first time (`cargo run`)
   - The container is running → network environment may be different
   - Takes ~2-3 minutes the first time
   - Subsequent executions are fast (< 5 seconds)

**If the build still fails:**

1. **Check Docker connectivity:**
   ```powershell
   docker run --rm alpine ping -c 3 8.8.8.8
   ```

2. **Verify it does NOT compile at build time:**
   - The Dockerfile should NOT have `cargo build --release`
   - xdevs is pulled from crates.io on first execution, not cloned during the build

3. **Clean cache and rebuild:**
   ```powershell
   docker system prune -a
   docker build -t devsforge-apache -f docker/Dockerfile .
   ```

**If the first Rust execution inside the container fails:**

1. **View container logs:**
   ```powershell
   docker logs -f devsforge-container
   ```

2. **Manually execute inside the container:**
   ```powershell
   docker exec -it devsforge-container bash
   cd /var/www/html/devsforge/code/<your_project>
   cargo build  # View the complete error
   ```

3. **Configure proxy inside the container** (if applicable):
   ```bash
   export HTTP_PROXY=http://your-proxy:port
   export HTTPS_PROXY=http://your-proxy:port
   cargo build --release
   ```

**Note:** The current Dockerfile version installs Rust from precompiled binaries (.tar.gz) and temporarily configures Git with `http.sslVerify false` only for cloning repositories, avoiding all SSL issues during build.

---

## 🧹 Complete Cleanup

To clean everything and start from scratch:

```powershell
# Stop and remove container
docker stop devsforge-container
docker rm devsforge-container

# Remove image
docker rmi devsforge-apache

# Clean Docker system (optional)
docker system prune -a
```

---

## 📝 Important Notes

1. **Port**: The application runs on `http://localhost:8090/devsforge` (not 8080)
2. **Bind Volume**: The `code` folder is configured as a VOLUME in the Dockerfile and is pre-populated with files during image construction.
3. **Local folder required**: Create the folder `C:\devsforge\code` (Windows) or `~/devsforge/code` (Linux) before running the container.
4. **Initialization script**: The container runs a script that automatically copies initial files to the shared folder if it's empty.
5. **Initial files**: On first execution, files will be copied automatically. Check logs if they don't appear: `docker logs -f devsforge-container`
6. **Bidirectional synchronization**: Changes in `C:\devsforge\code` are reflected in `/var/www/html/devsforge/code` of the container and vice versa in real time.
7. **Docker folder**: This folder is NOT copied to the container, avoiding unnecessary duplication.
8. **Updates**: Each time you rebuild the image, the latest version of xdevs.py and xdevs.rs will be installed from GitHub.
9. **Rust and Cargo**: Configured to work with the www-data user. Rust projects declare xdevs as a crates.io dependency; the downloaded crates persist in the `cargo-registry` and `cargo-git` volumes.
10. **Supported languages**: The image now fully supports Java, Python and Rust with their respective DEVS frameworks.
11. **First Rust execution (⚠️ IMPORTANT)**: xdevs.rs is cloned during build but NOT compiled to avoid SSL issues. Compilation occurs automatically on the **first execution** of a Rust project inside the container (`cargo run`). Times by simulation type:
    - **Sequential**: ~2-3 minutes the first time (download xdevs + compilation)
    - **Real Time**: ~3-4 minutes the first time (download xdevs[rt] + tokio + tracing + tracing-subscriber + compilation)
    - **Subsequent executions**: < 5 seconds (both types)
12. **SSL Certificates (Corporate Environments)**: The Dockerfile installs Rust from precompiled binaries (.tar.gz) using `wget --no-check-certificate`, avoiding rustup. Git is temporarily configured with `http.sslVerify false` only for cloning xdevs.rs. `cargo build` is NOT executed during image build to avoid SSL certificate issues when accessing crates.io. Compilation is deferred until first execution inside the container where the network environment may be different.

---

## 💾 Bind Volume for File Sharing

The `code` folder is configured as a **VOLUME** in the Dockerfile, allowing bidirectional synchronization with your host machine. 

**Important**: During Docker image construction, the `code` folder is pre-populated with all source files (Generator.java, generator.py, processor.py, transducer.py, etc.). The container runs an initialization script that:

1. **Compares** the shared folder `/var/www/html/devsforge/code` with an internal backup of the image
2. **Copies** only the missing files and folders (`cp -rn`): it never overwrites what you already have
3. **Synchronizes** changes in real time with your host machine (`C:\devsforge\code` or `~/devsforge/code`)

So after rebuilding the image with new projects, they show up in your folder even if it already had content. `target/` directories are not included in the image (`.dockerignore`): they are built inside the container.

### What is a Bind Volume?

A Bind Volume mounts a folder from your host machine directly into the container. Changes are automatically synchronized in both directions.

### Advantages:
- ✅ Initial files are copied from the Docker image when mounting the volume
- ✅ Files generated in the container appear on your host machine
- ✅ Files you add on your host machine appear in the container
- ✅ No need to manually copy files
- ✅ Perfect for development and debugging

### Create the folder on your machine (if it doesn't exist)

**Windows (PowerShell):**
```powershell
New-Item -ItemType Directory -Path C:\devsforge\code -Force
```

**Linux:**
```bash
mkdir -p ~/devsforge/code
```

### Run the container with shared volume

**Windows (PowerShell):**
```powershell
docker run -d -p 8090:80 --name devsforge-container -v C:\devsforge\code:/var/www/html/devsforge/code devsforge-apache
```

**Linux:**
```bash
docker run -d -p 8090:80 --name devsforge-container -v ~/devsforge/code:/var/www/html/devsforge/code devsforge-apache
```

### First execution: Copy initial files

On first execution, the container runs an initialization script that:

1. Compares the `/var/www/html/devsforge/code` folder with the internal backup of the image
2. Copies the missing files, without overwriting existing ones
3. Correctly adjusts permissions
4. Starts Apache

Changes will automatically be reflected in `C:\devsforge\code` (or `~/devsforge/code` on Linux) thanks to the bind volume.

**To verify they were copied correctly (wait a few seconds after starting the container):**

**Windows:**
```powershell
Get-ChildItem -Path C:\devsforge\code -Recurse
```

**Linux:**
```bash
ls -la ~/devsforge/code/
```

You should see files like:
- Generator.java
- generator.py
- processor.py
- transducer.py
- And all other source files

**If files don't appear immediately:**

1. Check container logs: `docker logs -f devsforge-container`
2. Wait for the message "Files copied successfully to appear"
3. List the `C:\devsforge\code` folder again

### Verify the volume is mounted correctly

```powershell
docker inspect devsforge-container | findstr -A 5 "Mounts"
```

You should see something like:
```
"Mounts": [
    {
        "Type": "bind",
        "Source": "C:\\devsforge\\code",
        "Destination": "/var/www/html/devsforge/code",
        "Mode": "rw",
        "RW": true
    }
]
```

---

## ℹ️ Additional Information

- **Timezone**: America/Lima (configurable in Dockerfile)
- **Web user**: www-data
- **Apache logs**: `/var/log/apache2/access.log` and `/var/log/apache2/error.log`
- **mod_rewrite**: Enabled for .htaccess

---

For more information about Docker, visit: https://docs.docker.com/
