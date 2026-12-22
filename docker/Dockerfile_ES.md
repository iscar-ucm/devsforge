# 🐳 Docker - DevsForge

# Visión General de la Arquitectura

DevsForge usa **Docker Compose** para desplegar 3 servicios integrados:

| Servicio | Contenedor | Descripción |
|----------|------------|-------------|
| `devsforge-web` | `devsforge-container` | App web PHP/Apache + herramientas Java/Python/Rust |
| `ai-orchestrator` | `devsforge-ai` | Servicio AI FastAPI (LangGraph + cliente Ollama) |
| `ollama` | `devsforge-ollama` | Servidor LLM local para generación de texto |

Todos los servicios se gestionan mediante el archivo `docker/docker-compose.yml`, que es invocado automáticamente por los scripts `run_devsforge*`.

---

## 🚀 Despliegue Recomendado (Scripts Unificados)

La forma más simple de desplegar es usando los scripts proporcionados desde la raíz del proyecto:

| Plataforma | Script |
|------------|--------|
| Windows (PowerShell) | `.\run_devsforge.ps1` |
| Windows (CMD) | `run_devsforge_init.cmd` |
| Linux / macOS | `./run_devsforge.sh` |

Estos scripts automáticamente:
1. Verifican que Docker y Docker Compose estén instalados
2. Construyen las imágenes de los 3 servicios
3. Inician todos los contenedores
4. Descargan el modelo LLM configurado en Ollama
5. Verifican la salud de los servicios

---

## 🏗️ Construcción Manual (Avanzado)

Si prefieres ejecutar Docker Compose manualmente:

### Paso 1: Navegar a la carpeta raíz del proyecto

```powershell
cd c:\ruta\a\devsforge
```

### Paso 2: Construir e iniciar todos los servicios

```powershell
docker compose -f docker/docker-compose.yml build
docker compose -f docker/docker-compose.yml up -d
```

### Paso 3: Descargar el modelo LLM

```powershell
docker exec devsforge-ollama ollama pull qwen3:8b
```

### Paso 4: Verificar servicios

```powershell
# App web
curl http://localhost:8090

# Salud del servicio AI
curl http://localhost:8100/health

# Ollama
curl http://localhost:11434/api/tags
```

---

## ⚙️ Configuración (Variables de Entorno)

Se pueden definir antes de ejecutar los scripts o `docker compose`:

| Variable | Por defecto | Descripción |
|----------|-------------|-------------|
| `DOCKER_PORT` | `8090` | Puerto del host para la app web |
| `AI_PORT` | `8100` | Puerto del host para la API del servicio AI |
| `OLLAMA_PORT` | `11434` | Puerto del host para Ollama |
| `OLLAMA_MODEL` | `qwen3:8b` | Modelo LLM a utilizar (ver README_ES.md para comparativa completa) |
| `OLLAMA_VISION_MODEL` | `gemma4:12b` | Modelo de visión para análisis de imágenes (diagramas IBD/STM) |
| `OLLAMA_TIMEOUT` | `900` | Timeout (segundos) de cada petición al LLM |
| `HOST_CODE_PATH` | `../code` | Ruta al directorio compartido de código |
| `HOST_BIN_PATH` | `../bin` | Ruta al directorio de binarios/JAR |
| `ESP32_PORT` | `/dev/ttyACM0` | Dispositivo serial ESP32 |

---

## 📂 Estructura de Archivos Docker

```
docker/
├── Dockerfile              # Imagen del servicio web (Ubuntu + Apache + PHP + Java + Python + Rust)
├── docker-compose.yml      # Definición de los 3 servicios
├── Dockerfile.md           # Esta documentación (inglés)
└── Dockerfile_ES.md        # Esta documentación (español)
ai_service/
└── Dockerfile              # Imagen del orquestador AI (Python 3.12 + FastAPI)
```

---

## 🔌 Passthrough USB ESP32

### Con ESP32 Serial (para simulación Real Time ESP-IDF)

