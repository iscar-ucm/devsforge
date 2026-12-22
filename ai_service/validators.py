"""
DEVS model validation rules for the DevsForge AI service.

Validates a DevsForgeProject against structural and semantic rules:
    1. Project-level: xml_name and code_folder must be defined
    2. Language compatibility: simulation type must be valid for chosen language
    3. Atomic models: unique names, at least one port, port data types defined
    4. Coupled model: instance references resolve, couplings reference valid instances
    5. Connection completion: infer missing couplings using port data type matching

Returns a list of ClarificationItem objects (field + question) that the
orchestrator converts into natural-language follow-up questions.

Main functions:
    validate_project(project: DevsForgeProject) -> list[ClarificationItem]
    complete_couplings(project: DevsForgeProject, expected_count: int | None = None) -> None
    complete_open_couplings(project: DevsForgeProject) -> None
"""
from __future__ import annotations
import re
import unicodedata
from schemas import (
    DevsForgeProject, ClarificationItem, Language, SimulationType,
    LANGUAGE_SIMULATION_MAP, PortSchema, CouplingSchema, InstanceSchema,
    CoupledSchema, RootPortSchema, HANDLER_KINDS, is_handler_kind_available
)


# File and folder names written under code/: no path separators, no '..'
SAFE_FILE_NAME = re.compile(r"^[A-Za-z0-9_][A-Za-z0-9_-]*$")
# Atomic and handler names become class/module and file names
IDENTIFIER = re.compile(r"^[A-Za-z_][A-Za-z0-9_]*$")


