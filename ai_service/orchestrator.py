"""
LangGraph-based conversation orchestrator for the DevsForge AI agent.

Implements a 3-node state graph:
    1. extract_project   - Ask the LLM to extract a DEVS project spec as JSON
    2. validate_and_clarify - Run DEVS validation rules; generate clarification questions
    3. generate_response - Produce a natural-language response (either success or questions)

The main entry point is `process_message(messages, session)` which drives
one full cycle of the graph and returns a result dict.

Key function:
    _parse_raw_to_schema(raw: dict) -> DevsForgeProject
        Converts the raw JSON dict from the LLM into validated Pydantic models.
"""
from __future__ import annotations
import json
import re
import logging
from typing import TypedDict, Annotated
from langgraph.graph import StateGraph, END

logger = logging.getLogger("devsforge.orchestrator")

import llm_client
from schemas import (
    DevsForgeProject, ProjectSchema, AtomicModelSchema, PortSchema,
    BehaviorSchema, TransitionSchema, CoupledSchema, InstanceSchema,
    CouplingSchema, ClarificationItem, Language, SimulationType,
    LANGUAGE_SIMULATION_MAP, TargetBoard, RunMode, RootPortSchema, HandlerSchema
)
from validators import (
    validate_project, complete_couplings, complete_open_couplings, fix_reversed_couplings, normalize_names,
)