#### Linux:
```bash
# Añadir flag de dispositivo o editar docker-compose.yml
docker compose -f docker/docker-compose.yml up -d
docker exec devsforge-container ls /dev/ttyACM0
```

Para pasar el dispositivo USB, añadir al servicio `devsforge-web` en `docker-compose.yml`:
```yaml
devices:
  - "/dev/ttyACM0:/dev/ttyACM0"
```

#### Windows (WSL2 + usbipd):
```powershell
# 1. Instalar usbipd (una sola vez)
winget install usbipd

# 2. Listar dispositivos USB y encontrar el bus ID del ESP32
usbipd list

# 3. Vincular el ESP32 a WSL2 (ejecutar cada vez que se conecta)
usbipd bind --busid <BUS_ID>
usbipd attach --wsl --busid <BUS_ID>
```

### Con USB JTAG (para Rust No-Std bare-metal via probe-rs)

Las simulaciones Rust No-Std usan `probe-rs` para flashear a través de la interfaz USB JTAG integrada de la placa (ESP32-C3 o ESP32-C6, ambas con VID:PID `303a:1001`). Esto requiere acceso completo al bus USB. En la ESP32-C6-DevKit hay que usar el USB-C marcado **USB** (USB-Serial-JTAG nativo), no el marcado **UART**.

#### Linux:
Añadir a `docker-compose.yml` bajo `devsforge-web`:
```yaml
privileged: true
volumes:
  - /dev/bus/usb:/dev/bus/usb
```

#### Windows (WSL2 + usbipd):
```powershell
# 1. Conectar la interfaz USB JTAG de la placa a WSL2 (PowerShell como administrador)
usbipd list                                   # "USB JTAG/serial debug unit" (303a:1001)
usbipd bind --busid <BUS_ID>                  # solo la primera vez
usbipd attach --wsl --busid <BUS_ID> --auto-attach
```

> **Nota**: A diferencia de las simulaciones ESP-IDF (que usan serial `/dev/ttyACM0` con `--device`), Rust No-Std usa JTAG y necesita `--privileged -v /dev/bus/usb:/dev/bus/usb`.

> **Permisos**: al conectar la placa (y en cada reinicio del chip al flashear) aparece en `/dev/bus/usb` un nodo nuevo accesible solo por root. El contenedor no tiene udev, así que el script de arranque mantiene un bucle que da lectura/escritura a `/dev/bus/usb` cada segundo, para que `probe-rs` (que corre como `www-data`) pueda abrir la placa. Deja abierta la ventana de `usbipd attach ... --auto-attach`: si se cierra, la placa se desconecta de WSL tras el primer reinicio y aparece `Failed to open probe ... device disconnected`.

Comprobación desde el contenedor:

```powershell
docker exec devsforge-container probe-rs list    # debe listar el "ESP JTAG" de la placa
```

### Prueba HIL con una placa ESP32-C6

1. Reconstruir la imagen para incluir los últimos cambios (target `riscv32imac-unknown-none-elf` y selector **Target Board**): `.\run_devsforge.ps1` o `docker compose -f docker/docker-compose.yml build --no-cache devsforge-web`. Si se usa el AI Project, reconstruir también su servicio (`ai_service` va en su propia imagen): `docker compose -f docker/docker-compose.yml build ai-orchestrator`.
2. Conectar la placa por el puerto **USB** y hacer `usbipd attach` (arriba); reiniciar el contenedor si ya estaba en marcha.
3. Copiar el proyecto (sin `target/`) a `code/MyHilProject` y su `MyHilProject.xml` a `code/`.
4. En DEVSForge: abrir `MyHilProject.xml`. En **Run** aparecen *Rust No-Std* · *Real Time Async (Embassy)* · **Target Board = ESP32-C6** y el **Run Mode**.
5. Sin regenerar el `main` (es código de usuario), según el **Run Mode**:
   * **Run Compile**: solo `cargo build --release`.
   * **Run Flash**: compila, graba con `probe-rs download --chip esp32c6` y reinicia la placa; el programa queda ejecutándose sin monitor (para desenchufar el USB y seguir con batería).
   * **Run Simulation**: compila con `cargo run --release`, flashea con `probe-rs --chip=esp32c6` y muestra el RTT en el modal.
