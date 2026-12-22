"""
Source code generator for DevsForge DEVS simulation projects.

Generates complete, compilable/runnable source files for all 4 supported
language targets from a validated DevsForgeProject schema:

    - Java:       xDEVS library (es.ucm.gpd.xdevs), PascalCase naming
    - Python:     xdevs.py library, snake_case naming
    - Rust:       xdevs.rs library (std), snake_case naming
    - Rust No-Std: xdevs_no_std.rs with component!() macro, bare-metal ESP32-C3 / ESP32-C6

Each generator produces:
    - One atomic model file + one implementation file per atomic model
    - One simulation entry point (main/simulation file)
    - Build configuration (Cargo.toml for Rust variants)

Main function:
    generate_code_files(project: DevsForgeProject) -> dict[str, str]
        Returns {relative_path: file_content} for all generated files.
"""
from __future__ import annotations
import os
import re
from schemas import DevsForgeProject, Language, SimulationType, BOARD_INFO, is_rust_no_std_hardware
from xml_generator import build_simulation_class_name


def generate_code_files(project: DevsForgeProject) -> dict[str, str]:
    """Generate all source code files for a DEVS project.

    Dispatches to the appropriate language-specific generator based on
    project.project.language.

    Args:
        project: A validated DevsForgeProject schema.

    Returns:
        Dictionary mapping relative file paths to their content.
        Example: {"src/generator.rs": "use xdevs::...", "Cargo.toml": "..."}
    """
    lang = project.project.language
    files: dict[str, str] = {}

    if lang == Language.JAVA:
        files = _generate_java(project)
    elif lang == Language.PYTHON:
        files = _generate_python(project)
    elif lang == Language.RUST:
        files = _generate_rust(project)
    elif lang == Language.RUST_NO_STD:
        files = _generate_rust_no_std(project)

    return files


def _to_snake_case(name: str) -> str:
    """Convert PascalCase/CamelCase to snake_case. Used for Python/Rust naming."""
    return re.sub(r'(?<!^)(?=[A-Z])', '_', name).lower()


def _simulation_names(project: DevsForgeProject) -> tuple[str, str]:
    """(PascalCase class, snake_case file) of the simulation.

    The class is the XML className; the file uses RunSimulation.#convertClassNameToSnakeCase,
    so the app finds the generated file whatever the code folder looks like.
    """
    pascal = build_simulation_class_name(project)
    snake = re.sub(r'([A-Z])', r'_\1', pascal).lower()
    return pascal, snake[1:] if snake.startswith('_') else snake


def _to_camel_case(name: str) -> str:
    """Convert PascalCase to camelCase. Used for Java variable naming."""
    if not name:
        return name
    return name[0].lower() + name[1:]


# ============================================================
# JAVA - generates xDEVS Java classes
# Produces: {ModelName}.java, {ModelName}Imp.java, {SimName}.java, Job.java
# ============================================================

def _generate_java(project: DevsForgeProject) -> dict[str, str]:
    files = {}

    # Collect data types for Java type file generation
    data_types: set[str] = set()
    for atomic in project.atomic_models:
        for p in atomic.input_ports + atomic.output_ports:
            dt = p.data_type.strip()
            if dt and dt.lower() not in ("boolean", "bool", "int", "integer", "float", "double", "string", "str", ""):
                data_types.add(dt)

    # Generate data type files
    for dt in data_types:
        files[f"{dt}.java"] = _java_data_type(dt)

    for atomic in project.atomic_models:
        # Main atomic class
        files[f"{atomic.name}.java"] = _java_atomic(atomic, project)
        # Implementation class
        files[f"{atomic.name}Imp.java"] = _java_imp(atomic, project)

    # Simulation file - same name as the XML className
    sim_name = _simulation_names(project)[0]
    files[f"{sim_name}.java"] = _java_simulation(project, sim_name)

    return files


def _java_data_type(type_name: str) -> str:
    """Generate a Java data type class (e.g., Job.java)."""
    return f"""import java.io.Serializable;

public class {type_name} implements Serializable {{
    protected String id;
    protected double time;

    public {type_name}(String name) {{
        this.id = name;
        this.time = 0.0;
    }}

    public String getId() {{ return id; }}
    public void setId(String id) {{ this.id = id; }}
    public double getTime() {{ return time; }}
    public void setTime(double time) {{ this.time = time; }}

    @Override
    public String toString() {{
        return id;
    }}
}}
"""


def _to_java_port_name(port_name: str) -> str:
    """Convert snake_case port name to camelCase for Java (i_stop -> iStop)."""
    parts = port_name.split("_")
    if len(parts) <= 1:
        return port_name
    return parts[0] + "".join(p.capitalize() for p in parts[1:])


def _java_atomic(atomic, project: DevsForgeProject) -> str:
    in_ports = atomic.input_ports
    out_ports = atomic.output_ports

    # Detect pattern
    custom_in = [p for p in in_ports if p.data_type.lower() not in ("boolean", "bool", "int", "float", "double", "string")]
    custom_out = [p for p in out_ports if p.data_type.lower() not in ("boolean", "bool", "int", "float", "double", "string")]
    common = set(p.data_type for p in custom_in) & set(p.data_type for p in custom_out)

    if common:
        pattern = "processor"
    elif custom_out and not custom_in:
        pattern = "generator"
    elif len(in_ports) >= 2 and not custom_out:
        pattern = "monitor"
    else:
        pattern = "generic"

    needs_time = _model_needs_time_param(atomic)

    port_declarations = ""
    port_inits = ""

    for p in in_ports:
        java_name = _to_java_port_name(p.name)
        java_type = _java_type_map(p.data_type)
        port_declarations += f"    protected Port<{java_type}> {java_name} = new Port<>(\"{java_name}\");\n"
        port_inits += f"        super.addInPort({java_name});\n"

    for p in out_ports:
        java_name = _to_java_port_name(p.name)
        java_type = _java_type_map(p.data_type)
        port_declarations += f"    protected Port<{java_type}> {java_name} = new Port<>(\"{java_name}\");\n"
        port_inits += f"        super.addOutPort({java_name});\n"

    imp_var = f"{_to_camel_case(atomic.name)}Imp"

    # State variables and constructor based on pattern
    state_vars = ""
    constructor_params = "String name"
    constructor_body = ""
    init_body = "        super.passivate();"

    if needs_time:
        constructor_params = "String name, double time"
        time_field = "genT" if pattern == "generator" else "procT" if pattern == "processor" else "obsT"
        state_vars += f"    protected double {time_field};\n"
        constructor_body += f"        this.{time_field} = time;\n"

        if atomic.behavior and atomic.behavior.initial_state:
            initial = atomic.behavior.initial_state.lower()
            if initial in ("active", "busy"):
                init_body = f"        super.holdIn(\"active\", this.{time_field});"

    if pattern == "generator":
        state_vars += "    protected int jobCounter = 1;\n"
    elif pattern == "processor" and custom_in:
        java_type = _java_type_map(custom_in[0].data_type)
        state_vars += f"    protected {java_type} currentJob;\n"
    elif pattern == "monitor":
        state_vars += "    protected double clock = 0;\n"

    return f"""import xdevs.core.modeling.Atomic;
import xdevs.core.modeling.Port;

public class {atomic.name} extends Atomic {{

    protected {atomic.name}Imp {imp_var} = new {atomic.name}Imp();
{port_declarations}{state_vars}
    public {atomic.name}({constructor_params}) {{
        super(name);
{port_inits}{constructor_body}
    }}

    @Override
    public void initialize() {{
{init_body}
    }}

    @Override
    public void exit() {{
    }}

    @Override
    public void deltint() {{
        this.{imp_var}.deltint(this);
    }}

    @Override
    public void deltext(double e) {{
        this.{imp_var}.deltext(e, this);
    }}

    @Override
    public void lambda() {{
        this.{imp_var}.lambda(this);
    }}
}}
"""


