import { Port } from "./Port.js";

/**
 * AtomicInstance - Represents an instance of an Atomic model in the Coupled diagram
 * 
 * This class implements the instance pattern where each AtomicInstance
 * is associated with an Atomic model and replicates its ports.
 * Changes in the Atomic model are automatically reflected in the instances.
 * 
 * @class AtomicInstance
 */
export class AtomicInstance {
    // Static Attributes
    static type = 'AtomicInstance';

    // Constants inherited from Atomic to maintain visual consistency
    static PORT_SPACING = 25;
    static PORT_MARGIN = 15;
    static PORT_WIDTH = 30;
    static PORT_HEIGHT = 15;
    static DEFAULT_HEIGHT = 80;
    static DEFAULT_WIDTH = 130;

    // Private Attributes
    #graph = null;
    #parent = null;
    #vertex = null;
    #atomicModel = null; // Reference to Atomic model from which this is an instance
    #name = '';
    #description = '';
    #inPorts = [];
    #outPorts = [];
    #unsubscribers = []; // To unsubscribe from Atomic events

    /**
     * AtomicInstance constructor
     * @param {mxGraph} graph - mxGraph instance
     * @param {mxCell} parent - Parent cell where it will be inserted
     * @param {Atomic} atomicModel - Atomic model from which this is an instance
     * @param {string} id - Unique ID (null to auto-generate)
     * @param {number} x - X position on canvas
     * @param {number} y - Y position on canvas
     * @param {string} style - mxGraph style
     */
    constructor(graph, parent, atomicModel, id = null, x = 100, y = 100, style = '') {
        if (!atomicModel) {
            throw new Error('AtomicInstance requires an Atomic model reference');
        }

        this.#graph = graph;
        this.#parent = parent;
        this.#atomicModel = atomicModel;

        // Create vertex with Atomic model dimensions
        this.#createVertex(id, x, y, style);

        // Generate name based on model (lowercase)
        // First instance: same model name in lowercase
        // Second and beyond: model_name + "_" + id
        if (id === null) {
            const existingCount = this.#countExistingInstances(atomicModel);
            const baseName = atomicModel.getName().toLowerCase();
            if (existingCount === 0) {
                // First instance: use model name in lowercase
                this.#name = baseName;
            } else {
                // Second and beyond: name + id
                this.#name = baseName + '_' + this.#vertex.getId();
            }
        } else {
            this.#name = atomicModel.getName().toLowerCase();
        }

        // Update vertex label with format: "AtomicModel:\ninstanceName"
        this.#updateVertexLabel();

        // Create ports replicating Atomic model ports
        this.#replicatePorts();

        // Subscribe to Atomic model changes
        this.#subscribeToAtomicChanges();
    }

    /**
     * Counts existing instances of the same Atomic model in the graph
     * @private
     * @param {Atomic} atomicModel - Atomic model to search for
     * @returns {number} Number of existing instances (excluding current)
     */
    #countExistingInstances(atomicModel) {
        let count = 0;
        const parent = this.#graph.getDefaultParent();
        const childCount = this.#graph.model.getChildCount(parent);

