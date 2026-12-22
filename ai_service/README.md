# DevsForge AI Service

[Español](README_ES.md)

AI orchestration microservice for automatic generation of DEVS projects.
**This service is an integral part of DevsForge and is deployed automatically by the `run_devsforge*` scripts.**

---

## Architecture

```
┌─────────────────┐       ┌──────────────────┐       ┌────────────┐
│  DevsForge Web  │──────▶│  AI Orchestrator │──────▶│   Ollama   │
│  (PHP/Apache)   │       │  (FastAPI)       │       │   (LLM)    │
│  Port: 8090     │       │  Port: 8100      │       │ Port:11434 │
└─────────────────┘       └──────────────────┘       └────────────┘
        │                         │
        └───── Shared volume: code/ ─────┘
```

The web service (PHP) acts as a proxy to this microservice.
The user **does not interact directly** with this service; everything is done from the DevsForge UI.

---

## Internal components

| File                  | Responsibility                                                          |
| --------------------- | ----------------------------------------------------------------------- |
| `main.py`           | FastAPI application, HTTP endpoints, logging configuration              |
| `orchestrator.py`   | LangGraph flow: extraction → validation → questions → generation       |
| `llm_client.py`     | Async client for Ollama (text, JSON, multimodal vision)                 |
| `schemas.py`        | Pydantic models (project, atomics, ports, behavior)                     |
| `validators.py`     | DEVS validation rules + coupling inference                              |
| `xml_generator.py`  | DevsForge-compatible XML generator                                      |
| `code_generator.py` | Smart code generator (Java, Python, Rust, Rust No-Std)                  |
| `config.py`         | Configuration variables                                                 |

---

## Endpoints

| Method  | Path              | Description                         |
| ------- | ----------------- | ----------------------------------- |
| GET     | `/health`       | Health check                        |
| POST    | `/chat`         | Conversation with the AI agent      |
| POST    | `/validate`     | Validate a project specification    |
| POST    | `/generate`     | Generate the project XML + code     |
| GET     | `/session/{id}` | Session state                       |
| DELETE  | `/session/{id}` | Clear session                       |

---

## Conversation flow

```
User describes a simulation
        │
        ▼
┌─────────────────────┐
│  Extraction (LLM)   │  ← Extracts atomics, ports, types, behavior
└──────────┬──────────┘
           │
           ▼
┌─────────────────────┐
│  Validation (rules) │  ← Checks DEVS completeness and consistency
└──────────┬──────────┘
           │
      Complete?
      /        \
    Yes         No
    │            │
    ▼            ▼
┌────────┐  ┌───────────────┐
│Generate│  │ Ask for the   │
│XML+Code│  │ missing data  │
└────────┘  └───────────────┘
```

---

## DEVS validation rules

1. All atomics must have a unique name and be an identifier (letters, digits and `_`)
2. Every port must have a name and a data type
3. There can be no coupling to a non-existent instance/port
4. Language and simulation type must be compatible:
   - Java: Sequential, Parallel
   - Python: Sequential
   - Rust: Sequential, Real Time, Real Time ESP32-C3
   - Rust No-Std: Real Time Blocking, Real Time Async, Real Time Simulation
5. Board and run mode (Rust No-Std Real Time Blocking/Async only): `target_board` = `ESP32-C3` (default) or
   `ESP32-C6`; `run_mode` = `Simulation` (default), `Flash` or `Compile`. They are written to the XML as
   `targetBoard` and `runMode` only when they differ from the default, like the app does.
6. Open model: root ports, EIC/EOC and *Input/Output Handlers*
   - EIC: `{"from": "i_q", "to": "controller.i_q"}`; EOC: `{"from": "controller.o_torque", "to": "o_torque"}`
     (a name without a dot is a root port). If a root port is not declared in `root_ports`, it is created
     automatically, with the data type of the instance port it connects to (`complete_root_ports`).
   - Two root ports cannot be connected to each other.
   - Each *handler* has a unique name, a direction (`IN` feeds `IN` root ports; `OUT` consumes `OUT` ports),
     a type valid for the language and simulation type (`HANDLER_KINDS`, same catalog as the app's
     `Handler.CATALOG`) and its root ports. Each root port belongs to a single *handler*.
