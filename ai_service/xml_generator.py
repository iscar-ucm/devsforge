"""
XML generator for DevsForge project files.

Produces XML that matches the format expected by DevsForge's frontend
(mxGraph-based diagram editor). The XML includes:
- Project metadata (filename, date)
- Simulation settings (language, class name, type)
- Atomic model definitions with ports, positions, and code sections
- Coupled model with instances, instance-ports, and connections

Output format is compatible with existing projects like GPT_Python.xml,
GPT_Java.xml, and GPT_Rust.xml found in the code/ directory.

Main function:
    generate_xml(project: DevsForgeProject) -> str
"""
from __future__ import annotations
import html
from lxml import etree
from schemas import (DevsForgeProject, Language, TargetBoard, RunMode, HANDLER_KINDS,
                     is_rust_no_std_hardware)
from datetime import datetime, timezone


def _escape(text: str) -> str:
    """Escape text for XML attribute values using &#10; for newlines."""
    if not text:
        return ""
    return text.replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;").replace('"', "&quot;")


def generate_xml(project: DevsForgeProject) -> str:
    """Generate a DevsForge XML string from a canonical project schema."""
    root = etree.Element("devsforge")

    # Metadata
    filename = project.project.xml_name
    if not filename.endswith(".xml"):
        filename += ".xml"
    meta = etree.SubElement(root, "metadata")
    meta.set("filename", filename)
    meta.set("date", datetime.now(timezone.utc).isoformat(timespec="milliseconds").replace("+00:00", "Z"))
    coupled = project.coupled
    is_open = bool(coupled and (coupled.root_ports or coupled.handlers))
    if is_open:
        meta.set("formatVersion", "2")

    # Project
    proj_el = etree.SubElement(root, "project")
    proj_el.set("codeFolder", project.project.code_folder)
    proj_el.set("description", project.project.description)

    # Simulation
    sim_el = etree.SubElement(root, "simulation")
    sim_el.set("codeLanguage", project.project.language.value)
    sim_class_name = build_simulation_class_name(project)
    sim_el.set("className", sim_class_name)
    sim_el.set("description", f"Simulation {project.project.code_folder}")
    sim_el.set("typeSimulation", project.project.simulation_type.value)
    # Same rule as the app: omitted for the defaults, so closed models keep the old format
    if is_rust_no_std_hardware(project.project.language, project.project.simulation_type):
        if project.project.target_board != TargetBoard.ESP32_C3:
            sim_el.set("targetBoard", project.project.target_board.value)
        if project.project.run_mode != RunMode.SIMULATION:
            sim_el.set("runMode", project.project.run_mode.value)

    # Atomics
    atomics_el = etree.SubElement(root, "atomics")
    id_counter = 2
    port_id_map: dict[str, dict[str, int]] = {}  # atomic_name -> {port_name: id}

    for idx, atomic in enumerate(project.atomic_models):
        atomic_id = id_counter
        id_counter += 1

        a_el = etree.SubElement(atomics_el, "atomic")
        a_el.set("id", str(atomic_id))
        a_el.set("name", atomic.name)
        a_el.set("description", atomic.description or f"{atomic.name} atomic model.")
        a_el.set("codeLanguage", project.project.language.value)
        # Position: distribute horizontally
        x = 20 + idx * 190
        a_el.set("x", str(x))
        a_el.set("y", "70")
        a_el.set("width", "130")
        a_el.set("height", "80")

        ports_el = etree.SubElement(a_el, "ports")
        port_id_map[atomic.name] = {}

        # Input ports
        all_ports = [(p, "IN") for p in atomic.input_ports] + [(p, "OUT") for p in atomic.output_ports]
        in_count = 0
        out_count = 0
        for port, port_type in all_ports:
            port_id = id_counter
            id_counter += 1
            port_id_map[atomic.name][port.name] = port_id

            p_el = etree.SubElement(ports_el, "port")
            p_el.set("id", str(port_id))
            p_el.set("name", port.name)
            p_el.set("type", port_type)
            p_el.set("description", port.description)
            p_el.set("dataType", port.data_type)

            if port_type == "IN":
                y_ratio = round(0.1875 + in_count * 0.3125, 4)
                p_el.set("x", "0")
                in_count += 1
            else:
                y_ratio = round(0.1875 + out_count * 0.3125, 4)
                p_el.set("x", "1")
                out_count += 1

            p_el.set("y", str(y_ratio))
            p_el.set("width", "30")
            p_el.set("height", "15")
            p_el.set("relative", "true")
            p_el.set("offset-x", "0")
            p_el.set("offset-y", "0")

        # Code section
        code_el = etree.SubElement(a_el, "code")
        lang = project.project.language

        libs_el = etree.SubElement(code_el, "libraries")
        libs_el.set("declare", _get_default_libraries(atomic.name, lang, atomic))

        attrs_el = etree.SubElement(code_el, "attributes")
        attrs_el.set("declare", _get_default_attributes(atomic, lang))

        constr_el = etree.SubElement(code_el, "constructor")
        constr_declare, constr_body = _get_default_constructor(atomic, lang)
        constr_el.set("declare", constr_declare)
        constr_el.set("body", constr_body)

        init_el = etree.SubElement(code_el, "initialize")
        init_el.set("declare", "")
        init_el.set("body", _get_default_initialize(atomic, lang))

        exit_el = etree.SubElement(code_el, "exit")
        exit_el.set("declare", "")
        exit_el.set("body", "")

        imp_name = _get_imp_var_name(atomic.name, lang)
        deltint_body, deltext_body, lambda_body = _get_method_bodies(imp_name, lang)

        deltint_el = etree.SubElement(code_el, "deltint")
        deltint_el.set("declare", "")
        deltint_el.set("body", deltint_body)

        deltext_el = etree.SubElement(code_el, "deltext")
        deltext_el.set("declare", _get_deltext_declare(lang))
        deltext_el.set("body", deltext_body)

        lambda_el = etree.SubElement(code_el, "lambda")
        lambda_el.set("declare", "")
        lambda_el.set("body", lambda_body)

    # Connections (empty for now)
    etree.SubElement(root, "connections")

    # Coupled
    coupled_el = etree.SubElement(root, "coupled")

    # Open model: the boundary leaves room for the Input Handlers on its left and Output Handlers on its right
    inst_x0 = 240 if is_open else 40
    inst_y0 = 80 if is_open else 40
    root_port_ids: dict[str, int] = {}
    if is_open:
        n_inst = len(coupled.instances) if coupled.instances else 1
        boundary = {"x": 200, "y": 40, "width": max(n_inst * 180 + 60, 300), "height": 320}
        b_el = etree.SubElement(coupled_el, "boundary")
        b_el.set("id", str(id_counter))
        id_counter += 1
        for k, v in boundary.items():
            b_el.set(k, str(v))

        rports_el = etree.SubElement(coupled_el, "ports")
        for direction in ("IN", "OUT"):
            same = [p for p in coupled.root_ports if p.type == direction]
            for k, port in enumerate(same):
                rp_el = etree.SubElement(rports_el, "port")
                rp_el.set("id", str(id_counter))
                root_port_ids[port.name] = id_counter
                id_counter += 1
                rp_el.set("name", port.name)
                rp_el.set("type", direction)
                rp_el.set("dataType", port.data_type or "Job")
                rp_el.set("side", "left" if direction == "IN" else "right")
                rp_el.set("offset", str(round((k + 1) / (len(same) + 1), 4)))

    instances_el = etree.SubElement(coupled_el, "instances")

    instance_port_ids: dict[str, dict[str, int]] = {}  # instance_name -> {port_name: id}

    if project.coupled and project.coupled.instances:
        for inst_idx, instance in enumerate(project.coupled.instances):
            inst_id = id_counter
            id_counter += 1

            inst_el = etree.SubElement(instances_el, "instance")
            inst_el.set("id", str(inst_id))
            inst_el.set("name", instance.instance_name)
            inst_el.set("description", instance.description)
            inst_el.set("atomic-ref", instance.atomic_ref)
            x = inst_x0 + inst_idx * 180
            inst_el.set("x", str(x))
            inst_el.set("y", str(inst_y0 + (inst_idx % 2) * 160))
            inst_el.set("width", "130")
            inst_el.set("height", "80")

            iports_el = etree.SubElement(inst_el, "instance-ports")
            instance_port_ids[instance.instance_name] = {}

            # Find atomic model to get ports
            atomic_model = next((a for a in project.atomic_models if a.name == instance.atomic_ref), None)
            if atomic_model:
                port_index_in = 0
                port_index_out = 0
                for port in atomic_model.input_ports:
                    ip_id = id_counter
                    id_counter += 1
                    instance_port_ids[instance.instance_name][port.name] = ip_id

                    ip_el = etree.SubElement(iports_el, "instance-port")
                    ip_el.set("id", str(ip_id))
                    ip_el.set("type", "IN")
                    ip_el.set("name", port.name)
                    ip_el.set("index", str(port_index_in))
                    port_index_in += 1

                for port in atomic_model.output_ports:
                    ip_id = id_counter
                    id_counter += 1
                    instance_port_ids[instance.instance_name][port.name] = ip_id

                    ip_el = etree.SubElement(iports_el, "instance-port")
                    ip_el.set("id", str(ip_id))
                    ip_el.set("type", "OUT")
                    ip_el.set("name", port.name)
                    ip_el.set("index", str(port_index_out))
                    port_index_out += 1

    # Coupled connections (EIC/EOC use the root port ids)
    cc_el = etree.SubElement(coupled_el, "coupled-connections")

    def _port_id(ref: str) -> int | None:
        parts = ref.split(".")
        if len(parts) == 1:
            return root_port_ids.get(ref)
        if len(parts) == 2:
            return instance_port_ids.get(parts[0], {}).get(parts[1])
        return None

    if project.coupled and project.coupled.couplings:
        for coupling in project.coupled.couplings:
            src_port_id = _port_id(coupling.from_instance)
            dst_port_id = _port_id(coupling.to_instance)
            if src_port_id and dst_port_id:
                conn_id = id_counter
                id_counter += 1
                conn_el = etree.SubElement(cc_el, "coupled-connection")
                conn_el.set("id", str(conn_id))
                conn_el.set("source-port-id", str(src_port_id))
                conn_el.set("target-port-id", str(dst_port_id))
                conn_el.set("dataTypeError", "false")
                conn_el.set("strokeColor", "#333333")
                conn_el.set("strokeWidth", "2")

    if is_open:
        id_counter = _append_handlers(root, project, root_port_ids, boundary, id_counter)

    # Format output
    xml_str = etree.tostring(root, pretty_print=True, xml_declaration=False, encoding="unicode")
    return xml_str