def validate_project(project: DevsForgeProject) -> list[ClarificationItem]:
    """Validate a DevsForge project and return list of issues/questions."""
    issues: list[ClarificationItem] = []
    normalize_names(project)

    # 1. Project-level validation
    xml_base = project.project.xml_name[:-4] if project.project.xml_name.lower().endswith(".xml") else project.project.xml_name
    if xml_base and not SAFE_FILE_NAME.match(xml_base):
        issues.append(ClarificationItem(
            field="project.xml_name",
            question=f"The project name '{project.project.xml_name}' can only use letters, digits, '_' and '-'. Which name should it have?",
            context="It is the name of the .xml file inside code/."
        ))
    if project.project.code_folder and not SAFE_FILE_NAME.match(project.project.code_folder):
        issues.append(ClarificationItem(
            field="project.code_folder",
            question=f"The code folder '{project.project.code_folder}' can only use letters, digits, '_' and '-'. Which name should it have?",
            context="It is a single folder inside code/ (no paths)."
        ))
    if not project.project.xml_name:
        issues.append(ClarificationItem(
            field="project.xml_name",
            question="What should the project/XML file be named?",
            context="This name will be used for the .xml file."
        ))

    if not project.project.code_folder:
        issues.append(ClarificationItem(
            field="project.code_folder",
            question="What should the code folder be named?",
            context="This folder will be created inside code/ directory."
        ))

    # 2. Language + simulation type compatibility
    lang = project.project.language
    sim_type = project.project.simulation_type
    valid_sims = LANGUAGE_SIMULATION_MAP.get(lang, [])
    if sim_type not in valid_sims:
        issues.append(ClarificationItem(
            field="project.simulation_type",
            question=f"Simulation type '{sim_type}' is not compatible with '{lang}'. Valid options: {[s.value for s in valid_sims]}. Which one do you prefer?",
            context=f"Language: {lang}"
        ))

    # 3. Atomic models validation
    if not project.atomic_models:
        issues.append(ClarificationItem(
            field="atomic_models",
            question="No atomic models were defined. Please describe at least one atomic model with its name, purpose, and ports.",
            context=""
        ))

    atomic_names = set()
    atomic_names_lower = {}  # Maps lowercase name -> original name
    for atomic in project.atomic_models:
        # Unique name (case-insensitive)
        if atomic.name.lower() in atomic_names_lower:
            issues.append(ClarificationItem(
                field=f"atomic_models.{atomic.name}",
                question=f"Atomic model name '{atomic.name}' is duplicated. Please provide a unique name.",
                context=""
            ))
        atomic_names.add(atomic.name)
        atomic_names_lower[atomic.name.lower()] = atomic.name

        if not IDENTIFIER.match(atomic.name):
            issues.append(ClarificationItem(
                field=f"atomic_models.{atomic.name}",
                question=f"Atomic model name '{atomic.name}' must be an identifier (letters, digits and '_', not starting with a digit). Which name should it have?",
                context=""
            ))

        # Must have at least one port
        if not atomic.input_ports and not atomic.output_ports:
            issues.append(ClarificationItem(
                field=f"atomic_models.{atomic.name}.ports",
                question=f"Atomic model '{atomic.name}' has no ports. What input and output ports should it have?",
                context=f"Description: {atomic.description}"
            ))

        # Port name validation - infer from couplings if empty
        for port in atomic.input_ports + atomic.output_ports:
            if not port.name or port.name.strip() == "":
                # Try to infer port name from couplings
                inferred = _infer_port_name(project, atomic.name, port)
                if inferred:
                    port.name = inferred
                else:
                    # Generate a default name based on type and position
                    prefix = "i_" if port.type == "IN" else "o_"
                    idx = (atomic.input_ports if port.type == "IN" else atomic.output_ports).index(port)
                    port.name = f"{prefix}port{idx}"

        # Port data types - assign default if missing instead of asking
        for port in atomic.input_ports + atomic.output_ports:
            if not port.data_type or port.data_type.lower() in ("unknown", "?", ""):
                port.data_type = "Job"  # Default to Job type

    # 4. Coupled model validation
    if project.coupled:
        if not IDENTIFIER.match(project.coupled.name):
            project.coupled.name = _identifier_from(project.coupled.name)
        for instance in project.coupled.instances:
            # Case-insensitive match for atomic_ref
            if instance.atomic_ref.lower() in atomic_names_lower:
                # Auto-correct casing to match the defined atomic model
                instance.atomic_ref = atomic_names_lower[instance.atomic_ref.lower()]
            else:
                issues.append(ClarificationItem(
                    field=f"coupled.instances.{instance.instance_name}",
                    question=f"Instance '{instance.instance_name}' references atomic '{instance.atomic_ref}' which is not defined.",
                    context=""
                ))

        # Coupling validation (case-insensitive instance name matching)
        fix_reversed_couplings(project)
        complete_root_ports(project)
        root_port_names = {p.name for p in project.coupled.root_ports}
        instance_names = {i.instance_name for i in project.coupled.instances}
        instance_names_lower = {name.lower(): name for name in instance_names}
        for coupling in project.coupled.couplings:
            src_parts = coupling.from_instance.split(".")
            dst_parts = coupling.to_instance.split(".")
            if len(src_parts) == 1 and len(dst_parts) == 1:
                issues.append(ClarificationItem(
                    field="coupled.couplings",
                    question=f"Coupling '{coupling.from_instance}' -> '{coupling.to_instance}' connects two root ports directly; one side must be an instance port.",
                    context=f"Root ports: {sorted(root_port_names)}"
                ))
                continue
            # A bare name is a root port (EIC source / EOC target), already declared by complete_root_ports
            if len(src_parts) == 1:
                src_parts = [None]
            if len(dst_parts) == 1:
                dst_parts = [None]
            if src_parts[0] is not None:
                if src_parts[0] not in instance_names and src_parts[0].lower() in instance_names_lower:
                    # Auto-correct casing
                    src_parts[0] = instance_names_lower[src_parts[0].lower()]
                    coupling.from_instance = ".".join(src_parts)
                elif src_parts[0] not in instance_names:
                    issues.append(ClarificationItem(
                        field="coupled.couplings",
                        question=f"Coupling source '{coupling.from_instance}' references unknown instance '{src_parts[0]}'.",
                        context=f"Known instances: {list(instance_names)}"
                    ))
            if dst_parts[0] is not None:
                if dst_parts[0] not in instance_names and dst_parts[0].lower() in instance_names_lower:
                    # Auto-correct casing
                    dst_parts[0] = instance_names_lower[dst_parts[0].lower()]
                    coupling.to_instance = ".".join(dst_parts)
                elif dst_parts[0] not in instance_names:
                    issues.append(ClarificationItem(
                        field="coupled.couplings",
                        question=f"Coupling target '{coupling.to_instance}' references unknown instance '{dst_parts[0]}'.",
                        context=f"Known instances: {list(instance_names)}"
                    ))
            issues.extend(_check_coupling_direction(project, coupling))

        issues.extend(_validate_handlers(project))

    return issues