def _java_type_map(data_type: str) -> str:
    """Map common types to Java boxed types."""
    mapping = {"bool": "Boolean", "boolean": "Boolean", "int": "Integer",
               "float": "Double", "double": "Double", "str": "String", "string": "String"}
    return mapping.get(data_type.lower(), data_type)


def _java_imp(atomic, project: DevsForgeProject) -> str:
    behavior_code = _generate_behavior_java(atomic)
    return f"""public class {atomic.name}Imp {{

    public {atomic.name}Imp() {{
    }}

    public void deltint({atomic.name} model) {{
{behavior_code['deltint']}
    }}

    public void deltext(double e, {atomic.name} model) {{
{behavior_code['deltext']}
    }}

    public void lambda({atomic.name} model) {{
{behavior_code['lambda']}
    }}
}}
"""


def _resolve_input_port(on_input: str, input_ports: list) -> str | None:
    """Resolve on_input to a real input port name. Returns None if not a valid port."""
    if not on_input:
        return None
    valid_ports = {p.name for p in input_ports}
    if on_input in valid_ports:
        return on_input
    # Case-insensitive lookup
    lower_map = {p.name.lower(): p.name for p in input_ports}
    if on_input.lower() in lower_map:
        return lower_map[on_input.lower()]
    return None


def _resolve_output_port(port_ref: str, output_ports: list) -> str | None:
    """Resolve a port reference to a real output port name."""
    valid_ports = {p.name for p in output_ports}
    if port_ref in valid_ports:
        return port_ref
    lower_map = {p.name.lower(): p.name for p in output_ports}
    if port_ref.lower() in lower_map:
        return lower_map[port_ref.lower()]
    return None


def _generate_behavior_java(atomic) -> dict[str, str]:
    """Generate behavior code for Java based on STM if available."""
    if not atomic.behavior or not atomic.behavior.states or not atomic.behavior.transitions:
        return {
            "deltint": "        model.passivate();",
            "deltext": "        model.resume(e);",
            "lambda": "        // Output function",
        }

    # Detect pattern (need data_types context — use port types to infer)
    custom_in = [p for p in atomic.input_ports if p.data_type.lower() not in ("boolean", "bool", "int", "float", "double", "string")]
    custom_out = [p for p in atomic.output_ports if p.data_type.lower() not in ("boolean", "bool", "int", "float", "double", "string")]
    common = set(p.data_type for p in custom_in) & set(p.data_type for p in custom_out)

    if common:
        pattern = "processor"
    elif custom_out and not custom_in:
        pattern = "generator"
    elif len(atomic.input_ports) >= 2 and not custom_out:
        pattern = "monitor"
    else:
        pattern = "generic"

    # Generate state-based behavior from transitions
    deltint_lines = []
    deltext_lines = []
    lambda_lines = []

    internal_trans = [t for t in atomic.behavior.transitions
                     if not _resolve_input_port(t.on_input, atomic.input_ports)]
    external_trans = [t for t in atomic.behavior.transitions
                     if _resolve_input_port(t.on_input, atomic.input_ports)]

    # deltint
    for i, t in enumerate(internal_trans):
        prefix = "        if" if i == 0 else "        } else if"
        deltint_lines.append(f"{prefix} (model.phaseIs(\"{t.from_state}\")) {{")
        if t.to_state == t.from_state:
            if pattern == "generator":
                deltint_lines.append(f"            model.jobCounter++;")
            deltint_lines.append(f"            model.holdIn(\"{t.to_state}\", model.getSigma());")
        elif t.to_state.lower() in ("passive", "idle"):
            deltint_lines.append(f"            model.passivate();")
        elif t.to_state.lower() == "done" and pattern == "monitor":
            deltint_lines.append(f"            model.holdIn(\"done\", 0);")
        else:
            deltint_lines.append(f"            model.passivate();")
    if deltint_lines:
        deltint_lines.append("        } else {")
        deltint_lines.append("            model.passivate();")
        deltint_lines.append("        }")
    else:
        deltint_lines = ["        model.passivate();"]

    # deltext
    for i, t in enumerate(external_trans):
        resolved = _resolve_input_port(t.on_input, atomic.input_ports)
        port_name = _to_java_port_name(resolved)
        prefix = "        if" if i == 0 else "        } else if"
        deltext_lines.append(f"{prefix} (!model.{port_name}.isEmpty()) {{")

        if pattern == "processor":
            java_type = _java_type_map(next((p.data_type for p in atomic.input_ports if p.name == resolved), "Object"))
            deltext_lines.append(f"            model.currentJob = ({java_type}) model.{port_name}.getSingle();")
            deltext_lines.append(f"            model.holdIn(\"{t.to_state}\", model.procT);")
        elif pattern == "generator":
            deltext_lines.append(f"            model.passivate();")
        elif pattern == "monitor":
            deltext_lines.append(f"            // Store received item")
            deltext_lines.append(f"            model.resume(e);")
        else:
            deltext_lines.append(f"            model.holdIn(\"{t.to_state}\", model.getSigma());")
    if deltext_lines:
        deltext_lines.append("        } else {")
        deltext_lines.append("            model.resume(e);")
        deltext_lines.append("        }")
    else:
        deltext_lines = ["        model.resume(e);"]

    # lambda
    if pattern == "generator" and custom_out:
        port_name = _to_java_port_name(custom_out[0].name)
        out_type = custom_out[0].data_type
        lambda_lines.append(f"        model.{port_name}.addValue(new {out_type}(String.valueOf(model.jobCounter)));")
    elif pattern == "processor" and custom_out:
        port_name = _to_java_port_name(custom_out[0].name)
        lambda_lines.append(f"        model.{port_name}.addValue(model.currentJob);")
    elif pattern == "monitor":
        bool_port = next((p for p in atomic.output_ports if p.data_type.lower() in ("boolean", "bool")), None)
        if bool_port:
            port_name = _to_java_port_name(bool_port.name)
            lambda_lines.append(f"        if (model.phaseIs(\"done\")) {{")
            lambda_lines.append(f"            model.{port_name}.addValue(true);")
            lambda_lines.append(f"        }}")
    else:
        lambda_lines = ["        // Output function"]

    if not lambda_lines:
        lambda_lines = ["        // Output function"]

    return {
        "deltint": "\n".join(deltint_lines),
        "deltext": "\n".join(deltext_lines),
        "lambda": "\n".join(lambda_lines),
    }


def _java_simulation(project: DevsForgeProject, sim_name: str) -> str:
    instances = ""
    add_components = ""
    couplings = ""

    if project.coupled:
        for inst in project.coupled.instances:
            var_name = _to_camel_case(inst.instance_name)
            # Determine if this atomic needs time param
            atomic_model = next((a for a in project.atomic_models if a.name == inst.atomic_ref), None)
            if atomic_model and _model_needs_time_param(atomic_model):
                instances += f"        // Important! Set the time parameter for {inst.atomic_ref}\n"
                instances += f"        {inst.atomic_ref} {var_name} = new {inst.atomic_ref}(\"{_to_camel_case(inst.instance_name)}\", 1.0);\n"
            else:
                instances += f"        {inst.atomic_ref} {var_name} = new {inst.atomic_ref}(\"{_to_camel_case(inst.instance_name)}\");\n"
            add_components += f"        super.addComponent({var_name});\n"

        for coup in project.coupled.couplings:
            src_parts = coup.from_instance.split(".")
            dst_parts = coup.to_instance.split(".")
            if len(src_parts) == 2 and len(dst_parts) == 2:
                src_var = _to_camel_case(src_parts[0])
                dst_var = _to_camel_case(dst_parts[0])
                src_port = _to_java_port_name(src_parts[1])
                dst_port = _to_java_port_name(dst_parts[1])
                couplings += f"        super.addCoupling({src_var}.{src_port}, {dst_var}.{dst_port});\n"

    return f"""import java.util.logging.Level;
import xdevs.core.modeling.Coupled;
import xdevs.core.simulation.Coordinator;
import xdevs.core.util.DevsLogger;

public class {sim_name} extends Coupled {{

    public {sim_name}(String name) {{
        super(name);

{instances}
{add_components}
{couplings}
    }}

    public static void main(String args[]) {{
        DevsLogger.setup(Level.FINE);
        {sim_name} {_to_camel_case(sim_name)} = new {sim_name}("{_to_camel_case(sim_name)}");
        Coordinator coordinator = new Coordinator({_to_camel_case(sim_name)});
        coordinator.initialize();
        coordinator.simulate(Long.MAX_VALUE);
        coordinator.exit();
    }}
}}
"""