6. Para probar la generación, usar otra carpeta de código: *Generate new simulation file* crea `Cargo.toml` con la *feature* `esp32c6`, `.cargo/config.toml` con `--chip=esp32c6` y `rust-toolchain.toml` con `riscv32imac-unknown-none-elf`.

> ⚠️ Si el circuito se alimenta desde la celda 1 de la batería al pin 3V3, desconéctala **antes** de enchufar el USB: nunca las dos fuentes a la vez.

---

## 🛑 Detener y Limpiar

```powershell
# Detener todos los servicios
docker compose -f docker/docker-compose.yml down

# Detener y eliminar volúmenes (borra modelos LLM descargados)
docker compose -f docker/docker-compose.yml down -v

# Eliminar imágenes construidas
docker compose -f docker/docker-compose.yml down --rmi all
```

---

## 🐛 Solución de Problemas

| Problema | Solución |
|----------|----------|
| Servicio AI no responde | Revisar `docker logs devsforge-ai` |
| Modelo Ollama no encontrado | Ejecutar `docker exec devsforge-ollama ollama pull qwen3:8b` |
| Conflicto de puertos | Cambiar variables `DOCKER_PORT`, `AI_PORT` o `OLLAMA_PORT` |
| Build falla en Rust | Verificar acceso a red para `rustup` y descarga de crates |
| Errores PHP curl | Verificar que `php-curl` está instalado en el contenedor web |

**Parámetros adicionales para ESP32:**
- `--device=/dev/ttyACM0:/dev/ttyACM0`: Pasa el dispositivo serial USB al contenedor
- `-e ESP32_PORT=/dev/ttyACM0`: Establece la variable de entorno del puerto serial

> **⚠️ Importante**: El flag `--device` solo funciona al momento de crear el contenedor (`docker run`). Si conectas el ESP32 **después** de que el contenedor ya esté ejecutándose, debes detener, eliminar y recrear el contenedor. No hay soporte de hot-plug en Docker.

#### macOS (Alternativa: Flash Nativo):
> **⚠️ macOS NO soporta** USB passthrough dentro de Docker (las VMs HyperKit/Apple Virtualization no permiten `--device`).
>
> **Alternativa**: DevsForge compila el binario ESP32 dentro de Docker. El binario compilado es accesible desde macOS a través del volumen compartido `code/`. Instala `espflash` de forma nativa (`cargo install espflash`) y flashea directamente:
> ```bash
> espflash flash --monitor -p /dev/cu.usbmodem* code/<Proyecto>/target/riscv32imc-esp-espidf/release/<binario>
> ```
> Todos los demás tipos de simulación (Java, Python, Rust Sequential, Rust Real Time) funcionan normalmente sin ningún workaround.

**Explicación de comandos:**
- `Remove-Item`: Elimina recursivamente toda la carpeta y su contenido
- `-Force`: Fuerza la eliminación sin confirmar
- `-ErrorAction SilentlyContinue`: No muestra error si la carpeta no existe
- `Test-Path`: Verifica si la ruta existe
- `New-Item`: Crea una nueva carpeta vacía

**Nota importante**: Docker copiará automáticamente los archivos pre-poblados de la imagen cuando montes el volumen. En cada arranque, el contenedor ejecuta un script de inicialización que añade a la carpeta compartida los proyectos de ejemplo que le falten, copiándolos desde un backup interno de la imagen **sin sobrescribir** los archivos que ya existan.

### Para Linux

```bash
docker run -d -p 8090:80 --name devsforge-container -v /path/to/devsforge/code:/var/www/html/devsforge/code devsforge-apache
```

---

## 🌐 Acceder a la Aplicación

Una vez que el contenedor esté en ejecución, abre tu navegador y accede a:

```
http://localhost:8090/devsforge
```

---

## 🛠️ Comandos Útiles

### Ver contenedores en ejecución
```powershell
docker ps
```

### Ver todos los contenedores (incluidos los detenidos)
```powershell
docker ps -a
```