def _identifier_from(name: str, default: str = "TopModel") -> str:
    """Identifier for a free-form name: accents removed, other characters replaced by '_'."""
    ascii_name = unicodedata.normalize("NFKD", name).encode("ascii", "ignore").decode()
    ident = re.sub(r"_+", "_", re.sub(r"[^A-Za-z0-9_]+", "_", ascii_name)).strip("_")
    if not ident or ident[0].isdigit():
        ident = f"M_{ident}" if ident else default
    return ident


def normalize_names(project: DevsForgeProject) -> None:
    """Make port names valid identifiers and drop duplicate root ports and couplings.

    A renamed port is renamed everywhere it is referenced (couplings and handlers). Idempotent.
    """
    c = project.coupled
    port_map: dict[str, dict[str, str]] = {}
    for atomic in project.atomic_models:
        taken = {p.name for p in atomic.input_ports + atomic.output_ports if IDENTIFIER.match(p.name or "")}
        mapping: dict[str, str] = {}
        for port in atomic.input_ports + atomic.output_ports:
            if not port.name or IDENTIFIER.match(port.name):
                continue
            new = mapping.get(port.name)
            if not new:
                base = _identifier_from(port.name, "port")
                new, n = base, 2
                while new in taken:
                    new, n = f"{base}_{n}", n + 1
                taken.add(new)
                mapping[port.name] = new
            port.name = new
        port_map[atomic.name.lower()] = mapping
    if not c:
        return

    atomic_of = {i.instance_name.lower(): i.atomic_ref.lower() for i in c.instances}
    root_map: dict[str, str] = {}
    seen: set[str] = set()
    unique_roots = []
    for p in c.root_ports:
        if p.name and not IDENTIFIER.match(p.name):
            root_map[p.name] = _identifier_from(p.name, "port")
            p.name = root_map[p.name]
        if p.name in seen:
            continue
        seen.add(p.name)
        unique_roots.append(p)
    c.root_ports = unique_roots
    for h in c.handlers:
        h.ports = [root_map.get(n, n) for n in h.ports]

    def fix(ref: str) -> str:
        if "." not in ref:
            return root_map.get(ref) or (_identifier_from(ref, "port") if ref and not IDENTIFIER.match(ref) else ref)
        inst, port = ref.split(".", 1)
        mapping = port_map.get(atomic_of.get(inst.lower(), ""), {})
        return f"{inst}.{mapping.get(port, port)}"

    pairs = set()
    unique_couplings = []
    for cp in c.couplings:
        cp.from_instance, cp.to_instance = fix(cp.from_instance), fix(cp.to_instance)
        key = (cp.from_instance, cp.to_instance)
        if key not in pairs:
            pairs.add(key)
            unique_couplings.append(cp)
    c.couplings = unique_couplings


def _instance_port_names(project: DevsForgeProject, instance_name: str):
    """(atomic name, input port names, output port names) of an instance, or None if unresolved."""
    inst = next((i for i in project.coupled.instances if i.instance_name.lower() == instance_name.lower()), None)
    if not inst:
        return None
    atomic = next((a for a in project.atomic_models if a.name.lower() == inst.atomic_ref.lower()), None)
    if not atomic:
        return None
    return atomic.name, {p.name for p in atomic.input_ports}, {p.name for p in atomic.output_ports}