# ============================================================
# PYTHON - generates xdevs.py classes
# Produces: {model_name}.py, {model_name}_imp.py, {sim_name}.py, job.py
# ============================================================

def _generate_python(project: DevsForgeProject) -> dict[str, str]:
    files = {}

    # Collect data types used across all ports (to generate type files like job.py)
    data_types: set[str] = set()
    for atomic in project.atomic_models:
        for p in atomic.input_ports + atomic.output_ports:
            dt = p.data_type.strip()
            # Skip primitive types
            if dt and dt.lower() not in ("bool", "int", "float", "str", "string", "double", ""):
                data_types.add(dt)

    # Generate data type files (e.g., job.py)
    for dt in data_types:
        snake_dt = _to_snake_case(dt)
        files[f"{snake_dt}.py"] = _python_data_type(dt)

    for atomic in project.atomic_models:
        snake_name = _to_snake_case(atomic.name)
        files[f"{snake_name}.py"] = _python_atomic(atomic, project, data_types)
        files[f"{snake_name}_imp.py"] = _python_imp(atomic, project, data_types)

    # Simulation file and class, matching the XML className
    sim_class, sim_snake = _simulation_names(project)
    files[f"{sim_snake}.py"] = _python_simulation(project, sim_snake, sim_class, data_types)

    return files


def _python_data_type(type_name: str) -> str:
    """Generate a data type class file (e.g., Job)."""
    snake = _to_snake_case(type_name)
    return f"""class {type_name}:
    def __init__(self, name: str):
        self.name: str = str(name)
        self.time: float = 0

    def __str__(self):
        return self.name
"""


def _python_atomic(atomic, project: DevsForgeProject, data_types: set[str]) -> str:
    in_ports = atomic.input_ports
    out_ports = atomic.output_ports

    # Build imports for data types used in this atomic
    type_imports = ""
    for p in in_ports + out_ports:
        dt = p.data_type.strip()
        if dt in data_types:
            type_imports += f"from {_to_snake_case(dt)} import {dt}\n"

    # Remove duplicate imports
    type_imports = "\n".join(sorted(set(type_imports.strip().split("\n")))) + "\n" if type_imports else ""

    # Port initialization - use port name as-is (they already have i_/o_ convention)
    port_inits = ""
    for p in in_ports:
        port_inits += f"        self.{p.name} = Port({p.data_type}, \"{p.name}\")\n"
        port_inits += f"        self.add_in_port(self.{p.name})\n"
    for p in out_ports:
        port_inits += f"        self.{p.name} = Port({p.data_type}, \"{p.name}\")\n"
        port_inits += f"        self.add_out_port(self.{p.name})\n"

    imp_class = f"{atomic.name}Imp"
    imp_var = f"{_to_snake_case(atomic.name)}_imp"

    # Determine if model needs a time parameter based on behavior
    needs_time = _model_needs_time_param(atomic)
    model_pattern = _detect_model_pattern(atomic, data_types)

    # Build constructor signature and state variables
    if needs_time:
        constructor_sig = f"    def __init__(self, name: str, time: float):"
        time_var = _get_time_var_name(atomic)
        state_vars = f"        self.{time_var}: float = time\n"
    else:
        constructor_sig = f"    def __init__(self, name: str = \"{atomic.name}\"):"
        time_var = None
        state_vars = ""

    # Add pattern-specific state variables
    state_vars += _python_state_vars(atomic, model_pattern, data_types)

    # Build initialize based on initial_state
    init_body = _python_initialize(atomic, time_var)

    return f"""from xdevs.models import Atomic, Port
from xdevs import PHASE_ACTIVE, PHASE_PASSIVE
from {_to_snake_case(atomic.name)}_imp import {imp_class}
{type_imports}

class {atomic.name}(Atomic):
{constructor_sig}
        super().__init__(name)
{port_inits}
        self.{imp_var} = {imp_class}()
{state_vars}
    def initialize(self):
{init_body}

    def exit(self):
        pass

    def deltint(self):
        self.{imp_var}.deltint(self)

    def deltext(self, e):
        self.{imp_var}.deltext(e, self)

    def lambdaf(self):
        self.{imp_var}.lambdaf(self)
"""


def _python_imp(atomic, project: DevsForgeProject, data_types: set[str]) -> str:
    """Generate implementation file with behavior based on states/transitions."""
    # Build imports for data types
    type_imports = ""
    for p in atomic.input_ports + atomic.output_ports:
        dt = p.data_type.strip()
        if dt in data_types:
            type_imports += f"from {_to_snake_case(dt)} import {dt}\n"
    type_imports = "\n".join(sorted(set(type_imports.strip().split("\n")))) + "\n" if type_imports else ""

    imp_import = "from xdevs import PHASE_ACTIVE, PHASE_PASSIVE\n"

    model_pattern = _detect_model_pattern(atomic, data_types)

    # Generate behavior based on state machine if available
    if atomic.behavior and atomic.behavior.states and atomic.behavior.transitions:
        deltint_code = _python_imp_deltint(atomic, model_pattern, data_types)
        deltext_code = _python_imp_deltext(atomic, model_pattern, data_types)
        lambdaf_code = _python_imp_lambdaf(atomic, model_pattern, data_types)
    else:
        deltint_code = "        model.passivate()"
        deltext_code = "        model.continuef(e)"
        lambdaf_code = "        pass"

    return f"""{imp_import}{type_imports}

class {atomic.name}Imp:
    def __init__(self):
        pass

    def deltint(self, model):
        \"\"\"Internal transition function.\"\"\"
{deltint_code}

    def deltext(self, e, model):
        \"\"\"External transition function.\"\"\"
{deltext_code}

    def lambdaf(self, model):
        \"\"\"Output function.\"\"\"
{lambdaf_code}
"""


def _model_needs_time_param(atomic) -> bool:
    """Determine if the atomic model needs a time constructor parameter.

    Returns True if:
    - The behavior has a named time_advance (not 'inf'/'INFINITY'/'0')
    - Or if the initial state is active (needs a scheduling time)
    - Or if it's a processor/generator pattern (processes items over time)
    """
    if not atomic.behavior:
        return False
    if atomic.behavior.initial_state and atomic.behavior.initial_state.lower() not in ("passive", "idle"):
        return True
    if atomic.behavior.transitions:
        for t in atomic.behavior.transitions:
            if t.time_advance and t.time_advance.lower() not in ("inf", "infinity", "", "0"):
                return True
        # Processor heuristic: if there's an internal transition from a busy/active state
        # and external transitions that receive custom types, it needs processing time
        has_custom_in = any(p.data_type.lower() not in ("bool", "boolean", "int", "float", "str", "string", "double")
                          for p in atomic.input_ports)
        has_custom_out = any(p.data_type.lower() not in ("bool", "boolean", "int", "float", "str", "string", "double")
                           for p in atomic.output_ports)
        if has_custom_in and has_custom_out:
            # Processor pattern — needs processing time
            return True
    return False


def _get_time_var_name(atomic) -> str:
    """Get the time variable name based on model convention.

    E.g., Generator -> gen_t, Processor -> proc_t, Transducer -> obs_t
    """
    name = atomic.name.lower()
    # Common abbreviations
    abbrevs = {
        "generator": "gen_t",
        "processor": "proc_t",
        "transducer": "obs_t",
        "transmitter": "trans_t",
        "receiver": "recv_t",
        "controller": "ctrl_t",
        "sensor": "sense_t",
        "actuator": "act_t",
    }
    if name in abbrevs:
        return abbrevs[name]
    # Generic: first 3 chars + _t
    prefix = name[:3] if len(name) >= 3 else name
    return f"{prefix}_t"


