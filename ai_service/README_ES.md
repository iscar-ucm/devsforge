# DevsForge AI Service

[English](README.md)

Microservicio de orquestación IA para generación automática de proyectos DEVS.
**Este servicio es parte integral de DevsForge y se despliega automáticamente con los scripts `run_devsforge*`.**

---

## Arquitectura

```
┌─────────────────┐       ┌──────────────────┐       ┌────────────┐
│  DevsForge Web  │──────▶│  AI Orchestrator │──────▶│   Ollama   │
│  (PHP/Apache)   │       │  (FastAPI)       │       │   (LLM)    │
│  Puerto: 8090   │       │  Puerto: 8100    │       │ Puerto:11434│
└─────────────────┘       └──────────────────┘       └────────────┘
        │                         │
        └───── Volumen compartido: code/ ─────┘
```

El servicio web (PHP) actúa como proxy hacia este microservicio.
El usuario **no interactúa directamente** con este servicio; todo se hace desde la UI de DevsForge.

---

## Componentes internos

| Archivo               | Responsabilidad                                                         |
| --------------------- | ----------------------------------------------------------------------- |
| `main.py`           | Aplicación FastAPI, endpoints HTTP, configuración de logging           |
| `orchestrator.py`   | Flujo LangGraph: extracción → validación → preguntas → generación |
| `llm_client.py`     | Cliente async para Ollama (texto, JSON, visión multimodal)             |
| `schemas.py`        | Modelos Pydantic (proyecto, atómicos, puertos, comportamiento)         |
| `validators.py`     | Reglas de validación DEVS + inferencia de conexiones                   |
| `xml_generator.py`  | Generador de XML compatible con DevsForge                               |
| `code_generator.py` | Generador de código inteligente (Java, Python, Rust, Rust No-Std)      |
| `config.py`         | Variables de configuración                                             |

---

## Endpoints

| Método | Ruta              | Descripción                        |
| ------- | ----------------- | ----------------------------------- |
| GET     | `/health`       | Health check                        |
| POST    | `/chat`         | Conversación con el agente IA      |
| POST    | `/validate`     | Validar especificación de proyecto |
| POST    | `/generate`     | Generar XML + código del proyecto  |
| GET     | `/session/{id}` | Estado de sesión                   |
| DELETE  | `/session/{id}` | Limpiar sesión                     |

---

## Flujo de conversación

```
Usuario describe simulación
        │
        ▼
┌─────────────────────┐
│  Extracción (LLM)   │  ← Extrae atómicos, puertos, tipos, comportamiento
└──────────┬──────────┘
           │
           ▼
┌─────────────────────┐
│  Validación (reglas) │  ← Verifica completitud y consistencia DEVS
└──────────┬──────────┘
           │
     ¿Completo?
      /        \
    Sí          No
    │            │
    ▼            ▼
┌────────┐  ┌───────────────┐
│Generar │  │Preguntar datos│
│XML+Code│  │  faltantes    │
└────────┘  └───────────────┘
```

---

## Reglas de validación DEVS

1. Todos los atómicos deben tener nombre único y ser un identificador (letras, dígitos y `_`)
2. Todo puerto debe tener nombre y tipo de dato
3. No puede haber coupling a instancia/puerto inexistente
4. Lenguaje y tipo de simulación deben ser compatibles:
   - Java: Sequential, Parallel
   - Python: Sequential
   - Rust: Sequential, Real Time, Real Time ESP32-C3
   - Rust No-Std: Real Time Blocking, Real Time Async, Real Time Simulation
5. Placa y modo de ejecución (solo Rust No-Std Real Time Blocking/Async): `target_board` = `ESP32-C3` (por defecto) o
   `ESP32-C6`; `run_mode` = `Simulation` (por defecto), `Flash` o `Compile`. Se escriben en el XML como
   `targetBoard` y `runMode` solo si no son el valor por defecto, igual que la app.
6. Modelo abierto: puertos raíz, EIC/EOC y *Input/Output Handlers*
   - EIC: `{"from": "i_q", "to": "controller.i_q"}`; EOC: `{"from": "controller.o_torque", "to": "o_torque"}`
     (un nombre sin punto es un puerto raíz). Si un puerto raíz no está declarado en `root_ports`, se crea
     solo, con el tipo de dato del puerto de instancia al que conecta (`complete_root_ports`).
   - No se pueden conectar dos puertos raíz entre sí.
   - Cada *handler* tiene nombre único, dirección (`IN` alimenta puertos raíz `IN`; `OUT` consume puertos `OUT`),
     un tipo válido para el lenguaje y el tipo de simulación (`HANDLER_KINDS`, mismo catálogo que
     `Handler.CATALOG` de la app) y sus puertos raíz. Cada puerto raíz pertenece a un solo *handler*.
