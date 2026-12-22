import { Port } from "./Port.js";
import { ToolBar } from "./ToolBar.js";
import { DragShapeTool } from "./DragShapeTool.js";

/**
 * Input/Output Handler of the root coupled model.
 *
 * It is not a DEVS model: it belongs to the real-time execution environment and
 * feeds (IN) or consumes (OUT) the external ports of the root coupled model.
 */
export class Handler {
    static IN = 'IN';
    static OUT = 'OUT';
    static WIDTH = 120;
    static HEIGHT = 64;

    // Handler kinds. `targets` maps language -> allowed simulation types ('*' = all);
    // `params` are the type parameters shown in the Handler tab, with their default value
    static CATALOG = {
        'none': { label: 'None (sleep)', dirs: ['IN', 'OUT'], targets: '*' },
        'function': { label: 'Function / Custom', dirs: ['IN', 'OUT'], targets: '*',
            params: [{ name: 'pollPeriodMs', label: 'Poll period [ms] (Input, host only)', dirs: ['IN'], default: () => '1' }] },
        'embedded-channel': { label: 'Embedded channel', dirs: ['IN'], targets: { 'Rust No-Std': ['Real Time Async'] },
            params: [{ name: 'queueSize', label: 'Queue size', dirs: ['IN'], default: () => '1' }] },
        'callback': { label: 'Callback', dirs: ['OUT'], targets: '*' },
        'mqtt': { label: 'MQTT', dirs: ['IN', 'OUT'], targets: { 'Python': '*', 'Rust': ['Real Time'], 'Rust No-Std': ['Real Time Async'] } },
        'tcp': { label: 'TCP', dirs: ['IN', 'OUT'], targets: { 'Python': '*' } },
        'csv': { label: 'CSV (replay / log)', dirs: ['IN', 'OUT'], targets: { 'Python': '*', 'Rust': '*', 'Rust No-Std': ['Real Time Simulation'] },
            params: [{ name: 'path', label: 'CSV file (relative to the project folder)', dirs: ['IN', 'OUT'],
                default: (name, dir) => (dir === 'IN' ? `data/${name}.csv` : `output/${name}.csv`) }] }
    };

    // Type parameters of a kind for one direction
    static paramsOf(kind, direction) {
        return (Handler.CATALOG[kind]?.params || []).filter(p => p.dirs.includes(direction));
    }

    static isKindAvailable(kind, direction, language, simulationType) {
        const entry = Handler.CATALOG[kind];
        if (!entry || !entry.dirs.includes(direction)) return false;
        if (entry.targets === '*') return true;
        const types = entry.targets[language];
        return types === '*' || (Array.isArray(types) && types.includes(simulationType));
    }

    #graph = null;
    #vertex = null;
    #anchor = null;
    #name = '';
    #direction = Handler.IN;
    #kind = 'function';
    #params = [];
    #code = [];

    constructor(graph, parent, id, direction, name, x, y, kind = null) {
        this.#graph = graph;
        this.#direction = direction === Handler.OUT ? Handler.OUT : Handler.IN;
        this.#name = name;
        this.#kind = kind || (this.#direction === Handler.IN ? 'function' : 'callback');

        const style = this.#direction === Handler.IN
            ? 'shape=rectangle;rounded=1;arcSize=15;fillColor=#FFF4E5;strokeColor=#E67E22;fontColor=#8E4B10;fontSize=11;whiteSpace=wrap;foldable=0;'
            : 'shape=rectangle;rounded=1;arcSize=15;fillColor=#E8F8F5;strokeColor=#16A085;fontColor=#0E6655;fontSize=11;whiteSpace=wrap;foldable=0;';

        this.#vertex = graph.insertVertex(parent, id, '', x, y, Handler.WIDTH, Handler.HEIGHT, style);
        this.#vertex.handlerObject = this;
        // The body moves; only the connector on the side facing the boundary starts connections
        this.#vertex.setConnectable(false);

        const isIn = this.#direction === Handler.IN;
        const anchorStyle = `shape=ellipse;fillColor=${isIn ? '#E67E22' : '#16A085'};strokeColor=#333333;`;
        this.#anchor = graph.insertVertex(this.#vertex, null, '', isIn ? 1 : 0, 0.5, 14, 14, anchorStyle, true);
        this.#anchor.geometry.offset = new mxPoint(-7, -7);
        this.#anchor.handlerObject = this;
        this.#anchor.setConnectable(true);
        this.#refreshLabel();
    }

    #refreshLabel() {
        const glyph = this.#direction === Handler.IN ? '⇥' : '⇤';
        const title = this.#direction === Handler.IN ? 'Input Handler' : 'Output Handler';
        const kindLabel = Handler.CATALOG[this.#kind]?.label || this.#kind;
        this.#graph.getModel().setValue(this.#vertex, `${glyph} ${title}\n${this.#name}\n[${kindLabel}]`);
    }

