"""
Pydantic data models for the DevsForge AI Orchestrator.

Defines the canonical schema used throughout the system:
- Language / SimulationType enums with valid combinations
- Port, Behavior, Atomic, Coupled model schemas
- Project metadata schema
- DevsForgeProject: the top-level canonical model sent between services
- Chat request/response models for the /chat API

These schemas enforce data validation and serve as the single source of
truth for what constitutes a valid DevsForge project specification.
"""
from __future__ import annotations
from enum import Enum
from typing import Optional
from pydantic import BaseModel, Field


class Language(str, Enum):
    """Supported target programming languages for code generation."""
    JAVA = "Java"
    PYTHON = "Python"
    RUST = "Rust"
    RUST_NO_STD = "Rust No-Std"


class SimulationType(str, Enum):
    """Supported DEVS simulation execution types."""
    SEQUENTIAL = "Sequential"
    PARALLEL = "Parallel"
    REAL_TIME = "Real Time"
    REAL_TIME_ESP32 = "Real Time ESP32-C3"
    REAL_TIME_BLOCKING = "Real Time Blocking"
    REAL_TIME_ASYNC = "Real Time Async"
    REAL_TIME_SIMULATION = "Real Time Simulation"


# Valid simulation types per language. Used by validators.py to check compatibility.
LANGUAGE_SIMULATION_MAP: dict[Language, list[SimulationType]] = {
    Language.JAVA: [SimulationType.SEQUENTIAL, SimulationType.PARALLEL],
    Language.PYTHON: [SimulationType.SEQUENTIAL],
    Language.RUST: [SimulationType.SEQUENTIAL, SimulationType.REAL_TIME, SimulationType.REAL_TIME_ESP32],
    Language.RUST_NO_STD: [SimulationType.REAL_TIME_BLOCKING, SimulationType.REAL_TIME_ASYNC,
                           SimulationType.REAL_TIME_SIMULATION],
}


class TargetBoard(str, Enum):
    """Board of the bare-metal Rust No-Std types (Real Time Blocking / Async)."""
    ESP32_C3 = "ESP32-C3"
    ESP32_C6 = "ESP32-C6"


# Board -> (esp-hal chip feature / probe-rs chip, Rust target). Must match RunSimulation.RUST_NOSTD_BOARDS.
BOARD_INFO: dict[TargetBoard, tuple[str, str]] = {
    TargetBoard.ESP32_C3: ("esp32c3", "riscv32imc-unknown-none-elf"),
    TargetBoard.ESP32_C6: ("esp32c6", "riscv32imac-unknown-none-elf"),
}


class RunMode(str, Enum):
    """What the Run button does for the bare-metal Rust No-Std types."""
    COMPILE = "Compile"
    FLASH = "Flash"
    SIMULATION = "Simulation"


def is_rust_no_std_hardware(language: Language, simulation_type: SimulationType) -> bool:
    """Rust No-Std types that run bare-metal on a board (they use target_board and run_mode)."""
    return language == Language.RUST_NO_STD and simulation_type in (
        SimulationType.REAL_TIME_BLOCKING, SimulationType.REAL_TIME_ASYNC)


# Input/Output Handler kinds (spec Part H.7). Must match Handler.CATALOG in CoupledInterface.js:
# directions, language -> allowed simulation types ("*" = all) and type parameters with their default.
HANDLER_KINDS: dict[str, dict] = {
    "none": {"dirs": ["IN", "OUT"], "targets": "*"},
    "function": {"dirs": ["IN", "OUT"], "targets": "*", "params": {"IN": {"pollPeriodMs": "1"}}},
    "embedded-channel": {"dirs": ["IN"], "targets": {"Rust No-Std": ["Real Time Async"]},
                         "params": {"IN": {"queueSize": "1"}}},
    "callback": {"dirs": ["OUT"], "targets": "*"},
    "mqtt": {"dirs": ["IN", "OUT"], "targets": {"Python": "*", "Rust": ["Real Time"],
                                              "Rust No-Std": ["Real Time Async"]}},
    "tcp": {"dirs": ["IN", "OUT"], "targets": {"Python": "*"}},
    "csv": {"dirs": ["IN", "OUT"], "targets": {"Python": "*", "Rust": "*", "Rust No-Std": ["Real Time Simulation"]},
            "params": {"IN": {"path": "data/{name}.csv"}, "OUT": {"path": "output/{name}.csv"}}},
}