def fix_reversed_couplings(project: DevsForgeProject) -> None:
    """Swap the couplings written backwards (input port -> output port); run before inferring couplings."""
    if not project.coupled:
        return
    for c in project.coupled.couplings:
        if "." not in c.from_instance or "." not in c.to_instance:
            continue
        src = _instance_port_names(project, c.from_instance.split(".")[0])
        dst = _instance_port_names(project, c.to_instance.split(".")[0])
        if src and dst and c.from_instance.split(".", 1)[1] in src[1] - src[2] \
                and c.to_instance.split(".", 1)[1] in dst[2] - dst[1]:
            c.from_instance, c.to_instance = c.to_instance, c.from_instance


def _check_coupling_direction(project: DevsForgeProject, coupling: CouplingSchema) -> list[ClarificationItem]:
    """A coupling goes from an output port (or an IN root port) to an input port (or an OUT root port)."""
    issues: list[ClarificationItem] = []
    roots = {p.name: p for p in project.coupled.root_ports}
    src_ref, dst_ref = coupling.from_instance, coupling.to_instance
    src = _instance_port_names(project, src_ref.split(".")[0]) if "." in src_ref else None
    dst = _instance_port_names(project, dst_ref.split(".")[0]) if "." in dst_ref else None
    src_port = src_ref.split(".", 1)[1] if "." in src_ref else src_ref
    dst_port = dst_ref.split(".", 1)[1] if "." in dst_ref else dst_ref

    def ports_hint(info) -> str:
        return f"{info[0]} inputs: {sorted(info[1])}, outputs: {sorted(info[2])}"

    if src:
        if src_port not in src[2]:
            what = "is an input port" if src_port in src[1] else "does not exist"
            issues.append(ClarificationItem(
                field="coupled.couplings",
                question=f"Coupling '{src_ref}' -> '{dst_ref}': '{src_ref}' {what}; a coupling must start at an output port. Which port should it use?",
                context=ports_hint(src)
            ))
    elif "." not in src_ref and src_port in roots and roots[src_port].type != "IN":
        issues.append(ClarificationItem(
            field="coupled.couplings",
            question=f"Root port '{src_port}' is the source of a coupling but it is declared {roots[src_port].type}; an EIC starts at an IN root port.",
            context=""
        ))
    if dst:
        if dst_port not in dst[1]:
            what = "is an output port" if dst_port in dst[2] else "does not exist"
            issues.append(ClarificationItem(
                field="coupled.couplings",
                question=f"Coupling '{src_ref}' -> '{dst_ref}': '{dst_ref}' {what}; a coupling must end at an input port. Which port should it use?",
                context=ports_hint(dst)
            ))
    elif "." not in dst_ref and dst_port in roots and roots[dst_port].type != "OUT":
        issues.append(ClarificationItem(
            field="coupled.couplings",
            question=f"Root port '{dst_port}' is the target of a coupling but it is declared {roots[dst_port].type}; an EOC ends at an OUT root port.",
            context=""
        ))
    return issues


def _find_instance_port(project: DevsForgeProject, ref: str) -> PortSchema | None:
    """Port of an 'instance.port' reference, or None."""
    parts = ref.split(".")
    if len(parts) != 2 or not project.coupled:
        return None
    inst = next((i for i in project.coupled.instances if i.instance_name.lower() == parts[0].lower()), None)
    if not inst:
        return None
    atomic = next((a for a in project.atomic_models if a.name.lower() == inst.atomic_ref.lower()), None)
    if not atomic:
        return None
    return next((p for p in atomic.input_ports + atomic.output_ports if p.name == parts[1]), None)


def complete_root_ports(project: DevsForgeProject) -> None:
    """Declare the root ports used by EIC/EOC couplings and the handlers, inferring type and data type.

    A bare name as coupling source is an input root port (EIC); as target, an output root port (EOC).
    The data type comes from the instance port at the other end.
    """
    if not project.coupled:
        return
    ports = {p.name: p for p in project.coupled.root_ports}

    def ensure(name: str, port_type: str, other_ref: str | None) -> None:
        port = ports.get(name)
        if port is None:
            port = RootPortSchema(name=name, type=port_type, data_type="")
            project.coupled.root_ports.append(port)
            ports[name] = port
        if not port.data_type and other_ref:
            other = _find_instance_port(project, other_ref)
            if other:
                port.data_type = other.data_type

    for c in project.coupled.couplings:
        src_root = "." not in c.from_instance
        dst_root = "." not in c.to_instance
        if src_root and not dst_root and c.from_instance:
            ensure(c.from_instance, "IN", c.to_instance)
        elif dst_root and not src_root and c.to_instance:
            ensure(c.to_instance, "OUT", c.from_instance)

    for h in project.coupled.handlers:
        for name in h.ports:
            if name not in ports:
                ensure(name, "IN" if h.direction == "IN" else "OUT", None)

    for port in project.coupled.root_ports:
        if not port.data_type:
            port.data_type = "Job"