def _detect_model_pattern(atomic, data_types: set[str]) -> str:
    """Detect the DEVS model pattern based on port configuration.

    Returns one of:
    - "generator": has output of custom type, no input of same type → produces items
    - "processor": has input AND output of same custom type → transforms items
    - "monitor": has multiple inputs, output is bool/simple → observes and signals
    - "generic": none of the above
    """
    custom_in_types = set()
    custom_out_types = set()

    for p in atomic.input_ports:
        if p.data_type in data_types:
            custom_in_types.add(p.data_type)
    for p in atomic.output_ports:
        if p.data_type in data_types:
            custom_out_types.add(p.data_type)

    # Processor: same custom type in AND out
    common_types = custom_in_types & custom_out_types
    if common_types:
        return "processor"

    # Generator: custom type out, no custom type in
    if custom_out_types and not custom_in_types:
        return "generator"

    # Monitor: multiple inputs, simple output (bool/int)
    if len(atomic.input_ports) >= 2 and not custom_out_types:
        return "monitor"

    return "generic"


def _python_state_vars(atomic, pattern: str, data_types: set[str]) -> str:
    """Generate state variable declarations based on model pattern."""
    lines = []

    if pattern == "generator":
        # Generator needs a counter for the items it produces
        out_type = None
        for p in atomic.output_ports:
            if p.data_type in data_types:
                out_type = p.data_type
                break
        if out_type:
            lines.append(f"        self.job_counter: int = 1")

    elif pattern == "processor":
        # Processor needs storage for the item being processed
        proc_type = None
        for p in atomic.input_ports:
            if p.data_type in data_types:
                proc_type = p.data_type
                break
        if proc_type:
            lines.append(f"        self.current_job: {proc_type} | None = None")

    elif pattern == "monitor":
        # Monitor needs collection lists and timing
        for p in atomic.input_ports:
            if p.data_type in data_types:
                list_name = f"jobs_{p.name.replace('i_', '')}"
                lines.append(f"        self.{list_name}: list[{p.data_type}] = []")
        lines.append(f"        self.total_ta: float = 0")
        lines.append(f"        self.clock: float = 0")

    return "\n".join(lines) + "\n" if lines else ""


def _python_initialize(atomic, time_var: str | None) -> str:
    """Generate the initialize() body based on behavior initial state."""
    if not atomic.behavior or not atomic.behavior.initial_state:
        return "        self.passivate()"

    initial = atomic.behavior.initial_state.lower()

    # Active-like initial states need hold_in with time
    if initial in ("active", "busy") and time_var:
        return f"        self.hold_in(PHASE_ACTIVE, self.{time_var})"
    elif initial in ("active",) and not time_var:
        return "        self.hold_in(PHASE_ACTIVE, 1.0)"
    else:
        return "        self.passivate()"


def _python_imp_deltint(atomic, pattern: str, data_types: set[str]) -> str:
    """Generate deltint body from state transitions (internal transitions)."""
    lines = []
    time_var = _get_time_var_name(atomic) if _model_needs_time_param(atomic) else None
    internal_transitions = [t for t in atomic.behavior.transitions
                           if not _resolve_input_port(t.on_input, atomic.input_ports)]

    if not internal_transitions:
        lines.append("        model.passivate()")
        return "\n".join(lines)

    for i, t in enumerate(internal_transitions):
        prefix = "        if" if i == 0 else "        elif"
        lines.append(f"{prefix} model.phase == \"{t.from_state}\":")

        # Determine what happens in this transition
        if t.to_state == t.from_state:
            # Self-loop: re-arm the timer (generator pattern)
            if pattern == "generator":
                lines.append(f"            model.job_counter += 1")
            if time_var:
                lines.append(f"            model.hold_in(PHASE_ACTIVE, model.{time_var})")
            else:
                lines.append(f"            model.hold_in(\"{t.to_state}\", model.sigma)")
        elif t.to_state.lower() in ("passive", "idle"):
            # Transitioning to passive/idle
            lines.append(f"            model.passivate()")
        elif t.to_state.lower() == "done":
            # Transitioning to done state (e.g., transducer finishing observation)
            if pattern == "monitor":
                lines.append(f"            model.hold_in(\"done\", 0)")
            else:
                lines.append(f"            model.passivate()")
        else:
            # Transitioning to another active state
            if time_var:
                lines.append(f"            model.hold_in(\"{t.to_state}\", model.{time_var})")
            else:
                lines.append(f"            model.hold_in(\"{t.to_state}\", 0)")

    # Add else clause for unhandled phases
    if len(internal_transitions) > 0:
        lines.append("        else:")
        lines.append("            model.passivate()")

    return "\n".join(lines)


def _python_imp_deltext(atomic, pattern: str, data_types: set[str]) -> str:
    """Generate deltext body from state transitions (external/input transitions)."""
    lines = []
    time_var = _get_time_var_name(atomic) if _model_needs_time_param(atomic) else None
    external_transitions = [t for t in atomic.behavior.transitions
                           if _resolve_input_port(t.on_input, atomic.input_ports)]

    if not external_transitions:
        lines.append("        model.continuef(e)")
        return "\n".join(lines)

    # For monitor pattern, track clock
    if pattern == "monitor":
        lines.append("        model.clock += e")

    for i, t in enumerate(external_transitions):
        resolved_port = _resolve_input_port(t.on_input, atomic.input_ports)
        port_type = next((p.data_type for p in atomic.input_ports if p.name == resolved_port), "")
        is_custom_type = port_type in data_types

        prefix = "        if" if i == 0 else "        elif" if len(external_transitions) > 1 else "        if"
        # xdevs API: check port truthiness first (has values), then .get() to read
        lines.append(f"{prefix} model.{resolved_port}:")

        if pattern == "processor" and is_custom_type:
            # Processor: store the incoming item and schedule processing
            lines.append(f"            model.current_job = model.{resolved_port}.get()")
            if time_var:
                lines.append(f"            model.hold_in(PHASE_ACTIVE, model.{time_var})")
            else:
                lines.append(f"            model.hold_in(\"{t.to_state}\", model.sigma)")
        elif pattern == "monitor" and is_custom_type:
            # Monitor: collect the item in appropriate list
            list_name = f"jobs_{resolved_port.replace('i_', '')}"
            lines.append(f"            job = model.{resolved_port}.get()")
            lines.append(f"            model.{list_name}.append(job)")
        elif pattern == "generator" and port_type.lower() in ("bool", "boolean"):
            # Generator receiving stop signal
            lines.append(f"            model.passivate()")
        else:
            # Generic: transition to new state
            if t.to_state.lower() in ("passive", "idle"):
                lines.append(f"            model.passivate()")
            elif time_var:
                lines.append(f"            model.hold_in(\"{t.to_state}\", model.{time_var})")
            else:
                lines.append(f"            model.hold_in(\"{t.to_state}\", model.sigma)")

    # Add continuef for unhandled events
    if pattern != "monitor":
        lines.append("        else:")
        lines.append("            model.continuef(e)")
    else:
        lines.append("        model.continuef(e)")

    return "\n".join(lines)