### Ver logs del contenedor
```powershell
docker logs devsforge-container
```

### Ver logs en tiempo real
```powershell
docker logs -f devsforge-container
```

### Detener el contenedor
```powershell
docker stop devsforge-container
```

### Iniciar el contenedor detenido
```powershell
docker start devsforge-container
```

### Reiniciar el contenedor
```powershell
docker restart devsforge-container
```

### Eliminar el contenedor
```powershell
docker stop devsforge-container
docker rm devsforge-container
```

### Eliminar la imagen
```powershell
docker rmi devsforge-apache
```

### Limpiar carpeta code completamente

```powershell
# Eliminar TODO (incluyendo la carpeta devsforge)
Remove-Item -Path C:\devsforge -Recurse -Force -ErrorAction SilentlyContinue

# Crear carpeta vacía
New-Item -ItemType Directory -Path C:\devsforge\code -Force

# Verificar que está vacía
Get-ChildItem -Path C:\devsforge\code
```

---

## 🔍 Depuración

### Entrar al contenedor (modo interactivo)
```powershell
docker exec -it devsforge-container bash
```

### Verificar versiones instaladas
```powershell
# PHP
docker exec devsforge-container php -v

# Python
docker exec devsforge-container python3 --version

# Java
docker exec devsforge-container java -version

# Maven
docker exec devsforge-container mvn -version

# xDEVS para Java (verificar JAR - solo si fue proporcionado manualmente)
docker exec devsforge-container ls -lh /var/www/html/devsforge/bin/xdevs.jar 2>/dev/null || echo "xdevs.jar no encontrado - debe ser proporcionado manualmente"

# Rust
docker exec devsforge-container rustc --version

# Cargo
docker exec devsforge-container cargo --version

# Toolchain ESP32
docker exec devsforge-container espflash --version
docker exec devsforge-container ldproxy --version

# Toolchain Rust No-Std (bare-metal)
docker exec devsforge-container probe-rs --version
docker exec devsforge-container rustup target list --installed | grep unknown-none-elf   # riscv32imc (C3) y riscv32imac (C6)

# xdevs.py
docker exec devsforge-container pip list | grep xdevs

# xdevs.rs (verificar que el repositorio existe)
docker exec devsforge-container ls /var/www/.cargo/registry/cache
```

### Ver archivos en el contenedor
```powershell
# Listar archivos en devsforge
docker exec devsforge-container ls -la /var/www/html/devsforge

# Listar archivos en carpeta code
docker exec devsforge-container ls -la /var/www/html/devsforge/code
```

### Verificar permisos de la carpeta code
```powershell
docker exec devsforge-container ls -la /var/www/html/devsforge/code
```

### Ver estado de Apache
```powershell
docker exec devsforge-container service apache2 status
```

---

## 🔄 Reconstruir Después de Cambios

Si modificas archivos del proyecto:

```powershell
# 1. Detener y eliminar el contenedor actual
docker stop devsforge-container
docker rm devsforge-container

# 2. Eliminar la imagen anterior (opcional)
docker rmi devsforge-apache

# 3. Reconstruir la imagen desde la carpeta raíz del proyecto
cd c:\xampp\htdocs\devsforge
docker build -t devsforge-apache -f docker/Dockerfile .

# 4. Ejecutar el nuevo contenedor con volumen compartido
docker run -d -p 8090:80 --name devsforge-container -v C:\devsforge\code:/var/www/html/devsforge/code devsforge-apache
```

**Importante**: El paso 4 incluye el volumen bind (`-v C:\devsforge\code:/var/www/html/devsforge/code`). Sin esta opción, la carpeta `code` no estará sincronizada con tu máquina base.

---

## 📦 Contenido de la Imagen

La imagen Docker incluye:

- **Sistema Operativo**: Ubuntu 22.04
- **Servidor Web**: Apache 2
- **PHP**: Última versión con extensiones:
  - php-cli
  - php-mbstring
  - php-xml
  - libapache2-mod-php