SYSTEM_PROMPT = """You are an expert DEVS (Discrete Event System Specification) modeling assistant for DevsForge.
Your job is to help users create complete DEVS simulation projects by extracting:
1. Atomic models with their ports (input/output) and data types
2. Behavior (states, transitions, events) for each atomic model
3. Project settings (name, language, simulation type)

CRITICAL RULES:
- Always respond in the SAME LANGUAGE the user writes in.
- Extract ALL information from the ENTIRE conversation, not just the last message.
- NEVER ask for information the user already provided in previous messages.
- If the user already stated the language, project name, or models, USE that information.
- When the user describes multiple atomic models, extract ALL of them, not just one.
- If port data types are not specified, use sensible defaults: "Job" for job-based models, "int" for counters, "str" for messages.
- Port names should follow language conventions (camelCase for Java, snake_case for Python/Rust).
- Be concise and focused on DEVS modeling.
- If the user says to use the same name for project and code folder, apply it to both fields.

SYSML IMAGE INTERPRETATION RULES (IBD and STM diagrams):
When the user provides SysML diagrams as images, follow these rules STRICTLY:

1. IBD (Internal Block Diagram) notation:
   - Port labels follow the format "name:Type" or "name : Type" (e.g., "i_stop:Bool" means port name="i_stop", data_type="Bool")
   - If only ":Type" is shown (e.g., ":Job"), the port has no explicit name — generate an appropriate name based on direction (i_port0, o_port0, etc.)
   - Block names in the IBD are the ATOMIC MODEL names (e.g., "Generator", "Processor", "Transducer")
   - Instance names in the coupled model MUST be the atomic model name in lowercase (e.g., atomic "Generator" → instance "generator", NOT "generator_inst")
   - Lines connecting ports represent couplings — extract ALL visible connections
   - The diagram title (e.g., "ibd Gpt") indicates the coupled model name

2. STM (State Machine Diagram) notation:
   - The diagram title (e.g., "stm Generator") identifies which atomic model this behavior belongs to
   - States are shown as rounded rectangles with names (e.g., "active", "passive", "idle", "busy")
   - The filled black circle (●) is the initial pseudostate — the arrow from it points to the initial state
   - Transition labels follow the format: "trigger [guard] / action"
     - "δint" or "deltint" = internal transition (on_input should be empty)
     - "δext" or "deltext" = external transition (on_input = the port name in the guard)
     - Guard like "[i_stop = True]" means on_input = "i_stop"
     - Guard like "[i_in = Job]" means on_input = "i_in"
   - Self-transitions (loops back to same state) are valid transitions
   - Notes attached to states (dashed lines) show state variables (σ, lambda output)
   - "λ: port ← value" indicates the output function for that state
   - "σ = value" indicates the time advance for that state

3. Port name extraction priority:
   - ALWAYS use the EXACT port names shown in the IBD diagram
   - If the STM references a port name (e.g., "i_stop" in a guard), it MUST match the IBD port name
   - Do NOT invent new names — use exactly what is shown in the diagrams
   - Port names like "i_stop", "o_out", "i_in", "i_arrived", "i_solved" must be preserved as-is

4. Connection extraction from IBD:
   - Trace EVERY line from source port to destination port
   - A single output port may connect to MULTIPLE input ports (fan-out)
   - Express connections as: "source_instance.port_name" → "target_instance.port_name"
   - Do NOT omit any connections visible in the diagram

AVAILABLE LANGUAGES AND SIMULATION TYPES:
- Java: Sequential, Parallel
- Python: Sequential
- Rust: Sequential, Real Time, Real Time ESP32-C3
- Rust No-Std: Real Time Blocking, Real Time Async, Real Time Simulation

DEFAULT BEHAVIORS (use if user doesn't specify):
- If language is Python, simulation_type is always "Sequential".
- For Rust No-Std, "Real Time Blocking" and "Real Time Async" run bare-metal on a board,
  while "Real Time Simulation" runs on the host PC and needs no hardware.
- Boards (target_board, only for Rust No-Std Real Time Blocking/Async): "ESP32-C3" (default,
  ESP32-C3-DevKitC-RUST-1) or "ESP32-C6" (ESP32-C6-DevKitC-1 / DevKitM-1).
- run_mode (only for Rust No-Std Real Time Blocking/Async): "Simulation" (default: build, flash and run
  with the RTT monitor), "Flash" (build and flash, the program keeps running without monitor) or "Compile".
- If no data type given for ports, use "Job" as default.
- If user mentions a GPT-like model, assume Generator produces jobs, Processor processes them, Transducer monitors.

OPEN MODELS: ROOT PORTS AND INPUT/OUTPUT HANDLERS (HIL, sensors, actuators, files...):
- When data comes from OUTSIDE the model (a sensor, a file, a network) or goes OUTSIDE (an actuator, a log),
  the root coupled model gets external ports (root_ports) and Input/Output Handlers.
- EIC (external input coupling): {"from": "<root_port>", "to": "<instance>.<port>"} (bare root port name as source).
- EOC (external output coupling): {"from": "<instance>.<port>", "to": "<root_port>"} (bare root port name as target).
- Root port names usually match the instance port they connect to (e.g. "i_q", "o_torque").
- Every root port needs its coupling: an EIC for each IN root port and an EOC for each OUT root port.
  Input ports fed by a handler are NOT also connected to other instances.
- Each handler has a name (snake_case, e.g. "imu_in", "motor_out"), a direction (IN feeds IN root ports,
  OUT consumes OUT root ports), a kind and the list of root ports it owns. One handler per root port.
- Handler kinds:
  - IN: "function" (all), "embedded-channel" (Rust No-Std Real Time Async: sensor task + queue),
    "csv" (replay; Python, Rust, Rust No-Std Real Time Simulation), "mqtt", "tcp" (Python), "none".
  - OUT: "callback" (all, one call per output value), "function" (all), "csv" (log), "mqtt", "tcp", "none".
  - In Rust No-Std, "mqtt" can be chosen for Real Time Async but DevsForge does not generate code for it yet:
    use it only if the user asks for MQTT; otherwise use "function" or "embedded-channel" (inputs) / "callback" (outputs).
- Do NOT add root ports or handlers for closed models where every port is connected between instances.
"""