7. Nombres seguros: `xml_name` y `code_folder` solo admiten letras, dígitos, `_` y `-` (un único nombre dentro de
   `code/`, sin rutas); los nombres de atómicos y *handlers* deben ser identificadores. Además, `/generate`
   comprueba que cada fichero quede dentro de `CODE_OUTPUT_PATH` antes de escribir nada. Las carpetas y ficheros
   generados quedan con permisos `0777`/`0666`, como los del backend PHP: este servicio corre como `root` y el
   contenedor web compila como `www-data`, que si no no podría crear `Cargo.lock` ni `target/`.

El fichero de simulación se llama como el `className` del XML (Java) o su `snake_case` con el mismo algoritmo que
la app (`RunSimulation.#convertClassNameToSnakeCase`), de modo que Run lo encuentra sea cual sea la carpeta.

---

## Análisis de imágenes (Multi-Pass Vision)

Cuando el usuario adjunta diagramas SysML (IBD + STM), el servicio usa un enfoque de **múltiples pasadas** para maximizar la extracción:

```
Imagen IBD ──┬── Pass 1: Bloques y puertos (tarea simple para el modelo)
             └── Pass 2: Conexiones (usando resultado de Pass 1 como contexto)

Imágenes STM ─── 1 pasada por modelo atómico (estados, transiciones, notas)
```

### Mecanismos de corrección automática

| Mecanismo                  | Descripción                                                                                |
| -------------------------- | ------------------------------------------------------------------------------------------ |
| **Cross-validation STM↔IBD** | Puertos referenciados en STMs verifican/corrigen asignaciones erróneas del IBD          |
| **Inferencia de conexiones** | Si el usuario indica "N conexiones", `complete_couplings()` completa las faltantes usando compatibilidad de tipos |
| **Inferencia EIC/EOC**       | En modelos abiertos, `complete_open_couplings()` añade el EIC de cada puerto raíz IN y el EOC de cada puerto raíz OUT (por nombre o, si es único, por tipo de dato) y sustituye las conexiones internas hacia entradas alimentadas por un handler |
| **Validación de acoplamientos** | `validate_project()` exige salida → entrada (y EIC desde puerto raíz IN / EOC a puerto raíz OUT); `fix_reversed_couplings()` da la vuelta a los escritos al revés y el resto genera una pregunta de aclaración. Los nombres de puertos (y del modelo acoplado) se sanean a identificadores sin tildes ni símbolos (`X^μ_DT` pasa a `X_DT`, renombrando también los acoplamientos) y se eliminan puertos raíz y acoplamientos duplicados (`normalize_names()`) |
| **Texto sobre imagen**       | Definiciones de puertos en el texto del usuario tienen prioridad sobre la lectura de imagen |
| **Logging de visión**        | Cada pasada se registra en logs para diagnóstico (`logger.info`)                         |

### Heurísticas de inferencia de conexiones

- Cada puerto de entrada recibe máximo una conexión
- Puertos de salida pueden hacer fan-out a múltiples entradas
- Se priorizan fuentes topológicamente anteriores (instancias upstream)
- No se conecta la misma fuente dos veces al mismo destino

---

## Generación de código inteligente (Pattern Detection)

El `code_generator.py` detecta automáticamente el patrón DEVS de cada modelo atómico y genera implementaciones funcionales:

| Patrón        | Detección                                    | Genera                                                                   |
| ------------- | -------------------------------------------- | ------------------------------------------------------------------------ |
| **Generator** | Output tipo custom, sin input del mismo tipo | `job_counter`, `gen_t`, `hold_in(ACTIVE, gen_t)`, `port.add(Item(...))` |
| **Processor** | Mismo tipo custom en input Y output          | `current_job`, `proc_t`, `hold_in(ACTIVE, proc_t)`, `port.add(job)`    |
| **Monitor**   | 2+ inputs, output bool/simple                | `jobs_arrived[]`, `clock`, `obs_t`, `port.add(True)` en "done"          |
| **Generic**   | Ninguno de los anteriores                    | Esqueleto con estados y transiciones básicas                            |

### Características del código generado

- **Parámetro `time`** en constructor cuando el modelo necesita temporización
- **Estado inicial correcto**: `hold_in(ACTIVE, time)` para modelos activos, `passivate()` para pasivos
- **API de puertos xdevs correcta**: `if port:` para verificar, `port.get()` para leer, `port.add(val)` para escribir
- **Variables de estado** apropiadas por patrón (contadores, almacenamiento, listas, clock)
- **Simulación con parámetros**: instancias creadas con `Model("name", time)` y comentarios de firma

---

## Desarrollo local (sin Docker)

Para desarrollar/depurar el servicio IA de forma independiente:

```bash
cd ai_service

# Crear entorno virtual
python -m venv .venv
source .venv/bin/activate  # Linux/macOS
# o: .venv\Scripts\activate  # Windows

# Instalar dependencias
pip install -r requirements.txt

# Asegurar que Ollama esté corriendo localmente
# Linux/macOS: ollama serve
# Windows: ejecutar Ollama desde la app de escritorio

# Configurar variables de entorno
export OLLAMA_BASE_URL=http://localhost:11434
export OLLAMA_MODEL=qwen3:8b
export CODE_OUTPUT_PATH=../code

# Iniciar servicio
python main.py
```