7. Safe names: `xml_name` and `code_folder` only accept letters, digits, `_` and `-` (a single name inside
   `code/`, no paths); atomic and *handler* names must be identifiers. In addition, `/generate`
   checks that every file stays inside `CODE_OUTPUT_PATH` before writing anything. The generated folders and files
   get `0777`/`0666` permissions, like those of the PHP backend: this service runs as `root` and the
   web container compiles as `www-data`, which otherwise could not create `Cargo.lock` or `target/`.

The simulation file is named after the XML `className` (Java) or its `snake_case` using the same algorithm as
the app (`RunSimulation.#convertClassNameToSnakeCase`), so Run finds it whatever the folder is.

---

## Image analysis (Multi-Pass Vision)

When the user attaches SysML diagrams (IBD + STM), the service uses a **multi-pass** approach to maximize extraction:

```
IBD image ──┬── Pass 1: Blocks and ports (simple task for the model)
            └── Pass 2: Connections (using the result of Pass 1 as context)

STM images ─── 1 pass per atomic model (states, transitions, notes)
```

### Automatic correction mechanisms

| Mechanism                  | Description                                                                                |
| -------------------------- | ------------------------------------------------------------------------------------------ |
| **Cross-validation STM↔IBD** | Ports referenced in STMs verify/correct wrong IBD assignments          |
| **Coupling inference** | If the user states "N connections", `complete_couplings()` fills in the missing ones using type compatibility |
| **EIC/EOC inference**       | In open models, `complete_open_couplings()` adds the EIC of each IN root port and the EOC of each OUT root port (by name or, if unique, by data type) and replaces the internal connections to inputs fed by a handler |
| **Coupling validation** | `validate_project()` requires output → input (and EIC from an IN root port / EOC to an OUT root port); `fix_reversed_couplings()` flips the ones written backwards and the rest raise a clarification question. Port names (and the coupled model name) are sanitized to identifiers without accents or symbols (`X^μ_DT` becomes `X_DT`, renaming the couplings too) and duplicate root ports and couplings are removed (`normalize_names()`) |
| **Text over image**       | Port definitions in the user's text take priority over the image reading |
| **Vision logging**        | Each pass is written to the logs for diagnostics (`logger.info`)                         |

### Coupling inference heuristics

- Each input port receives at most one connection
- Output ports can fan out to multiple inputs
- Topologically earlier sources (upstream instances) are prioritized
- The same source is not connected twice to the same destination

---

## Smart code generation (Pattern Detection)

`code_generator.py` automatically detects the DEVS pattern of each atomic model and generates functional implementations:

| Pattern       | Detection                                    | Generates                                                                |
| ------------- | -------------------------------------------- | ------------------------------------------------------------------------ |
| **Generator** | Custom type output, no same-type input       | `job_counter`, `gen_t`, `hold_in(ACTIVE, gen_t)`, `port.add(Item(...))` |
| **Processor** | Same custom type on input AND output         | `current_job`, `proc_t`, `hold_in(ACTIVE, proc_t)`, `port.add(job)`    |
| **Monitor**   | 2+ inputs, bool/simple output                | `jobs_arrived[]`, `clock`, `obs_t`, `port.add(True)` on "done"          |
| **Generic**   | None of the above                            | Skeleton with basic states and transitions                              |

### Features of the generated code

- **`time` parameter** in the constructor when the model needs timing
- **Correct initial state**: `hold_in(ACTIVE, time)` for active models, `passivate()` for passive ones
- **Correct xdevs port API**: `if port:` to check, `port.get()` to read, `port.add(val)` to write
- **State variables** appropriate for each pattern (counters, storage, lists, clock)
- **Simulation with parameters**: instances created with `Model("name", time)` and signature comments

---

## Local development (without Docker)

To develop/debug the AI service independently:

```bash
cd ai_service

# Create virtual environment
python -m venv .venv
source .venv/bin/activate  # Linux/macOS
# or: .venv\Scripts\activate  # Windows

# Install dependencies
pip install -r requirements.txt

# Make sure Ollama is running locally
# Linux/macOS: ollama serve
# Windows: run Ollama from the desktop app

# Set environment variables
export OLLAMA_BASE_URL=http://localhost:11434
export OLLAMA_MODEL=qwen3:8b
export CODE_OUTPUT_PATH=../code

# Start the service
python main.py
```