- **Java**: OpenJDK (default-jdk) + Maven
- **xDEVS para Java**: Framework DEVS para Java
  - ✅ **INCLUIDO en el repositorio**: `bin/xdevs.jar`
  - El repositorio https://github.com/iscar-ucm/xdevs no tiene `pom.xml` en la raíz (no se puede compilar automáticamente)
  - El JAR se copia automáticamente durante el build de Docker desde `bin/`
  - Ubicación en el contenedor: `/var/www/html/devsforge/bin/xdevs.jar`
  - Ver `bin/README_ES.md` para más detalles
- **Python 3**: Con pip
- **xdevs.py**: Framework DEVS instalado desde GitHub
- **Rust**: Última versión estable con Cargo (rustup)
- **xdevs.rs**: Framework DEVS para Rust, descargado de crates.io y conservado en el volumen de caché de cargo
  - ⚠️ **Nota importante**: xdevs.rs se clona pero NO se compila durante el build de la imagen para evitar problemas SSL con crates.io en ambientes corporativos
  - **Soporta tres tipos de simulación**:
    * **Sequential**: Usa xdevs básico (dependencia única)
    * **Real Time**: Usa xdevs[rt] + tokio + tracing + tracing-subscriber
    * **Real Time ESP32-C3-DevKitC-RUST-1 WS2812**: Cross-compila para ESP32-C3 y flashea vía USB
  - La compilación ocurre automáticamente en la primera ejecución de un proyecto Rust (cargo run)
  - Primera ejecución Sequential: ~2-3 minutos (compilación + descarga de dependencias)
  - Primera ejecución Real Time: ~3-4 minutos (más dependencias: tokio, tracing)
  - Primera ejecución ESP32: ~5-10 minutos (descarga componentes ESP-IDF)
  - Ejecuciones posteriores: < 5 segundos
- **Toolchain ESP32-C3 Rust** (para simulación Real Time ESP32-C3):
  - `espup`: Gestor del toolchain Rust para ESP32 (instala target riscv32imc-esp-espidf + Xtensa LLVM)
  - `espflash 3.2.0`: Herramienta de flasheo y monitorización para dispositivos ESP32
  - `ldproxy`: Proxy de linker requerido por el sistema de build ESP-IDF
  - `libudev-dev`: Dependencia del sistema para acceso a dispositivos USB serie
  - Target: `riscv32imc-esp-espidf` (RISC-V para ESP32-C3)
  - Comando de build: `cargo build --release --target riscv32imc-esp-espidf`
  - Comando de flash: `espflash flash --monitor -p /dev/ttyACM0 target/riscv32imc-esp-espidf/release/<nombre>`
- **Toolchain Rust No-Std Bare-Metal** (para simulaciones Rust No-Std en ESP32-C3 y ESP32-C6):
  - `probe-rs`: Herramienta de flasheo y monitor RTT para targets bare-metal vía JTAG
  - Targets: `riscv32imc-unknown-none-elf` (ESP32-C3) y `riscv32imac-unknown-none-elf` (ESP32-C6), RISC-V bare-metal sin OS. Se instalan en la imagen porque `www-data` no puede escribir en el toolchain
  - Componente: `rust-src` (requerido para `build-std = ["core"]`)
  - `xdevs-no-std`: Framework DEVS no_std usando macro `xdevs::component!()` (crates.io, `=0.3.0`)
  - Comando de build: `cargo build --release` (target definido en `.cargo/config.toml` según la **Target Board**)
  - Comando de flash: `cargo run --release --bin <nombre>` (runner `probe-rs run --chip=esp32c3` o `--chip=esp32c6`). Con **Run Mode = Flash**: `probe-rs download --chip <chip> <elf>` + `probe-rs reset`
  - **Soporta dos tipos de simulación**:
    * **Real Time Blocking**: Usa `simulate_rt()` con bucle busy-wait
    * **Real Time Async**: Usa `simulate_rt_async()` con framework Embassy
  - Docker requiere: `--privileged -v /dev/bus/usb:/dev/bus/usb` para acceso JTAG
  - Primera ejecución: ~2-3 minutos (descarga dependencias + compilación)
  - Ejecuciones posteriores: < 30 segundos