EXTRACTION_PROMPT = """Based on the ENTIRE conversation so far (all messages and images), extract a complete DEVS project specification as JSON.

IMPORTANT:
- Look at ALL messages in the conversation, not just the last one.
- The user may have provided the project name, language, models, and ports across MULTIPLE messages.
- Extract EVERY atomic model the user mentioned, even if described briefly.
- If the user said the project name and code folder are the same, use the same value for both.
- If port data types were not explicitly stated, infer reasonable defaults (e.g., "Job" for a generator/processor pattern).
- Do NOT leave atomic_models empty if the user described models in the conversation.

IMAGE EXTRACTION RULES (CRITICAL):
- If the user provided IBD/STM diagram images, extract port names EXACTLY as shown in the images.
- Port labels in IBD use "name:Type" notation (e.g., "i_stop:Bool" → name="i_stop", data_type="Bool").
- If only ":Type" is shown, generate a name (e.g., "i_port0" for input, "o_port0" for output).
- Instance names MUST be the atomic model name in lowercase (e.g., "Generator" → instance "generator", NOT "generator_inst").
- Extract ALL connections visible in the IBD — trace every line from output to input port.
- A single output may fan-out to multiple inputs — include ALL such connections.
- From STM diagrams: extract states, initial_state, and transitions with correct on_input port names.
- For transitions labeled "δext [port = value] / action": on_input = the port name from the guard.
- For transitions labeled "δint [...]" or without a port guard: on_input = "" (internal transition).

Return ONLY valid JSON with this structure:
{
  "project": {
    "xml_name": "project name for XML file (without .xml extension)",
    "code_folder": "folder name for generated code files",
    "language": "Java|Python|Rust|Rust No-Std",
    "simulation_type": "Sequential|Parallel|Real Time|Real Time ESP32-C3|Real Time Blocking|Real Time Async|Real Time Simulation",
    "target_board": "ESP32-C3|ESP32-C6 (Rust No-Std Real Time Blocking/Async only, default ESP32-C3)",
    "run_mode": "Simulation|Flash|Compile (Rust No-Std Real Time Blocking/Async only, default Simulation)",
    "description": "brief project description"
  },
  "atomic_models": [
    {
      "name": "ModelName",
      "description": "what this model does",
      "input_ports": [{"name": "port_name", "type": "IN", "data_type": "DataType", "description": ""}],
      "output_ports": [{"name": "port_name", "type": "OUT", "data_type": "DataType", "description": ""}],
      "behavior": {
        "states": ["state1", "state2"],
        "initial_state": "state1",
        "transitions": [{"from": "state1", "to": "state2", "on_input": "event", "outputs": ["port"]}]
      }
    }
  ],
  "coupled": {
    "name": "TopModel",
    "instances": [{"instance_name": "inst1", "atomic_ref": "ModelName", "description": ""}],
    "couplings": [{"from": "inst1.out_port", "to": "inst2.in_port"}, {"from": "root_in", "to": "inst1.in_port"}, {"from": "inst2.out_port", "to": "root_out"}],
    "root_ports": [{"name": "root_in", "type": "IN", "data_type": "DataType"}, {"name": "root_out", "type": "OUT", "data_type": "DataType"}],
    "handlers": [{"name": "sensor_in", "direction": "IN", "kind": "function", "ports": ["root_in"], "params": {}}, {"name": "actuator_out", "direction": "OUT", "kind": "callback", "ports": ["root_out"], "params": {}}]
  }
}

REMEMBER: Extract ALL models mentioned. If the user described Generator, Processor, and Transducer, include ALL THREE.
root_ports and handlers are only for open models (external inputs/outputs); otherwise leave them as [].
If you cannot determine a field, use empty string "" or empty array [].
Do NOT invent data that is not in the conversation, but DO use reasonable defaults for missing data types."""


class AgentState(TypedDict):
    """State for the LangGraph agent."""
    messages: list[dict]  # Conversation history
    project: dict | None  # Extracted project (raw dict)
    clarifications: list[dict]  # Pending questions
    is_complete: bool  # Whether project is ready to generate
    response: str  # Last assistant response
    images: list[str]  # Base64-encoded images from session


