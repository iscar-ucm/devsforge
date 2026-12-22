# DEVSFORGE - Plataforma de Modelado y Simulación DEVS

Plataforma completa para construir, modelar y simular sistemas **DEVS** (Discrete Event System Specification) con generación de proyectos asistida por IA integrada.

**Repositorio**: https://github.com/iscar-ucm/devsforge

---

## Inicio Rápido

### Clonar el Repositorio

```bash
git clone https://github.com/iscar-ucm/devsforge.git
cd devsforge
```

### Ejecutar (un solo comando)

- **Windows (Recomendado)**: `.\run_devsforge_init.cmd`
- **Windows (PowerShell)**: `powershell -ExecutionPolicy RemoteSigned -File run_devsforge.ps1`
- **Windows (CMD)**: `run_devsforge.bat`
- **Linux/macOS**: `bash run_devsforge.sh`

### Acceso

```
http://localhost:8090/devsforge
```

> El script automáticamente construye e inicia **todos los servicios**: Aplicación Web, Asistente IA y Ollama LLM.

---

## Tabla de Contenidos

1. [Arquitectura](#arquitectura)
2. [Requisitos](#requisitos)
3. [Instalación](#instalación)
4. [Configuración](#configuración)
5. [Asistente IA](#asistente-ia)
6. [Proyectos Rust No-Std (ESP32) y Ejemplos](#proyectos-rust-no-std-esp32-y-ejemplos)
7. [Estructura del Proyecto](#estructura-del-proyecto)
8. [Comandos Útiles](#comandos-útiles)
9. [Solución de Problemas](#solución-de-problemas)

---

## Arquitectura

DevsForge se ejecuta como una aplicación multi-servicio unificada mediante Docker Compose:

```
┌─────────────────────────────────────────────────────────┐
│                    Red Docker                             │
│                                                          │
│  ┌──────────────┐  ┌───────────────┐  ┌─────────────┐  │
│  │ DevsForge Web│  │ AI Orchestrator│  │   Ollama    │  │
│  │ (PHP/Apache) │──│ (FastAPI)      │──│   (LLM)     │  │
│  │ Puerto: 8090 │  │ Puerto: 8100   │  │ Puerto:11434│  │
│  └──────────────┘  └───────────────┘  └─────────────┘  │
│         │                  │                  │          │
│         └──────── Volumen Compartido: code/ ──┘          │
└─────────────────────────────────────────────────────────┘
```

| Servicio                  | Descripción                                                          | Tecnología                       |
| ------------------------- | --------------------------------------------------------------------- | --------------------------------- |
| **DevsForge Web**   | Aplicación principal (modelado, generación de código, simulación) | PHP/Apache + Java + Python + Rust |
| **AI Orchestrator** | Generación inteligente de proyectos desde descripciones texto/imagen | FastAPI + LangGraph               |
| **Ollama**          | Servidor LLM local para razonamiento IA                               | Ollama + qwen3:8b                 |

---

## Requisitos

### Hardware

- **CPU**: Dual-core o superior
- **RAM**: 8 GB mínimo (16 GB recomendado para IA)
- **Disco**: 20 GB mínimo (incluye modelo LLM ~10 GB)
- **GPU**: Opcional (NVIDIA recomendada para inferencia más rápida)

### Software

- **Docker Desktop** 4.0+ (incluye Docker Compose V2)
  - Windows: Requiere WSL 2 o Hyper-V
  - macOS: Apple Silicon o Intel
  - Linux: Docker Engine + plugin Docker Compose

### Instalar Docker

#### Windows

```powershell
winget install Docker.DockerDesktop
```

O descargar de https://www.docker.com/products/docker-desktop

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

## Instalación

### Paso 1: Clonar y Ejecutar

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

### Lo que el script hace automáticamente:

1. Verifica que Docker y Docker Compose estén instalados
2. Crea la carpeta compartida de código (`C:\devsforge\code` o `~/devsforge/code`)
3. Detiene cualquier contenedor DevsForge anterior
4. Construye todas las imágenes Docker (Web + IA + Ollama)
5. Inicia todos los servicios
6. Descarga el modelo de IA (solo la primera vez, ~10 GB)
7. Verifica que todos los servicios estén funcionando
8. Muestra la URL de acceso

### Notas de primera ejecución:

- La construcción de imágenes toma 10-20 minutos (descarga Java, Python, Rust)
- La descarga del modelo toma 5-15 minutos según la velocidad de conexión
- Las ejecuciones posteriores son mucho más rápidas (imágenes y modelo en caché)

---

## Configuración

Editar las variables al inicio de cualquier script `run_devsforge*`:

```powershell
$DOCKER_PORT = "8090"           # Puerto de la aplicación web
$AI_PORT = "8100"               # Puerto del servicio IA
$OLLAMA_PORT = "11434"          # Puerto de Ollama LLM
$OLLAMA_MODEL = "qwen3:8b"     # Modelo IA (ver alternativas)
$SHARED_FOLDER = "C:\devsforge\code"  # Carpeta de salida de código
```

### Modelos LLM Alternativos

El servicio AI usa **Ollama** para ejecutar modelos LLM localmente. El modelo se configura mediante la variable `OLLAMA_MODEL`.

#### Dónde configurar el modelo

| Ubicación                                            | Propósito                     | Cuándo aplica                                   |
| ----------------------------------------------------- | ------------------------------ | ------------------------------------------------ |
| `run_devsforge.ps1` → `$OLLAMA_MODEL`            | Despliegue Windows PowerShell  | Al usar los scripts unificados                   |
| `run_devsforge.sh` → `OLLAMA_MODEL`              | Despliegue Linux/macOS         | Al usar los scripts unificados                   |
| `run_devsforge.bat` → `OLLAMA_MODEL`             | Despliegue Windows CMD         | Al usar los scripts unificados                   |
| `docker/docker-compose.yml` → `OLLAMA_MODEL` env | Override Docker Compose        | Al ejecutar compose manualmente                  |
| `ai_service/config.py` → `OLLAMA_MODEL` env      | Fallback por defecto en Python | Solo si la variable de entorno no está definida |

> **Nota**: Solo necesitas cambiarlo en **un lugar** — el script que usas para desplegar. El valor se propaga a todos los servicios via variables de entorno Docker.

#### Modelos recomendados

| Modelo                    | Disco  | RAM Requerida | Salida JSON | Calidad Código | Multilingüe | Velocidad (CPU) | Velocidad (GPU) | Ideal Para                                          |
| ------------------------- | ------ | ------------- | ----------- | --------------- | ------------ | --------------- | --------------- | --------------------------------------------------- |
| `qwen3:14b`             | ~10 GB | 16 GB+        | Excelente   | Excelente       | Excelente    | Muy lenta       | Moderada (offload parcial en 8 GB VRAM) | Algo más de calidad si tienes 16 GB+ de VRAM/RAM |
| `qwen3:8b`              | ~5 GB  | 10 GB         | Muy Buena   | Buena           | Muy Buena    | Moderada        | Muy rápida (cabe en 8 GB VRAM) | **Por defecto** — mismos resultados que 14b en los ejemplos, ~5x más rápido en GPU |
| `qwen3:4b`              | ~3 GB  | 6 GB          | Buena       | Aceptable       | Buena        | Rápida         | Muy Rápida     | Hardware mínimo, respuestas rápidas               |
| `llama3.1:8b`           | ~5 GB  | 10 GB         | Buena       | Buena           | Buena        | Moderada        | Rápida         | Alternativa a Qwen, buen razonamiento               |
| `llama3.1:70b`          | ~40 GB | 48 GB+        | Excelente   | Excelente       | Excelente    | Muy Lenta       | Moderada        | Máxima calidad (requiere GPU potente)              |
| `gemma2:9b`             | ~6 GB  | 10 GB         | Buena       | Buena           | Moderada     | Moderada        | Rápida         | Modelo de Google, buena generación de código      |
| `gemma2:27b`            | ~17 GB | 24 GB+        | Muy Buena   | Muy Buena       | Buena        | Lenta           | Moderada        | Mejor calidad Gemma, requiere más RAM              |
| `mistral:7b`            | ~4 GB  | 8 GB          | Aceptable   | Buena           | Moderada     | Rápida         | Muy Rápida     | Ligero, bueno solo para inglés                     |
| `codellama:13b`         | ~8 GB  | 12 GB         | Aceptable   | Excelente       | Pobre        | Moderada        | Rápida         | Enfocado en código, débil en conversación        |
| `deepseek-coder-v2:16b` | ~9 GB  | 14 GB         | Buena       | Excelente       | Buena        | Moderada        | Rápida         | Fuerte en código, buen JSON                        |
| `phi3:14b`              | ~8 GB  | 14 GB         | Buena       | Buena           | Buena        | Moderada        | Rápida         | Modelo Microsoft, razonamiento eficiente            |

#### Criterios de selección de modelo

- **Salida JSON**: Crítico para DevsForge. La IA debe producir JSON válido para la extracción del proyecto. Los modelos Qwen3 sobresalen en esto.
- **Calidad de Código**: Afecta la corrección del código Java/Python/Rust generado.
- **Multilingüe**: DevsForge responde en el idioma del usuario. Qwen3 y Llama3.1 soportan 20+ idiomas bien.
- **RAM Requerida**: RAM total del sistema necesaria (el modelo se carga en VRAM si hay GPU, o en RAM si es solo CPU).
- **Velocidad (CPU)**: Tiempo de respuesta sin aceleración GPU (varios minutos por respuesta para modelos 14b).
- **Velocidad (GPU)**: Tiempo de respuesta con GPU NVIDIA (~2-15s por respuesta para modelos 14b).

#### Cómo cambiar el modelo

**Método 1: Antes del primer despliegue** — Editar la variable en tu script:

```powershell
$OLLAMA_MODEL = "qwen3:8b"    # Cambiar esta línea
```

**Método 2: Después del despliegue** — Descargar nuevo modelo y reiniciar:

```bash
# Descargar el nuevo modelo
docker exec devsforge-ollama ollama pull qwen3:8b

# Actualizar la variable en el script, luego:
docker compose -f docker/docker-compose.yml down
# Ejecutar el script de nuevo (o docker compose up -d)
```

**Método 3: Probar temporalmente** — Descargar y configurar via entorno:

```bash
docker exec devsforge-ollama ollama pull gemma2:9b
docker compose -f docker/docker-compose.yml down
OLLAMA_MODEL=gemma2:9b docker compose -f docker/docker-compose.yml up -d
```

#### Listar modelos instalados

```bash
docker exec devsforge-ollama ollama list
```

#### Eliminar modelos no usados (liberar espacio en disco)

```bash
docker exec devsforge-ollama ollama rm llama3.1:8b
```

### Modelos de Visión (Análisis de Imágenes)

Cuando los usuarios adjuntan **imágenes de diagramas IBD/STM** en el AI Project Assistant, se utiliza un modelo con capacidad de visión separado. Se configura mediante `OLLAMA_VISION_MODEL`.

#### Modelos de visión recomendados

| Modelo                  | Disco | RAM Requerida | Comprensión Imagen | Salida JSON | Velocidad (CPU) | Velocidad (GPU) | Ideal Para                                               |
| ----------------------- | ----- | ------------- | ------------------- | ----------- | --------------- | --------------- | -------------------------------------------------------- |
| `gemma4:12b`          | ~8 GB | 12 GB+        | Muy Buena           | Buena       | Lenta           | Rápida         | **Por defecto** — mejor lectura de puertos y conexiones en las pruebas |
| `qwen2.5vl:7b`        | ~6 GB | 8 GB          | Buena               | Buena       | Moderada        | Rápida         | Alternativa más ligera, menos precisa en conexiones |
| `llama3.2-vision:11b` | ~8 GB | 12 GB+        | Excelente           | Buena       | Lenta           | Rápida         | Requiere un Ollama con soporte `mllama` (falla al cargar en 0.40.x) |
| `llava:13b`           | ~8 GB | 14 GB+        | Muy Buena           | Buena       | Lenta           | Rápida         | Fuerte razonamiento + visión                            |
| `llava:7b`            | ~5 GB | 8 GB          | Buena               | Aceptable   | Moderada        | Rápida         | RAM limitada, calidad decente                            |
| `minicpm-v:8b`        | ~5 GB | 8 GB          | Buena               | Buena       | Moderada        | Rápida         | Compacto, buenas capacidades OCR                         |
| `llava-llama3:8b`     | ~5 GB | 10 GB         | Buena               | Aceptable   | Moderada        | Rápida         | Variante de visión basada en Llama3                     |

#### Criterios de selección del modelo de visión

- **Comprensión de Imagen**: Capacidad de leer nombres de puertos, etiquetas de estados y líneas de conexión de diagramas SysML.
- **Salida JSON**: El modelo de visión también debe producir JSON válido con la especificación del proyecto extraída.
- **Precisión OCR**: Crítica para leer etiquetas pequeñas como `i_stop:Bool` o `:Job` en diagramas IBD.

#### Cómo cambiar el modelo de visión

```powershell
# Editar en el script de despliegue:
$OLLAMA_VISION_MODEL = "llava:7b"

# O descargar y probar:
docker exec devsforge-ollama ollama pull llava:7b
```

> **Nota**: El modelo de visión solo se usa cuando se adjuntan imágenes. Los prompts de solo texto siempre usan el `OLLAMA_MODEL` principal.

### Soporte GPU (NVIDIA)

Los scripts `run_devsforge.*` detectan una GPU NVIDIA (con `nvidia-smi`) y añaden automáticamente `docker/docker-compose.gpu.yml` al servicio `ollama`; sin GPU, Ollama usa la CPU. Se puede forzar con la variable de entorno `USE_GPU` (`1` fuerza GPU, `0` fuerza CPU). Con `docker compose` a mano:

```bash
docker compose -f docker/docker-compose.yml -f docker/docker-compose.gpu.yml up -d
```

O, una sola vez, en `docker/.env`: `COMPOSE_FILE=docker-compose.yml:docker-compose.gpu.yml` (separador `;` en Windows). Con 8 GB de VRAM, un modelo de 14b se reparte entre GPU y CPU y uno de 8b o menos cabe entero en GPU.

Contenido de `docker-compose.gpu.yml`:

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

## Asistente IA

El Asistente IA permite crear proyectos DEVS completos a partir de descripciones en lenguaje natural.

### Cómo usar

1. Abrir DevsForge en el navegador
2. Hacer clic en **"AI Assistant"** en el menú superior, o seleccionar la pestaña **"AI Project"** en la parte inferior
3. Describir la simulación en el chat (en cualquier idioma)
4. La IA:
   - Extrae modelos atómicos, puertos y tipos de datos
   - Hace preguntas de aclaración si falta información
   - Propone comportamiento (estados y transiciones) si no se especificó
5. Una vez completa la especificación, hacer clic en **"Generate Project"**
6. El proyecto (XML + archivos de código) se crea y se puede abrir directamente en DevsForge

### Qué se puede describir

- **Estructura**: "Necesito un Generator que produzca jobs por el puerto out_job (tipo Job), y un Processor que reciba por in_job y emita por out_result"
- **Comportamiento**: "El Generator alterna entre estados idle y active, enviando un job cada 5 segundos"
- **Configuración**: "Usar Python, simulación secuencial, nombre del proyecto: MiSimulacion"
- **Placa y modo de ejecución** (Rust No-Std Real Time Blocking/Async): "en una ESP32-C6, modo Flash" (por defecto ESP32-C3 y Simulation)
- **Modelos abiertos** (puertos raíz y *Input/Output Handlers*): "el controlador recibe i_q e i_w desde un sensor I2C con un handler embedded-channel imu_in, y o_torque sale al motor con un handler callback motor_out". El código de los handlers se genera después desde la pestaña Handler
- **Todo junto**: Se puede proporcionar todo en un solo mensaje

### Lenguajes soportados para generación de código

| Lenguaje    | Tipos de Simulación                                                                       |
| ----------- | ------------------------------------------------------------------------------------------ |
| Java        | Sequential, Parallel                                                                       |
| Python      | Sequential                                                                                 |
| Rust        | Sequential, Real Time, Real Time ESP32-C3                                                  |
| Rust No-Std | Real Time Blocking, Real Time Async (placa ESP32-C3 o ESP32-C6), Real Time Simulation (PC) |

---

## Proyectos Rust No-Std (ESP32) y Ejemplos

Con el lenguaje **Rust No-Std** DevsForge genera proyectos *bare-metal* para placas ESP32 (y una variante para PC) basados en el framework `xdevs-no-std`.

### Opciones de la pestaña Run

| Opción | Valores | Notas |
| ------ | ------- | ----- |
| Simulation Type | Real Time Blocking (busy-wait), Real Time Async (Embassy), Real Time Simulation (Host PC) | La variante de PC no necesita placa |
| Target Board | ESP32-C3 (por defecto), ESP32-C6 | Solo Blocking/Async; se guarda en el XML como `targetBoard` |
| Run Mode | Compile, Flash, Simulation (por defecto) | Solo Blocking/Async; se guarda como `runMode`. *Flash* deja el programa ejecutándose sin el monitor RTT (batería) |

### Modelos abiertos y handlers

En modo Coupled, los **Input/Output Handlers** conectan el modelo con el exterior. No son modelos DEVS: DevsForge crea los puertos raíz y sus EIC/EOC, y genera el código de los handlers desde la pestaña **Handler** (`src/<handler>.rs`, más tu `src/<handler>_imp.rs`).

| Simulation Type | Input Handler | Output Handler |
| --------------- | ------------- | -------------- |
| Real Time Blocking | `function` | `callback`, `function` |
| Real Time Async | `function`, `embedded-channel` | `callback`, `function` |
| Real Time Simulation (Host PC) | `function`, `csv` (reproducción) | `callback`, `function`, `csv` (registro) |

`mqtt` se puede seleccionar en Real Time Async, pero todavía no se genera código para él.

### Ficheros generados

`Cargo.toml` (con las dependencias extra detectadas en tus fuentes), `.cargo/config.toml`, `rust-toolchain.toml`, `build.rs`, el fichero principal en `src/bin/`, `src/hardware.rs` (solo se crea si falta: *Generate* nunca sobrescribe tu código) y los ficheros de los handlers. El flasheo usa `probe-rs` por el puerto USB JTAG de la placa: ver [docker/Dockerfile_ES.md](docker/Dockerfile_ES.md) (paso de USB, permisos, conexión de la placa).

Detalles en la aplicación: **Help > About Modeling** (sección 4, Pasos 5-6) y **Help > About Simulation** (secciones 8.5-8.7 y 9.4).

### Proyectos de ejemplo (`code/`)

| Proyecto | Qué muestra |
| -------- | ----------- |
| `GPT_Java`, `GPT_Python`, `GPT_Rust`, `AI_GPT_*` | Generator-Processor-Transducer en varios lenguajes (los `AI_*` creados con el Asistente IA) |
| `SensorLed*` | ESP32-C3-DevKitC-RUST-1 (WS2812): Rust Real Time ESP32-C3 y Rust No-Std Blocking/Async |
| `Nanosat_Sil_PD-RW`, `Nanosat_Sil_PD-RW-NO-STD` | Bucle de control PD de ejemplo (controlador y planta), *software in the loop*: modelo cerrado, std y no-std |
| `Nanosat_Hil_PD-RW-NO-STD_Host` / `_Async` | *Hardware in the loop*: modelo abierto con un sensor I2C (`embedded-channel`) y el driver del motor (`callback`); la variante de PC reproduce datos reales desde CSV |
| `Nanosat_Dt_PD-RW-NO-STD_Host` / `_Async` | Gemelo digital: controlador, modelo de la planta, modelo software del sensor, unidad de calibración (CCU) y convertidor digital-físico (DPC), con configuración dinámica |
| `Nanosat_Dt_Data-Source_PD-RW-NO-STD_Async` | Gemelo digital como fuente de datos: el gemelo del sensor y la CCU combinan datos simulados y reales (muestreo adaptativo, rechazo de atípicos, *holdover*) |
| `Nanosat_Deploy_PD-RW-NO-STD_Async` | Despliegue: el mismo modelo con WiFi/MQTT en código de usuario (`hardware.rs`) y un panel Mosquitto + Node-RED |

---

## Estructura del Proyecto

```
devsforge/
├── run_devsforge_init.cmd      # Inicializador Windows (recomendado)
├── run_devsforge.ps1           # Script PowerShell
├── run_devsforge.bat           # Script CMD
├── run_devsforge.sh            # Script Linux/macOS
├── index.php, config.php       # Punto de entrada y configuración
├── docker/
│   ├── Dockerfile              # Imagen de la aplicación web
│   ├── docker-compose.yml      # Definición de todos los servicios
│   └── Dockerfile_ES.md        # Detalles de Docker (paso USB/JTAG, placas ESP32)
├── ai_service/                 # Servicio AI Orchestrator
│   ├── Dockerfile
│   ├── main.py                 # Endpoints FastAPI
│   ├── orchestrator.py         # Flujo conversacional LangGraph
│   ├── llm_client.py           # Cliente Ollama LLM
│   ├── config.py               # Configuración del servicio
│   ├── schemas.py              # Modelos de datos
│   ├── validators.py           # Reglas de validación DEVS
│   ├── xml_generator.py        # Generador XML DevsForge
│   ├── code_generator.py       # Generador de código (todos los lenguajes)
│   └── README.md               # Documentación del servicio IA
├── app/                        # Backend PHP
│   ├── modeling_structure.php  # Vista principal de modelado
│   ├── help_about_modeling.php # Ayuda: modelado
│   ├── help_about_simulation.php # Ayuda: simulación
│   ├── run_simulation_stream.php # Compilar, flashear y ejecutar (salida en streaming)
│   ├── structure_*.php         # Ficheros del proyecto: listar, leer, guardar, comprobar, crear carpeta
│   ├── ai_chat.php             # Proxy chat IA
│   ├── ai_generate.php         # Proxy generación IA
│   └── ai_validate.php         # Proxy validación IA
├── assets/
│   ├── js/
│   │   ├── Application.js      # Inicialización de la app
│   │   ├── Diagram.js, DiagramManager.js  # Diagramas atómico y acoplado
│   │   ├── CoupledInterface.js # Puertos raíz, EIC/EOC e Input/Output Handlers
│   │   ├── RunSimulation.js    # Pestaña Run: generación de código y ejecución
│   │   ├── RustNoStdHandlers.js # Código de los handlers para Rust No-Std
│   │   ├── FileSimulation.js   # Guardado/carga de XML
│   │   ├── AiProjectWizard.js  # Módulo wizard IA
│   │   └── ...
│   └── css/
│       └── style.css
├── bin/                        # xdevs.jar (Java)
├── code/                       # Proyectos de ejemplo y generados (volumen compartido)
└── README.md, README_ES.md
```

---

## Comandos Útiles

### Gestión de Servicios

```bash
# Ver todos los logs
docker compose -f docker/docker-compose.yml logs -f

# Ver logs de un servicio específico
docker logs -f devsforge-container    # Aplicación web
docker logs -f devsforge-ai           # Servicio IA
docker logs -f devsforge-ollama       # LLM

# Detener todos los servicios
docker compose -f docker/docker-compose.yml down

# Reiniciar todos los servicios
docker compose -f docker/docker-compose.yml restart

# Reconstruir tras cambios en el código
docker compose -f docker/docker-compose.yml up -d --build
```

### Gestión del Modelo IA

```bash
# Descargar un modelo diferente
docker exec devsforge-ollama ollama pull llama3.1:8b

# Listar modelos disponibles
docker exec devsforge-ollama ollama list

# Eliminar un modelo
docker exec devsforge-ollama ollama rm qwen3:8b
```

### Volumen Compartido

- **Windows**: `C:\devsforge\code`
- **Linux/macOS**: `~/devsforge/code`

Esta carpeta contiene todos los proyectos generados (archivos XML y carpetas de código).

---

## Solución de Problemas

### Docker Compose no encontrado

Asegurar que Docker Desktop está instalado (incluye Compose V2). En Linux, instalar el plugin:

```bash
sudo apt-get install docker-compose-plugin
```

### El Asistente IA muestra "Connection error"

El servicio IA puede estar aún iniciando. Esperar 30 segundos y reintentar. Verificar logs:

```bash
docker logs devsforge-ai
```

### La descarga del modelo falla

Reintentar manualmente:

```bash
docker exec devsforge-ollama ollama pull qwen3:8b
```

### Error de política de ejecución (Windows)

Usar el inicializador recomendado:

```
.\run_devsforge_init.cmd
```

### Puerto en uso

Cambiar `DOCKER_PORT`, `AI_PORT` o `OLLAMA_PORT` en el script de ejecución.

### Poca memoria / respuestas IA lentas

Cambiar a un modelo más ligero:

```bash
docker exec devsforge-ollama ollama pull qwen3:8b
```

Luego actualizar `OLLAMA_MODEL=qwen3:8b` en el script y reiniciar.

### USB passthrough ESP32 (Windows)

Usar `usbipd` para pasar dispositivos USB a WSL2:

```powershell
usbipd list
usbipd bind --busid <BUS-ID>
usbipd attach --wsl --busid <BUS-ID> --auto-attach
```
Deja abierta la ventana de `--auto-attach` mientras flasheas; los permisos y la verificación con `probe-rs list` están en [docker/Dockerfile_ES.md](docker/Dockerfile_ES.md).

---

## Licencia

DEVSForge es software libre publicado bajo la [GNU General Public License v3.0](LICENSE) (GPL-3.0-or-later). Copyright (c) colaboradores de DEVSForge: cada colaborador mantiene el copyright de sus aportaciones, que se licencian bajo los mismos términos.

Los componentes de terceros mantienen sus propias licencias:

| Componente | Licencia |
|------------|----------|
| [xDEVS](https://github.com/iscar-ucm/xdevs) (`bin/xdevs.jar`, fuentes en `code/GPT_Java`) | LGPL-3.0-or-later |
| [mxGraph](https://github.com/jgraph/mxgraph) (`assets/js/mxgraph`) | Apache-2.0 |
| [Bootstrap](https://getbootstrap.com) (`assets/css/bootstrap`, `assets/js/bootstrap`) | MIT |
| [Font Awesome Free](https://fontawesome.com/license/free) (`assets/css/fontawesome`) | Iconos CC BY 4.0, fuentes SIL OFL 1.1, código MIT |

Las contribuciones son bienvenidas bajo la misma licencia.