def _python_imp_lambdaf(atomic, pattern: str, data_types: set[str]) -> str:
    """Generate lambdaf body — output function executed before deltint."""
    lines = []

    # Determine which transitions produce output (have outputs field OR are internal transitions
    # from states that should produce output based on the pattern)
    output_transitions = [t for t in atomic.behavior.transitions if t.outputs]

    if pattern == "generator":
        # Generator outputs a new item of the custom type
        out_port = None
        out_type = None
        for p in atomic.output_ports:
            if p.data_type in data_types:
                out_port = p.name
                out_type = p.data_type
                break
        if out_port and out_type:
            lines.append(f"        model.{out_port}.add({out_type}(str(model.job_counter)))")
        else:
            lines.append("        pass")

    elif pattern == "processor":
        # Processor outputs the stored item
        out_port = None
        for p in atomic.output_ports:
            if p.data_type in data_types:
                out_port = p.name
                break
        if out_port:
            lines.append(f"        if model.current_job is not None:")
            lines.append(f"            model.{out_port}.add(model.current_job)")
        else:
            lines.append("        pass")

    elif pattern == "monitor":
        # Monitor outputs a signal (bool) when transitioning to done/complete
        out_port = None
        for p in atomic.output_ports:
            if p.data_type.lower() in ("bool", "boolean"):
                out_port = p.name
                break
        if out_port:
            lines.append(f"        if model.phase == \"done\":")
            lines.append(f"            model.{out_port}.add(True)")
        else:
            lines.append("        pass")

    elif output_transitions:
        # Generic: use output transitions info
        for t in output_transitions:
            for port_name in t.outputs:
                real_port = _resolve_output_port(port_name, atomic.output_ports)
                if real_port:
                    port_type = next((p.data_type for p in atomic.output_ports if p.name == real_port), "")
                    if port_type.lower() in ("bool", "boolean"):
                        lines.append(f"        if model.phase == \"{t.from_state}\":")
                        lines.append(f"            model.{real_port}.add(True)")
                    elif port_type in data_types:
                        lines.append(f"        if model.phase == \"{t.from_state}\":")
                        lines.append(f"            model.{real_port}.add({port_type}(\"item\"))")
        if not lines:
            lines.append("        pass")
    else:
        lines.append("        pass")

    return "\n".join(lines)


def _python_simulation(project: DevsForgeProject, sim_snake: str, sim_class: str, data_types: set[str]) -> str:
    """Generate simulation file as a Coupled subclass (matches DevsForge convention)."""
    imports = ""
    instances = ""
    add_components = ""
    couplings = ""

    for atomic in project.atomic_models:
        snake = _to_snake_case(atomic.name)
        imports += f"from {snake} import {atomic.name}\n"

    if project.coupled:
        for inst in project.coupled.instances:
            var_name = _to_snake_case(inst.instance_name)
            # Determine if this atomic needs time param
            atomic_model = next((a for a in project.atomic_models if a.name == inst.atomic_ref), None)
            if atomic_model and _model_needs_time_param(atomic_model):
                instances += f"        # Important! Set the time parameter for {inst.atomic_ref}(name, time)\n"
                instances += f"        {var_name} = {inst.atomic_ref}(\"{_to_snake_case(inst.instance_name)}\", 1.0)\n"
            else:
                instances += f"        {var_name} = {inst.atomic_ref}(\"{_to_snake_case(inst.instance_name)}\")\n"
            add_components += f"        self.add_component({var_name})\n"

        for coup in project.coupled.couplings:
            src_parts = coup.from_instance.split(".")
            dst_parts = coup.to_instance.split(".")
            if len(src_parts) == 2 and len(dst_parts) == 2:
                src_var = _to_snake_case(src_parts[0])
                dst_var = _to_snake_case(dst_parts[0])
                couplings += f"        self.add_coupling({src_var}.{src_parts[1]}, {dst_var}.{dst_parts[1]})\n"

    return f"""import logging
from xdevs import get_logger
from xdevs.sim import Coordinator
from xdevs.models import Coupled
{imports}
logger = get_logger(__name__, logging.DEBUG)


class {sim_class}(Coupled):
    \"\"\"{project.project.description or f'Simulation {project.project.code_folder}'}\"\"\"

    def __init__(self, name: str):
        super().__init__(name)

{instances}
{add_components}
{couplings}

if __name__ == '__main__':
    {sim_snake} = {sim_class}(\"{sim_snake}\")
    coord = Coordinator({sim_snake})
    coord.initialize()
    coord.simulate()
"""


# ============================================================
# RUST - generates xdevs.rs std library code
# Produces: src/{model}.rs, src/{model}_imp.rs, src/simulation.rs, src/job.rs, Cargo.toml
# ============================================================

def _generate_rust(project: DevsForgeProject) -> dict[str, str]:
    files = {}

    # Collect data types
    data_types: set[str] = set()
    for atomic in project.atomic_models:
        for p in atomic.input_ports + atomic.output_ports:
            dt = p.data_type.strip()
            if dt and dt.lower() not in ("bool", "usize", "i32", "u32", "i64", "u64", "f32", "f64", "string", ""):
                data_types.add(dt)

    # Generate data type files
    for dt in data_types:
        snake_dt = _to_snake_case(dt)
        files[f"src/{snake_dt}.rs"] = _rust_data_type(dt)

    for atomic in project.atomic_models:
        snake_name = _to_snake_case(atomic.name)
        files[f"src/{snake_name}.rs"] = _rust_atomic(atomic, project, data_types)
        files[f"src/{snake_name}_imp.rs"] = _rust_imp(atomic, project, data_types)

    # Simulation file and struct, matching the XML className
    sim_struct, sim_snake = _simulation_names(project)

    files[f"src/{sim_snake}.rs"] = _rust_simulation(project, sim_snake, sim_struct, data_types)
    files["Cargo.toml"] = _rust_cargo_toml(project, sim_snake)

    return files


def _rust_data_type(type_name: str) -> str:
    """Generate a Rust data type file."""
    return f"""use std::str::FromStr;

#[derive(Debug, Clone, Copy, PartialEq)]
pub struct {type_name}(pub usize, pub f64);

impl std::fmt::Display for {type_name} {{
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {{
        write!(f, "({{}}, {{}})", self.0, self.1)
    }}
}}

pub struct ParseError();

impl FromStr for {type_name} {{
    type Err = ParseError;
    fn from_str(_s: &str) -> Result<Self, Self::Err> {{
        Err(ParseError())
    }}
}}
"""


def _rust_type_map(data_type: str) -> str:
    """Map schema types to Rust types."""
    mapping = {"bool": "bool", "int": "i32", "float": "f64", "double": "f64",
               "str": "String", "string": "String"}
    return mapping.get(data_type.lower(), data_type)


def _rust_atomic(atomic, project: DevsForgeProject, data_types: set[str]) -> str:
    # Build port fields and constructor
    struct_fields = "    pub sigma: f64,\n"
    port_fields = ""
    constructor_ports = ""

    for p in atomic.input_ports:
        rust_type = _rust_type_map(p.data_type)
        port_fields += f"    pub {p.name}: InPort<{rust_type}>,\n"
        constructor_ports += f"        let {p.name} = component.add_in_port::<{rust_type}>(\"{p.name}\");\n"

    for p in atomic.output_ports:
        rust_type = _rust_type_map(p.data_type)
        port_fields += f"    pub {p.name}: OutPort<{rust_type}>,\n"
        constructor_ports += f"        let {p.name} = component.add_out_port::<{rust_type}>(\"{p.name}\");\n"

    # Build struct init fields for constructor
    init_fields = "            sigma: f64::INFINITY,\n"
    for p in atomic.input_ports + atomic.output_ports:
        init_fields += f"            {p.name},\n"

    # Crate imports for data types
    use_imports = ""
    for p in atomic.input_ports + atomic.output_ports:
        if p.data_type in data_types:
            use_imports += f"use crate::{_to_snake_case(p.data_type)}::{p.data_type};\n"
    use_imports = "\n".join(sorted(set(use_imports.strip().split("\n")))) + "\n" if use_imports else ""

    snake = _to_snake_case(atomic.name)

    return f"""use xdevs::modeling::{{Atomic, Component, InPort, OutPort}};
use crate::{snake}_imp;
{use_imports}
pub struct {atomic.name} {{
    pub component: Component,
{struct_fields}{port_fields}}}

impl {atomic.name} {{
    pub fn new(name: &str) -> Self {{
        let mut component = Component::new(name);
{constructor_ports}
        Self {{
{init_fields}            component,
        }}
    }}
}}

impl Atomic for {atomic.name} {{
    fn get_component(&self) -> &Component {{
        &self.component
    }}

    fn get_component_mut(&mut self) -> &mut Component {{
        &mut self.component
    }}

    fn delta_int(&mut self) {{
        {snake}_imp::delta_int(self);
    }}

    fn delta_ext(&mut self, e: f64) {{
        {snake}_imp::delta_ext(self, e);
    }}

    fn lambda(&self) {{
        {snake}_imp::lambda(self);
    }}

    fn ta(&self) -> f64 {{
        self.sigma
    }}
}}
"""