async def extract_project(state: AgentState) -> AgentState:
    """Extract project specification from conversation.

    Uses a 2-step process when images are present:
      Step 1: Vision model describes the diagrams (no JSON constraint)
      Step 2: Text model extracts structured JSON from the description
    """
    messages = state["messages"]
    session_images = state.get("images", []) or []

    # Build conversation context
    conversation_text = "\n".join(
        f"{m['role']}: {m['content']}" for m in messages
    )

    # STEP 1: If images are present, use vision model to describe them
    # Multi-pass approach for maximum extraction quality:
    #   Pass 1 (IBD): Extract blocks and ports only (simpler task)
    #   Pass 2 (IBD): Extract connections using the blocks/ports found in Pass 1
    #   Pass 3 (STMs): Extract states and transitions per model
    image_description = ""
    if session_images:
        descriptions = []

        # ── IBD analysis (first image) ─────────────────────────────
        ibd_pass1_prompt = """Look at this SysML Internal Block Diagram (IBD).

STEP 1 — Read only the BLOCKS and PORT LABELS. Ignore the lines/connections for now.

For each large rectangle (block), read:
- The BLOCK NAME (bold text in the center, e.g. "Generator", "Processor", "Transducer")
- The PORT LABELS near the small squares on its edges
  - Ports on the LEFT edge are INPUTS
  - Ports on the RIGHT edge are OUTPUTS
  - Labels have format "name:Type" or "name : Type"

Also read the diagram title in the top-left corner (starts with "ibd").

Format EXACTLY like this:
TITLE: ibd [name]
BLOCK: [BlockName]
  IN: [port_name]:[DataType]
  OUT: [port_name]:[DataType]
BLOCK: [BlockName]
  IN: [port_name]:[DataType]
  OUT: [port_name]:[DataType]

Read EVERY label exactly as written. List ALL blocks and ALL ports."""

        ibd_pass2_template = """Look at this SysML Internal Block Diagram (IBD) again.

I already identified these blocks and ports:
{blocks_summary}

Now I need you to trace the CONNECTION LINES between ports.

For EACH output port listed above, follow the line(s) leaving it and identify where each line ends (which input port on which block it connects to).

IMPORTANT:
- One output port can have MULTIPLE lines going to different input ports (this is called fan-out)
- Lines may cross over each other — each line is a separate connection
- Lines may bend at right angles or curve — follow them to their endpoint
- Count the TOTAL number of connection lines in the diagram

Format EXACTLY like this:
TOTAL CONNECTIONS: [number]
CONNECTION: [SourceBlock].[output_port] -> [TargetBlock].[input_port]
CONNECTION: [SourceBlock].[output_port] -> [TargetBlock].[input_port]

List EVERY connection. Do not skip any lines."""

        stm_prompt = """Look at this SysML State Machine Diagram (STM).

Read ALL text in the diagram:
1. The diagram title (top-left, starts with "stm") — this tells you which model this is for
2. Each STATE name (inside rounded rectangles, e.g. "active", "passive", "idle", "busy", "done")
3. The INITIAL STATE — the state with an arrow from the filled black circle (●)
4. Each TRANSITION label on arrows between states:
   - "δint" or "δext" indicates internal or external transition
   - Text in brackets [...] is the guard/condition
   - Text after "/" is the action
   - Self-loops (arrow from a state back to itself) are valid transitions
5. NOTES in dashed boxes: read σ (sigma/time advance) and λ (lambda/output) values

Format EXACTLY like this:
TITLE: stm [ModelName]
STATES: [state1], [state2]
INITIAL: [state_name]
TRANSITION: [from_state] -> [to_state] | trigger [guard] / action
NOTE on [state_name]: σ = [value], λ: [port] ← [value]

Read ALL text exactly as written. Include Greek letters (δ, σ, λ) and symbols (←, ∞)."""

        # Process first image as IBD with two passes
        if session_images:
            ibd_img = session_images[0]

            # Pass 1: Blocks and ports
            try:
                ibd_blocks = await llm_client.chat_vision(
                    [{"role": "user", "content": ibd_pass1_prompt}],
                    images=[ibd_img],
                    system=""
                )
                logger.info("IBD Pass 1 (blocks/ports):\n%s", ibd_blocks)
                descriptions.append(f"--- IBD Pass 1 (blocks and ports) ---\n{ibd_blocks}")
            except Exception as e:
                logger.error("IBD Pass 1 failed: %s", e)
                ibd_blocks = ""
                descriptions.append(f"--- IBD Pass 1 (failed: {e}) ---")

            # Pass 2: Connections (using blocks/ports from Pass 1 as context)
            if ibd_blocks:
                ibd_pass2_prompt = ibd_pass2_template.format(blocks_summary=ibd_blocks)
                try:
                    ibd_connections = await llm_client.chat_vision(
                        [{"role": "user", "content": ibd_pass2_prompt}],
                        images=[ibd_img],
                        system=""
                    )
                    logger.info("IBD Pass 2 (connections):\n%s", ibd_connections)
                    descriptions.append(f"--- IBD Pass 2 (connections) ---\n{ibd_connections}")
                except Exception as e:
                    logger.error("IBD Pass 2 failed: %s", e)
                    descriptions.append(f"--- IBD Pass 2 (connections failed: {e}) ---")

        # Process remaining images as STMs
        for idx in range(1, len(session_images)):
            img = session_images[idx]
            try:
                stm_desc = await llm_client.chat_vision(
                    [{"role": "user", "content": stm_prompt}],
                    images=[img],
                    system=""
                )
                logger.info("STM Image %d:\n%s", idx + 1, stm_desc)
                descriptions.append(f"--- STM Image {idx + 1} ---\n{stm_desc}")
            except Exception as e:
                logger.error("STM Image %d failed: %s", idx + 1, e)
                descriptions.append(f"--- STM Image {idx + 1} (failed: {e}) ---")

        image_description = "\n\n".join(descriptions)

    # STEP 2: Extract JSON using text model (with image description if available)
    extra_context = ""
    if image_description:
        # Cross-validate: extract port names from STM descriptions to verify IBD accuracy
        stm_port_hints = _extract_port_hints_from_stms(image_description)
        cross_validation = ""
        if stm_port_hints:
            cross_validation = f"""

CROSS-VALIDATION FROM STM DIAGRAMS:
The following port names were referenced in the STM transition guards/actions.
Use these to VERIFY which ports belong to which model:
{stm_port_hints}
If the IBD analysis assigned a port to the wrong model, correct it using these STM references.
"""

        extra_context = f"""

IMAGE ANALYSIS (extracted from the user's attached IBD/STM diagrams by a vision model):
---
{image_description}
---
{cross_validation}
CRITICAL INSTRUCTIONS FOR JSON EXTRACTION:
- Use the port names, states, and connections EXACTLY as described in the image analysis above.
- The IBD section shows blocks (atomic models), their ports with "name:Type" format, and connections.
- The STM sections show states and transitions for each atomic model.
- Instance names in the coupled model must be the atomic name in lowercase (Generator -> generator).
- Extract ALL connections listed - do not omit any.
- If the image analysis mentions "IN:" ports, those are input_ports. "OUT:" are output_ports.
- If image analysis failed or is unclear, infer from the user's text description and data types mentioned.

TEXT OVERRIDES IMAGE (CRITICAL):
- If the user provided PORT DEFINITIONS in their text message (e.g., "puertos: i_stop bool IN, o_out Job OUT"),
  those definitions are AUTHORITATIVE and override any conflicting ports from image analysis.
- Each port belongs ONLY to the model the user assigned it to in text.
- If the user states there are N connections, the couplings array MUST have exactly N entries.
- Use port data types to infer connections: output ports connect to input ports of the SAME data type on OTHER instances.

WHICH BLOCKS ARE ATOMIC MODELS (CRITICAL):
- If the user names the atomic models (e.g. "los modelos atómicos son los bloques DT y CCU"), ONLY those become
  atomic_models and instances. Every other block in the image (outer containers such as "Simulación" or
  "Sistema Real", environment or external-system blocks such as "PT", and the small "I"/"O" boundary
  blocks) is NOT a model: do not create an atomic model or an instance for it.
- Ports and connections of the ignored blocks are not lost: a connection between a named atomic model and an ignored
  block is an external port of the coupled model (root port + EIC/EOC); connections that pass through ignored
  blocks only link the same named models to each other or to the outside.
- Every instance's atomic_ref MUST match the name of an entry in atomic_models.

CONNECTION INFERENCE (when image analysis is incomplete):
- If the user states there should be N connections but the image analysis shows fewer, infer the missing ones.
- Rule: For each output port, find ALL compatible input ports (same data_type) on OTHER instances.
- A single output port CAN connect to multiple input ports (fan-out).
- Example: if generator.o_out is type Job, and both processor.i_in and transducer.i_arrived are type Job,
  then generator.o_out connects to BOTH.
"""

    extraction_message = f"""/no_think
Extract the DEVS project from this conversation and return ONLY a valid JSON object.

CONVERSATION:
{conversation_text}
{extra_context}
---
{EXTRACTION_PROMPT}"""

    chat_messages = [{"role": "user", "content": extraction_message}]

    try:
        raw_project = await llm_client.chat_json(chat_messages, system=SYSTEM_PROMPT)
        # Verify it has meaningful content (not an error response from the model)
        if isinstance(raw_project, dict) and "error" in raw_project and len(raw_project) == 1:
            logger.warning("Extraction returned an error object: %r", raw_project)
            state["project"] = None
        else:
            state["project"] = raw_project
    except Exception as e:
        logger.exception("Project extraction failed")
        state["project"] = None
        state["response"] = f"Error extracting project: {str(e)}"

    return state