def complete_open_couplings(project: DevsForgeProject) -> None:
    """Add the EIC/EOC missing for the root ports and handler ports of an open model.

    Run before complete_couplings so the instance ports fed from outside are not wired between instances.
    An IN root port feeds the unique instance input with the same name (else the unique unconnected input of
    compatible data type); an OUT root port is fed by the unique instance output with the same name (else the
    unique output without consumers). When a handler owns the root port, internal couplings into that
    instance input are replaced by the EIC. Ambiguous ports are left untouched.
    """
    c = project.coupled
    if not c or not c.instances or not (c.root_ports or c.handlers):
        return

    atomics = {a.name.lower(): a for a in project.atomic_models}
    inst_atomic = {}
    for inst in c.instances:
        atomic = atomics.get(inst.atomic_ref.lower())
        if atomic:
            inst_atomic[inst.instance_name] = atomic

    declared = {p.name for p in c.root_ports}
    wanted: list[tuple[str, str, str]] = [(p.name, p.type, p.data_type) for p in c.root_ports]
    for h in c.handlers:
        for name in h.ports:
            if name not in declared:
                declared.add(name)
                wanted.append((name, "IN" if h.direction.upper() == "IN" else "OUT", ""))
    handler_ports = {name for h in c.handlers for name in h.ports}

    def compatible(a: str, b: str) -> bool:
        return not a or not b or _types_compatible(a.lower().strip(), b.lower().strip())

    for name, ptype, dtype in wanted:
        is_in = ptype.upper() == "IN"
        if is_in and any(cp.from_instance == name for cp in c.couplings):
            continue
        if not is_in and any(cp.to_instance == name for cp in c.couplings):
            continue

        def ports_of(atomic):
            return atomic.input_ports if is_in else atomic.output_ports

        matches = [(i, p) for i, a in inst_atomic.items() for p in ports_of(a) if p.name == name]
        if not matches:
            if is_in:
                used = {cp.to_instance for cp in c.couplings}
                matches = [(i, p) for i, a in inst_atomic.items() for p in ports_of(a)
                           if f"{i}.{p.name}" not in used and p.name not in declared and compatible(dtype, p.data_type)]
            else:
                used = {cp.from_instance for cp in c.couplings}
                matches = [(i, p) for i, a in inst_atomic.items() for p in ports_of(a)
                           if f"{i}.{p.name}" not in used and p.name not in declared and compatible(dtype, p.data_type)]
        if len(matches) != 1:
            continue

        inst_name, port = matches[0]
        ref = f"{inst_name}.{port.name}"
        if is_in:
            if name in handler_ports:
                c.couplings = [cp for cp in c.couplings if cp.to_instance != ref]
            elif any(cp.to_instance == ref for cp in c.couplings):
                continue
            c.couplings.append(CouplingSchema(**{"from": name, "to": ref}))
        else:
            c.couplings.append(CouplingSchema(**{"from": ref, "to": name}))

    complete_root_ports(project)