        for (let i = 0; i < childCount; i++) {
            const child = this.#graph.model.getChildAt(parent, i);
            // Exclude current vertex (already in graph but is the instance being constructed)
            if (child !== this.#vertex && child.atomicInstanceObject instanceof AtomicInstance) {
                // Compare if it's an instance of the same Atomic model
                if (child.atomicInstanceObject.getAtomicModel() === atomicModel) {
                    count++;
                }
            }
        }
        return count;
    }

    /**
     * Creates the visual vertex on canvas
     * @private
     */
    #createVertex(id, x, y, style) {
        // Get Atomic model dimensions
        const atomicGeometry = this.#atomicModel.getVertex().getGeometry();
        const width = atomicGeometry.width || AtomicInstance.DEFAULT_WIDTH;
        const height = atomicGeometry.height || AtomicInstance.DEFAULT_HEIGHT;

        // Create vertex with UML-like style (rounded corners)
        const instanceStyle = 'shape=rectangle;rounded=1;arcSize=20;fillColor=#E3F2FD;strokeColor=#1976D2;fontColor=#1976D2;';

        this.#vertex = this.#graph.insertVertex(
            this.#parent,
            id,
            this.#atomicModel.getName(), // Show model name initially
            x,
            y,
            width,
            height,
            instanceStyle,
            false
        );

        // Associate this instance with vertex
        this.#vertex.atomicInstanceObject = this;

        // Configure as obstacle for edge routing
        this.#vertex.geometry.alternateBounds = new mxRectangle(0, 0, width, height);
        this.#graph.setCellStyles(mxConstants.STYLE_PERIMETER, mxPerimeter.RectanglePerimeter, [this.#vertex]);

        // Vertex is NOT directly connectable, only ports
        this.#vertex.setConnectable(false);
    }

    /**
     * Replicates Atomic model ports
     * @private
     */
    #replicatePorts() {
        const model = this.#graph.getModel();

        try {
            model.beginUpdate();

            // Replicate IN ports
            const atomicInPorts = this.#atomicModel.getInPorts();
            atomicInPorts.forEach((atomicPort, index) => {
                const port = this.#createPortFromModel(atomicPort, Port.IN, index);
                this.#inPorts.push(port);
            });

            // Replicate OUT ports
            const atomicOutPorts = this.#atomicModel.getOutPorts();
            atomicOutPorts.forEach((atomicPort, index) => {
                const port = this.#createPortFromModel(atomicPort, Port.OUT, index);
                this.#outPorts.push(port);
            });

            // Reorganize positions
            this.#reorganizePorts(this.#inPorts);
            this.#reorganizePorts(this.#outPorts);

        } finally {
            model.endUpdate();
        }
    }

    /**
     * Creates a port based on an Atomic model port
     * @private
     */
    #createPortFromModel(atomicPort, portType, index) {
        const xPos = portType === Port.IN ? 0 : 1;

        const port = new Port(
            this.#graph,
            this.#vertex,
            null,
            portType,
            xPos,
            0, // Will be updated later
            AtomicInstance.PORT_WIDTH,
            AtomicInstance.PORT_HEIGHT,
            'shape=rectangle;',
            true,
            index
        );

        // Copy name and data type from original port
        port.setName(atomicPort.getName());
        port.setDataType(atomicPort.getDataType());
        port.setDescription(atomicPort.getDescription());

        // Save reference to original port for synchronization
        port.originalPortId = atomicPort.getVertex().getId();

        return port;
    }

    /**
     * Subscribe to Atomic model changes
     * @private
     */
    #subscribeToAtomicChanges() {
        // Note: These events will be implemented in Atomic.js
        // For now we leave the structure ready

        // When a port is added to the model
        if (this.#atomicModel.onPortAdded) {
            const unsubAdd = this.#atomicModel.onPortAdded((port, portType) => {
                this.#handlePortAdded(port, portType);
            });
            this.#unsubscribers.push(unsubAdd);
        }

        // When a port is removed from the model
        if (this.#atomicModel.onPortRemoved) {
            const unsubRemove = this.#atomicModel.onPortRemoved((port, portType) => {
                this.#handlePortRemoved(port, portType);
            });
            this.#unsubscribers.push(unsubRemove);
        }

        // When a port changes in the model (name, dataType, etc.)
        if (this.#atomicModel.onPortChanged) {
            const unsubChange = this.#atomicModel.onPortChanged((port) => {
                this.#handlePortChanged(port);
            });
            this.#unsubscribers.push(unsubChange);
        }

        // When model size changes
        if (this.#atomicModel.onSizeChanged) {
            const unsubSize = this.#atomicModel.onSizeChanged((width, height) => {
                this.#handleSizeChanged(width, height);
            });
            this.#unsubscribers.push(unsubSize);
        }
    }

    /**
     * Handles port addition in Atomic model
     * @private
     */
    #handlePortAdded(atomicPort, portType) {
        const model = this.#graph.getModel();

        try {
            model.beginUpdate();

            const portArray = portType === Port.IN ? this.#inPorts : this.#outPorts;
            const index = portArray.length;

            const port = this.#createPortFromModel(atomicPort, portType, index);
            portArray.push(port);

            // Adjust size and reorganize
            this.#adjustSize();
            this.#reorganizePorts(this.#inPorts);
            this.#reorganizePorts(this.#outPorts);

        } finally {
            model.endUpdate();
        }
    }

    /**
     * Handles port removal in Atomic model
     * @private
     */
    #handlePortRemoved(atomicPort, portType) {
        const model = this.#graph.getModel();
        const portArray = portType === Port.IN ? this.#inPorts : this.#outPorts;

        // Find corresponding port by originalPortId
        const index = portArray.findIndex(p => p.originalPortId === atomicPort.getVertex().getId());
        if (index === -1) return;

        try {
            model.beginUpdate();

            // Remove port connections
            const port = portArray[index];
            const edges = this.#graph.getEdges(port.getVertex());
            if (edges && edges.length > 0) {
                this.#graph.removeCells(edges);
            }

            // Remove port
            port.remove();
            portArray.splice(index, 1);

            // Adjust size and reorganize
            this.#adjustSize();
            this.#reorganizePorts(this.#inPorts);
            this.#reorganizePorts(this.#outPorts);

        } finally {
            model.endUpdate();
        }
    }

    /**
     * Handles changes in Atomic model port (name, dataType, etc.)
     * @private
     */
    #handlePortChanged(atomicPort) {
        // Search in both arrays
        let port = this.#inPorts.find(p => p.originalPortId === atomicPort.getVertex().getId());
        if (!port) {
            port = this.#outPorts.find(p => p.originalPortId === atomicPort.getVertex().getId());
        }

        if (port) {
            port.setName(atomicPort.getName());
            port.setDataType(atomicPort.getDataType());
            port.setDescription(atomicPort.getDescription());
            
            // Revalidate edges connected to this instance port
            if (this.#graph.diagram && this.#graph.diagram.revalidatePortEdges) {
                this.#graph.diagram.revalidatePortEdges(port);
            }
        }
    }

    /**
     * Handles Atomic model size changes
     * @private
     */
    #handleSizeChanged(width, height) {
        const model = this.#graph.getModel();

        try {
            model.beginUpdate();

            const geometry = this.#vertex.getGeometry().clone();
            geometry.width = width;
            geometry.height = height;
            geometry.alternateBounds = new mxRectangle(0, 0, width, height);

            model.setGeometry(this.#vertex, geometry);

            // Reorganize ports
            this.#reorganizePorts(this.#inPorts);
            this.#reorganizePorts(this.#outPorts);

        } finally {
            model.endUpdate();
        }
    }

    /**
     * Adjusts vertex size based on number of ports
     * @private
     */
    #adjustSize() {
        const geometry = this.#vertex.getGeometry();
        const maxPortCount = Math.max(this.#inPorts.length, this.#outPorts.length);

        const requiredHeight = (maxPortCount === 0)
            ? AtomicInstance.DEFAULT_HEIGHT
            : AtomicInstance.PORT_MARGIN * 2 + (maxPortCount * AtomicInstance.PORT_SPACING);

        const newHeight = Math.max(requiredHeight, AtomicInstance.DEFAULT_HEIGHT);

        if (geometry.height !== newHeight) {
            const model = this.#graph.getModel();

            try {
                model.beginUpdate();

                const newGeometry = geometry.clone();
                newGeometry.height = newHeight;
                newGeometry.alternateBounds = new mxRectangle(0, 0, newGeometry.width, newHeight);

                model.setGeometry(this.#vertex, newGeometry);

            } finally {
                model.endUpdate();
            }
        }
    }

    /**
     * Calculates relative Y position of a port
     * @private
     */
    #calculatePortYPosition(index) {
        const totalHeight = this.#vertex.getGeometry().height;
        const absoluteYPosition = AtomicInstance.PORT_MARGIN + (index * AtomicInstance.PORT_SPACING);
        return absoluteYPosition / totalHeight;
    }

    /**
     * Reorganizes port positions
     * @private
     */
    #reorganizePorts(portArray) {
        portArray.forEach((port, index) => {
            port.setIndex(index);
            const yPos = this.#calculatePortYPosition(index);
            port.updatePosition(yPos);
        });
    }

    /**
     * Fully synchronizes with Atomic model
     * Useful for updating when there have been multiple changes
     */
    syncWithModel() {
        const model = this.#graph.getModel();

        try {
            model.beginUpdate();

            // Remove all current ports
            [...this.#inPorts, ...this.#outPorts].forEach(port => {
                const edges = this.#graph.getEdges(port.getVertex());
                if (edges && edges.length > 0) {
                    this.#graph.removeCells(edges);
                }
                port.remove();
            });

            this.#inPorts = [];
            this.#outPorts = [];

            // Replicate model ports
            this.#replicatePorts();

            // Adjust size
            const atomicGeometry = this.#atomicModel.getVertex().getGeometry();
            const geometry = this.#vertex.getGeometry().clone();
            geometry.width = atomicGeometry.width;
            geometry.height = atomicGeometry.height;
            model.setGeometry(this.#vertex, geometry);

        } finally {
            model.endUpdate();
        }
    }

    /**
     * Removes this instance and frees resources
     */
    remove() {
        // Unsubscribe from all events
        this.#unsubscribers.forEach(unsub => {
            if (typeof unsub === 'function') unsub();
        });
        this.#unsubscribers = [];

        // Remove ports and their connections
        const model = this.#graph.getModel();

        try {
            model.beginUpdate();

            [...this.#inPorts, ...this.#outPorts].forEach(port => {
                const edges = this.#graph.getEdges(port.getVertex());
                if (edges && edges.length > 0) {
                    this.#graph.removeCells(edges);
                }
                port.remove();
            });

            // Remove vertex
            this.#graph.removeCells([this.#vertex]);

        } finally {
            model.endUpdate();
        }
    }

    // ==================== Getters and Setters ====================

    getVertex() {
        return this.#vertex;
    }

    getAtomicModel() {
        return this.#atomicModel;
    }

    getName() {
        return this.#name;
    }

    setName(value) {
        this.#name = value;
        // Update vertex label with two-line format
        this.#updateVertexLabel();
    }

    // Called when the Atomic model is renamed
    refreshLabel() {
        this.#updateVertexLabel();
    }

    /**
     * Updates vertex label with format "AtomicModel:\ninstanceName"
     * @private
     */
    #updateVertexLabel() {
        const atomicName = this.#atomicModel.getName();
        const label = `${atomicName}:\n${this.#name}`;
        this.#graph.model.setValue(this.#vertex, label);
    }

    getDescription() {
        return this.#description;
    }

    setDescription(value) {
        this.#description = value;
    }

    getInPorts() {
        return this.#inPorts;
    }

    getOutPorts() {
        return this.#outPorts;
    }

    /**
     * Gets vertex X position
     */
    getX() {
        return this.#vertex.getGeometry().x;
    }

    /**
     * Gets vertex Y position
     */
    getY() {
        return this.#vertex.getGeometry().y;
    }

    /**
     * Sets vertex position
     */
    setPosition(x, y) {
        const model = this.#graph.getModel();
        const geometry = this.#vertex.getGeometry().clone();
        geometry.x = x;
        geometry.y = y;
        model.setGeometry(this.#vertex, geometry);
    }

    /**
     * Gets all connections for this instance
     * @returns {Array} Array of objects with connection information
     */
    getConnections() {
        const connections = [];

        [...this.#inPorts, ...this.#outPorts].forEach(port => {
            const edges = this.#graph.getEdges(port.getVertex());
            if (edges) {
                edges.forEach(edge => {
                    connections.push({
                        edgeId: edge.getId(),
                        sourcePort: edge.source,
                        targetPort: edge.target,
                        localPort: port
                    });
                });
            }
        });

        return connections;
    }

    /**
     * Serializes instance for saving
     * @returns {Object} Object with instance data
     */
    toJSON() {
        return {
            id: this.#vertex.getId(),
            atomicModelName: this.#atomicModel.getName(),
            name: this.#name,
            description: this.#description,
            x: this.getX(),
            y: this.getY(),
            connections: this.getConnections().map(conn => ({
                edgeId: conn.edgeId,
                sourcePortId: conn.sourcePort?.getId(),
                targetPortId: conn.targetPort?.getId()
            }))
        };
    }
}