async def validate_and_clarify(state: AgentState) -> AgentState:
    """Validate extracted project and generate clarification questions."""
    raw_project = state["project"]
    if not raw_project:
        state["clarifications"] = [{
            "field": "input",
            "question": "I couldn't understand the project description. Could you describe the DEVS simulation you want to create? Include the atomic models, their ports, and behavior.",
            "context": ""
        }]
        state["is_complete"] = False
        return state

    try:
        # Parse into schema for validation
        project = _parse_raw_to_schema(raw_project)

        # Extract expected connection count from user messages
        expected_connections = _extract_connection_count(state["messages"])

        # Open models: EIC/EOC of the root ports first, so inputs fed from outside are not wired between instances
        normalize_names(project)
        fix_reversed_couplings(project)
        complete_open_couplings(project)

        # Complete missing couplings using type-based inference
        complete_couplings(project, expected_connections)

        issues = validate_project(project)

        # Update raw project with the completed couplings, root ports and names fixed by validation
        if project.coupled and project.coupled.couplings:
            if "coupled" not in raw_project:
                raw_project["coupled"] = {}
            raw_project["coupled"]["name"] = project.coupled.name
            raw_project["coupled"]["couplings"] = [
                {"from": c.from_instance, "to": c.to_instance}
                for c in project.coupled.couplings
            ]
            raw_project["coupled"]["root_ports"] = [
                {"name": p.name, "type": p.type, "data_type": p.data_type}
                for p in project.coupled.root_ports
            ]
            state["project"] = raw_project

        if issues:
            state["clarifications"] = [i.model_dump() for i in issues]
            state["is_complete"] = False
        else:
            state["clarifications"] = []
            state["is_complete"] = True
    except Exception as e:
        logger.exception("Project structure parsing failed; raw project: %.1500s", raw_project)
        state["clarifications"] = [{
            "field": "parsing",
            "question": f"I had trouble understanding the project structure. Could you clarify: {str(e)}",
            "context": ""
        }]
        state["is_complete"] = False

    return state