def _validate_handlers(project: DevsForgeProject) -> list[ClarificationItem]:
    """Handler names, kinds (catalog H.7 for the language and simulation type) and port mapping."""
    issues: list[ClarificationItem] = []
    lang = project.project.language
    sim_type = project.project.simulation_type
    ports = {p.name: p for p in project.coupled.root_ports}
    names: set[str] = set()
    linked: dict[str, str] = {}

    for h in project.coupled.handlers:
        h.direction = "OUT" if h.direction.upper() == "OUT" else "IN"
        if not h.kind:
            h.kind = "function" if h.direction == "IN" else "callback"
        if not IDENTIFIER.match(h.name):
            issues.append(ClarificationItem(
                field=f"coupled.handlers.{h.name}",
                question=f"Handler name '{h.name}' must be an identifier (letters, digits and '_'). Which name should it have?",
                context="It becomes the Rust module and file name of the handler."
            ))
        if h.name in names or h.name in ports:
            issues.append(ClarificationItem(
                field=f"coupled.handlers.{h.name}",
                question=f"Handler name '{h.name}' is duplicated or clashes with a root port. Please use a unique name.",
                context=""
            ))
        names.add(h.name)

        if not is_handler_kind_available(h.kind, h.direction, lang, sim_type):
            valid = [k for k in HANDLER_KINDS if is_handler_kind_available(k, h.direction, lang, sim_type)]
            issues.append(ClarificationItem(
                field=f"coupled.handlers.{h.name}.kind",
                question=f"Handler '{h.name}' ({h.direction}) cannot be of type '{h.kind}' with {lang.value} / {sim_type.value}. Valid types: {valid}. Which one do you prefer?",
                context=""
            ))

        for name in h.ports:
            port = ports.get(name)
            if port and port.type != h.direction:
                issues.append(ClarificationItem(
                    field=f"coupled.handlers.{h.name}.ports",
                    question=f"Handler '{h.name}' is {h.direction} but root port '{name}' is {port.type}. Should the port or the handler change direction?",
                    context="Input handlers feed IN root ports; output handlers consume OUT root ports."
                ))
            if name in linked and linked[name] != h.name:
                issues.append(ClarificationItem(
                    field=f"coupled.handlers.{h.name}.ports",
                    question=f"Root port '{name}' is linked to handlers '{linked[name]}' and '{h.name}'. Which one should own it?",
                    context="Each root port belongs to a single handler."
                ))
            linked[name] = h.name

    return issues


def _infer_port_name(project: DevsForgeProject, atomic_name: str, port: PortSchema) -> str | None:
    """Try to infer a port name from couplings that reference this atomic model.

    When the LLM leaves a port name empty but includes it in couplings,
    we can recover the name from the coupling definition.
    """
    if not project.coupled or not project.coupled.couplings:
        return None

    # Find instances that reference this atomic model
    instance_names_for_atomic = set()
    if project.coupled.instances:
        for inst in project.coupled.instances:
            if inst.atomic_ref.lower() == atomic_name.lower():
                instance_names_for_atomic.add(inst.instance_name)

    if not instance_names_for_atomic:
        return None

    for coupling in project.coupled.couplings:
        src_parts = coupling.from_instance.split(".")
        dst_parts = coupling.to_instance.split(".")

        # Check if this coupling references our atomic's instance as source (OUT port)
        if port.type == "OUT" and len(src_parts) == 2 and src_parts[0] in instance_names_for_atomic:
            return src_parts[1]

        # Check if this coupling references our atomic's instance as target (IN port)
        if port.type == "IN" and len(dst_parts) == 2 and dst_parts[0] in instance_names_for_atomic:
            return dst_parts[1]

    return None


