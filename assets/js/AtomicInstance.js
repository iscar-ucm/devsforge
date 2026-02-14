import { Port } from "./Port.js";

/**
 * AtomicInstance - Representa una instancia de un modelo Atomic en el diagrama Coupled
 * 
 * Esta clase implementa el patrón de instancia donde cada AtomicInstance
 * está asociado a un modelo Atomic y replica sus puertos.
 * Los cambios en el modelo Atomic se reflejan automáticamente en las instancias.
 * 
 * @class AtomicInstance
 */
export class AtomicInstance {
    // Static Attributes
    static type = 'AtomicInstance';

    // Constantes heredadas de Atomic para mantener consistencia visual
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
    #atomicModel = null; // Referencia al modelo Atomic del cual es instancia
    #name = '';
    #description = '';
    #inPorts = [];
    #outPorts = [];
    #unsubscribers = []; // Para desuscribirse de eventos del Atomic

    /**
     * Constructor de AtomicInstance
     * @param {mxGraph} graph - Instancia del grafo mxGraph
     * @param {mxCell} parent - Celda padre donde se insertará
     * @param {Atomic} atomicModel - Modelo Atomic del cual es instancia
     * @param {string} id - ID único (null para auto-generar)
     * @param {number} x - Posición X en el canvas
     * @param {number} y - Posición Y en el canvas
     * @param {string} style - Estilo mxGraph
     */
    constructor(graph, parent, atomicModel, id = null, x = 100, y = 100, style = '') {
        if (!atomicModel) {
            throw new Error('AtomicInstance requires an Atomic model reference');
        }

        this.#graph = graph;
        this.#parent = parent;
        this.#atomicModel = atomicModel;

        // Crear el vértice con las dimensiones del modelo Atomic
        this.#createVertex(id, x, y, style);

        // Generar nombre basado en el modelo (en minúsculas)
        // Primera instancia: mismo nombre del modelo en minúscula
        // Segunda en adelante: nombre_modelo + "_" + id
        if (id === null) {
            const existingCount = this.#countExistingInstances(atomicModel);
            const baseName = atomicModel.getName().toLowerCase();
            if (existingCount === 0) {
                // Primera instancia: usar nombre del modelo en minúscula
                this.#name = baseName;
            } else {
                // Segunda en adelante: nombre + id
                this.#name = baseName + '_' + this.#vertex.getId();
            }
        } else {
            this.#name = atomicModel.getName().toLowerCase();
        }

        // Actualizar el label del vértice con formato: "AtomicModel:\ninstanceName"
        this.#updateVertexLabel();

        // Crear puertos replicando los del modelo Atomic
        this.#replicatePorts();

        // Suscribirse a cambios del modelo Atomic
        this.#subscribeToAtomicChanges();
    }

    /**
     * Cuenta las instancias existentes del mismo modelo Atomic en el grafo
     * @private
     * @param {Atomic} atomicModel - Modelo Atomic a buscar
     * @returns {number} Número de instancias existentes (excluyendo la actual)
     */
    #countExistingInstances(atomicModel) {
        let count = 0;
        const parent = this.#graph.getDefaultParent();
        const childCount = this.#graph.model.getChildCount(parent);