async def generate_response(state: AgentState) -> AgentState:
    """Generate natural language response based on state."""
    messages = state["messages"]
    clarifications = state["clarifications"]

    if state["is_complete"]:
        state["response"] = "✅ I have all the information needed to generate your DevsForge project. The project specification is complete and validated."
        return state

    if clarifications:
        # Build a response asking for missing information
        questions_text = "\n".join(
            f"- **{c.get('field', '')}**: {c['question']}"
            for c in clarifications[:5]  # Limit to 5 questions at a time
        )

        # Use LLM to make the response more natural
        prompt = f"""Based on the user's input, I need to ask clarification questions.
The user wrote in their last message: "{messages[-1]['content'] if messages else ''}"

I need answers for:
{questions_text}

Generate a friendly, concise response in the SAME LANGUAGE as the user, asking these questions naturally.
Do NOT add information not in the questions. Keep it focused and practical."""

        try:
            response = await llm_client.generate(prompt, system=SYSTEM_PROMPT)
            state["response"] = response
        except Exception:
            state["response"] = f"I need some additional information:\n{questions_text}"
    else:
        state["response"] = "Could you describe the DEVS simulation you want to create?"

    return state


def _split_arrow(text: str) -> tuple[str, str] | None:
    """('a', 'b') for 'a -> b' (or 'a → b'), else None."""
    parts = re.split(r"\s*(?:->|→)\s*", text.strip(), maxsplit=1)
    return (parts[0].strip(), parts[1].strip()) if len(parts) == 2 and parts[0] and parts[1] else None