def is_handler_kind_available(kind: str, direction: str, language: Language,
                              simulation_type: SimulationType) -> bool:
    """Same rule as Handler.isKindAvailable in CoupledInterface.js."""
    entry = HANDLER_KINDS.get(kind)
    if not entry or direction not in entry["dirs"]:
        return False
    if entry["targets"] == "*":
        return True
    types = entry["targets"].get(language.value)
    return types == "*" or (isinstance(types, list) and simulation_type.value in types)


class PortSchema(BaseModel):
    """An input or output port on an atomic model."""
    name: str
    type: str = Field(description="IN or OUT")
    data_type: str
    description: str = ""


class TransitionSchema(BaseModel):
    """A state transition in the atomic model's state machine."""
    from_state: str = Field(alias="from")
    to_state: str = Field(alias="to")
    on_input: str = ""
    outputs: list[str] = []
    time_advance: Optional[str] = None

    class Config:
        populate_by_name = True


class BehaviorSchema(BaseModel):
    """State-based behavior definition for an atomic model."""
    states: list[str] = []
    initial_state: str = ""
    transitions: list[TransitionSchema] = []


class AtomicModelSchema(BaseModel):
    """A DEVS atomic model with ports and optional behavior."""
    name: str
    description: str = ""
    input_ports: list[PortSchema] = []
    output_ports: list[PortSchema] = []
    behavior: Optional[BehaviorSchema] = None


class CouplingSchema(BaseModel):
    """A connection between two ports: 'instance.port', or a bare root port name for EIC/EOC."""
    from_instance: str = Field(alias="from")
    to_instance: str = Field(alias="to")

    class Config:
        populate_by_name = True


class InstanceSchema(BaseModel):
    """An instance of an atomic model within a coupled model."""
    instance_name: str
    atomic_ref: str
    description: str = ""


class RootPortSchema(BaseModel):
    """External port of the root coupled model (spec Part H)."""
    name: str
    type: str = Field(description="IN or OUT")
    data_type: str = ""


class HandlerSchema(BaseModel):
    """Input/Output Handler that feeds (IN) or consumes (OUT) root ports."""
    name: str
    direction: str = Field(description="IN or OUT")
    kind: str = ""
    ports: list[str] = Field(default_factory=list, description="Root port names")
    params: dict[str, str] = Field(default_factory=dict)


class CoupledSchema(BaseModel):
    """A DEVS coupled model containing instances and their connections."""
    name: str = "TopModel"
    instances: list[InstanceSchema] = []
    couplings: list[CouplingSchema] = []
    # Open model (spec Part H): root ports with their EIC/EOC in `couplings`, and the handlers
    root_ports: list[RootPortSchema] = []
    handlers: list[HandlerSchema] = []


class ProjectSchema(BaseModel):
    """Project-level metadata: name, language, simulation type."""
    xml_name: str
    code_folder: str
    language: Language
    simulation_type: SimulationType
    description: str = ""
    target_board: TargetBoard = TargetBoard.ESP32_C3
    run_mode: RunMode = RunMode.SIMULATION


class DevsForgeProject(BaseModel):
    """Complete canonical JSON for a DevsForge project."""
    project: ProjectSchema
    atomic_models: list[AtomicModelSchema] = []
    coupled: Optional[CoupledSchema] = None


class ClarificationItem(BaseModel):
    """A validation issue or question the AI needs answered by the user."""
    field: str
    question: str
    context: str = ""


class ExtractionResponse(BaseModel):
    """Response from extraction endpoints (used internally by orchestrator)."""
    success: bool = True
    project: Optional[DevsForgeProject] = None
    clarifications: list[ClarificationItem] = []
    assumptions: list[str] = []
    message: str = ""


# --- Chat-based interaction ---

class ChatMessage(BaseModel):
    """A single message in the conversation (role: user or assistant)."""
    role: str = "user"
    content: str


class ImageAttachment(BaseModel):
    """An image attached to a chat message (base64 encoded)."""
    name: str = ""
    data: str = ""  # base64 data URL
    type: str = "image/png"


class ChatRequest(BaseModel):
    """Request payload for the /chat endpoint."""
    messages: list[ChatMessage]
    session_id: str = "default"
    images: list[ImageAttachment] = []  # Attached diagram images (IBD/STM)


class ChatResponse(BaseModel):
    """Response payload from the /chat endpoint."""
    role: str = "assistant"
    content: str
    project_ready: bool = False
    project: Optional[DevsForgeProject] = None
    clarifications: list[ClarificationItem] = []