def _rust_imp(atomic, project: DevsForgeProject, data_types: set[str]) -> str:
    snake = _to_snake_case(atomic.name)
    use_lines = set()
    use_lines.add(f"use crate::{snake}::{atomic.name};")
    for p in atomic.input_ports + atomic.output_ports:
        if p.data_type in data_types:
            use_lines.add(f"use crate::{_to_snake_case(p.data_type)}::{p.data_type};")
    use_imports = "\n".join(sorted(use_lines)) + "\n"

    # Generate behavior from state machine if available
    deltint_body, deltext_body, lambda_body = _generate_behavior_rust(atomic, snake)

    # Determine if e is used in deltext
    e_param = "e: f64" if "e" in deltext_body else "_e: f64"
    # Determine if var is used in lambda
    lambda_param = f"{snake}: &{atomic.name}" if snake in lambda_body and "// Output on" not in lambda_body else f"_{snake}: &{atomic.name}"

    return f"""{use_imports}
pub fn delta_int({snake}: &mut {atomic.name}) {{
{deltint_body}
}}

pub fn delta_ext({snake}: &mut {atomic.name}, {e_param}) {{
{deltext_body}
}}

pub fn lambda({lambda_param}) {{
{lambda_body}
}}
"""


def _generate_behavior_rust(atomic, var_name: str) -> tuple[str, str, str]:
    """Generate Rust behavior code validating port references."""
    if not atomic.behavior or not atomic.behavior.states or not atomic.behavior.transitions:
        return (
            f"    {var_name}.sigma = f64::INFINITY;",
            f"    {var_name}.sigma -= e;",
            "    // Output function",
        )

    deltint_lines = []
    deltext_lines = []
    lambda_lines = []

    for t in atomic.behavior.transitions:
        resolved = _resolve_input_port(t.on_input, atomic.input_ports)
        if resolved:
            # External transition - port access requires unsafe in xdevs.rs
            deltext_lines.append(f"    // {t.from_state} -> {t.to_state} (on {resolved})")
            deltext_lines.append(f"    if !unsafe {{ {var_name}.{resolved}.is_empty() }} {{")
            deltext_lines.append(f"        {var_name}.sigma = {var_name}.sigma;")
            deltext_lines.append(f"    }}")
        else:
            # Internal transition
            deltint_lines.append(f"    // {t.from_state} -> {t.to_state}")
            deltint_lines.append(f"    {var_name}.sigma = f64::INFINITY;")

        if t.outputs:
            for port in t.outputs:
                real_port = _resolve_output_port(port, atomic.output_ports)
                if real_port:
                    lambda_lines.append(f"    // Output on {real_port}")

    if not deltint_lines:
        deltint_lines = [f"    {var_name}.sigma = f64::INFINITY;"]
    if not deltext_lines:
        deltext_lines = [f"    {var_name}.sigma -= e;"]
    if not lambda_lines:
        lambda_lines = ["    // Output function"]

    return (
        "\n".join(deltint_lines),
        "\n".join(deltext_lines),
        "\n".join(lambda_lines),
    )


def _rust_simulation(project: DevsForgeProject, sim_snake: str, sim_struct: str, data_types: set[str]) -> str:
    mods = ""
    uses = ""
    instances = ""
    add_components = ""
    couplings = ""

    for atomic in project.atomic_models:
        snake = _to_snake_case(atomic.name)
        mods += f"pub mod {snake};\npub mod {snake}_imp;\n"
        uses += f"pub use {snake}::{atomic.name};\n"

    # Add data type mods
    for dt in data_types:
        mods += f"pub mod {_to_snake_case(dt)};\n"

    if project.coupled:
        for inst in project.coupled.instances:
            var_name = _to_snake_case(inst.instance_name)
            instances += f"        let {var_name} = {inst.atomic_ref}::new(\"{var_name}\");\n"
            add_components += f"        coupled.add_component(Box::new({var_name}));\n"

        for coup in project.coupled.couplings:
            src_parts = coup.from_instance.split(".")
            dst_parts = coup.to_instance.split(".")
            if len(src_parts) == 2 and len(dst_parts) == 2:
                src_inst = _to_snake_case(src_parts[0])
                dst_inst = _to_snake_case(dst_parts[0])
                couplings += f"        coupled.add_ic(\"{src_inst}\", \"{src_parts[1]}\", \"{dst_inst}\", \"{dst_parts[1]}\");\n"

    # Choose simulation runner based on type
    if project.project.simulation_type == SimulationType.REAL_TIME:
        sim_runner = _rust_rt_runner(sim_struct)
        sim_imports = """use xdevs::{
    impl_coupled,
    modeling::Coupled,
    simulation::rt::{RootCoordinator, RootCoordinatorConfig},
};"""
    else:
        sim_runner = _rust_seq_runner(sim_struct)
        sim_imports = """use xdevs::{
    impl_coupled,
    modeling::Coupled,
    simulation::RootCoordinator,
};"""

    return f"""/*
 * Simulation {project.project.code_folder}
 */

{sim_imports}

{mods}
{uses}

pub struct {sim_struct} {{
    coupled: Coupled,
}}

impl {sim_struct} {{
    pub fn new(name: &str) -> Self {{
        let mut coupled = Coupled::new(name);

{instances}
{add_components}
{couplings}
        Self {{ coupled }}
    }}
}}

impl_coupled!({sim_struct});

{sim_runner}
"""


def _rust_seq_runner(sim_struct: str) -> str:
    snake = _to_snake_case(sim_struct)
    return f"""fn main() {{
    let {snake} = {sim_struct}::new("{snake}");
    let coupled: Coupled = {snake}.into();
    let mut coordinator = RootCoordinator::new(coupled);
    coordinator.simulate(f64::INFINITY);
}}"""


def _rust_rt_runner(sim_struct: str) -> str:
    snake = _to_snake_case(sim_struct)
    return f"""#[tokio::main]
async fn main() {{
    let time_scale = 1.0;
    let max_jitter = None;
    let output_capacity = Some(10);
    let input_buffer = Some(10);
    let input_window = None;

    let config = RootCoordinatorConfig::new(time_scale, max_jitter, output_capacity, input_buffer, input_window);
    let {snake} = {sim_struct}::new("{snake}");
    let coupled: Coupled = {snake}.into();
    let mut coordinator = RootCoordinator::new(coupled, config);
    coordinator.start().await;
}}"""


def _rust_cargo_toml(project: DevsForgeProject, sim_snake: str) -> str:
    pkg_name = sim_snake

    deps = 'xdevs = "=0.4.0"\n'
    if project.project.simulation_type == SimulationType.REAL_TIME:
        deps = 'xdevs = { version = "=0.4.0", features = ["rt"] }\n'
        deps += 'tokio = { version = "1", features = ["full"] }\n'
        deps += 'tracing = "0.1"\ntracing-subscriber = "0.3"\n'

    return f"""[package]
name = "{pkg_name}"
version = "0.1.0"
edition = "2021"

[[bin]]
name = "{pkg_name}"
path = "src/{sim_snake}.rs"

[dependencies]
{deps}"""


# ============================================================
# RUST NO-STD - generates xdevs_no_std.rs bare-metal code
# Uses component!() macro, targets the selected board (no_std + no_main)
# Produces: src/{model}.rs, src/{model}_imp.rs, src/bin/{sim}.rs, Cargo.toml
# and, on a board: .cargo/config.toml, rust-toolchain.toml, build.rs (same as RunSimulation.js)
# ============================================================