    getVertex() { return this.#vertex; }
    getAnchor() { return this.#anchor; }
    getName() { return this.#name; }
    setName(value) { this.#name = value; this.#refreshLabel(); }
    getDirection() { return this.#direction; }
    getKind() { return this.#kind; }
    setKind(value) { this.#kind = value; this.#refreshLabel(); }
    // Ordered [name, value] pairs, preserved as-is through save/load
    getParams() { return this.#params; }
    setParams(value) { this.#params = value || []; }
    // Value of a type parameter, or its catalog default when it was never set
    getParam(name) {
        const saved = this.#params.find(([n]) => n === name);
        if (saved) return saved[1];
        const def = Handler.paramsOf(this.#kind, this.#direction).find(p => p.name === name);
        return def ? def.default(this.#name, this.#direction) : '';
    }
    // Ordered [tag, {attributes}] entries for the user code blocks, preserved through save/load
    getCode() { return this.#code; }
    setCode(value) { this.#code = value || []; }
}

/**
 * External interface of the root coupled model: dynamic boundary,
 * root ports (X, Y), EIC/EOC and Input/Output Handlers.
 *
 * The boundary is not an mxGraph container: instances stay children of the default
 * parent, so every existing traversal (save, load, generators) keeps working unchanged.
 * Without handlers or root ports nothing of this is created and the model stays closed.
 */
export class CoupledInterface {
    static MARGIN = 40;
    static LABEL_SPACE = 24;
    static PORT_WIDTH = 40;
    static PORT_HEIGHT = 16;
    static HANDLER_GAP = 70;
    static DEFAULT_BOUNDARY = { x: 200, y: 40, width: 420, height: 300 };

    #diagram = null;
    #graph = null;
    #boundary = null;
    #rootPorts = [];
    #handlers = [];
    #busy = false;

    constructor(diagram) {
        this.#diagram = diagram;
        this.#graph = diagram.getGraph();
        this.#installGraphRules();
        this.#installListeners();
        this.#setupForms();
    }

    // ==================== State ====================

    isOpen() {
        return this.#boundary !== null;
    }

    getRootPorts() {
        return this.#rootPorts.slice();
    }

    getHandlers() {
        return this.#handlers.slice();
    }

    // Called by Diagram.clear(): every cell is about to be removed
    reset() {
        this.#boundary = null;
        this.#rootPorts = [];
        this.#handlers = [];
        this.#hideForms();
    }

    // ==================== Classification helpers ====================

    static isRootPortCell(cell) {
        return !!(cell && cell.rootPort && cell.portObject instanceof Port);
    }

    static isHandlerCell(cell) {
        return !!(cell && cell.handlerObject instanceof Handler);
    }

    static isInstancePortCell(cell) {
        return !!(cell && cell.portObject instanceof Port && cell.parent && cell.parent.atomicInstanceObject);
    }

    #kindOf(cell) {
        if (CoupledInterface.isHandlerCell(cell)) return 'H';
        if (CoupledInterface.isRootPortCell(cell)) return 'R';
        if (CoupledInterface.isInstancePortCell(cell)) return 'P';
        return null;
    }

    #directionOf(cell, kind) {
        return kind === 'H' ? cell.handlerObject.getDirection() : cell.portObject.getPortType();
    }

    /**
     * Connection rule for edges that touch a root port or a handler.
     * Only Input Handler -> instance IN port and instance OUT port -> Output Handler are drawn by hand;
     * root ports are created automatically and never start or receive a connection.
     * Returns null when the edge is not concerned, so the existing behaviour applies.
     */
    connectionRule(source, target) {
        const ks = this.#kindOf(source);
        const kt = this.#kindOf(target);
        if (ks !== 'H' && ks !== 'R' && kt !== 'H' && kt !== 'R') return null;
        if (ks === 'H' && kt === 'P') {
            return source.handlerObject.getDirection() === Handler.IN && target.portObject.getPortType() === Port.IN &&
                !this.#handlerReaches(source.handlerObject, target);
        }
        if (ks === 'P' && kt === 'H') {
            return target.handlerObject.getDirection() === Handler.OUT && source.portObject.getPortType() === Port.OUT &&
                !this.#handlerReaches(target.handlerObject, source);
        }
        return false;
    }

    // True when the handler is already connected to that instance port through one of its root ports
    #handlerReaches(handler, instancePortCell) {
        return this.#handlerPorts(handler).some(port =>
            (this.#graph.getEdgesBetween(port.getVertex(), instancePortCell) || []).length > 0);
    }

    #alreadyConnected(edge, source, target) {
        return (this.#graph.getEdgesBetween(source, target) || []).some(e => e !== edge);
    }

    // ==================== Graph rules and listeners ====================

    #installGraphRules() {
        const graph = this.#graph;
        const self = this;

        // An empty string rejects the edge silently; any other case keeps the standard checks
        const oldGetEdgeValidationError = graph.getEdgeValidationError;
        graph.getEdgeValidationError = function(edge, source, target) {
            if (self.connectionRule(source, target) === false) return '';
            // No second connection between the same two ports, whatever its direction
            if (source && target && self.#alreadyConnected(edge, source, target)) return '';
            return oldGetEdgeValidationError.apply(this, arguments);
        };

        // The ends of the automatic handler -> root port -> instance chains cannot be moved by hand
        const oldIsCellDisconnectable = graph.isCellDisconnectable;
        graph.isCellDisconnectable = function(cell) {
            if (cell && cell.isEdge && cell.isEdge() &&
                (CoupledInterface.isRootPortCell(cell.source) || CoupledInterface.isRootPortCell(cell.target))) {
                return false;
            }
            return oldIsCellDisconnectable.apply(this, arguments);
        };

        // Nothing can be nested inside the boundary or a handler
        const oldIsValidDropTarget = graph.isValidDropTarget;
        graph.isValidDropTarget = function(cell) {
            if (cell && (cell.coupledBoundary || cell.handlerObject)) return false;
            return oldIsValidDropTarget.apply(this, arguments);
        };

        const handler = graph.connectionHandler;
        const isAnchor = cell => CoupledInterface.isHandlerCell(cell) && cell === cell.handlerObject.getAnchor();
        const oldIsValidSource = handler.isValidSource;
        handler.isValidSource = function(cell) {
            if (CoupledInterface.isRootPortCell(cell)) return false;
            return isAnchor(cell) || oldIsValidSource.apply(this, arguments);
        };
        const oldIsValidTarget = handler.isValidTarget;
        handler.isValidTarget = function(cell) {
            if (CoupledInterface.isRootPortCell(cell)) return false;
            return isAnchor(cell) || oldIsValidTarget.apply(this, arguments);
        };

        // Port labels and tooltips are set by Diagram for every diagram
        const oldGetLabel = graph.getLabel;
        graph.getLabel = function(cell) {
            if (cell && cell.coupledBoundary) return self.#title();
            return oldGetLabel.apply(this, arguments);
        };
    }

    #installListeners() {
        const graph = this.#graph;

        graph.connectionHandler.addListener(mxEvent.CONNECT, (sender, evt) => {
            this.#onConnect(evt.getProperty('cell'));
        });

        graph.addListener(mxEvent.CELLS_MOVED, (sender, evt) => {
            if (this.#busy || !this.#boundary) return;
            const cells = evt.getProperty('cells') || [];
            if (cells.includes(this.#boundary)) {
                this.#moveContents(cells, evt.getProperty('dx') || 0, evt.getProperty('dy') || 0);
            }
            this.#refit();
        });

        graph.addListener(mxEvent.CELLS_ADDED, () => {
            if (!this.#busy && this.#boundary) this.#refit();
        });

        graph.addListener(mxEvent.CELLS_RESIZED, () => {
            if (!this.#busy && this.#boundary) this.#refit();
        });

        graph.addListener(mxEvent.CELLS_REMOVED, () => {
            if (this.#busy) return;
            this.#syncWithModel();
        });

        const classNameInput = document.getElementById('classNameInput');
        classNameInput?.addEventListener('input', () => this.#refreshBoundaryLabel());
        document.addEventListener('xmlFileLoaded', () => setTimeout(() => this.#refreshBoundaryLabel(), 700));
    }

    #title() {
        const value = document.getElementById('classNameInput')?.value?.trim();
        return value || 'Coupled model';
    }

    #refreshBoundaryLabel() {
        if (this.#boundary) this.#graph.refresh(this.#boundary);
    }

    // Drops references to cells removed by the user and removes the rest of any broken chain
    #syncWithModel() {
        const graph = this.#graph;
        const model = graph.getModel();
        this.#handlers = this.#handlers.filter(h => model.contains(h.getVertex()));
        this.#rootPorts = this.#rootPorts.filter(p => model.contains(p.getVertex()));
        if (this.#boundary && !model.contains(this.#boundary)) {
            this.#boundary = null;
            this.#rootPorts = [];
        }

        // A root port only exists between a handler and an instance port: without either side it goes
        const broken = this.#rootPorts.filter(p => !this.#isChainComplete(p));
        if (broken.length > 0) {
            this.#busy = true;
            try {
                graph.removeCells(broken.map(p => p.getVertex()), true);
            } finally {
                this.#busy = false;
            }
            this.#rootPorts = this.#rootPorts.filter(p => !broken.includes(p));
        }

        this.#removeBoundaryIfUnused();
        if (this.#boundary) this.#layoutRootPorts();
    }

    #isChainComplete(port) {
        const edges = this.#graph.getEdges(port.getVertex()) || [];
        const hasHandler = edges.some(e => CoupledInterface.isHandlerCell(e.source) || CoupledInterface.isHandlerCell(e.target));
        const hasInstance = edges.some(e => CoupledInterface.isInstancePortCell(e.source) || CoupledInterface.isInstancePortCell(e.target));
        return hasHandler && hasInstance;
    }

    // ==================== Boundary ====================

    #instanceVertices() {
        const graph = this.#graph;
        return graph.getChildVertices(graph.getDefaultParent()).filter(c => c.atomicInstanceObject);
    }

    #requiredBounds() {
        const instances = this.#instanceVertices();
        if (instances.length === 0) return null;
        let bounds = null;
        instances.forEach(v => {
            const g = v.getGeometry();
            const rect = new mxRectangle(g.x, g.y, g.width, g.height);
            if (bounds) bounds.add(rect); else bounds = rect;
        });
        const m = CoupledInterface.MARGIN;
        return new mxRectangle(
            bounds.x - m,
            bounds.y - m - CoupledInterface.LABEL_SPACE,
            bounds.width + 2 * m,
            bounds.height + 2 * m + CoupledInterface.LABEL_SPACE
        );
    }

    #ensureBoundary(geometry = null) {
        if (this.#boundary) return this.#boundary;
        const graph = this.#graph;
        const rect = geometry || this.#requiredBounds() || CoupledInterface.DEFAULT_BOUNDARY;
        const style = 'shape=rectangle;dashed=1;dashPattern=8 4;fillColor=none;strokeColor=#555555;strokeWidth=2;' +
            'verticalAlign=top;align=left;spacingLeft=10;spacingTop=4;fontStyle=1;fontSize=12;fontColor=#555555;' +
            'pointerEvents=0;foldable=0;';
        this.#busy = true;
        try {
            this.#boundary = graph.insertVertex(graph.getDefaultParent(), geometry?.id || null, '',
                rect.x, rect.y, rect.width, rect.height, style);
            this.#boundary.coupledBoundary = true;
            this.#boundary.setConnectable(false);
            graph.orderCells(true, [this.#boundary]);
        } finally {
            this.#busy = false;
        }
        return this.#boundary;
    }

    #removeBoundaryIfUnused() {
        if (!this.#boundary || this.#handlers.length > 0 || this.#rootPorts.length > 0) return;
        const boundary = this.#boundary;
        this.#boundary = null;
        this.#busy = true;
        try {
            if (this.#graph.getModel().contains(boundary)) this.#graph.removeCells([boundary]);
        } finally {
            this.#busy = false;
        }
    }

    // Grows the boundary to keep every instance inside and pushes handlers out of it
    #refit(fitToContent = false) {
        if (!this.#boundary) return;
        const graph = this.#graph;
        const model = graph.getModel();
        const required = this.#requiredBounds();
        const current = this.#boundary.getGeometry();

        let target = new mxRectangle(current.x, current.y, current.width, current.height);
        if (required) {
            if (fitToContent) target = required; else target.add(required);
        }

        this.#busy = true;
        model.beginUpdate();
        try {
            if (target.x !== current.x || target.y !== current.y ||
                target.width !== current.width || target.height !== current.height) {
                const g = current.clone();
                g.x = target.x;
                g.y = target.y;
                g.width = target.width;
                g.height = target.height;
                model.setGeometry(this.#boundary, g);
            }
            this.#pushHandlersOut();
            this.#keepInsideCanvas();
        } finally {
            model.endUpdate();
            this.#busy = false;
        }
    }

    // Shifts the whole diagram when a handler pushed out of the boundary lands at negative coordinates
    #keepInsideCanvas() {
        const graph = this.#graph;
        const minMargin = 10;
        const tops = [this.#boundary, ...this.#handlers.map(h => h.getVertex())].map(c => c.getGeometry());
        const dx = Math.max(0, minMargin - Math.min(...tops.map(g => g.x)));
        const dy = Math.max(0, minMargin - Math.min(...tops.map(g => g.y)));
        if (dx === 0 && dy === 0) return;
        graph.cellsMoved(graph.getChildCells(graph.getDefaultParent(), true, true), dx, dy, false, false);
    }

    #pushHandlersOut() {
        const b = this.#boundary.getGeometry();
        const boundaryRect = new mxRectangle(b.x, b.y, b.width, b.height);
        const model = this.#graph.getModel();
        this.#handlers.forEach(handler => {
            const g = handler.getVertex().getGeometry();
            const intersects = g.x < boundaryRect.x + boundaryRect.width && g.x + g.width > boundaryRect.x &&
                g.y < boundaryRect.y + boundaryRect.height && g.y + g.height > boundaryRect.y;
            if (!intersects) return;
            const moved = g.clone();
            moved.x = handler.getDirection() === Handler.IN
                ? boundaryRect.x - g.width - CoupledInterface.HANDLER_GAP
                : boundaryRect.x + boundaryRect.width + CoupledInterface.HANDLER_GAP;
            model.setGeometry(handler.getVertex(), moved);
        });
    }

    // The boundary moves with its contents: instances, handlers and the waypoints of their edges
    #moveContents(alreadyMoved, dx, dy) {
        if (dx === 0 && dy === 0) return;
        const graph = this.#graph;
        const toMove = [...this.#instanceVertices(), ...this.#handlers.map(h => h.getVertex())]
            .filter(c => !alreadyMoved.includes(c));
        const edges = new Set();
        toMove.forEach(c => (graph.getEdges(c, null, true, true, true, true) || []).forEach(e => edges.add(e)));
        this.#rootPorts.forEach(p => (graph.getEdges(p.getVertex()) || []).forEach(e => edges.add(e)));
        const cells = [...toMove, ...Array.from(edges).filter(e => !alreadyMoved.includes(e))];
        if (cells.length === 0) return;

        this.#busy = true;
        graph.getModel().beginUpdate();
        try {
            graph.cellsMoved(cells, dx, dy, false, false);
        } finally {
            graph.getModel().endUpdate();
            this.#busy = false;
        }
    }

    fitBoundaryToContent() {
        this.#refit(true);
    }

    // ==================== Root ports ====================

    #uniqueRootPortName(base) {
        const names = new Set(this.#rootPorts.map(p => p.getName()));
        if (!names.has(base)) return base;
        let i = 2;
        while (names.has(`${base}_${i}`)) i++;
        return `${base}_${i}`;
    }

    addRootPort(type, name, dataType = 'Data', id = null) {
        const boundary = this.#ensureBoundary();
        const portType = type === Port.OUT ? Port.OUT : Port.IN;
        const style = 'shape=rectangle;strokeWidth=2;fontStyle=1;';

        this.#busy = true;
        let port;
        try {
            port = new Port(this.#graph, boundary, id, portType, portType === Port.IN ? 0 : 1, 0.5,
                CoupledInterface.PORT_WIDTH, CoupledInterface.PORT_HEIGHT, style, true, 0);
            port.getVertex().rootPort = true;
            port.isRootPort = true;
            // A root port is reached from outside (handler) and from inside (EIC/EOC): no fixed side
            this.#graph.setCellStyles(mxConstants.STYLE_PORT_CONSTRAINT, null, [port.getVertex()]);
            port.setName(name);
            port.setDataType(dataType || 'Data');
            this.#rootPorts.push(port);
            this.#layoutRootPorts();
        } finally {
            this.#busy = false;
        }
        return port;
    }

    removeRootPort(port) {
        if (!port) return;
        this.#busy = true;
        try {
            port.remove();
        } finally {
            this.#busy = false;
        }
        this.#rootPorts = this.#rootPorts.filter(p => p !== port);
        this.#syncWithModel();
    }

    renameRootPort(port, newName) {
        const clean = (newName || '').trim();
        if (!/^[A-Za-z_][A-Za-z0-9_]*$/.test(clean)) return 'The name must be a valid identifier.';
        if (this.#rootPorts.some(p => p !== port && p.getName() === clean)) return `Port "${clean}" already exists.`;
        port.setName(clean);
        return null;
    }

    #layoutRootPorts() {
        const model = this.#graph.getModel();
        const offset = new mxPoint(-CoupledInterface.PORT_WIDTH / 2, -CoupledInterface.PORT_HEIGHT / 2);
        [Port.IN, Port.OUT].forEach(type => {
            const ports = this.#rootPorts.filter(p => p.getPortType() === type);
            ports.forEach((port, index) => {
                const g = port.getVertex().getGeometry().clone();
                g.relative = true;
                g.x = type === Port.IN ? 0 : 1;
                g.y = (index + 1) / (ports.length + 1);
                g.offset = offset.clone();
                model.setGeometry(port.getVertex(), g);
                port.setIndex(index);
            });
        });
    }

    // ==================== Handlers ====================

    #uniqueHandlerName(base) {
        const names = new Set(this.#handlers.map(h => h.getName()));
        if (!names.has(base)) return base;
        let i = 2;
        while (names.has(`${base}_${i}`)) i++;
        return `${base}_${i}`;
    }

    addHandler(direction, x, y, options = {}) {
        const graph = this.#graph;
        this.#ensureBoundary();
        const name = options.name || this.#uniqueHandlerName(direction === Handler.OUT ? 'output_handler' : 'input_handler');

        let handler;
        this.#busy = true;
        graph.getModel().beginUpdate();
        try {
            handler = new Handler(graph, graph.getDefaultParent(), options.id || null, direction, name,
                x, y, options.kind || null);
            handler.setParams(options.params);
            handler.setCode(options.code);
            this.#handlers.push(handler);
        } finally {
            graph.getModel().endUpdate();
            this.#busy = false;
        }
        this.#refit();
        return handler;
    }

    removeHandler(handler) {
        if (!handler) return;
        this.#busy = true;
        try {
            this.#graph.removeCells([handler.getVertex()], true);
        } finally {
            this.#busy = false;
        }
        this.#handlers = this.#handlers.filter(h => h !== handler);
        this.#syncWithModel();
    }

    // Handler <-> root port link, drawn dashed to set it apart from DEVS couplings
    #linkHandler(handler, port) {
        const graph = this.#graph;
        const [source, target] = handler.getDirection() === Handler.IN
            ? [handler.getAnchor(), port.getVertex()]
            : [port.getVertex(), handler.getAnchor()];
        const edge = graph.insertEdge(graph.getDefaultParent(), null, '', source, target);
        graph.setCellStyles(mxConstants.STYLE_DASHED, '1', [edge]);
        return edge;
    }

    /**
     * After a user connection between a handler and an instance port, a root port is inserted
     * in between, named and typed after the instance port.
     */
    #onConnect(edge) {
        if (!edge || !edge.source || !edge.target) return;
        const ks = this.#kindOf(edge.source);
        const kt = this.#kindOf(edge.target);
        if ([ks, kt].sort().join('') !== 'HP') return;
        const graph = this.#graph;
        const handler = ks === 'H' ? edge.source.handlerObject : edge.target.handlerObject;
        const instPort = ks === 'P' ? edge.source.portObject : edge.target.portObject;

        graph.getModel().beginUpdate();
        try {
            graph.removeCells([edge]);
            const root = this.addRootPort(handler.getDirection(), this.#uniqueRootPortName(instPort.getName()),
                instPort.getDataType());
            this.#linkHandler(handler, root);
            if (handler.getDirection() === Handler.IN) {
                graph.insertEdge(graph.getDefaultParent(), null, '', root.getVertex(), instPort.getVertex());
            } else {
                graph.insertEdge(graph.getDefaultParent(), null, '', instPort.getVertex(), root.getVertex());
            }
        } finally {
            graph.getModel().endUpdate();
        }
    }

    // ==================== Model description for generators ====================

    /**
     * Root ports and external couplings, normalised by direction whatever way the edges were drawn.
     * Returns null when the root coupled model is closed.
     */
    describe() {
        if (!this.isOpen()) return null;
        const graph = this.#graph;
        const edges = graph.getChildEdges(graph.getDefaultParent());
        const eics = [];
        const eocs = [];
        edges.forEach(edge => {
            const ks = this.#kindOf(edge.source);
            const kt = this.#kindOf(edge.target);
            if ([ks, kt].sort().join('') !== 'PR') return;
            const root = ks === 'R' ? edge.source.portObject : edge.target.portObject;
            const instCell = ks === 'P' ? edge.source : edge.target;
            const instance = instCell.parent.atomicInstanceObject.getName();
            const instancePort = instCell.portObject.getName();
            if (root.getPortType() === Port.IN) {
                eics.push({ port: root.getName(), instance, instancePort });
            } else {
                eocs.push({ instance, instancePort, port: root.getName() });
            }
        });
        const describePort = p => ({ name: p.getName(), dataType: p.getDataType() });
        return {
            inPorts: this.#rootPorts.filter(p => p.getPortType() === Port.IN).map(describePort),
            outPorts: this.#rootPorts.filter(p => p.getPortType() === Port.OUT).map(describePort),
            eics,
            eocs,
            handlers: this.#handlers.map(h => ({
                name: h.getName(),
                direction: h.getDirection(),
                kind: h.getKind(),
                ports: this.#handlerPorts(h).map(p => p.getName()),
                params: Object.fromEntries(Handler.paramsOf(h.getKind(), h.getDirection())
                    .map(p => [p.name, h.getParam(p.name)]))
            }))
        };
    }

    #handlerPorts(handler) {
        const anchor = handler.getAnchor();
        const edges = this.#graph.getEdges(anchor) || [];
        return edges
            .map(e => (e.source === anchor ? e.target : e.source))
            .filter(c => CoupledInterface.isRootPortCell(c))
            .map(c => c.portObject);
    }

    // ==================== XML ====================

    isHandlerLink(edge) {
        return CoupledInterface.isHandlerCell(edge?.source) || CoupledInterface.isHandlerCell(edge?.target);
    }

    // <boundary> and <ports>, written inside <coupled> before <instances>
    appendCoupledElements(doc, coupledEl) {
        if (!this.isOpen()) return;
        const g = this.#boundary.getGeometry();
        const boundaryEl = doc.createElement('boundary');
        boundaryEl.setAttribute('id', this.#boundary.getId());
        boundaryEl.setAttribute('x', g.x);
        boundaryEl.setAttribute('y', g.y);
        boundaryEl.setAttribute('width', g.width);
        boundaryEl.setAttribute('height', g.height);
        coupledEl.appendChild(boundaryEl);

        const portsEl = doc.createElement('ports');
        this.#rootPorts.forEach(port => {
            const portEl = doc.createElement('port');
            const pg = port.getVertex().getGeometry();
            portEl.setAttribute('id', port.getVertex().getId());
            portEl.setAttribute('name', port.getName());
            portEl.setAttribute('type', port.getPortType());
            portEl.setAttribute('dataType', port.getDataType() || 'Data');
            portEl.setAttribute('side', port.getPortType() === Port.IN ? 'left' : 'right');
            portEl.setAttribute('offset', pg.y);
            portsEl.appendChild(portEl);
        });
        coupledEl.appendChild(portsEl);
    }

    // <handlers> and <handler-links>, written after </coupled>
    appendHandlerElements(doc, root) {
        if (!this.isOpen()) return;
        const handlersEl = doc.createElement('handlers');
        const linksEl = doc.createElement('handler-links');

        this.#handlers.forEach(handler => {
            const v = handler.getVertex();
            const g = v.getGeometry();
            const handlerEl = doc.createElement('handler');
            handlerEl.setAttribute('id', v.getId());
            handlerEl.setAttribute('name', handler.getName());
            handlerEl.setAttribute('direction', handler.getDirection());
            handlerEl.setAttribute('kind', handler.getKind());
            handlerEl.setAttribute('x', g.x);
            handlerEl.setAttribute('y', g.y);
            handlerEl.setAttribute('width', g.width);
            handlerEl.setAttribute('height', g.height);

            const paramsEl = doc.createElement('params');
            handler.getParams().forEach(([name, value]) => {
                const p = doc.createElement('param');
                p.setAttribute('name', name);
                p.setAttribute('value', value);
                paramsEl.appendChild(p);
            });
            handlerEl.appendChild(paramsEl);

            const mapEl = doc.createElement('port-map');
            this.#handlerPorts(handler).forEach(port => {
                const m = doc.createElement('map');
                m.setAttribute('root-port-ref', port.getVertex().getId());
                mapEl.appendChild(m);
            });
            handlerEl.appendChild(mapEl);

            const codeEl = doc.createElement('code');
            handler.getCode().forEach(([tag, attrs]) => {
                const c = doc.createElement(tag);
                Object.entries(attrs).forEach(([k, val]) => c.setAttribute(k, val));
                codeEl.appendChild(c);
            });
            handlerEl.appendChild(codeEl);
            handlersEl.appendChild(handlerEl);
        });

        this.#graph.getChildEdges(this.#graph.getDefaultParent()).forEach(edge => {
            if (!this.isHandlerLink(edge)) return;
            const handlerCell = CoupledInterface.isHandlerCell(edge.source) ? edge.source : edge.target;
            const portCell = handlerCell === edge.source ? edge.target : edge.source;
            const linkEl = doc.createElement('handler-link');
            linkEl.setAttribute('id', edge.getId());
            linkEl.setAttribute('handler-ref', handlerCell.handlerObject.getVertex().getId());
            linkEl.setAttribute('root-port-ref', portCell.getId());
            const points = edge.getGeometry()?.points;
            if (points && points.length > 0) {
                linkEl.setAttribute('points', points.map(p => `${p.x},${p.y}`).join(';'));
            }
            linksEl.appendChild(linkEl);
        });

        root.appendChild(handlersEl);
        root.appendChild(linksEl);
    }

    // Recreates boundary and root ports; registers their saved ids in `portsById` for the connections
    loadCoupledElements(doc, portsById) {
        const boundaryEl = doc.querySelector('coupled > boundary');
        if (!boundaryEl) return;
        this.#ensureBoundary({
            id: boundaryEl.getAttribute('id'),
            x: parseFloat(boundaryEl.getAttribute('x')),
            y: parseFloat(boundaryEl.getAttribute('y')),
            width: parseFloat(boundaryEl.getAttribute('width')),
            height: parseFloat(boundaryEl.getAttribute('height'))
        });
        doc.querySelectorAll('coupled > ports > port').forEach(portEl => {
            const savedId = portEl.getAttribute('id');
            const port = this.addRootPort(portEl.getAttribute('type'), portEl.getAttribute('name'),
                portEl.getAttribute('dataType'), savedId);
            portsById.set(savedId, port);
        });
    }

    // Recreates handlers and their links once the coupled connections exist
    loadHandlerElements(doc) {
        if (!this.isOpen()) return;
        const handlersById = new Map();
        doc.querySelectorAll('devsforge > handlers > handler').forEach(handlerEl => {
            const params = Array.from(handlerEl.querySelectorAll('params > param'))
                .map(p => [p.getAttribute('name'), p.getAttribute('value')]);
            const code = Array.from(handlerEl.querySelectorAll('code > *')).map(c => {
                const attrs = {};
                Array.from(c.attributes).forEach(a => { attrs[a.name] = a.value; });
                return [c.tagName, attrs];
            });
            const handler = this.addHandler(handlerEl.getAttribute('direction'),
                parseFloat(handlerEl.getAttribute('x')), parseFloat(handlerEl.getAttribute('y')), {
                    id: handlerEl.getAttribute('id'),
                    name: handlerEl.getAttribute('name'),
                    kind: handlerEl.getAttribute('kind'),
                    params,
                    code
                });
            handlersById.set(handlerEl.getAttribute('id'), handler);
        });

        const portsById = new Map(this.#rootPorts.map(p => [p.getVertex().getId(), p]));
        doc.querySelectorAll('devsforge > handler-links > handler-link').forEach(linkEl => {
            const handler = handlersById.get(linkEl.getAttribute('handler-ref'));
            const port = portsById.get(linkEl.getAttribute('root-port-ref'));
            if (!handler || !port) return;
            const edge = this.#linkHandler(handler, port);
            const points = linkEl.getAttribute('points');
            if (points) {
                const geometry = edge.getGeometry().clone();
                geometry.points = points.split(';').map(point => {
                    const [px, py] = point.split(',');
                    return new mxPoint(parseFloat(px), parseFloat(py));
                });
                this.#graph.getModel().setGeometry(edge, geometry);
            }
        });
    }

    // ==================== Toolbox ====================

    // "Handlers" group, placed after the "Atomics" group of the Coupled toolbox
    createToolboxSection(toolbox) {
        const section = ToolBar.createSection('Handlers');
        section.appendChild(this.#createHandlerTool(Handler.IN, 'Input Handler', 'In', '⇥', '#FFF4E5', '#E67E22'));
        section.appendChild(this.#createHandlerTool(Handler.OUT, 'Output Handler', 'Out', '⇤', '#E8F8F5', '#16A085'));
        toolbox.appendChild(section);
    }

    // Same drag preview and drop/click behaviour as the atomic tools
    #createHandlerTool(direction, title, label, glyph, fill, stroke) {
        const canvas = document.createElement('canvas');
        canvas.width = ToolBar.SECTION_ICON_WIDTH;
        canvas.height = 40;
        const ctx = canvas.getContext('2d');
        ctx.fillStyle = fill;
        ctx.strokeStyle = stroke;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.rect(3, 10, canvas.width - 6, 20);
        ctx.fill();
        ctx.stroke();
        const labelFont = 'bold 11px Arial';
        const glyphFont = 'bold 15px Arial';
        const gap = 3;
        ctx.font = labelFont;
        const labelWidth = ctx.measureText(label).width;
        ctx.font = glyphFont;
        const glyphWidth = ctx.measureText(glyph).width;
        const startX = (canvas.width - labelWidth - gap - glyphWidth) / 2;
        ctx.textAlign = 'left';
        ctx.textBaseline = 'middle';
        ctx.fillStyle = stroke;
        ctx.font = labelFont;
        ctx.fillText(label, startX, 20);
        ctx.font = glyphFont;
        ctx.fillText(glyph, startX + labelWidth + gap, 20);

        const tool = new DragShapeTool(this.#diagram, title, canvas.toDataURL(), '', null,
            (x, y) => this.addHandler(direction, x - Handler.WIDTH / 2, y - Handler.HEIGHT / 2));
        const img = tool.getElement();
        img.dataset.handlerDirection = direction;
        return img;
    }

    // ==================== Context menu ====================

    // Returns true when the cell belongs to the external interface and the menu was filled
    buildContextMenu(menu, cell) {
        if (CoupledInterface.isHandlerCell(cell)) {
            menu.addSeparator();
            menu.addItem('Delete Handler', null, () => this.removeHandler(cell.handlerObject));
            menu.addSeparator();
            return true;
        }
        if (CoupledInterface.isRootPortCell(cell)) {
            menu.addSeparator();
            menu.addItem('Delete Root Port', null, () => this.removeRootPort(cell.portObject));
            menu.addSeparator();
            return true;
        }
        if (cell && cell.coupledBoundary) {
            menu.addSeparator();
            menu.addItem('Fit to Content', null, () => this.fitBoundaryToContent());
            menu.addSeparator();
            return true;
        }
        return false;
    }

    // ==================== Property forms ====================

    #setupForms() {
        document.getElementById('handler-kind')?.addEventListener('focus', () => this.#fillKindOptions());
    }

    #hideForms() {
        ['handler-properties-form', 'root-port-properties-form'].forEach(id => {
            const el = document.getElementById(id);
            if (el) el.style.display = 'none';
        });
        const handlerDefault = document.getElementById('handler-default-content');
        if (handlerDefault) handlerDefault.style.display = 'block';
    }

    // Returns true when the selected cell is a handler or a root port and its form is shown
    handleSelection(cell) {
        this.#hideForms();
        if (CoupledInterface.isHandlerCell(cell)) {
            this.#showHandlerForm(cell.handlerObject);
            return true;
        }
        if (CoupledInterface.isRootPortCell(cell)) {
            this.#showRootPortForm(cell.portObject);
            return true;
        }
        return false;
    }

    #currentTarget() {
        return {
            language: document.getElementById('codeLanguageSelect')?.value || 'Java',
            simulationType: document.getElementById('typeSimulationSelect')?.value || 'Sequential'
        };
    }

    #fillKindOptions(handler = this.#selectedHandler) {
        const select = document.getElementById('handler-kind');
        if (!select || !handler) return;
        const { language, simulationType } = this.#currentTarget();
        select.innerHTML = '';
        Object.entries(Handler.CATALOG).forEach(([kind, entry]) => {
            if (!entry.dirs.includes(handler.getDirection())) return;
            const option = document.createElement('option');
            option.value = kind;
            const available = Handler.isKindAvailable(kind, handler.getDirection(), language, simulationType);
            option.textContent = available ? entry.label : `${entry.label} (not available for ${language} · ${simulationType})`;
            option.disabled = !available;
            select.appendChild(option);
        });
        select.value = handler.getKind();
    }

    #selectedHandler = null;

    #showHandlerForm(handler) {
        this.#selectedHandler = handler;
        const form = document.getElementById('handler-properties-form');
        if (!form) return;
        document.getElementById('handler-default-content').style.display = 'none';
        form.style.display = 'block';

        const nameInput = document.getElementById('handler-name');
        nameInput.value = handler.getName();
        nameInput.classList.remove('is-invalid');
        document.getElementById('handler-direction').value =
            handler.getDirection() === Handler.IN ? '⇥ Input' : '⇤ Output';
        this.#fillKindOptions(handler);
        this.#renderParams(handler, handler.getKind());
        document.getElementById('handler-kind').onchange = event => this.#renderParams(handler, event.target.value);
        this.#renderPortMapping(handler);

        document.getElementById('handler-save').onclick = () => {
            const newName = nameInput.value.trim();
            const clash = this.#handlers.some(h => h !== handler && h.getName() === newName);
            if (!/^[A-Za-z_][A-Za-z0-9_]*$/.test(newName) || clash) {
                nameInput.classList.add('is-invalid');
                return;
            }
            nameInput.classList.remove('is-invalid');
            handler.setName(newName);
            handler.setKind(document.getElementById('handler-kind').value);
            handler.setParams(Array.from(document.querySelectorAll('#handler-params [data-param]'))
                .map(input => [input.dataset.param, input.value.trim()]));
            this.#requestHandlerFile('save', handler);
        };
        document.getElementById('handler-view').onclick = () => this.#requestHandlerFile('view', handler);
        document.getElementById('handler-generate-imp').onclick = () => this.#requestHandlerFile('generate-imp', handler);
        document.getElementById('handler-edit-imp').onclick = () => this.#requestHandlerFile('edit-imp', handler);
        document.getElementById('handler-remove').onclick = () => {
            this.removeHandler(handler);
            this.#hideForms();
        };

        const tab = document.getElementById('handler-tab');
        if (tab) new bootstrap.Tab(tab).show();
    }

    // The code generator (RunSimulation) owns the handler files; actions: save | view | generate-imp | edit-imp
    #requestHandlerFile(action, handler) {
        document.dispatchEvent(new CustomEvent('handler-file-action', { detail: { action, name: handler.getName() } }));
    }

    // Inputs for the type parameters of `kind`; saved values are kept only for the handler's current kind
    #renderParams(handler, kind) {
        const group = document.getElementById('handler-params-group');
        const body = document.getElementById('handler-params');
        if (!group || !body) return;
        body.innerHTML = '';
        const params = Handler.paramsOf(kind, handler.getDirection());
        group.style.display = params.length > 0 ? 'block' : 'none';
        params.forEach(param => {
            const col = document.createElement('div');
            col.className = 'col-md-6';
            const label = document.createElement('label');
            label.className = 'form-label label-form';
            label.textContent = `${param.label}:`;
            const input = document.createElement('input');
            input.type = 'text';
            input.className = 'form-control form-control-sm value-form';
            input.dataset.param = param.name;
            input.value = kind === handler.getKind()
                ? handler.getParam(param.name)
                : param.default(handler.getName(), handler.getDirection());
            col.append(label, input);
            body.appendChild(col);
        });
    }

    #renderPortMapping(handler) {
        const body = document.getElementById('handler-port-map');
        if (!body) return;
        body.innerHTML = '';
        const ports = this.#handlerPorts(handler);
        if (ports.length === 0) {
            body.innerHTML = '<tr><td colspan="3" class="text-muted small">Connect the handler to an instance port to create a root port.</td></tr>';
            return;
        }
        const ext = this.describe();
        ports.forEach(port => {
            const targets = port.getPortType() === Port.IN
                ? ext.eics.filter(c => c.port === port.getName()).map(c => `${c.instance}.${c.instancePort}`)
                : ext.eocs.filter(c => c.port === port.getName()).map(c => `${c.instance}.${c.instancePort}`);
            const row = document.createElement('tr');
            [port.getName(), port.getDataType(), targets.join(', ') || '—'].forEach(text => {
                const td = document.createElement('td');
                td.className = 'small';
                td.textContent = text;
                row.appendChild(td);
            });
            body.appendChild(row);
        });
    }

    #showRootPortForm(port) {
        const form = document.getElementById('root-port-properties-form');
        if (!form) return;
        ['instance-default-content', 'instance-properties-form', 'instance-port-properties-form'].forEach(id => {
            const el = document.getElementById(id);
            if (el) el.style.display = 'none';
        });
        form.style.display = 'block';

        const nameInput = document.getElementById('root-port-name');
        const feedback = document.getElementById('root-port-name-feedback');
        nameInput.value = port.getName();
        nameInput.classList.remove('is-invalid');
        document.getElementById('root-port-type').value = port.getPortType();
        document.getElementById('root-port-data-type').value = port.getDataType();

        const ext = this.describe();
        const handlers = this.#handlers.filter(h => this.#handlerPorts(h).includes(port)).map(h => h.getName());
        const couplings = port.getPortType() === Port.IN
            ? ext.eics.filter(c => c.port === port.getName()).map(c => `${c.instance}.${c.instancePort}`)
            : ext.eocs.filter(c => c.port === port.getName()).map(c => `${c.instance}.${c.instancePort}`);
        document.getElementById('root-port-handlers').value = handlers.join(', ') || '— (no handler: None)';
        document.getElementById('root-port-couplings').value = couplings.join(', ') || '—';

        document.getElementById('root-port-save').onclick = () => {
            const error = this.renameRootPort(port, nameInput.value);
            if (error) {
                feedback.textContent = error;
                nameInput.classList.add('is-invalid');
                return;
            }
            nameInput.classList.remove('is-invalid');
        };

        const tab = document.getElementById('instance-tab');
        if (tab) new bootstrap.Tab(tab).show();
    }
}