def _port_from_text(text: str) -> dict:
    name, _, dtype = text.partition(":")
    return {"name": name.strip(), "data_type": dtype.strip()}


def _arrow_from_text(text: str) -> dict | None:
    pair = _split_arrow(text)
    return {"from": pair[0], "to": pair[1]} if pair else None


def _dicts(items, from_text=None) -> list[dict]:
    """Items of a list the LLM may have written as text: dicts as they are, strings through from_text, others dropped."""
    out = []
    for it in items or []:
        if isinstance(it, dict):
            out.append(it)
        elif isinstance(it, str) and from_text:
            d = from_text(it)
            if d:
                out.append(d)
    return out


def _parse_raw_to_schema(raw: dict) -> DevsForgeProject:
    """Parse raw JSON dict into DevsForgeProject schema."""
    project_data = raw.get("project") if isinstance(raw.get("project"), dict) else {}
    atomic_models_data = _dicts(raw.get("atomic_models"))
    coupled_data = raw.get("coupled") if isinstance(raw.get("coupled"), dict) else None

    # Parse project
    lang_str = project_data.get("language", "Python")
    try:
        language = Language(lang_str)
    except ValueError:
        language = Language.PYTHON

    sim_str = project_data.get("simulation_type", "Sequential")
    try:
        sim_type = SimulationType(sim_str)
    except ValueError:
        sim_type = SimulationType.SEQUENTIAL

    project_schema = ProjectSchema(
        xml_name=project_data.get("xml_name", ""),
        code_folder=project_data.get("code_folder", ""),
        language=language,
        simulation_type=sim_type,
        description=project_data.get("description", ""),
        target_board=_parse_enum(TargetBoard, project_data.get("target_board"), TargetBoard.ESP32_C3),
        run_mode=_parse_enum(RunMode, project_data.get("run_mode"), RunMode.SIMULATION)
    )

    # Parse atomic models
    atomic_models = []
    for am_data in atomic_models_data:
        input_ports = [
            PortSchema(name=p.get("name", ""), type="IN", data_type=p.get("data_type", ""), description=p.get("description", ""))
            for p in _dicts(am_data.get("input_ports"), _port_from_text)
        ]
        output_ports = [
            PortSchema(name=p.get("name", ""), type="OUT", data_type=p.get("data_type", ""), description=p.get("description", ""))
            for p in _dicts(am_data.get("output_ports"), _port_from_text)
        ]

        behavior = None
        beh_data = am_data.get("behavior")
        if isinstance(beh_data, dict) and beh_data.get("states"):
            transitions = []
            for t in _dicts(beh_data.get("transitions"), _arrow_from_text):
                transitions.append(TransitionSchema(
                    **{"from": t.get("from", ""), "to": t.get("to", ""),
                       "on_input": t.get("on_input", ""), "outputs": t.get("outputs", [])}
                ))
            behavior = BehaviorSchema(
                states=[str(s) for s in beh_data.get("states", [])],
                initial_state=beh_data.get("initial_state", ""),
                transitions=transitions
            )

        atomic_models.append(AtomicModelSchema(
            name=am_data.get("name", ""),
            description=am_data.get("description", ""),
            input_ports=input_ports,
            output_ports=output_ports,
            behavior=behavior
        ))

    # Parse coupled
    coupled = None
    if coupled_data:
        instances = [
            InstanceSchema(
                instance_name=i.get("instance_name", ""),
                atomic_ref=i.get("atomic_ref", ""),
                description=i.get("description", "")
            )
            for i in _dicts(coupled_data.get("instances"))
        ]
        couplings = [
            CouplingSchema(**{"from": c.get("from", ""), "to": c.get("to", "")})
            for c in _dicts(coupled_data.get("couplings"), _arrow_from_text)
        ]
        root_ports = [
            RootPortSchema(name=p.get("name", ""), type="OUT" if str(p.get("type", "IN")).upper() == "OUT" else "IN",
                           data_type=p.get("data_type", "") or "")
            for p in _dicts(coupled_data.get("root_ports"), _port_from_text) if p.get("name")
        ]
        handlers = [
            HandlerSchema(name=h.get("name", ""), direction=str(h.get("direction", "IN")).upper(),
                          kind=h.get("kind", "") or "", ports=[str(p) for p in h.get("ports", []) or []],
                          params={str(k): str(v) for k, v in (h.get("params") or {}).items()})
            for h in _dicts(coupled_data.get("handlers")) if h.get("name")
        ]
        coupled = CoupledSchema(
            name=coupled_data.get("name", "TopModel"),
            instances=instances,
            couplings=couplings,
            root_ports=root_ports,
            handlers=handlers
        )

    return DevsForgeProject(
        project=project_schema,
        atomic_models=atomic_models,
        coupled=coupled
    )