El servicio estará en `http://localhost:8100`.
Documentación interactiva (Swagger): `http://localhost:8100/docs`

---

## Variables de entorno

| Variable             | Default                 | Descripción                            |
| -------------------- | ----------------------- | --------------------------------------- |
| `OLLAMA_BASE_URL`  | `http://ollama:11434` | URL del servicio Ollama                 |
| `OLLAMA_MODEL`     | `qwen3:8b`            | Modelo LLM a usar (texto/JSON). Docker usa `qwen3:8b` |
| `OLLAMA_VISION_MODEL` | `gemma4:12b` | Modelo de visión para imágenes IBD/STM |
| `OLLAMA_TIMEOUT`   | `900`                 | Timeout en segundos de cada llamada al LLM (un 14b en CPU tarda varios minutos) |
| `AI_SERVICE_HOST`  | `0.0.0.0`             | Host del servicio                       |
| `AI_SERVICE_PORT`  | `8100`                | Puerto del servicio                     |
| `CODE_OUTPUT_PATH` | `/app/code`           | Ruta de escritura de código generado   |

---

## Modelos soportados

### Modelos de texto (extracción JSON y conversación)

Cualquier modelo compatible con Ollama:

| Modelo          | Uso recomendado                                            |
| --------------- | ---------------------------------------------------------- |
| `qwen3:8b`    | **Recomendado** - Cabe completo en GPU de 8 GB, mismos resultados que 14b en los ejemplos |
| `qwen3:14b`   | Algo más de calidad (solo ~55% en GPU de 8 GB, ~5x más lento) |
| `llama3.1:8b` | Alternativa probada para agentes                           |
| `gemma2:9b`   | Eficiente en recursos                                      |
| `qwen3:32b`   | Máxima calidad (requiere ~24 GB RAM)                      |

### Modelos de visión (análisis de imágenes IBD/STM)

Se usa automáticamente cuando el usuario adjunta imágenes en el AI Project Assistant:

| Modelo                  | Uso recomendado                                           |
| ----------------------- | --------------------------------------------------------- |
| `gemma4:12b`          | **Por defecto** - Mejor lectura de puertos y conexiones en las pruebas (8 GB) |
| `qwen2.5vl:7b`        | Alternativa más ligera (6 GB), menos precisa en conexiones |
| `llama3.2-vision:11b` | Requiere un Ollama con soporte `mllama` (falla al cargar en 0.40.x) |
| `llava:13b`            | Fuerte razonamiento + visión                              |
| `llava:7b`             | Hardware limitado (~8 GB RAM)                             |
| `minicpm-v:8b`         | Compacto, buenas capacidades OCR                          |

---

## Generación de código por lenguaje

El servicio genera archivos siguiendo las convenciones de DevsForge:

### Java

- `NombreModelo.java` - Clase atómica con puertos xDEVS
- `NombreModeloImp.java` - Implementación de comportamiento
- `SimulacionSequential.java` - Archivo de simulación

### Python

- `nombre_modelo.py` - Clase atómica (snake_case)
- `nombre_modelo_imp.py` - Implementación
- `simulacion_sequential.py` - Archivo de simulación

### Rust

- `src/nombre_modelo.rs` - Struct atómico + trait Atomic
- `src/nombre_modelo_imp.rs` - Implementación
- `src/main.rs` - Punto de entrada simulación
- `Cargo.toml` - Dependencias (xdevs crate)

### Rust No-Std

- `src/nombre_modelo.rs` - Macro `component!()` (xdevs-no-std)
- `src/bin/<simulacion>.rs` - Entry point `#![no_std]`. Si el modelo es abierto, el `component!` del acoplado
  incluye `input`/`output` con los puertos raíz y las EIC/EOC; los *handlers* aparecen comentados, porque sus
  ficheros se generan desde la pestaña Handler de la app
- `Cargo.toml` - Mismas dependencias que la app, con la *feature* de la placa (`esp32c3` / `esp32c6`). En Real Time Async
  añade, bajo `# Additional dependencies`, las que necesitan los ficheros de *handlers* que la app escribe después:
  `embassy-sync` si hay un *handler* `embedded-channel` y `embassy-futures` si hay varios *Input Handlers*
- En placa (Blocking/Async): `.cargo/config.toml` (target y `probe-rs --chip`), `rust-toolchain.toml` y `build.rs`,
  iguales a los que genera la app

El XML incluye `<boundary>`, `<ports>`, `<handlers>` y `<handler-links>` (`formatVersion="2"`) cuando
hay puertos raíz o *handlers*, de modo que la app abre el modelo abierto tal cual.