def _generate_rust_no_std(project: DevsForgeProject) -> dict[str, str]:
    files = {}

    for atomic in project.atomic_models:
        snake_name = _to_snake_case(atomic.name)
        files[f"src/{snake_name}.rs"] = _rust_no_std_atomic(atomic, project)
        files[f"src/{snake_name}_imp.rs"] = _rust_no_std_imp(atomic, project)

    # Simulation file and struct, matching the XML className
    sim_struct, sim_snake = _simulation_names(project)

    files[f"src/bin/{sim_snake}.rs"] = _rust_no_std_main(project, sim_struct)
    files["Cargo.toml"] = _rust_no_std_cargo_toml(project, sim_snake)
    if is_rust_no_std_hardware(project.project.language, project.project.simulation_type):
        files.update(_rust_no_std_board_files(project))

    return files


def _rust_no_std_board_files(project: DevsForgeProject) -> dict[str, str]:
    """Build files of the bare-metal project for the selected board."""
    chip, target = BOARD_INFO[project.project.target_board]
    return {
        ".cargo/config.toml": f"""[target.{target}]
runner = "probe-rs run --chip={chip} --preverify --no-location"

[env]

[build]
rustflags = ["-C", "force-frame-pointers"]
target = "{target}"

[unstable]
build-std = ["core"]
""",
        "rust-toolchain.toml": f"""[toolchain]
channel    = "stable"
components = ["rust-src"]
targets = ["{target}"]
""",
        "build.rs": """fn main() {
    println!("cargo:rustc-link-arg=-Tlinkall.x");
}
""",
    }


def _rust_no_std_atomic(atomic, project: DevsForgeProject) -> str:
    """Generate no_std atomic using xdevs::component!() macro."""
    snake = _to_snake_case(atomic.name)
    in_ports_macro = ""
    out_ports_macro = ""

    for p in atomic.input_ports:
        rust_type = _rust_type_map(p.data_type)
        in_ports_macro += f"        {p.name}<{rust_type}, 4>,\n"
    for p in atomic.output_ports:
        rust_type = _rust_type_map(p.data_type)
        out_ports_macro += f"        {p.name}<{rust_type}, 4>,\n"

    state_fields = "    pub sigma: f64,\n"

    # Build component! macro sections
    input_section = f"    input = {{\n{in_ports_macro}    }},\n" if in_ports_macro else ""
    output_section = f"    output = {{\n{out_ports_macro}    }},\n" if out_ports_macro else ""

    return f"""#[path = "{snake}_imp.rs"]
mod {snake}_imp;

pub struct {atomic.name}State {{
{state_fields}}}

impl Default for {atomic.name}State {{
    fn default() -> Self {{
        Self {{ sigma: f64::INFINITY }}
    }}
}}

xdevs::component!(
    ident = {atomic.name},
{input_section}{output_section}    state = {atomic.name}State,
);

impl xdevs::Atomic for {atomic.name} {{
    fn delta_int(state: &mut Self::State) {{
        {snake}_imp::delta_int(state);
    }}

    fn delta_ext(state: &mut Self::State, e: f64, x: &Self::Input) {{
        {snake}_imp::delta_ext(state, x, e);
    }}

    fn lambda(state: &Self::State, output: &mut Self::Output) {{
        {snake}_imp::lambda(state, output);
    }}

    fn ta(state: &Self::State) -> f64 {{
        state.sigma
    }}
}}
"""


def _rust_no_std_imp(atomic, project: DevsForgeProject) -> str:
    """Generate no_std implementation file with module-level functions."""
    snake = _to_snake_case(atomic.name)
    cap_name = atomic.name

    # Generate behavior from state machine if available
    deltint_body, deltext_body, lambda_body = _generate_behavior_rust_no_std(atomic, cap_name)

    return f"""#![allow(unused_variables)]
use super::{{{cap_name}Input, {cap_name}Output, {cap_name}State}};

/// Internal transition: update state after timeout.
pub fn delta_int(state: &mut {cap_name}State) {{
{deltint_body}
}}

/// External transition: react to external input.
pub fn delta_ext(state: &mut {cap_name}State, input: &{cap_name}Input, e: f64) {{
{deltext_body}
}}

/// Output function: produce output based on current state.
pub fn lambda(state: &{cap_name}State, output: &mut {cap_name}Output) {{
{lambda_body}
}}
"""


def _generate_behavior_rust_no_std(atomic, cap_name: str) -> tuple[str, str, str]:
    """Generate Rust no-std behavior code validating port references."""
    if not atomic.behavior or not atomic.behavior.states or not atomic.behavior.transitions:
        return (
            "    state.sigma = f64::INFINITY;",
            "    state.sigma -= e;",
            "    // Output logic",
        )

    deltint_lines = []
    deltext_lines = []
    lambda_lines = []

    for t in atomic.behavior.transitions:
        resolved = _resolve_input_port(t.on_input, atomic.input_ports)
        if resolved:
            # External transition
            deltext_lines.append(f"    // {t.from_state} -> {t.to_state} (on {resolved})")
            deltext_lines.append(f"    if !input.{resolved}.is_empty() {{")
            deltext_lines.append(f"        state.sigma = state.sigma;")
            deltext_lines.append(f"    }}")
        else:
            # Internal transition
            deltint_lines.append(f"    // {t.from_state} -> {t.to_state}")
            deltint_lines.append(f"    state.sigma = f64::INFINITY;")

        if t.outputs:
            for port in t.outputs:
                real_port = _resolve_output_port(port, atomic.output_ports)
                if real_port:
                    lambda_lines.append(f"    // Output on {real_port}")

    if not deltint_lines:
        deltint_lines = ["    state.sigma = f64::INFINITY;"]
    if not deltext_lines:
        deltext_lines = ["    state.sigma -= e;"]
    if not lambda_lines:
        lambda_lines = ["    // Output logic"]

    return (
        "\n".join(deltint_lines),
        "\n".join(deltext_lines),
        "\n".join(lambda_lines),
    )


def _rust_no_std_main(project: DevsForgeProject, sim_struct: str) -> str:
    """Generate the no_std main binary with coupled component!() macro."""
    mods = ""
    components_macro = ""
    couplings_macro = ""

    for atomic in project.atomic_models:
        snake = _to_snake_case(atomic.name)
        mods += f"#[path = \"../{snake}.rs\"]\nmod {snake};\n"

    # Open model (spec Part H): root ports with EIC/EOC; handler code is generated from the Handler tab
    ports_macro = ""
    handlers_note = ""
    if project.coupled and project.coupled.root_ports:
        for direction, section in (("IN", "input"), ("OUT", "output")):
            same = [p for p in project.coupled.root_ports if p.type == direction]
            if same:
                ports_macro += f"    {section} = {{\n"
                ports_macro += "".join(f"        {p.name}<{_rust_type_map(p.data_type)}>,\n" for p in same)
                ports_macro += "    },\n"
    if project.coupled and project.coupled.handlers:
        handlers_note = "// ------------------ Handlers ------------------\n"
        handlers_note += "// Generate their files from the Handler tab of DEVSForge, then declare them here:\n"
        for h in project.coupled.handlers:
            handlers_note += (f"// {h.name} ({h.direction}, {h.kind or 'default'}): {', '.join(h.ports)}\n"
                              f"// #[path = \"../{h.name}.rs\"]\n// mod {h.name};\n")
        handlers_note += "\n"

    # Build coupled component macro
    if project.coupled:
        for inst in project.coupled.instances:
            var_name = _to_snake_case(inst.instance_name)
            mod_name = _to_snake_case(inst.atomic_ref)
            components_macro += f"        {var_name}: {mod_name}::{inst.atomic_ref},\n"

        for coup in project.coupled.couplings:
            src_parts = coup.from_instance.split(".")
            dst_parts = coup.to_instance.split(".")
            if len(src_parts) == 2 and len(dst_parts) == 2:
                src_inst = _to_snake_case(src_parts[0])
                dst_inst = _to_snake_case(dst_parts[0])
                couplings_macro += f"        {src_inst}.{src_parts[1]} -> {dst_inst}.{dst_parts[1]},\n"
            elif len(src_parts) == 1 and len(dst_parts) == 2:
                couplings_macro += f"        {src_parts[0]} -> {_to_snake_case(dst_parts[0])}.{dst_parts[1]},\n"
            elif len(src_parts) == 2 and len(dst_parts) == 1:
                couplings_macro += f"        {_to_snake_case(src_parts[0])}.{src_parts[1]} -> {dst_parts[0]},\n"

    is_async = project.project.simulation_type == SimulationType.REAL_TIME_ASYNC
    is_host = project.project.simulation_type == SimulationType.REAL_TIME_SIMULATION

    if is_host:
        main_fn = _rust_no_std_host_main(sim_struct)
    elif is_async:
        main_fn = _rust_no_std_async_main(sim_struct)
    else:
        main_fn = _rust_no_std_blocking_main(sim_struct)

    # Real Time Simulation runs on the host, so it keeps the std prelude and entry point
    no_std_header = "" if is_host else "#![no_std]\n#![no_main]\n\n"

    return f"""//! {project.project.description or f'DEVS simulation {project.project.code_folder}'}

{no_std_header}// ------------------ Modules ------------------
{mods}
{handlers_note}// ------------------ Coupled DEVS model ------------------

xdevs::component!(
    ident = {sim_struct},
{ports_macro}    components = {{
{components_macro}    }},
    couplings = {{
{couplings_macro}    }}
);

// ------------------ Main ------------------

{main_fn}
"""