        for (let i = 0; i < childCount; i++) {
            const child = this.#graph.model.getChildAt(parent, i);
            // Excluir el vértice actual (ya está en el grafo pero es la instancia en construcción)
            if (child !== this.#vertex && child.atomicInstanceObject instanceof AtomicInstance) {
                // Comparar si es instancia del mismo modelo Atomic
                if (child.atomicInstanceObject.getAtomicModel() === atomicModel) {
                    count++;
                }
            }
        }
        return count;
    }

    /**
     * Crea el vértice visual en el canvas
     * @private
     */
    #createVertex(id, x, y, style) {
        // Obtener dimensiones del modelo Atomic
        const atomicGeometry = this.#atomicModel.getVertex().getGeometry();
        const width = atomicGeometry.width || AtomicInstance.DEFAULT_WIDTH;
        const height = atomicGeometry.height || AtomicInstance.DEFAULT_HEIGHT;

        // Crear vértice con estilo similar a objeto UML (esquinas redondeadas)
        const instanceStyle = 'shape=rectangle;rounded=1;arcSize=20;fillColor=#E3F2FD;strokeColor=#1976D2;fontColor=#1976D2;';

        this.#vertex = this.#graph.insertVertex(
            this.#parent,
            id,
            this.#atomicModel.getName(), // Mostrar nombre del modelo inicialmente
            x,
            y,
            width,
            height,
            instanceStyle,
            false
        );

        // Asociar esta instancia al vértice
        this.#vertex.atomicInstanceObject = this;

        // Configurar como obstáculo para enrutamiento de aristas
        this.#vertex.geometry.alternateBounds = new mxRectangle(0, 0, width, height);
        this.#graph.setCellStyles(mxConstants.STYLE_PERIMETER, mxPerimeter.RectanglePerimeter, [this.#vertex]);

        // El vértice NO es conectable directamente, solo los puertos
        this.#vertex.setConnectable(false);
    }

    /**
     * Replica los puertos del modelo Atomic
     * @private
     */
    #replicatePorts() {
        const model = this.#graph.getModel();

        try {
            model.beginUpdate();

            // Replicar IN ports
            const atomicInPorts = this.#atomicModel.getInPorts();
            atomicInPorts.forEach((atomicPort, index) => {
                const port = this.#createPortFromModel(atomicPort, Port.IN, index);
                this.#inPorts.push(port);
            });

            // Replicar OUT ports
            const atomicOutPorts = this.#atomicModel.getOutPorts();
            atomicOutPorts.forEach((atomicPort, index) => {
                const port = this.#createPortFromModel(atomicPort, Port.OUT, index);
                this.#outPorts.push(port);
            });

            // Reorganizar posiciones
            this.#reorganizePorts(this.#inPorts);
            this.#reorganizePorts(this.#outPorts);

        } finally {
            model.endUpdate();
        }
    }

    /**
     * Crea un puerto basado en un puerto del modelo Atomic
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
            0, // Se actualizará después
            AtomicInstance.PORT_WIDTH,
            AtomicInstance.PORT_HEIGHT,
            'shape=rectangle;',
            true,
            index
        );

        // Copiar nombre y tipo de datos del puerto original
        port.setName(atomicPort.getName());
        port.setDataType(atomicPort.getDataType());
        port.setDescription(atomicPort.getDescription());

        // Guardar referencia al puerto original para sincronización
        port.originalPortId = atomicPort.getVertex().getId();

        return port;
    }

    /**
     * Suscribirse a cambios del modelo Atomic
     * @private
     */
    #subscribeToAtomicChanges() {
        // Nota: Estos eventos se implementarán en Atomic.js
        // Por ahora dejamos la estructura lista

        // Cuando se agrega un puerto al modelo
        if (this.#atomicModel.onPortAdded) {
            const unsubAdd = this.#atomicModel.onPortAdded((port, portType) => {
                this.#handlePortAdded(port, portType);
            });
            this.#unsubscribers.push(unsubAdd);
        }

        // Cuando se elimina un puerto del modelo
        if (this.#atomicModel.onPortRemoved) {
            const unsubRemove = this.#atomicModel.onPortRemoved((port, portType) => {
                this.#handlePortRemoved(port, portType);
            });
            this.#unsubscribers.push(unsubRemove);
        }

        // Cuando cambia un puerto del modelo (nombre, dataType, etc.)
        if (this.#atomicModel.onPortChanged) {
            const unsubChange = this.#atomicModel.onPortChanged((port) => {
                this.#handlePortChanged(port);
            });
            this.#unsubscribers.push(unsubChange);
        }

        // Cuando cambia el tamaño del modelo
        if (this.#atomicModel.onSizeChanged) {
            const unsubSize = this.#atomicModel.onSizeChanged((width, height) => {
                this.#handleSizeChanged(width, height);
            });
            this.#unsubscribers.push(unsubSize);
        }
    }

    /**
     * Maneja la adición de un puerto en el modelo Atomic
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

            // Ajustar tamaño y reorganizar
            this.#adjustSize();
            this.#reorganizePorts(this.#inPorts);
            this.#reorganizePorts(this.#outPorts);

        } finally {
            model.endUpdate();
        }
    }

    /**
     * Maneja la eliminación de un puerto en el modelo Atomic
     * @private
     */
    #handlePortRemoved(atomicPort, portType) {
        const model = this.#graph.getModel();
        const portArray = portType === Port.IN ? this.#inPorts : this.#outPorts;

        // Encontrar el puerto correspondiente por originalPortId
        const index = portArray.findIndex(p => p.originalPortId === atomicPort.getVertex().getId());
        if (index === -1) return;

        try {
            model.beginUpdate();

            // Eliminar conexiones del puerto
            const port = portArray[index];
            const edges = this.#graph.getEdges(port.getVertex());
            if (edges && edges.length > 0) {
                this.#graph.removeCells(edges);
            }

            // Eliminar el puerto
            port.remove();
            portArray.splice(index, 1);

            // Ajustar tamaño y reorganizar
            this.#adjustSize();
            this.#reorganizePorts(this.#inPorts);
            this.#reorganizePorts(this.#outPorts);

        } finally {
            model.endUpdate();
        }
    }

    /**
     * Maneja cambios en un puerto del modelo Atomic (nombre, dataType, etc.)
     * @private
     */
    #handlePortChanged(atomicPort) {
        // Buscar en ambos arrays
        let port = this.#inPorts.find(p => p.originalPortId === atomicPort.getVertex().getId());
        if (!port) {
            port = this.#outPorts.find(p => p.originalPortId === atomicPort.getVertex().getId());
        }

        if (port) {
            port.setName(atomicPort.getName());
            port.setDataType(atomicPort.getDataType());
            port.setDescription(atomicPort.getDescription());
            
            // Revalidar las aristas conectadas a este puerto de instancia
            if (this.#graph.diagram && this.#graph.diagram.revalidatePortEdges) {
                this.#graph.diagram.revalidatePortEdges(port);
            }
        }
    }

    /**
     * Maneja cambios de tamaño del modelo Atomic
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

            // Reorganizar puertos
            this.#reorganizePorts(this.#inPorts);
            this.#reorganizePorts(this.#outPorts);

        } finally {
            model.endUpdate();
        }
    }

    /**
     * Ajusta el tamaño del vértice basado en el número de puertos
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
     * Calcula la posición Y relativa de un puerto
     * @private
     */
    #calculatePortYPosition(index) {
        const totalHeight = this.#vertex.getGeometry().height;
        const absoluteYPosition = AtomicInstance.PORT_MARGIN + (index * AtomicInstance.PORT_SPACING);
        return absoluteYPosition / totalHeight;
    }

    /**
     * Reorganiza las posiciones de los puertos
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
     * Sincroniza completamente con el modelo Atomic
     * Útil para actualizar cuando ha habido múltiples cambios
     */
    syncWithModel() {
        const model = this.#graph.getModel();

        try {
            model.beginUpdate();

            // Eliminar todos los puertos actuales
            [...this.#inPorts, ...this.#outPorts].forEach(port => {
                const edges = this.#graph.getEdges(port.getVertex());
                if (edges && edges.length > 0) {
                    this.#graph.removeCells(edges);
                }
                port.remove();
            });

            this.#inPorts = [];
            this.#outPorts = [];

            // Replicar puertos del modelo
            this.#replicatePorts();

            // Ajustar tamaño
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
     * Elimina esta instancia y libera recursos
     */
    remove() {
        // Desuscribirse de todos los eventos
        this.#unsubscribers.forEach(unsub => {
            if (typeof unsub === 'function') unsub();
        });
        this.#unsubscribers = [];

        // Eliminar puertos y sus conexiones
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

            // Eliminar el vértice
            this.#graph.removeCells([this.#vertex]);

        } finally {
            model.endUpdate();
        }
    }

    // ==================== Getters y Setters ====================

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
        // Actualizar el label del vértice con formato de dos líneas
        this.#updateVertexLabel();
    }

    /**
     * Actualiza el label del vértice con formato "AtomicModel:\ninstanceName"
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
     * Obtiene la posición X del vértice
     */
    getX() {
        return this.#vertex.getGeometry().x;
    }

    /**
     * Obtiene la posición Y del vértice
     */
    getY() {
        return this.#vertex.getGeometry().y;
    }

    /**
     * Establece la posición del vértice
     */
    setPosition(x, y) {
        const model = this.#graph.getModel();
        const geometry = this.#vertex.getGeometry().clone();
        geometry.x = x;
        geometry.y = y;
        model.setGeometry(this.#vertex, geometry);
    }

    /**
     * Obtiene todas las conexiones de esta instancia
     * @returns {Array} Array de objetos con información de conexiones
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
     * Serializa la instancia para guardado
     * @returns {Object} Objeto con datos de la instancia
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
