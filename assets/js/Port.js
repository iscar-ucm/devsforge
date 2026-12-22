export class Port {
    // Static Attributes
    static type = 'Port';
    static IN = 'IN';
    static OUT = 'OUT';

    // Display name of a port: up to 6 characters as is, longer names cut to 5 plus ".."
    static shortName(name) {
        return name && name.length > 6 ? `${name.slice(0, 5)}..` : name;
    }

    // Private Attributes
    #graph = null;
    #parent = null;
    #vertex = null;
    #portType = null; // IN or OUT
    #name = Port.type;
    #description = '';
    #dataType = 'Data'; // Port data type, default 'Data'
    #index = 0; // Index position in the parent's port array

    // Constructor
    constructor(graph, parent, id, portType, x, y, width, height, style, relative, index) {
        this.#graph = graph || this.#graph;
        this.#parent = parent || this.#parent;
        this.#portType = portType || Port.IN;
        this.#name = portType || this.#name;
        this.#index = index || 0;

        // Determine style based on port type
        let portStyle = style || '';
        
        if (this.#portType === Port.IN) {
            portStyle += 'fillColor=#97D077;strokeColor=#000000;fontSize=8;';
        } else {
            portStyle += 'fillColor=#FF9999;strokeColor=#000000;fontSize=8;';
        }
        
        this.draw(
            id || null,
            this.#name,
            x || 0,
            y || 0,
            width || 16,
            height || 10,
            portStyle,
            relative || true
        );

        // Set the object reference on mxCell
        this.#vertex.portObject = this;
        
        // Set name with the port type + vertex id
        this.setName(this.#portType + '_' + this.#vertex.getId());
        
        // Store port type in vertex attribute for validation
        this.#vertex.setAttribute('portType', this.#portType);
    }

    // Public Methods
    draw(id, name, x, y, width, height, style, relative) {
        // Create a new vertex (port) in the graph
        this.#vertex = this.#graph.insertVertex(
            this.#parent,
            id,
            name,
            x,
            y,
            width,
            height,
            style,
            relative
        );
        
        // Configure port for connections
        this.#vertex.setConnectable(true);
        
        // Define connection points for the port
        // This makes it easier to connect to the port
        if (this.#portType === Port.IN) {
            // IN ports connect on left side
            this.#graph.setCellStyles(mxConstants.STYLE_PORT_CONSTRAINT, 'west', [this.#vertex]);
        } else {
            // OUT ports connect on right side
            this.#graph.setCellStyles(mxConstants.STYLE_PORT_CONSTRAINT, 'east', [this.#vertex]);
        }
    }

    // Remove this port
    remove() {
        const model = this.#graph.getModel();
        try {
            model.beginUpdate();
            
            // First remove any connected edges
            const edges = this.#graph.getEdges(this.#vertex);
            if (edges && edges.length > 0) {
                this.#graph.removeCells(edges);
            }
            
            // Then remove the port
            model.remove(this.#vertex);
        } finally {
            model.endUpdate();
        }
    }

    // Getters and Setters
    getVertex() {
        return this.#vertex;
    }

    getPortType() {
        return this.#portType;
    }

    getName() {
        return this.#name;
    }

    setName(value) {
        this.#name = value;
        this.#graph.model.setValue(this.#vertex, this.#name);
    }
    
    getDescription() {
        return this.#description;
    }

    setDescription(value) {
        this.#description = value;
    }

    getDataType() {
        return this.#dataType;
    }

    setDataType(value) {
        this.#dataType = value;
    }

    getIndex() {
        return this.#index;
    }
    
    setIndex(value) {
        this.#index = value;
    }
    
    updatePosition(y) {
        const geometry = this.#vertex.getGeometry().clone();
        geometry.y = y;
        this.#graph.getModel().setGeometry(this.#vertex, geometry);
    }
}