def _append_handlers(root, project: DevsForgeProject, root_port_ids: dict[str, int],
                     boundary: dict, id_counter: int) -> int:
    """<handlers> and <handler-links> (spec H.4), after </coupled>. Returns the next free id."""
    handlers_el = etree.SubElement(root, "handlers")
    links_el = etree.SubElement(root, "handler-links")
    counts = {"IN": 0, "OUT": 0}

    for handler in project.coupled.handlers:
        direction = "OUT" if handler.direction == "OUT" else "IN"
        kind = handler.kind or ("function" if direction == "IN" else "callback")
        h_id = id_counter
        id_counter += 1

        h_el = etree.SubElement(handlers_el, "handler")
        h_el.set("id", str(h_id))
        h_el.set("name", handler.name)
        h_el.set("direction", direction)
        h_el.set("kind", kind)
        x = 20 if direction == "IN" else boundary["x"] + boundary["width"] + 60
        h_el.set("x", str(x))
        h_el.set("y", str(boundary["y"] + 40 + counts[direction] * 110))
        h_el.set("width", "120")
        h_el.set("height", "64")
        counts[direction] += 1

        # Declared parameters, completed with the defaults of the kind
        defaults = HANDLER_KINDS.get(kind, {}).get("params", {}).get(direction, {})
        params = {name: value.replace("{name}", handler.name) for name, value in defaults.items()}
        params.update(handler.params)
        params_el = etree.SubElement(h_el, "params")
        for name, value in params.items():
            p_el = etree.SubElement(params_el, "param")
            p_el.set("name", name)
            p_el.set("value", value)

        map_el = etree.SubElement(h_el, "port-map")
        port_ids = [root_port_ids[p] for p in handler.ports if p in root_port_ids]
        for port_id in port_ids:
            etree.SubElement(map_el, "map").set("root-port-ref", str(port_id))
        etree.SubElement(h_el, "code")

        for port_id in port_ids:
            link_el = etree.SubElement(links_el, "handler-link")
            link_el.set("id", str(id_counter))
            id_counter += 1
            link_el.set("handler-ref", str(h_id))
            link_el.set("root-port-ref", str(port_id))

    return id_counter


