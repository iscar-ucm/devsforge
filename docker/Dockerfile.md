# 🐳 Docker - devsforge

# Steps to Build and Run the Docker Image

## 🏗️ Build the Docker Image

### Step 1: Navigate to the project root folder

Open PowerShell and execute:

```powershell
cd c:\..\devsforge
```

### Step 2: Build the image

**Important**: The build is executed from the `devsforge` root folder, but using the Dockerfile from the `docker` folder:

```powershell
docker build -t devsforge-apache -f docker/Dockerfile .
```

**Parameters:**
- `-t devsforge-apache`: Image name
- `-f docker/Dockerfile`: Dockerfile location
- `.`: Build context (current folder = devsforge)

**Note**: The build may take several minutes the first time (downloads Ubuntu, installs Apache, PHP, Java, Python, Rust and their respective DEVS frameworks: xdevs.py and xdevs.rs).

---

## 🚀 Run the Container

### Start the container with shared Volume

**Clean the folder and create empty (recommended for first execution)**

```powershell
# Remove the devsforge folder if it exists (including parent folder)
Remove-Item -Path C:\devsforge -Recurse -Force -ErrorAction SilentlyContinue

# Create empty folder
New-Item -ItemType Directory -Path C:\devsforge\code -Force

# Run the container
docker run -d -p 8090:80 --name devsforge-container -v C:\devsforge\code:/var/www/html/devsforge/code devsforge-apache
```

**Parameters:**
- `-d`: Runs in the background (detached mode)
- `-p 8090:80`: Maps port 80 of the container to port 8090 of Windows
- `--name devsforge-container`: Container name
- `-v C:\devsforge\code:/var/www/html/devsforge/code`: **Mounts the local `code` folder as a volume** in the container
- `devsforge-apache`: Image name

**Command explanations:**
- `Remove-Item`: Recursively deletes the entire folder and its contents
- `-Force`: Forces deletion without confirmation
- `-ErrorAction SilentlyContinue`: Does not show error if folder doesn't exist
- `Test-Path`: Verifies if the path exists
- `New-Item`: Creates a new empty folder

**Important note**: Docker will automatically copy the pre-populated files from the image when you mount the volume. The container runs an initialization script that detects if the folder is empty and copies files from an internal backup of the image.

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

# xdevs.py
docker exec devsforge-container pip list | grep xdevs

# xdevs.rs (verify repository exists)
docker exec devsforge-container ls -la /opt/xdevs.rs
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
- **xdevs.rs**: DEVS Framework for Rust cloned from GitHub (/opt/xdevs.rs)
  - ⚠️ **Important note**: xdevs.rs is cloned but NOT compiled during image build to avoid SSL issues with crates.io in corporate environments
  - **Supports two simulation types**:
    * **Sequential**: Uses basic xdevs (single dependency)
    * **Real Time**: Uses xdevs[rt] + tokio + tracing + tracing-subscriber
  - Compilation occurs automatically on first execution of a Rust project (cargo run)
  - First Sequential execution: ~2-3 minutes (xdevs download + compilation)
  - First Real Time execution: ~3-4 minutes (more dependencies: tokio, tracing)
  - Subsequent executions: < 5 seconds (both types)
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

2. **Verify it only clones (NOT compiles):**
   - The Dockerfile should NOT have `cargo build --release`
   - Should only have: `git clone https://github.com/iscar-ucm/xdevs.rs.git /opt/xdevs.rs`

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
   cd /opt/xdevs.rs
   cargo build --release  # View the complete error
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
9. **Rust and Cargo**: Configured to work with the www-data user. Rust projects can use xdevs.rs as a local dependency from `/opt/xdevs.rs`.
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

1. **Detects** if the shared folder `/var/www/html/devsforge/code` is empty
2. **Automatically copies** files from an internal backup if the folder is empty
3. **Synchronizes** changes in real time with your host machine (`C:\devsforge\code` or `~/devsforge/code`)

This ensures initial files are always available on your host machine when you mount the volume for the first time.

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

1. Detects if the `/var/www/html/devsforge/code` folder is empty
2. If empty, automatically copies files from an internal backup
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