def complete_couplings(project: DevsForgeProject, expected_count: int | None = None) -> None:
    """Infer and add missing couplings based on port data type matching.

    This function fills in connections that the vision model failed to extract
    from IBD diagrams. Strategy:
    1. Each input port should have at most ONE incoming connection
    2. Output ports can fan-out to multiple inputs (normal in DEVS)
    3. Deterministic connections (only one possible source) are added first
    4. Ambiguous connections prefer sources with fewer existing outgoing connections

    Args:
        project: The DevsForgeProject to complete (modified in place).
        expected_count: The user-stated number of connections, if provided.
    """
    if not project.coupled:
        return
    if not project.coupled.instances:
        return

    # Build lookup: instance_name -> AtomicModelSchema
    instance_to_atomic: dict[str, any] = {}
    for inst in project.coupled.instances:
        atomic = next((a for a in project.atomic_models if a.name == inst.atomic_ref), None)
        if atomic:
            instance_to_atomic[inst.instance_name] = atomic

    if not instance_to_atomic:
        return

    # Track which input ports already have an incoming connection
    connected_inputs: set[str] = set()  # "instance.port"
    # Track outgoing count per output port
    outgoing_count: dict[str, int] = {}  # "instance.port" -> count

    for c in project.coupled.couplings:
        connected_inputs.add(c.to_instance)
        outgoing_count[c.from_instance] = outgoing_count.get(c.from_instance, 0) + 1

    current_count = len(project.coupled.couplings)

    # If we already have the expected count (or more), nothing to do
    if expected_count is not None and current_count >= expected_count:
        return

    # Build instance ordering for topological heuristic
    instance_order: dict[str, int] = {}
    for idx, inst in enumerate(project.coupled.instances):
        instance_order[inst.instance_name] = idx

    # Find all unconnected input ports and their compatible sources
    unconnected: list[tuple[str, list[str]]] = []  # (dst_key, [src_key, ...])

    for inst_name, atomic in instance_to_atomic.items():
        for in_port in atomic.input_ports:
            dst_key = f"{inst_name}.{in_port.name}"
            if dst_key in connected_inputs:
                continue
            in_type = in_port.data_type.lower().strip()
            if not in_type:
                continue

            # Find all compatible output ports on OTHER instances
            sources = []
            for src_name, src_atomic in instance_to_atomic.items():
                if src_name == inst_name:
                    continue
                for out_port in src_atomic.output_ports:
                    out_type = out_port.data_type.lower().strip()
                    if _types_compatible(out_type, in_type):
                        sources.append(f"{src_name}.{out_port.name}")

            if sources:
                unconnected.append((dst_key, sources))

    # Sort: deterministic connections first (only 1 possible source)
    unconnected.sort(key=lambda x: len(x[1]))

    # Track which (source_instance, target_instance) pairs have connections
    connected_pairs: set[tuple[str, str]] = set()  # (src_inst, dst_inst)
    for c in project.coupled.couplings:
        src_inst = c.from_instance.split(".")[0]
        dst_inst = c.to_instance.split(".")[0]
        connected_pairs.add((src_inst, dst_inst))

    # Assign connections
    needed = (expected_count - current_count) if expected_count else len(unconnected)

    for dst_key, sources in unconnected:
        if needed <= 0:
            break
        if dst_key in connected_inputs:
            continue

        dst_inst_name = dst_key.split(".")[0]

        # Pick source using combined heuristic:
        # 1. Prefer sources from earlier instances (upstream flow in DEVS topology)
        # 2. Break ties using outgoing count (prefer less-used outputs for diversity)
        # This models the typical DEVS pattern where earlier stages fan-out to later ones.
        def _source_key(s: str) -> tuple[int, int, int]:
            inst_name = s.split(".")[0]
            # Penalize sources that already connect to this same target instance
            pair_penalty = 1 if (inst_name, dst_inst_name) in connected_pairs else 0
            return (pair_penalty, instance_order.get(inst_name, 999), outgoing_count.get(s, 0))

        sources_sorted = sorted(sources, key=_source_key)
        best_source = sources_sorted[0]

        project.coupled.couplings.append(
            CouplingSchema(**{"from": best_source, "to": dst_key})
        )
        connected_inputs.add(dst_key)
        outgoing_count[best_source] = outgoing_count.get(best_source, 0) + 1
        src_inst_name = best_source.split(".")[0]
        connected_pairs.add((src_inst_name, dst_inst_name))
        needed -= 1


def _types_compatible(type_a: str, type_b: str) -> bool:
    """Check if two port data types are compatible for connection.

    Handles common variations like bool/Bool/boolean, Job/job, etc.
    """
    # Normalize common aliases
    aliases = {
        "boolean": "bool",
        "bool": "bool",
        "int": "int",
        "integer": "int",
        "string": "str",
        "str": "str",
    }
    a = aliases.get(type_a.lower(), type_a.lower())
    b = aliases.get(type_b.lower(), type_b.lower())
    return a == b