def _parse_enum(enum_cls, value, default):
    """Enum member for `value`, or `default` when it is missing or unknown."""
    try:
        return enum_cls(value) if value else default
    except ValueError:
        return default


def _extract_connection_count(messages: list[dict]) -> int | None:
    """Extract the expected number of connections from user messages.

    Looks for patterns like "4 conexiones", "4 connections", "con 4 conexiones", etc.
    Returns None if no explicit count is found.
    """
    for msg in messages:
        if msg.get("role") != "user":
            continue
        content = msg.get("content", "")
        # Match patterns like "4 conexiones", "4 connections", "con 4 conexiones"
        match = re.search(r'(\d+)\s+conex?i[oó]n(?:es)?|(\d+)\s+connections?|(\d+)\s+couplings?', content, re.IGNORECASE)
        if match:
            count_str = match.group(1) or match.group(2) or match.group(3)
            return int(count_str)
    return None


def _extract_port_hints_from_stms(image_description: str) -> str:
    """Extract port name references from STM descriptions for cross-validation.

    STM transition guards like "δext [i_stop = True]" tell us that port "i_stop"
    belongs to the model named in the STM title. This helps correct IBD misattributions.
    """
    hints = []
    current_model = None

    for line in image_description.split("\n"):
        line_stripped = line.strip()

        # Detect STM title: "TITLE: stm Generator" or "stm Generator"
        title_match = re.search(r'(?:TITLE:\s*)?stm\s+(\w+)', line_stripped, re.IGNORECASE)
        if title_match:
            current_model = title_match.group(1)
            continue

        if not current_model:
            continue

        # Extract port names from transition guards: [i_stop = True], [i_in = Job], etc.
        port_matches = re.findall(r'\[(i_\w+|o_\w+)\s*[=≥<>!]', line_stripped)
        for port_name in port_matches:
            hints.append(f"- Port '{port_name}' is used in STM of '{current_model}' → belongs to {current_model}")

        # Extract port names from lambda outputs: λ: o_out ← value
        lambda_match = re.search(r'[λlambda]:\s*(o_\w+)', line_stripped)
        if lambda_match:
            port_name = lambda_match.group(1)
            hints.append(f"- Port '{port_name}' has lambda output in STM of '{current_model}' → belongs to {current_model}")

    return "\n".join(hints) if hints else ""


# ============================================================
# PUBLIC API
# ============================================================

async def process_message(messages: list[dict], session_data: dict | None = None) -> dict:
    """Process a user message through the orchestration pipeline.

    Returns dict with: response, project_ready, project, clarifications
    """
    state: AgentState = {
        "messages": messages,
        "project": session_data.get("project") if session_data else None,
        "clarifications": [],
        "is_complete": False,
        "response": "",
        "images": session_data.get("image_data", []) if session_data else [],
    }

    # Step 1: Extract project from conversation
    state = await extract_project(state)

    # Step 2: Validate and find gaps
    state = await validate_and_clarify(state)

    # Step 3: Generate natural language response
    state = await generate_response(state)

    return {
        "response": state["response"],
        "project_ready": state["is_complete"],
        "project": state["project"],
        "clarifications": state["clarifications"],
    }