- **Herramientas de compilación**: build-essential, pkg-config, libssl-dev (requerido para tokio)
- **Herramientas**: git, curl, wget, unzip

---

## 📁 Carpetas y Permisos

### Estructura en el contenedor:
```
/var/www/html/devsforge/
├── app/
├── assets/
├── bin/            # Contiene xdevs.jar para Java
├── code/           # VOLUME - Sincronizado con máquina base (pre-poblado con archivos iniciales)
├── layout/
├── lib/
└── *.php
```

### Carpeta `code` como VOLUME:
- **Tipo**: Volume Docker (sincronización bidireccional)
- **Ruta en contenedor**: `/var/www/html/devsforge/code`
- **Ruta en Windows**: `C:\devsforge\code` (o la que configures)
- **Ruta en Linux**: `/path/to/devsforge/code` (o la que configures)
- **Contenido inicial**: Se copia con todos los archivos del origen durante la construcción de la imagen (Generator.java, generator.py, etc.)
- **Sincronización**: Bidireccional (archivos compartidos en tiempo real)
- **Permisos**: Completos (777) para lectura, escritura y ejecución
- **Uso**: 
  - Guardar archivos desde la aplicación
  - Editar archivos
  - Eliminar archivos
  - Ejecutar comandos Java y Python
  - Crear archivos de logs
  - Crear archivos compilados (.class)

---

## 🐛 Solución de Problemas

### El contenedor no inicia
```powershell
# Ver logs de error
docker logs devsforge-container

# Verificar que el puerto 8090 no esté en uso
netstat -ano | findstr :8090
```

### No puedo acceder a http://localhost:8090/devsforge
1. Verifica que el contenedor esté corriendo: `docker ps`
2. Verifica los logs: `docker logs devsforge-container`
3. Intenta acceder solo a: `http://localhost:8090`
4. Reinicia el contenedor: `docker restart devsforge-container`

### Errores de permisos en carpeta code
```powershell
# Ajustar permisos manualmente
docker exec devsforge-container chmod -R 777 /var/www/html/devsforge/code
docker exec devsforge-container chown -R www-data:www-data /var/www/html/devsforge/code
```

### Apache no responde
```powershell
# Reiniciar Apache dentro del contenedor
docker exec devsforge-container service apache2 restart
```

### Error de certificados SSL durante el build (Rust)

**Error esperado (versiones antiguas del Dockerfile):**
```
curl: (60) SSL certificate problem: self-signed certificate in certificate chain
error: failed to download from `https://index.crates.io/config.json`
[77] Problem with the SSL CA cert (path? access rights?)
```

**Causa:** El Dockerfile intentaba compilar xdevs.rs durante el build (`cargo build --release`), lo que requiere descargar dependencias de crates.io. Los proxies corporativos con certificados auto-firmados bloquean estas descargas.

**Solución implementada (versión actual):**

El Dockerfile **ya NO compila xdevs.rs durante el build**. La estrategia actual es:

1. **Durante el build**: Solo se clona el repositorio xdevs.rs desde GitHub
   - `git clone` funciona correctamente con `http.sslVerify false`
   - NO se ejecuta `cargo build` → NO hay problemas SSL
   
2. **Durante la primera ejecución**: La compilación ocurre automáticamente
   - Cuando ejecutes un proyecto Rust por primera vez (`cargo run`)
   - El contenedor está en ejecución → ambiente de red puede ser diferente
   - Tarda ~2-3 minutos la primera vez
   - Ejecuciones posteriores son rápidas (< 5 segundos)

**Si el build sigue fallando:**

1. **Verificar conectividad en Docker:**
   ```powershell
   docker run --rm alpine ping -c 3 8.8.8.8
   ```

2. **Verificar que solo clona (NO compila):**
   - El Dockerfile NO debe tener `cargo build --release`
   - Solo debe tener: dependencias de crates.io, resueltas en la primera ejecución

3. **Limpiar caché y reconstruir:**
   ```powershell
   docker system prune -a
   docker build -t devsforge-apache -f docker/Dockerfile .
   ```

**Si la primera ejecución de Rust dentro del contenedor falla:**

1. **Ver logs del contenedor:**
   ```powershell
   docker logs -f devsforge-container
   ```

2. **Ejecutar manualmente dentro del contenedor:**
   ```powershell
   docker exec -it devsforge-container bash
   cd /var/www/html/devsforge/code/<tu_proyecto>
   cargo build --release  # Ver el error completo
   ```

3. **Configurar proxy dentro del contenedor** (si aplica):
   ```bash
   export HTTP_PROXY=http://tu-proxy:puerto
   export HTTPS_PROXY=http://tu-proxy:puerto
   cargo build --release
   ```

**Nota:** La versión actual del Dockerfile instala Rust desde binarios precompilados (.tar.gz) y configura Git temporalmente con `http.sslVerify false` solo para clonar repositorios, evitando todos los problemas SSL durante el build.

---

## 🧹 Limpieza Completa

Para limpiar todo y empezar de cero:

```powershell
# Detener y eliminar contenedor
docker stop devsforge-container
docker rm devsforge-container

