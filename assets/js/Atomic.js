import { Port } from "./Port.js";

export class Atomic {
    // Static Attributes
    static type = 'Atomic';
    static codeLanguage = ['Java', 'Python', 'Rust', 'Rust No-Std'];
    static codeParts = [
        'libraries',
        'attributes',
        'constructor',
        'initialize',
        'exit',
        'deltint',
        'deltext',
        'lambda'
    ];

    static typeCode = {
        'library': 0,
        'attribute': 1,
        'constructor': 2,
        'method': 3,
        'aditional': 4
    };

    // Constants
    static PORT_SPACING = 25; // Increased for better separation
    static PORT_MARGIN = 15;  // Slightly increased
    static PORT_WIDTH = 30;   // Port width
    static PORT_HEIGHT = 15;  // Port height
    static DEFAULT_HEIGHT = 80; // Increased to fit 2 ports better (was 60)
    static DEFAULT_WIDTH = 130; // Default width
    static PORTS_PER_SIDE = 2;  // Number of ports before the vertex grows

    // Doc comments, comments and attributes must not be turned into `pub` fields
    static #isRustNonFieldLine(trimmedLine) {
        return trimmedLine.startsWith('//') || trimmedLine.startsWith('#[') || trimmedLine.startsWith('#!');
    }

    // Private Attributes
    #graph = null;
    #parent = null;
    #vertex = null;
    #name = Atomic.type;
    #description = '';
    #inPorts = [];
    #outPorts = [];
    #codeLanguage = 'Java'; // Default code language
    #code = {
        'libraries':{
            'type': Atomic.typeCode.library,
            'declare': ''
        },
        'attributes':{
            'type': Atomic.typeCode.attribute,
            'declare': ''
        },
        'constructor' : {
            'type': Atomic.typeCode.constructor,
            'declare': '',
            'body': ''
        },
        'initialize' : {
            'type': Atomic.typeCode.method,
            'declare': '',
            'body': ''
        },
        'exit' : {
            'type': Atomic.typeCode.method,
            'declare': '',
            'body': ''
        },
        'deltint' : {
            'type': Atomic.typeCode.method,
            'declare': '',
            'body': ''
        },
        'deltext' : {
            'type': Atomic.typeCode.method,
            'declare': '',  // Will be set in constructor according to language
            'body': ''
        },
        'lambda' : {
            'type': Atomic.typeCode.method,
            'declare': '',
            'body': ''
        }
    };

    #codeGenerated = '';

    // Port event callbacks (for AtomicInstance)
    #onPortAddedCallbacks = [];
    #onPortRemovedCallbacks = [];
    #onPortChangedCallbacks = [];
    #onSizeChangedCallbacks = [];

    // Constructor
    constructor(graph, parent, id, name, x, y, width, height, style, relative) {
        this.#graph = graph || this.#graph;
        this.#parent = parent || this.#parent;
        this.#name = name || this.#name;
        this.draw(
            id || null,
            this.#name || '',
            x || 100,
            y || 100,
            width || Atomic.DEFAULT_WIDTH,
            height || Atomic.DEFAULT_HEIGHT,
            style || '',
            relative || false
        );

        // Set the object atomic on mxCell
        this.#vertex.atomicObject = this;
        
        // Configure the vertex as an obstacle for edge routing
        this.#vertex.geometry.alternateBounds = new mxRectangle(0, 0, Atomic.DEFAULT_WIDTH, Atomic.DEFAULT_HEIGHT);
        this.#graph.setCellStyles(mxConstants.STYLE_PERIMETER, mxPerimeter.RectanglePerimeter, [this.#vertex]);
        
        // Only append the ID suffix for a new model (when id is null)
        if (id === null) {
            this.setName(name + '_' + this.#vertex.getId());
        } else {
            this.setName(name); // Use the original name unmodified
        }

        // Set deltext method declaration according to language
        this.#code['deltext'].declare = this.#codeLanguage === 'Python' ? 'e' : 
            (this.#codeLanguage === 'Rust No-Std') ? 'e: f64' :
            (this.#codeLanguage === 'Rust') ? 'e: f64' : 'double e';
        
        // Update method bodies according to language (also done in setName)
        this.#updateMethodBodies();
    }

    // Public Methods
    draw(id, name, x, y, width, height, style, relative) {
        // Create a new vertex in the graph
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
        
        // Make Atomic non-connectable (only ports can connect)
        this.#vertex.setConnectable(false);
    }

    // Add an IN port to the left side
    addInPort() {
        const model = this.#graph.getModel();
        const portIndex = this.#inPorts.length;
        
        try {
            model.beginUpdate();
            
            // Create new port at the left edge
            const newPort = new Port(
                this.#graph,
                this.#vertex,  // The parent is the atomic vertex
                null,
                Port.IN,
                0,            // x position at left edge
                0,            // temporary y position, will be updated after
                Atomic.PORT_WIDTH,
                Atomic.PORT_HEIGHT,
                'shape=rectangle;',
                true,         // relative positioning
                portIndex     // port index in the array
            );
            
            this.#inPorts.push(newPort);
            
            // Update the atomic cell's size if needed
            this.adjustSize();
            
            // After adjusting size, update all port positions
            this.#reorganizePorts(this.#inPorts);
            this.#reorganizePorts(this.#outPorts);

            // Notify instances that a port was added
            this.#notifyPortAdded(newPort, Port.IN);
            
        } finally {
            model.endUpdate();
        }
        
        return this.#inPorts[this.#inPorts.length - 1];
    }

    // Add an OUT port to the right side
    addOutPort() {
        const model = this.#graph.getModel();
        const portIndex = this.#outPorts.length;
        
        try {
            model.beginUpdate();
            
            // Create new port at the right edge
            const newPort = new Port(
                this.#graph,
                this.#vertex,  // The parent is the atomic vertex
                null,
                Port.OUT,
                1,            // x position at right edge (1 means 100% in relative coordinates)
                0,            // temporary y position, will be updated after
                Atomic.PORT_WIDTH,
                Atomic.PORT_HEIGHT,
                'shape=rectangle;',
                true,         // relative positioning
                portIndex     // port index in the array
            );
            
            this.#outPorts.push(newPort);
            
            // Update the atomic cell's size if needed
            this.adjustSize();
            
            // After adjusting size, update all port positions
            this.#reorganizePorts(this.#inPorts);
            this.#reorganizePorts(this.#outPorts);

            // Notify instances that a port was added
            this.#notifyPortAdded(newPort, Port.OUT);
            
        } finally {
            model.endUpdate();
        }
        
        return this.#outPorts[this.#outPorts.length - 1];
    }

    // Remove an IN port
    removeInPort(port) {
        const index = this.#inPorts.findIndex(p => p.getVertex().id === port.getVertex().id);
        if (index === -1) return false;
        
        const model = this.#graph.getModel();
        try {
            model.beginUpdate();

            // Keep a reference before removing, to notify afterwards
            const portToNotify = port;
            
            // Remove the port
            port.remove();
            this.#inPorts.splice(index, 1);
            
            // Readjust size
            this.adjustSize();
            
            // Reorganize remaining ports
            this.#reorganizePorts(this.#inPorts);
            this.#reorganizePorts(this.#outPorts);

            // Notify instances that a port was removed
            this.#notifyPortRemoved(portToNotify, Port.IN);
            
        } finally {
            model.endUpdate();
        }
        
        return true;
    }
    
    // Remove an OUT port
    removeOutPort(port) {
        const index = this.#outPorts.findIndex(p => p.getVertex().id === port.getVertex().id);
        if (index === -1) return false;
        
        const model = this.#graph.getModel();
        try {
            model.beginUpdate();

            // Keep a reference before removing, to notify afterwards
            const portToNotify = port;
            
            // Remove the port
            port.remove();
            this.#outPorts.splice(index, 1);
            
            // Readjust size
            this.adjustSize();
            
            // Reorganize remaining ports
            this.#reorganizePorts(this.#inPorts);
            this.#reorganizePorts(this.#outPorts);

            // Notify instances that a port was removed
            this.#notifyPortRemoved(portToNotify, Port.OUT);
            
        } finally {
            model.endUpdate();
        }
        
        return true;
    }

    // Adjust the size of the Atomic vertex based on the number of ports
    adjustSize() {
        const geometry = this.#vertex.getGeometry();
        
        // Calculate the maximum number of ports on either side
        const maxPortCount = Math.max(this.#inPorts.length, this.#outPorts.length);
        
        // Calculate the appropriate height based on port count
        // Ensure room for all ports with uniform spacing
        const requiredHeight = (maxPortCount === 0) 
            ? Atomic.DEFAULT_HEIGHT 
            : Atomic.PORT_MARGIN * 2 + // Top and bottom margin
              (maxPortCount * Atomic.PORT_SPACING); // Uniform space for each port
        
        // Determine the new height (at least the default height)
        const newHeight = Math.max(requiredHeight, Atomic.DEFAULT_HEIGHT);
        
        // Only update geometry if the height needs to change
        if (geometry.height !== newHeight) {
            const model = this.#graph.getModel();
            
            try {
                model.beginUpdate();
                
                const newGeometry = geometry.clone();
                newGeometry.height = newHeight;
                
                // Update the alternate bounds for routing
                newGeometry.alternateBounds = new mxRectangle(0, 0, newGeometry.width, newHeight);
                
                model.setGeometry(this.#vertex, newGeometry);

                // Notify size change to instances
                this.#notifySizeChanged();
                
            } finally {
                model.endUpdate();
            }
        }
    }

    // Private helper to calculate port Y positions
    #calculatePortYPosition(index) {
        const totalHeight = this.#vertex.getGeometry().height;
        
        // Absolute position from top with fixed margin
        const absoluteYPosition = Atomic.PORT_MARGIN + (index * Atomic.PORT_SPACING);
        
        // Convert to relative position (0-1)
        const relativeYPosition = absoluteYPosition / totalHeight;
        
        return relativeYPosition;
    }
    
    // Private helper to reorganize ports after removal or addition
    #reorganizePorts(portArray) {
        portArray.forEach((port, index) => {
            port.setIndex(index);
            const yPos = this.#calculatePortYPosition(index);
            port.updatePosition(yPos);
        });
    }

    // Getters and Setters
    getVertex() {
        return this.#vertex;
    }

    getName() {
        return this.#name;
    }

    setName(value) {
        this.#name = value;
        this.#graph.model.setValue(this.#vertex, this.#name);
        
        // Update method bodies with new name
        this.#updateMethodBodies();
    } 

    // Private method to update method bodies according to current language
    #updateMethodBodies() {
        const modelSnakeCase = this.#convertClassNameToSnakeCase(this.#name);
        
        if (this.#codeLanguage === 'Python') {
            // Python syntax
            this.#code['deltint'].body = `self.${modelSnakeCase}_imp.deltint(self)`;
            this.#code['deltext'].body = `self.${modelSnakeCase}_imp.deltext(e, self)`;
            this.#code['lambda'].body = `self.${modelSnakeCase}_imp.lambdaf(self)`;
        } else if (this.#codeLanguage === 'Rust') {
            // Rust syntax
            this.#code['deltint'].body = `// deltint implementation for Rust\n${modelSnakeCase}_imp::delta_int(self);`;
            this.#code['deltext'].body = `// deltext implementation for Rust\n${modelSnakeCase}_imp::delta_ext(self, e);`;
            this.#code['lambda'].body = `// lambda implementation for Rust\n${modelSnakeCase}_imp::lambda(self);`;
        } else if (this.#codeLanguage === 'Rust No-Std') {
            // Rust No-Std syntax (xdevs-no-std with the component! macro)
            this.#code['deltint'].body = `${modelSnakeCase}_imp::delta_int(state);`;
            this.#code['deltext'].body = `${modelSnakeCase}_imp::delta_ext(state, x, e);`;
            this.#code['lambda'].body = `${modelSnakeCase}_imp::lambda(state, output);`;
        } else {
            // Java syntax
            const modelLowerCamel = this.#toLowerCamelCase(this.#name);
            this.#code['deltint'].body = `this.${modelLowerCamel}Imp.deltint(this);`;
            this.#code['deltext'].body = `this.${modelLowerCamel}Imp.deltext(e, this);`;
            this.#code['lambda'].body = `this.${modelLowerCamel}Imp.lambda(this);`;
        }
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
    
    getPortByVertex(cellVertex) {
        // Search in IN ports
        for (const port of this.#inPorts) {
            if (port.getVertex().id === cellVertex.id) {
                return { port, type: Port.IN };
            }
        }
        
        // Search in OUT ports
        for (const port of this.#outPorts) {
            if (port.getVertex().id === cellVertex.id) {
                return { port, type: Port.OUT };
            }
        }
        
        return null;
    }

    /**
     * Gets a specific code attribute for a given part
     * @param {string} part - Code part (attributes, constructor, initialize, etc.)
     * @param {string} attribute - The attribute to get (type, declare, body)
     * @returns {*} The requested attribute value, or null if it does not exist
     */
    getCode(part, attribute) {
        // Verify that part exists in code
        if (!this.#code[part]) {
            // console.warn(`The part '${part}' does not exist in the code`);
            return null;
        }
        
        // Verify that the attribute exists for that part
        if (attribute === 'type' || attribute === 'declare' || attribute === 'body') {
            // Not every part has the 'declare' attribute, check first
            if (attribute === 'declare' && this.#code[part][attribute] === undefined) {
                console.warn(`Attribute 'declare' is not defined for part '${part}'`);
                return '';
            }
            
            return this.#code[part][attribute];
        } else {
            console.warn(`Invalid attribute '${attribute}'. Use 'type', 'declare' or 'body'`);
            return null;
        }
    }

    /**
     * Sets a specific code attribute for a given part
     * @param {string} part - Code part (attributes, constructor, initialize, etc.)
     * @param {string} attribute - The attribute to set (type, declare, body)
     * @param {*} value - The value to assign
     * @returns {boolean} True if updated successfully, false otherwise
     */
    setCode(part, attribute, value) {
        // Verify that part exists in code
        if (!this.#code[part]) {
            console.warn(`Part '${part}' does not exist in the code`);
            return false;
        }
        
        // Verify that attribute is valid and can be modified
        if (attribute === 'type' || attribute === 'declare' || attribute === 'body') {
            // Check additional rules for each attribute
            if (attribute === 'type') {
                // Verify that type is valid
                const validTypes = Object.values(Atomic.typeCode);
                if (!validTypes.includes(value)) {
                    console.warn(`Invalid code type '${value}'`);
                    return false;
                }
            }
            
            // Not every part has the 'declare' attribute, check first
            if (attribute === 'declare' && this.#code[part][attribute] === undefined) {
                console.warn(`Attribute 'declare' is not defined for part '${part}'`);
                return false;
            }
            
            // Update the value
            this.#code[part][attribute] = value;
            return true;
        } else {
            console.warn(`Invalid attribute '${attribute}'. Use 'type', 'declare' or 'body'`);
            return false;
        }
    }

    getCodeGenerated() {
        return this.#codeGenerated;
    }

    setCodeGenerated(value) {
        this.#codeGenerated = value;
    }
    
    getCodeLanguage() {
        return this.#codeLanguage;
    }
    
    setCodeLanguage(value) {
        if (Atomic.codeLanguage.includes(value)) {
            this.#codeLanguage = value;
            
            // Update method declarations according to language
            if (value === 'Python') {
                this.#code['deltext'].declare = 'e';
            } else if (value === 'Rust No-Std') {
                this.#code['deltext'].declare = 'e: f64';
            } else if (value === 'Rust') {
                this.#code['deltext'].declare = 'e: f64';
            } else {
                this.#code['deltext'].declare = 'double e';
            }
            
            // Update method bodies according to new language
            this.#updateMethodBodies();
            
            return true;
        }
        return false;
    }

    generateCode() {
        // Generate code based on attributes and methods
        if (this.#codeLanguage === 'Java') {
            return this.#generateJavaCode();
        } else if (this.#codeLanguage === 'Python') {
            return this.#generatePythonCode();
        } else if (this.#codeLanguage === 'Rust') {
            return this.#generateRustCode();
        } else if (this.#codeLanguage === 'Rust No-Std') {
            return this.#generateRustNoStdCode();
        }
        // By default, generate Java code
        return this.#generateJavaCode();
    }
    
    #generateJavaCode() {
        let code = '';

        // Generate the Javadoc comment to add before the class
        let javadocComment = '';
        if(this.#description && this.#description.trim() !== '') {
            javadocComment = `/**\n`;
            const descLines = this.#description.split('\n');
            descLines.forEach(line => {
                javadocComment += ` * ${line}\n`;
            });
            javadocComment += ` */\n`;
        } else {    
            javadocComment = `/**\n * Class ${this.#name}\n */\n`;
        }

        // Add default libraries
        code += `import xdevs.core.modeling.Atomic;\n`;
        code += `import xdevs.core.modeling.Port;\n`;
        
        // Add custom libraries
        if (this.#code.libraries.declare) {
            code += this.#code.libraries.declare + `\n`;
        }

        // Add Javadoc before class declaration
        code += `\n`;
        code += javadocComment;
        code += `public class ${this.#name} extends Atomic {\n`;

        // Add implementation attribute
        code += `\tprotected ${this.#name}Imp ${this.#toLowerCamelCase(this.#name)}Imp = new ${this.#name}Imp();\n`;
        
        // Add the IN port list
        if (this.#inPorts.length > 0) {
            for (const port of this.#inPorts) {
                code += `\tprotected Port<${port.getDataType()}> ${port.getName()} = new Port<>("${port.getName()}");\n`;
            }
        }

        // Add the OUT port list
        if (this.#outPorts.length > 0) {
            for (const port of this.#outPorts) {
                code += `\tprotected Port<${port.getDataType()}> ${port.getName()} = new Port<>("${port.getName()}");\n`;
            }
        }

        // Add additional attributes
        if (this.#code.attributes.declare) {
            // Split text into lines and add tabulation to each
            const lines = this.#code.attributes.declare.split('\n');
            for (const line of lines) {
                if (line.trim() !== '') { // Avoid adding tabs to empty lines
                    code += `\t${line}\n`;
                } else {
                    code += '\n'; // Keep empty lines without tabulation
                }
            }
        }
        
        // Add the constructor
        code += `\n`;
        code += `\tpublic ${this.#name}(String name`;
        if (this.#code.constructor.declare) {
            code += `, ${this.#code.constructor.declare})`;
        }else{
            code += ')';
        }
        code += `{\n`;
        // Add the constructor body
        code += `\t\tsuper(name);\n`;
        // Add the IN port list
        if (this.#inPorts.length > 0) {
            for (const port of this.#inPorts) {
                code += `\t\tsuper.addInPort(${port.getName()});\n`;
            }
        }
        // Add the OUT port list
        if (this.#outPorts.length > 0) {
            for (const port of this.#outPorts) {
                code += `\t\tsuper.addOutPort(${port.getName()});\n`;
            }
        }
        code += `\n`;
        if (this.#code.constructor.body) {
            // Split text into lines and add tabulation to each
            const lines = this.#code.constructor.body.split('\n');
            for (const line of lines) {
                if (line.trim() !== '') { // Avoid adding tabs to empty lines
                    code += `\t\t${line}\n`;
                } else {
                    code += '\n'; // Keep empty lines without tabulation
                }
            }
        }
        code += `\t}\n`;
        code += `\n`;

        // Add methods
        for (const part in this.#code) {
            if (part !== 'attributes' && part !== 'constructor' && part !== 'libraries') {
                code += `\t@Override\n`;
                const method = this.#code[part];
                code += `\tpublic void ${part}`;
                // Add method declaration
                if (method.declare) {
                    code += `(${method.declare})`;
                } else {
                    code += '()';
                }
                code += ` {\n`;
                // Add method body
                if (method.body) {
                    // Split text into lines and add tabulation to each
                    const lines = method.body.split('\n');
                    for (const line of lines) {
                        if (line.trim() !== '') { // Avoid adding tabs to empty lines
                            code += `\t\t${line}\n`;
                        } else {
                            code += '\n'; // Keep empty lines without tabulation
                        }
                    }
                }
                code += `\t}\n`;
                code += `\n`;
            }
        }
        
        code += `}\n`;
        // console.log(`Generated code for ${this.#name}:\n${code}`);
        return code;
    }
    
    #generatePythonCode() {
        let code = '';
        const modelSnakeCase = this.#convertClassNameToSnakeCase(this.#name);
        
        // Generate docstring to add after class declaration
        let classDocstring = '';
        if(this.#description && this.#description.trim() !== '') {
            const descLines = this.#description.split('\n');
            if (descLines.length === 1) {
                classDocstring = `    """${descLines[0]}"""\n`;
            } else {
                classDocstring = `    """\n`;
                descLines.forEach(line => {
                    classDocstring += `    ${line}\n`;
                });
                classDocstring += `    """\n`;
            }
        } else {    
            classDocstring = `    """Class ${this.#name}"""\n`;
        }

        // Add default libraries
        code += `from xdevs.models import Atomic, Port\n`;
        code += `from ${modelSnakeCase}_imp import ${this.#name}Imp\n`;
        
        // Add custom libraries
        if (this.#code.libraries.declare) {
            code += this.#code.libraries.declare + `\n`;
        }

        // Add class declaration
        code += `\n`;
        code += `class ${this.#name}(Atomic):\n`;
        
        // Add the class docstring
        code += classDocstring;
        
        // Add additional attributes
        if (this.#code.attributes.declare) {
            // Split text into lines and add indentation to each
            const lines = this.#code.attributes.declare.split('\n');
            for (const line of lines) {
                if (line.trim() !== '') { // Avoid adding indentation to empty lines
                    code += `    ${line}\n`;
                } else {
                    code += '\n'; // Keep empty lines without indentation
                }
            }
        }
        
        // Add the constructor
        code += `\n`;
        code += `    def __init__(self, name: str`;

        // Add method parameters (assuming they are already in Python format)
        if (this.#code.constructor.declare && this.#code.constructor.declare.trim() !== '') {
            code += `, ${this.#code.constructor.declare.trim()}`;
        }
        code += `):\n`;

        // Add default constructor body
        code += `        super().__init__(name)\n`;
        code += `\n`;

        // Add IN and OUT ports
        if (this.#inPorts.length > 0 || this.#outPorts.length > 0) {
            // Port declaration
            for (const port of this.#inPorts) {
                code += `        self.${port.getName()}: Port[${port.getDataType()}] = Port(${port.getDataType()}, "${port.getName()}")\n`;
            }
            for (const port of this.#outPorts) {
                code += `        self.${port.getName()}: Port[${port.getDataType()}] = Port(${port.getDataType()}, "${port.getName()}")\n`;
            }
            
            code += `\n`;
            
            // Add ports to the class
            for (const port of this.#inPorts) {
                code += `        self.add_in_port(self.${port.getName()})\n`;
            }
            for (const port of this.#outPorts) {
                code += `        self.add_out_port(self.${port.getName()})\n`;
            }
            
            code += `\n`;
        }
        
        // Add implementation attribute
        code += `        self.${modelSnakeCase}_imp = ${this.#name}Imp()\n`;
        
        // Add constructor body
        code += `\n`;
        if (this.#code.constructor.body) {
            // Split into lines to maintain format
            const lines = this.#code.constructor.body.split('\n');
            for (const line of lines) {
                if (line.trim() !== '') {
                    code += `        ${line}\n`;
                }
            }
        }     

        // Add methods
        for (const part in this.#code) {
            if (part !== 'attributes' && part !== 'constructor' && part !== 'libraries') {
                const method = this.#code[part];
                
                // Special handling for lambda method
                const methodName = part === 'lambda' ? 'lambdaf' : part;
                
                code += `\n    def ${methodName}(self`;
                
                // Add method parameters (assuming they are already in Python format)
                if (method.declare && method.declare.trim() !== '') {
                    code += `, ${method.declare.trim()}`;
                }
                
                code += `):\n`;
                
                // Add method body
                if (method.body) {
                    if (part === 'deltint') {
                        code += `        self.${modelSnakeCase}_imp.deltint(self)\n`;
                    } else if (part === 'deltext') {
                        code += `        self.${modelSnakeCase}_imp.deltext(e, self)\n`;
                    } else if (part === 'lambda') {
                        code += `        self.${modelSnakeCase}_imp.lambdaf(self)\n`;
                    } else {
                        // If there is content in the body
                        if (method.body.trim()) {
                            // Split into lines to process each one
                            const lines = method.body.split('\n');
                            for (const line of lines) {
                                if (line.trim() !== '') {
                                    code += `        ${line}\n`;
                                }
                            }
                        } else {
                            code += `        pass\n`;
                        }
                    }
                } else {
                    code += `        pass\n`;
                }
            }
        }
        
        return code;
    }

    #generateRustCode() {
        let code = '';
        const modelSnakeCase = this.#convertClassNameToSnakeCase(this.#name);

        // Generate description comment if it exists
        if (this.#description && this.#description.trim() !== '') {
            code += `//! ${this.#name}\n`;
            code += `//!\n`;
            const descLines = this.#description.split('\n');
            descLines.forEach(line => {
                code += `//! ${line}\n`;
            });
            code += `\n`;
        }

        // Main imports
        code += `use xdevs::modeling::{Atomic, Component, InPort, OutPort};\n`;
        code += `use crate::${modelSnakeCase}_imp;\n`;
        
        // Add custom libraries
        if (this.#code.libraries.declare) {
            code += this.#code.libraries.declare + `\n`;
        }
        
        code += `\n`;

        // Struct declaration
        code += `pub struct ${this.#name} {\n`;
        code += `    pub component: Component,\n`;
        
        // Add additional attributes
        if (this.#code.attributes.declare) {
            const lines = this.#code.attributes.declare.split('\n');
            for (const line of lines) {
                if (line.trim() !== '') {
                    // If the line already starts with 'pub', do not add it again
                    const trimmedLine = line.trim();
                    if (trimmedLine.startsWith('pub ') || Atomic.#isRustNonFieldLine(trimmedLine)) {
                        code += `    ${line}\n`;
                    } else {
                        code += `    pub ${line}\n`;
                    }
                } else {
                    code += '\n';
                }
            }
        }
        
        // Add IN ports
        for (const port of this.#inPorts) {
            code += `    pub ${port.getName()}: InPort<${port.getDataType()}>,\n`;
        }
        
        // Add OUT ports
        for (const port of this.#outPorts) {
            code += `    pub ${port.getName()}: OutPort<${port.getDataType()}>,\n`;
        }
        
        code += `}\n\n`;

        // Constructor implementation
        code += `impl ${this.#name} {\n`;
        code += `    pub fn new(name: &str`;
        
        // Add constructor parameters
        if (this.#code.constructor.declare && this.#code.constructor.declare.trim() !== '') {
            code += `, ${this.#code.constructor.declare.trim()}`;
        }
        
        code += `) -> Self {\n`;
        code += `        let mut component = Component::new(name);\n`;
        
        // Initialize IN ports
        for (const port of this.#inPorts) {
            code += `        let ${port.getName()} = component.add_in_port::<${port.getDataType()}>("${port.getName()}");\n`;
        }
        
        // Initialize OUT ports
        for (const port of this.#outPorts) {
            code += `        let ${port.getName()} = component.add_out_port::<${port.getDataType()}>("${port.getName()}");\n`;
        }
        
        // code += `        Self {\n`;
        
        // Add custom constructor body
        if (this.#code.constructor.body) {
            const lines = this.#code.constructor.body.split('\n');
            for (const line of lines) {
                if (line.trim() !== '') {
                    code += `        ${line}\n`;
                }
            }
        }

        code += `    }\n`;
        code += `}\n\n`;

        // Atomic trait implementation
        code += `impl Atomic for ${this.#name} {\n`;
        code += `    fn get_component(&self) -> &Component {\n`;
        code += `        &self.component\n`;
        code += `    }\n\n`;
        
        code += `    fn get_component_mut(&mut self) -> &mut Component {\n`;
        code += `        &mut self.component\n`;
        code += `    }\n\n`;
        
        // delta_int method
        code += `    fn delta_int(&mut self) {\n`;
        if (this.#code.deltint.body && this.#code.deltint.body.trim() !== '') {
            const lines = this.#code.deltint.body.split('\n');
            for (const line of lines) {
                if (line.trim() !== '') {
                    code += `        ${line}\n`;
                }
            }
        } else {
            code += `        ${modelSnakeCase}_imp::delta_int(self);\n`;
        }
        code += `    }\n\n`;
        
        // delta_ext method
        code += `    fn delta_ext(&mut self, e: f64) {\n`;
        if (this.#code.deltext.body && this.#code.deltext.body.trim() !== '') {
            const lines = this.#code.deltext.body.split('\n');
            for (const line of lines) {
                if (line.trim() !== '') {
                    code += `        ${line}\n`;
                }
            }
        } else {
            code += `        ${modelSnakeCase}_imp::delta_ext(self, e);\n`;
        }
        code += `    }\n\n`;

        // lambda method
        code += `    fn lambda(&self) {\n`;
        if (this.#code.lambda.body && this.#code.lambda.body.trim() !== '') {
            const lines = this.#code.lambda.body.split('\n');
            for (const line of lines) {
                if (line.trim() !== '') {
                    code += `        ${line}\n`;
                }
            }
        } else {
            code += `        ${modelSnakeCase}_imp::lambda(self);\n`;
        }
        code += `    }\n\n`;

        // ta method
        code += `    fn ta(&self) -> f64 {\n`;
        code += `        self.sigma\n`;
        code += `    }\n`;
        code += `}\n`;

        return code;
    }

    #generateRustNoStdCode() {
        let code = '';
        const modelSnakeCase = this.#convertClassNameToSnakeCase(this.#name);

        // Generate description comment if it exists
        if (this.#description && this.#description.trim() !== '') {
            code += `//! ${this.#name}\n`;
            code += `//!\n`;
            const descLines = this.#description.split('\n');
            descLines.forEach(line => {
                code += `//! ${line}\n`;
            });
            code += `\n`;
        }

        // Add custom libraries
        if (this.#code.libraries.declare) {
            code += this.#code.libraries.declare + `\n`;
        }
        
        code += `\n`;
        
        // Include imp module via #[path] (self-contained inside the model file)
        code += `#[path = "${modelSnakeCase}_imp.rs"]\n`;
        code += `mod ${modelSnakeCase}_imp;\n\n`;

        // State struct (separate from the component macro)
        code += `pub struct ${this.#name}State {\n`;

        // Add additional attributes (state fields)
        if (this.#code.attributes.declare) {
            const lines = this.#code.attributes.declare.split('\n');
            for (const line of lines) {
                if (line.trim() !== '') {
                    const trimmedLine = line.trim();
                    if (trimmedLine.startsWith('pub ') || Atomic.#isRustNonFieldLine(trimmedLine)) {
                        code += `    ${trimmedLine}\n`;
                    } else {
                        code += `    pub ${trimmedLine}\n`;
                    }
                } else {
                    code += '\n';
                }
            }
        }
        
        code += `}\n\n`;

        // Attribute implementation: only emitted when the user fills the Body,
        // so previously created models keep generating the same code.
        const stateBody = this.#code.constructor.body || '';
        if (stateBody.trim() !== '') {
            code += `impl ${this.#name}State {\n`;
            const bodyLines = stateBody.split('\n');
            for (const line of bodyLines) {
                code += line.trim() !== '' ? `    ${line}\n` : `\n`;
            }
            code += `}\n\n`;
        }

        // Component macro declaration
        code += `xdevs::component!(\n`;
        code += `    ident = ${this.#name},\n`;
        
        // Add IN ports
        if (this.#inPorts.length > 0) {
            code += `    input = {\n`;
            for (const port of this.#inPorts) {
                code += `        ${port.getName()}<${port.getDataType()}>,\n`;
            }
            code += `    },\n`;
        }

        // Add OUT ports
        if (this.#outPorts.length > 0) {
            code += `    output = {\n`;
            for (const port of this.#outPorts) {
                code += `        ${port.getName()}<${port.getDataType()}>,\n`;
            }
            code += `    },\n`;
        }

        code += `    state = ${this.#name}State,\n`;
        code += `);\n\n`;

        // Atomic trait implementation
        code += `impl xdevs::Atomic for ${this.#name} {\n`;
        
        // delta_int method
        code += `    fn delta_int(state: &mut Self::State) {\n`;
        if (this.#code.deltint.body && this.#code.deltint.body.trim() !== '') {
            const lines = this.#code.deltint.body.split('\n');
            for (const line of lines) {
                if (line.trim() !== '') {
                    code += `        ${line}\n`;
                }
            }
        } else {
            code += `        ${modelSnakeCase}_imp::delta_int(state);\n`;
        }
        code += `    }\n\n`;
        
        // delta_ext method
        code += `    fn delta_ext(state: &mut Self::State, e: f64, x: &Self::Input) {\n`;
        if (this.#code.deltext.body && this.#code.deltext.body.trim() !== '') {
            const lines = this.#code.deltext.body.split('\n');
            for (const line of lines) {
                if (line.trim() !== '') {
                    code += `        ${line}\n`;
                }
            }
        } else {
            code += `        ${modelSnakeCase}_imp::delta_ext(state, x, e);\n`;
        }
        code += `    }\n\n`;

        // lambda method
        code += `    fn lambda(state: &Self::State, output: &mut Self::Output) {\n`;
        if (this.#code.lambda.body && this.#code.lambda.body.trim() !== '') {
            const lines = this.#code.lambda.body.split('\n');
            for (const line of lines) {
                if (line.trim() !== '') {
                    code += `        ${line}\n`;
                }
            }
        } else {
            code += `        ${modelSnakeCase}_imp::lambda(state, output);\n`;
        }
        code += `    }\n\n`;

        // ta method
        code += `    fn ta(state: &Self::State) -> f64 {\n`;
        code += `        state.sigma\n`;
        code += `    }\n`;
        code += `}\n`;

        return code;
    }

    setVertex(vertex) {
        this.#vertex = vertex;
        vertex.atomicObject = this;
        return this;
    }

    // Make the port reorganization method public
    reorganizePorts() {
        this.#reorganizePorts(this.#inPorts);
        this.#reorganizePorts(this.#outPorts);
    }

    // ==================== Port Events for AtomicInstance ====================

    /**
     * Registers a callback that runs when a port is added
     * @param {Function} callback - Function (port, portType) => void
     * @returns {Function} Function to unsubscribe
     */
    onPortAdded(callback) {
        this.#onPortAddedCallbacks.push(callback);
        return () => {
            const index = this.#onPortAddedCallbacks.indexOf(callback);
            if (index > -1) {
                this.#onPortAddedCallbacks.splice(index, 1);
            }
        };
    }

    /**
     * Registers a callback that runs when a port is removed
     * @param {Function} callback - Function (port, portType) => void
     * @returns {Function} Function to unsubscribe
     */
    onPortRemoved(callback) {
        this.#onPortRemovedCallbacks.push(callback);
        return () => {
            const index = this.#onPortRemovedCallbacks.indexOf(callback);
            if (index > -1) {
                this.#onPortRemovedCallbacks.splice(index, 1);
            }
        };
    }

    /**
     * Registers a callback that runs when a port changes
     * @param {Function} callback - Function (port) => void
     * @returns {Function} Function to unsubscribe
     */
    onPortChanged(callback) {
        this.#onPortChangedCallbacks.push(callback);
        return () => {
            const index = this.#onPortChangedCallbacks.indexOf(callback);
            if (index > -1) {
                this.#onPortChangedCallbacks.splice(index, 1);
            }
        };
    }

    /**
     * Registers a callback that runs when the size changes
     * @param {Function} callback - Function (width, height) => void
     * @returns {Function} Function to unsubscribe
     */
    onSizeChanged(callback) {
        this.#onSizeChangedCallbacks.push(callback);
        return () => {
            const index = this.#onSizeChangedCallbacks.indexOf(callback);
            if (index > -1) {
                this.#onSizeChangedCallbacks.splice(index, 1);
            }
        };
    }

    /**
     * Notifies that a port was added (call from addInPort/addOutPort)
     * @private
     */
    #notifyPortAdded(port, portType) {
        this.#onPortAddedCallbacks.forEach(callback => callback(port, portType));
    }

    /**
     * Notifies that a port was removed (call from removeInPort/removeOutPort)
     * @private
     */
    #notifyPortRemoved(port, portType) {
        this.#onPortRemovedCallbacks.forEach(callback => callback(port, portType));
    }

    /**
     * Converts PascalCase/camelCase to snake_case for Python file names
     * @param {string} className - Class name in PascalCase
     * @returns {string} Name in snake_case
     * @private
     */
    #convertClassNameToSnakeCase(className) {
        return className.replace(/([A-Z])/g, '_$1').toLowerCase().replace(/^_/, '');
    }

    /**
     * Converts PascalCase to lowerCamelCase for Java attribute names
     * @param {string} className - Class name in PascalCase
     * @returns {string} Name in lowerCamelCase
     * @private
     */
    #toLowerCamelCase(className) {
        return className.charAt(0).toLowerCase() + className.slice(1);
    }

    /**
     * Notifies that a port changed
     * @param {Port} port - Port that changed
     */
    notifyPortChanged(port) {
        this.#onPortChangedCallbacks.forEach(callback => callback(port));
    }

    /**
     * Notifies that the size changed
     * @private
     */
    #notifySizeChanged() {
        const geometry = this.#vertex.getGeometry();
        this.#onSizeChangedCallbacks.forEach(callback => callback(geometry.width, geometry.height));
    }
}