def build_simulation_class_name(project: DevsForgeProject) -> str:
    """Build the simulation class name in PascalCase based on project settings.

    Converts code_folder (e.g. 'test_ia_gpt_py') to PascalCase ('TestIaGptPy')
    then appends 'Simulation' + simulation type suffix in PascalCase.
    This ensures that RunSimulation.js can convert it back to snake_case correctly.
    """
    # Convert snake_case/kebab-case folder name to PascalCase
    parts = project.project.code_folder.replace("-", "_").split("_")
    base = "".join(part.capitalize() for part in parts if part)
    # Map simulation types to PascalCase suffixes (must match code_generator)
    sim_suffix_map = {
        "Sequential": "Sequential",
        "Parallel": "Parallel",
        "Real Time": "Rt",
        "Real Time ESP32-C3": "RtEsp32C3",
        "Real Time Blocking": "RtBlocking",
        "Real Time Async": "RtAsync",
        "Real Time Simulation": "RtHost",
    }
    sim_suffix = sim_suffix_map.get(project.project.simulation_type.value, "Sequential")
    return f"{base}Simulation{sim_suffix}"


def _get_imp_var_name(atomic_name: str, lang: Language) -> str:
    """Get the implementation variable name."""
    if lang in (Language.PYTHON, Language.RUST, Language.RUST_NO_STD):
        # snake_case
        import re
        snake = re.sub(r'(?<!^)(?=[A-Z])', '_', atomic_name).lower()
        return f"{snake}_imp"
    else:
        # camelCase
        return f"{atomic_name[0].lower()}{atomic_name[1:]}Imp"