# Eliminar imagen
docker rmi devsforge-apache

# Limpiar sistema Docker (opcional)
docker system prune -a
```

---

## 📝 Notas Importantes

1. **Puerto**: La aplicación se ejecuta en `http://localhost:8090/devsforge` (no 8080)
2. **Volumen Bind**: La carpeta `code` está configurada como VOLUME en el Dockerfile y se pre-puebla con archivos durante la construcción de la imagen.
3. **Carpeta local requerida**: Crea la carpeta `C:\devsforge\code` (Windows) o `~/devsforge/code` (Linux) antes de ejecutar el contenedor.
4. **Script de inicialización**: En cada arranque, el contenedor añade a la carpeta compartida los archivos de ejemplo que falten (por ejemplo, proyectos nuevos de una imagen más reciente) sin sobrescribir los existentes. Si borras un ejemplo, vuelve a aparecer en el siguiente arranque.
5. **Archivos iniciales**: En la primera ejecución, los archivos se copiarán automáticamente. Verifica los logs si no aparecen: `docker logs -f devsforge-container`
6. **Sincronización bidireccional**: Los cambios en `C:\devsforge\code` se reflejan en `/var/www/html/devsforge/code` del contenedor y viceversa en tiempo real.
7. **Carpeta docker**: Esta carpeta NO se copia al contenedor, evitando duplicación innecesaria.
8. **Actualizaciones**: Cada vez que reconstruyas la imagen, se instalará la última versión de xdevs.py y xdevs.rs desde GitHub.
9. **Rust y Cargo**: Configurados para funcionar con el usuario www-data. Los proyectos Rust declaran xdevs como dependencia de crates.io; los crates descargados persisten en los volúmenes `cargo-registry` y `cargo-git`.
10. **Lenguajes soportados**: La imagen ahora soporta completamente Java, Python y Rust con sus respectivos frameworks DEVS.
11. **Primera ejecución de Rust (⚠️ IMPORTANTE)**: xdevs.rs se clona durante el build pero NO se compila para evitar problemas SSL. La compilación ocurre automáticamente en la **primera ejecución** de un proyecto Rust dentro del contenedor (`cargo run`). Tiempos según tipo de simulación:
    - **Sequential**: ~2-3 minutos la primera vez (descarga xdevs + compilación)
    - **Real Time**: ~3-4 minutos la primera vez (descarga xdevs[rt] + tokio + tracing + tracing-subscriber + compilación)
    - **Ejecuciones posteriores**: < 5 segundos (ambos tipos)
12. **Certificados SSL (Ambientes Corporativos)**: El Dockerfile instala Rust desde binarios precompilados (.tar.gz) usando `wget --no-check-certificate`, evitando rustup. Git se configura temporalmente con `http.sslVerify false` solo para clonar xdevs.rs. NO se ejecuta `cargo build` durante el build de la imagen para evitar problemas con certificados SSL al acceder a crates.io. La compilación se pospone hasta la primera ejecución dentro del contenedor donde el ambiente de red puede ser diferente.