The service will be at `http://localhost:8100`.
Interactive documentation (Swagger): `http://localhost:8100/docs`

---

## Environment variables

| Variable             | Default                 | Description                             |
| -------------------- | ----------------------- | --------------------------------------- |
| `OLLAMA_BASE_URL`  | `http://ollama:11434` | Ollama service URL                      |
| `OLLAMA_MODEL`     | `qwen3:8b`            | LLM model to use (text/JSON). Docker uses `qwen3:8b` |
| `OLLAMA_VISION_MODEL` | `gemma4:12b` | Vision model for IBD/STM images |
| `OLLAMA_TIMEOUT`   | `900`                 | Timeout in seconds for each LLM call (a 14b on CPU takes several minutes) |
| `AI_SERVICE_HOST`  | `0.0.0.0`             | Service host                            |
| `AI_SERVICE_PORT`  | `8100`                | Service port                            |
| `CODE_OUTPUT_PATH` | `/app/code`           | Path where generated code is written    |

---

## Supported models

### Text models (JSON extraction and conversation)

Any Ollama-compatible model:

| Model           | Recommended use                                            |
| --------------- | ---------------------------------------------------------- |
| `qwen3:8b`    | **Recommended** - Fits entirely on an 8 GB GPU, same results as 14b on the examples |
| `qwen3:14b`   | Slightly better quality (only ~55% on an 8 GB GPU, ~5x slower) |
| `llama3.1:8b` | Proven alternative for agents                              |
| `gemma2:9b`   | Resource-efficient                                         |
| `qwen3:32b`   | Maximum quality (requires ~24 GB RAM)                      |

### Vision models (IBD/STM image analysis)

Used automatically when the user attaches images in the AI Project Assistant:

| Model                   | Recommended use                                           |
| ----------------------- | --------------------------------------------------------- |
| `gemma4:12b`          | **Default** - Best reading of ports and connections in tests (8 GB) |
| `qwen2.5vl:7b`        | Lighter alternative (6 GB), less accurate on connections  |
| `llama3.2-vision:11b` | Requires an Ollama with `mllama` support (fails to load on 0.40.x) |
| `llava:13b`            | Strong reasoning + vision                                 |
| `llava:7b`             | Limited hardware (~8 GB RAM)                              |
| `minicpm-v:8b`         | Compact, good OCR capabilities                            |

---

## Code generation by language

The service generates files following the DevsForge conventions:

### Java

- `ModelName.java` - Atomic class with xDEVS ports
- `ModelNameImp.java` - Behavior implementation
- `SimulationSequential.java` - Simulation file

### Python

- `model_name.py` - Atomic class (snake_case)
- `model_name_imp.py` - Implementation
- `simulation_sequential.py` - Simulation file

### Rust

- `src/model_name.rs` - Atomic struct + Atomic trait
- `src/model_name_imp.rs` - Implementation
- `src/main.rs` - Simulation entry point
- `Cargo.toml` - Dependencies (xdevs crate)

### Rust No-Std

- `src/model_name.rs` - `component!()` macro (xdevs-no-std)
- `src/bin/<simulation>.rs` - `#![no_std]` entry point. If the model is open, the coupled model's `component!`
  includes `input`/`output` with the root ports and the EIC/EOCs; the *handlers* appear commented out, because their
  files are generated from the app's Handler tab
- `Cargo.toml` - Same dependencies as the app, with the board *feature* (`esp32c3` / `esp32c6`). On Real Time Async
  it adds, under `# Additional dependencies`, the ones needed by the *handler* files that the app writes afterwards:
  `embassy-sync` if there is an `embedded-channel` *handler* and `embassy-futures` if there are several *Input Handlers*
- On a board (Blocking/Async): `.cargo/config.toml` (target and `probe-rs --chip`), `rust-toolchain.toml` and `build.rs`,
  identical to the ones the app generates

The XML includes `<boundary>`, `<ports>`, `<handlers>` and `<handler-links>` (`formatVersion="2"`) when
there are root ports or *handlers*, so the app opens the open model as is.