def _get_method_bodies(imp_name: str, lang: Language) -> tuple[str, str, str]:
    """deltint, deltext and lambda bodies; same text as Atomic.#updateMethodBodies in the app."""
    if lang == Language.JAVA:
        return (f"this.{imp_name}.deltint(this);", f"this.{imp_name}.deltext(e, this);",
                f"this.{imp_name}.lambda(this);")
    if lang == Language.RUST:
        return (f"// deltint implementation for Rust\n{imp_name}::delta_int(self);",
                f"// deltext implementation for Rust\n{imp_name}::delta_ext(self, e);",
                f"// lambda implementation for Rust\n{imp_name}::lambda(self);")
    if lang == Language.RUST_NO_STD:
        return (f"{imp_name}::delta_int(state);", f"{imp_name}::delta_ext(state, x, e);",
                f"{imp_name}::lambda(state, output);")
    return (f"self.{imp_name}.deltint(self)", f"self.{imp_name}.deltext(e, self)",
            f"self.{imp_name}.lambdaf(self)")


def _get_default_libraries(name: str, lang: Language, atomic) -> str:
    """Default library imports."""
    if lang == Language.PYTHON:
        return "from xdevs import PHASE_ACTIVE"
    elif lang == Language.JAVA:
        return ""
    elif lang in (Language.RUST, Language.RUST_NO_STD):
        return ""
    return ""


def _get_default_attributes(atomic, lang: Language) -> str:
    """Default attributes declaration."""
    if lang == Language.JAVA:
        return ""
    elif lang == Language.PYTHON:
        return ""
    elif lang in (Language.RUST, Language.RUST_NO_STD):
        return "pub sigma: f64,"
    return ""


def _get_default_constructor(atomic, lang: Language) -> tuple[str, str]:
    """Default constructor declare and body."""
    if lang == Language.JAVA:
        return ("", "")
    elif lang == Language.PYTHON:
        return ("", "")
    elif lang in (Language.RUST, Language.RUST_NO_STD):
        return ("", "Self {\n    sigma: f64::INFINITY,\n    component,\n}")
    return ("", "")


def _get_default_initialize(atomic, lang: Language) -> str:
    """Default initialize body."""
    if lang == Language.PYTHON:
        return "self.passivate()"
    elif lang == Language.JAVA:
        return "super.passivate();"
    return ""


def _get_deltext_declare(lang: Language) -> str:
    """Get deltext method declaration parameter."""
    if lang == Language.JAVA:
        return "double e"
    elif lang == Language.PYTHON:
        return "e"
    elif lang in (Language.RUST, Language.RUST_NO_STD):
        return "e: f64"
    return "e"