---

## 💾 Volumen Bind para Compartir Archivos

La carpeta `code` está configurada como un **VOLUME** en el Dockerfile, permitiendo sincronización bidireccional con tu máquina base. 

**Importante**: Durante la construcción de la imagen Docker, la carpeta `code` se pre-pobla con todos los archivos del origen (Generator.java, generator.py, processor.py, transducer.py, etc.). El contenedor ejecuta un script de inicialización que:

1. **Compara** la carpeta compartida `/var/www/html/devsforge/code` con un backup interno de la imagen
2. **Copia** solo los archivos y carpetas que falten (`cp -rn`): nunca sobrescribe lo que ya tienes
3. **Sincroniza** los cambios en tiempo real con tu máquina base (`C:\devsforge\code` o `~/devsforge/code`)

Así, al reconstruir la imagen con proyectos nuevos, estos aparecen en tu carpeta aunque ya tuviera contenido. Los directorios `target/` no se incluyen en la imagen (`.dockerignore`): se compilan dentro del contenedor.

### ¿Qué es un Bind Volume?

Un Bind Volume monta una carpeta de tu máquina base directamente en el contenedor. Los cambios se sincronizan automáticamente en ambas direcciones.

### Ventajas:
- ✅ Los archivos iniciales se copian desde la imagen Docker al montar el volumen
- ✅ Los archivos generados en el contenedor aparecen en tu máquina base
- ✅ Los archivos que agregas en tu máquina base aparecen en el contenedor
- ✅ Sin necesidad de copiar archivos manualmente
- ✅ Perfecto para desarrollo y depuración

### Crear la carpeta en tu máquina (si no existe)

**Windows (PowerShell):**
```powershell
New-Item -ItemType Directory -Path C:\devsforge\code -Force
```

**Linux:**
```bash
mkdir -p ~/devsforge/code
```

### Ejecutar el contenedor con volumen compartido

**Windows (PowerShell):**
```powershell
docker run -d -p 8090:80 --name devsforge-container -v C:\devsforge\code:/var/www/html/devsforge/code devsforge-apache
```

**Linux:**
```bash
docker run -d -p 8090:80 --name devsforge-container -v ~/devsforge/code:/var/www/html/devsforge/code devsforge-apache
```

### Primera ejecución: Copiar archivos iniciales

En la primera ejecución, el contenedor ejecuta un script de inicialización que:

1. Compara la carpeta `/var/www/html/devsforge/code` con el backup interno de la imagen
2. Copia los archivos que falten, sin sobrescribir los existentes
3. Ajusta los permisos correctamente
4. Inicia Apache

Los cambios se reflejarán automáticamente en `C:\devsforge\code` (o `~/devsforge/code` en Linux) gracias al volumen bind.

**Para verificar que se copiaron correctamente (espera unos segundos después de iniciar el contenedor):**

**Windows:**
```powershell
Get-ChildItem -Path C:\devsforge\code -Recurse
```

**Linux:**
```bash
ls -la ~/devsforge/code/
```

Deberías ver archivos como:
- Generator.java
- generator.py
- processor.py
- transducer.py
- Y todos los demás archivos del origen

**Si no aparecen los archivos inmediatamente:**

1. Verifica los logs del contenedor: `docker logs -f devsforge-container`
2. Espera a que aparezca el mensaje "Archivos copiados exitosamente"
3. Vuelve a listar la carpeta `C:\devsforge\code`

### Verificar que el volumen está montado correctamente

```powershell
docker inspect devsforge-container | findstr -A 5 "Mounts"
```

Deberías ver algo como:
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

## ℹ️ Información Adicional

- **Zona horaria**: America/Lima (configurable en Dockerfile)
- **Usuario web**: www-data
- **Logs de Apache**: `/var/log/apache2/access.log` y `/var/log/apache2/error.log`
- **mod_rewrite**: Habilitado para .htaccess

---

Para más información sobre Docker, visita: https://docs.docker.com/