def _rust_no_std_host_main(sim_struct: str) -> str:
    """Generate the host main. Everything is commented out so the project compiles as generated."""
    return f"""// use xdevs::simulator::{{Config, Simulator}};

fn main() {{
    // TODO: Configure simulation parameters
    // let total_time = 100.0;
    // let time_scale = 1.0;

    // ------------------ DEVS Models ------------------

    // Important! Complete parameters for each of the following constructors:
    // let my_component = my_module::MyComponent::new(my_module::MyComponentState::new(/* ... */));

    // The component order decides the tie-break between simultaneous events
    // let coupled_model = {sim_struct}::new(/* components in declaration order */);

    // ------------------ Simulation ------------------

    // let mut simulator = Simulator::new(coupled_model);
    // let sim_config = Config::new(0.0, total_time, time_scale, None);

    // Real-time simulation with a blocking wait on the host
    // simulator.simulate_rt(
    //     &sim_config,
    //     xdevs::simulator::std::sleep(&sim_config),
    //     |_| {{}},
    // );
}}
"""


def _rust_no_std_async_main(sim_struct: str) -> str:
    return f"""use embassy_executor::Spawner;
use embassy_time::{{Duration, Timer}};
use esp_hal::clock::CpuClock;
use esp_hal::timer::timg::TimerGroup;
use rtt_target::rprintln;

#[panic_handler]
fn panic(panic_info: &core::panic::PanicInfo) -> ! {{
    rprintln!("{{}}", panic_info);
    loop {{}}
}}

esp_bootloader_esp_idf::esp_app_desc!();

#[esp_rtos::main]
async fn main(_spawner: Spawner) -> ! {{
    rtt_target::rtt_init_print!();

    let config = esp_hal::Config::default().with_cpu_clock(CpuClock::max());
    let peripherals = esp_hal::init(config);

    let timg0 = TimerGroup::new(peripherals.TIMG0);
    let sw_interrupt = esp_hal::interrupt::software::SoftwareInterruptControl::new(peripherals.SW_INTERRUPT);
    esp_rtos::start(timg0.timer0, sw_interrupt.software_interrupt0);

    rprintln!("=== xDEVS No-Std Async Simulation: {sim_struct} ===");

    // TODO: Initialize hardware and create component states
    // TODO: Create coupled model and run RT simulation

    loop {{
        Timer::after(Duration::from_millis(100)).await;
    }}
}}"""


def _rust_no_std_blocking_main(sim_struct: str) -> str:
    return f"""use esp_hal::clock::CpuClock;
use esp_hal::delay::Delay;
use rtt_target::rprintln;

#[panic_handler]
fn panic(panic_info: &core::panic::PanicInfo) -> ! {{
    rprintln!("{{}}", panic_info);
    loop {{}}
}}

esp_bootloader_esp_idf::esp_app_desc!();

#[esp_hal::main]
fn main() -> ! {{
    rtt_target::rtt_init_print!();

    let config = esp_hal::Config::default().with_cpu_clock(CpuClock::max());
    let _peripherals = esp_hal::init(config);
    let delay = Delay::new();

    rprintln!("=== xDEVS No-Std Blocking Simulation: {sim_struct} ===");

    // TODO: Initialize hardware and create component states
    // TODO: Create coupled model and run simulation loop

    loop {{
        delay.delay_millis(100);
    }}
}}"""


def _rust_no_std_handler_deps(project: DevsForgeProject) -> str:
    """Extra crates of the Async handler files that DevsForge writes from the Handler tab.

    `embedded-channel` uses an Embassy channel and several Input Handlers are combined with `select`.
    RunSimulation detects the same crates, but only from the files that exist when it generates.
    """
    if project.project.simulation_type != SimulationType.REAL_TIME_ASYNC or not project.coupled:
        return ""
    inputs = [h for h in project.coupled.handlers
              if h.direction == "IN" and h.kind in ("", "function", "embedded-channel")]
    lines = []
    if any(h.kind == "embedded-channel" for h in inputs):
        lines.append('embassy-sync = "0.7.2"')
    if len(inputs) > 1:
        lines.append('embassy-futures = "0.1"')
    return "\n\n# Additional dependencies\n" + "\n".join(lines) if lines else ""


def _rust_no_std_cargo_toml(project: DevsForgeProject, sim_snake: str) -> str:
    is_async = project.project.simulation_type == SimulationType.REAL_TIME_ASYNC
    is_host = project.project.simulation_type == SimulationType.REAL_TIME_SIMULATION
    chip = BOARD_INFO[project.project.target_board][0]

    # Same dependencies as RunSimulation.#generateCargoToml
    if is_host:
        # Runs on the host PC, so none of the ESP32 crates are needed
        deps = 'xdevs-no-std = { version = "=0.3.0", features = ["std"] }'
    elif is_async:
        deps = "\n".join([
            f'esp-hal = {{ version = "~1.1.0", features = ["{chip}", "unstable"] }}',
            f'esp-rtos = {{ version = "0.3.0", features = ["embassy", "{chip}"] }}',
            f'esp-bootloader-esp-idf = {{ version = "0.5.0", features = ["{chip}"] }}',
            'embassy-executor = { version = "0.10.0" }',
            'embassy-time = "0.5.0"',
            'rtt-target = "0.6.2"',
            'critical-section = "1.2.0"',
            'static_cell = "2.1.1"',
            'xdevs-no-std = { version = "=0.3.0", features = ["embassy"] }',
        ])
    else:
        deps = "\n".join([
            f'esp-hal = {{ version = "~1.1.0", features = ["{chip}", "unstable"] }}',
            f'esp-rtos = {{ version = "0.3.0", features = ["{chip}"] }}',
            f'esp-bootloader-esp-idf = {{ version = "0.5.0", features = ["{chip}"] }}',
            'rtt-target = "0.6.2"',
            'critical-section = "1.2.0"',
            'static_cell = "2.1.1"',
            'xdevs-no-std = "=0.3.0"',
        ])

    return f"""[package]
edition = "2024"
name = "{sim_snake}"
rust-version = "1.88"
version = "0.1.0"

[[bin]]
name = "{sim_snake}"
path = "src/bin/{sim_snake}.rs"

[dependencies]
{deps}{_rust_no_std_handler_deps(project)}

[profile.dev]
opt-level = "s"

[profile.release]
codegen-units = 1
debug = 2
lto = 'fat'
opt-level = 's'
"""
