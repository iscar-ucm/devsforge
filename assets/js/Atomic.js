import { Port } from "./Port.js";

export class Atomic {
    // Static Attributes
    static type = 'Atomic';
    static codeLanguage = ['Java', 'Python', 'Rust'];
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
    static PORT_SPACING = 25; // Aumentado para mejor separación
    static PORT_MARGIN = 15;  // Aumentado ligeramente
    static PORT_WIDTH = 30;   // Ancho de puertos
    static PORT_HEIGHT = 15;  // Alto de puertos
    static DEFAULT_HEIGHT = 80; // Aumentado para acomodar mejor 2 puertos (era 60)
    static DEFAULT_WIDTH = 130; // Ancho predeterminado
    static PORTS_PER_SIDE = 2;  // Cantidad de puertos antes de crecer

    // Private Attributes
    #graph = null;
    #parent = null;
    #vertex = null;
    #name = Atomic.type;
    #description = '';
    #inPorts = [];
    #outPorts = [];
    #codeLanguage = 'Java'; // Lenguaje de código por defecto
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
            'declare': '',  // Se establecerá en el constructor según el lenguaje
            'body': ''
        },
        'lambda' : {
            'type': Atomic.typeCode.method,
            'declare': '',
            'body': ''
        }
    };

    #codeGenerated = '';

    // Callbacks para eventos de puertos (para AtomicInstance)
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
        
        // Solo agregar el sufijo del ID si es un nuevo modelo (cuando id es null)
        if (id === null) {
            this.setName(name + '_' + this.#vertex.getId());
        } else {
            this.setName(name); // Usar el nombre original sin modificar
        }

        // Establecer la declaración del método deltext según el lenguaje
        this.#code['deltext'].declare = this.#codeLanguage === 'Python' ? 'e' : 'double e';
        
        // Actualizar el cuerpo de los métodos según el lenguaje (esto también se hace en setName)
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

            // Notificar a las instancias que se agregó un puerto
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

            // Notificar a las instancias que se agregó un puerto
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

            // Guardar referencia antes de eliminar para notificar
            const portToNotify = port;
            
            // Remove the port
            port.remove();
            this.#inPorts.splice(index, 1);
            
            // Readjust size
            this.adjustSize();
            
            // Reorganize remaining ports
            this.#reorganizePorts(this.#inPorts);
            this.#reorganizePorts(this.#outPorts);

            // Notificar a las instancias que se eliminó un puerto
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

            // Guardar referencia antes de eliminar para notificar
            const portToNotify = port;
            
            // Remove the port
            port.remove();
            this.#outPorts.splice(index, 1);
            
            // Readjust size
            this.adjustSize();
            
            // Reorganize remaining ports
            this.#reorganizePorts(this.#inPorts);
            this.#reorganizePorts(this.#outPorts);

            // Notificar a las instancias que se eliminó un puerto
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
        // Asegurar espacio para todos los puertos con espaciado uniforme
        const requiredHeight = (maxPortCount === 0) 
            ? Atomic.DEFAULT_HEIGHT 
            : Atomic.PORT_MARGIN * 2 + // Margen superior e inferior
              (maxPortCount * Atomic.PORT_SPACING); // Espacio uniforme para cada puerto
        
        // Determinar nueva altura (al menos la altura predeterminada)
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

                // Notificar cambio de tamaño a las instancias
                this.#notifySizeChanged();
                
            } finally {
                model.endUpdate();
            }
        }
    }

    // Private helper to calculate port Y positions
    #calculatePortYPosition(index) {
        const totalHeight = this.#vertex.getGeometry().height;
        
        // Posición absoluta desde la parte superior con margen fijo
        const absoluteYPosition = Atomic.PORT_MARGIN + (index * Atomic.PORT_SPACING);
        
        // Convertir a posición relativa (0-1)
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
        
        // Actualizar los cuerpos de los métodos con el nuevo nombre
        this.#updateMethodBodies();
    } 

    // Método privado para actualizar los cuerpos de los métodos según el lenguaje actual
    #updateMethodBodies() {
        const modelSnakeCase = this.#convertClassNameToSnakeCase(this.#name);
        
        if (this.#codeLanguage === 'Python') {
            // Sintaxis Python
            this.#code['deltint'].body = `self.${modelSnakeCase}_imp.deltint(self)`;
            this.#code['deltext'].body = `self.${modelSnakeCase}_imp.deltext(e, self)`;
            this.#code['lambda'].body = `self.${modelSnakeCase}_imp.lambdaf(self)`;
        } else {
            // Sintaxis Java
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
     * Obtiene un atributo específico del código para una parte determinada
     * @param {string} part - Parte del código (attributes, constructor, initialize, etc.)
     * @param {string} attribute - El atributo a obtener (type, declare, body)
     * @returns {*} El valor del atributo solicitado o null si no existe
     */
    getCode(part, attribute) {
        // Verificar que la parte existe en el código
        if (!this.#code[part]) {
            // console.warn(`La parte '${part}' no existe en el código`);
            return null;
        }
        
        // Verificar que el atributo existe para esa parte
        if (attribute === 'type' || attribute === 'declare' || attribute === 'body') {
            // No todas las partes tienen el atributo 'declare', verificar primero
            if (attribute === 'declare' && this.#code[part][attribute] === undefined) {
                console.warn(`El atributo 'declare' no está definido para la parte '${part}'`);
                return '';
            }
            
            return this.#code[part][attribute];
        } else {
            console.warn(`Atributo '${attribute}' no válido. Usar 'type', 'declare' o 'body'`);
            return null;
        }
    }

    /**
     * Establece un atributo específico del código para una parte determinada
     * @param {string} part - Parte del código (attributes, constructor, initialize, etc.)
     * @param {string} attribute - El atributo a establecer (type, declare, body)
     * @param {*} value - El valor a asignar
     * @returns {boolean} True si se actualizó correctamente, false en caso contrario
     */
    setCode(part, attribute, value) {
        // Verificar que la parte existe en el código
        if (!this.#code[part]) {
            console.warn(`La parte '${part}' no existe en el código`);
            return false;
        }
        
        // Verificar que el atributo es válido y puede ser modificado
        if (attribute === 'type' || attribute === 'declare' || attribute === 'body') {
            // Verificar reglas adicionales para cada atributo
            if (attribute === 'type') {
                // Verificar que el tipo es válido
                const validTypes = Object.values(Atomic.typeCode);
                if (!validTypes.includes(value)) {
                    console.warn(`Tipo de código '${value}' no válido`);
                    return false;
                }
            }
            
            // No todas las partes tienen el atributo 'declare', verificar primero
            if (attribute === 'declare' && this.#code[part][attribute] === undefined) {
                console.warn(`El atributo 'declare' no está definido para la parte '${part}'`);
                return false;
            }
            
            // Actualizar el valor
            this.#code[part][attribute] = value;
            return true;
        } else {
            console.warn(`Atributo '${attribute}' no válido. Usar 'type', 'declare' o 'body'`);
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
            
            // Actualizar las declaraciones de los métodos según el lenguaje
            if (value === 'Python') {
                this.#code['deltext'].declare = 'e';
            } else if (value === 'Rust') {
                this.#code['deltext'].declare = 'e: f64';
            } else {
                this.#code['deltext'].declare = 'double e';
            }
            
            // Actualizar los cuerpos de los métodos según el nuevo lenguaje
            this.#updateMethodBodies();
            
            return true;
        }
        return false;
    }

    generateCode() {
        // Generar el código basado en los atributos y métodos
        if (this.#codeLanguage === 'Java') {
            return this.#generateJavaCode();
        } else if (this.#codeLanguage === 'Python') {
            return this.#generatePythonCode();
        } else if (this.#codeLanguage === 'Rust') {
            return this.#generateRustCode();
        }
        // Por defecto, generar código Java
        return this.#generateJavaCode();
    }
    
    #generateJavaCode() {
        let code = '';

        // Generar comentario Javadoc para agregar antes de la clase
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

        // Agregar librerías predeterminadas
        code += `import xdevs.core.modeling.Atomic;\n`;
        code += `import xdevs.core.modeling.Port;\n`;
        
        // Agregar librerías personalizadas
        if (this.#code.libraries.declare) {
            code += this.#code.libraries.declare + `\n`;
        }

        // Agregar Javadoc antes de la declaración de la clase
        code += `\n`;
        code += javadocComment;
        code += `public class ${this.#name} extends Atomic {\n`;

        // Agregar atributo de implementación
        code += `\tprotected ${this.#name}Imp ${this.#toLowerCamelCase(this.#name)}Imp = new ${this.#name}Imp();\n`;
        
        // Agregar lista de puertos IN
        if (this.#inPorts.length > 0) {
            for (const port of this.#inPorts) {
                code += `\tprotected Port<${port.getDataType()}> ${port.getName()} = new Port<>("${port.getName()}");\n`;
            }
        }

        // Agregar lista de puertos OUT
        if (this.#outPorts.length > 0) {
            for (const port of this.#outPorts) {
                code += `\tprotected Port<${port.getDataType()}> ${port.getName()} = new Port<>("${port.getName()}");\n`;
            }
        }

        // Agregar atributos adicionales
        if (this.#code.attributes.declare) {
            // Dividir el texto en líneas y agregar tabulación a cada una
            const lines = this.#code.attributes.declare.split('\n');
            for (const line of lines) {
                if (line.trim() !== '') { // Evitar agregar tabulaciones a líneas vacías
                    code += `\t${line}\n`;
                } else {
                    code += '\n'; // Mantener líneas vacías sin tabulación
                }
            }
        }
        
        // Agregar constructor
        code += `\n`;
        code += `\tpublic ${this.#name}(String name`;
        if (this.#code.constructor.declare) {
            code += `, ${this.#code.constructor.declare})`;
        }else{
            code += ')';
        }
        code += `{\n`;
        // Agregar cuerpo del constructor
        code += `\t\tsuper(name);\n`;
        // Agregar lista de puertos IN
        if (this.#inPorts.length > 0) {
            for (const port of this.#inPorts) {
                code += `\t\tsuper.addInPort(${port.getName()});\n`;
            }
        }
        // Agregar lista de puertos OUT
        if (this.#outPorts.length > 0) {
            for (const port of this.#outPorts) {
                code += `\t\tsuper.addOutPort(${port.getName()});\n`;
            }
        }
        code += `\n`;
        if (this.#code.constructor.body) {
            // Dividir el texto en líneas y agregar tabulación a cada una
            const lines = this.#code.constructor.body.split('\n');
            for (const line of lines) {
                if (line.trim() !== '') { // Evitar agregar tabulaciones a líneas vacías
                    code += `\t\t${line}\n`;
                } else {
                    code += '\n'; // Mantener líneas vacías sin tabulación
                }
            }
        }
        code += `\t}\n`;
        code += `\n`;

        // Agregar métodos
        for (const part in this.#code) {
            if (part !== 'attributes' && part !== 'constructor' && part !== 'libraries') {
                code += `\t@Override\n`;
                const method = this.#code[part];
                code += `\tpublic void ${part}`;
                // Agregar declaración del método
                if (method.declare) {
                    code += `(${method.declare})`;
                } else {
                    code += '()';
                }
                code += ` {\n`;
                // Agregar cuerpo del método
                if (method.body) {
                    // Dividir el texto en líneas y agregar tabulación a cada una
                    const lines = method.body.split('\n');
                    for (const line of lines) {
                        if (line.trim() !== '') { // Evitar agregar tabulaciones a líneas vacías
                            code += `\t\t${line}\n`;
                        } else {
                            code += '\n'; // Mantener líneas vacías sin tabulación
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
        
        // Generar docstring para agregar después de la declaración de clase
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

        // Agregar librerías predeterminadas
        code += `from xdevs.models import Atomic, Port\n`;
        code += `from ${modelSnakeCase}_imp import ${this.#name}Imp\n`;
        
        // Agregar librerías personalizadas
        if (this.#code.libraries.declare) {
            code += this.#code.libraries.declare + `\n`;
        }

        // Agregar declaración de la clase
        code += `\n`;
        code += `class ${this.#name}(Atomic):\n`;
        
        // Agregar docstring de la clase
        code += classDocstring;
        
        // Agregar atributos adicionales
        if (this.#code.attributes.declare) {
            // Dividir el texto en líneas y agregar indentación a cada una
            const lines = this.#code.attributes.declare.split('\n');
            for (const line of lines) {
                if (line.trim() !== '') { // Evitar agregar indentaciones a líneas vacías
                    code += `    ${line}\n`;
                } else {
                    code += '\n'; // Mantener líneas vacías sin indentación
                }
            }
        }
        
        // Agregar constructor
        code += `\n`;
        code += `    def __init__(self, name: str`;

        // Agregar parámetros del método (asumiendo que ya están en formato Python)
        if (this.#code.constructor.declare && this.#code.constructor.declare.trim() !== '') {
            code += `, ${this.#code.constructor.declare.trim()}`;
        }
        code += `):\n`;

        // Agregar cuerpo del constructor por defecto
        code += `        super().__init__(name)\n`;
        code += `\n`;

        // Agregar puertos IN y OUT
        if (this.#inPorts.length > 0 || this.#outPorts.length > 0) {
            // Declaración de puertos
            for (const port of this.#inPorts) {
                code += `        self.${port.getName()}: Port[${port.getDataType()}] = Port(${port.getDataType()}, "${port.getName()}")\n`;
            }
            for (const port of this.#outPorts) {
                code += `        self.${port.getName()}: Port[${port.getDataType()}] = Port(${port.getDataType()}, "${port.getName()}")\n`;
            }
            
            code += `\n`;
            
            // Agregar puertos a la clase
            for (const port of this.#inPorts) {
                code += `        self.add_in_port(self.${port.getName()})\n`;
            }
            for (const port of this.#outPorts) {
                code += `        self.add_out_port(self.${port.getName()})\n`;
            }
            
            code += `\n`;
        }
        
        // Agregar atributo de implementación
        code += `        self.${modelSnakeCase}_imp = ${this.#name}Imp()\n`;
        
        // Agregar cuerpo del constructor
        code += `\n`;
        if (this.#code.constructor.body) {
            // Dividir en líneas para mantener el formato
            const lines = this.#code.constructor.body.split('\n');
            for (const line of lines) {
                if (line.trim() !== '') {
                    code += `        ${line}\n`;
                }
            }
        }     

        // Agregar métodos
        for (const part in this.#code) {
            if (part !== 'attributes' && part !== 'constructor' && part !== 'libraries') {
                const method = this.#code[part];
                
                // Manejo especial para método lambda
                const methodName = part === 'lambda' ? 'lambdaf' : part;
                
                code += `\n    def ${methodName}(self`;
                
                // Agregar parámetros del método (asumiendo que ya están en formato Python)
                if (method.declare && method.declare.trim() !== '') {
                    code += `, ${method.declare.trim()}`;
                }
                
                code += `):\n`;
                
                // Agregar cuerpo del método
                if (method.body) {
                    if (part === 'deltint') {
                        code += `        self.${modelSnakeCase}_imp.deltint(self)\n`;
                    } else if (part === 'deltext') {
                        code += `        self.${modelSnakeCase}_imp.deltext(e, self)\n`;
                    } else if (part === 'lambda') {
                        code += `        self.${modelSnakeCase}_imp.lambdaf(self)\n`;
                    } else {
                        // Si hay contenido en el cuerpo
                        if (method.body.trim()) {
                            // Dividir en líneas para procesar cada una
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

        // Generar comentario de descripción si existe
        if (this.#description && this.#description.trim() !== '') {
            code += `//! ${this.#name}\n`;
            code += `//!\n`;
            const descLines = this.#description.split('\n');
            descLines.forEach(line => {
                code += `//! ${line}\n`;
            });
            code += `\n`;
        }

        // Imports principales
        code += `use xdevs::modeling::{Atomic, Component, InPort, OutPort};\n`;
        code += `use crate::${modelSnakeCase}_imp;\n`;
        
        // Agregar librerías personalizadas
        if (this.#code.libraries.declare) {
            code += this.#code.libraries.declare + `\n`;
        }
        
        code += `\n`;

        // Declaración del struct
        code += `pub struct ${this.#name} {\n`;
        code += `    pub component: Component,\n`;
        
        // Agregar atributos adicionales
        if (this.#code.attributes.declare) {
            const lines = this.#code.attributes.declare.split('\n');
            for (const line of lines) {
                if (line.trim() !== '') {
                    // Si la línea ya comienza con 'pub', no agregarlo nuevamente
                    const trimmedLine = line.trim();
                    if (trimmedLine.startsWith('pub ')) {
                        code += `    ${line}\n`;
                    } else {
                        code += `    pub ${line}\n`;
                    }
                } else {
                    code += '\n';
                }
            }
        }
        
        // Agregar puertos IN
        for (const port of this.#inPorts) {
            code += `    pub ${port.getName()}: InPort<${port.getDataType()}>,\n`;
        }
        
        // Agregar puertos OUT
        for (const port of this.#outPorts) {
            code += `    pub ${port.getName()}: OutPort<${port.getDataType()}>,\n`;
        }
        
        code += `}\n\n`;

        // Implementación del constructor
        code += `impl ${this.#name} {\n`;
        code += `    pub fn new(name: &str`;
        
        // Agregar parámetros del constructor
        if (this.#code.constructor.declare && this.#code.constructor.declare.trim() !== '') {
            code += `, ${this.#code.constructor.declare.trim()}`;
        }
        
        code += `) -> Self {\n`;
        code += `        let mut component = Component::new(name);\n`;
        
        // Inicializar puertos IN
        for (const port of this.#inPorts) {
            code += `        let ${port.getName()} = component.add_in_port::<${port.getDataType()}>("${port.getName()}");\n`;
        }
        
        // Inicializar puertos OUT
        for (const port of this.#outPorts) {
            code += `        let ${port.getName()} = component.add_out_port::<${port.getDataType()}>("${port.getName()}");\n`;
        }
        
        code += `        Self {\n`;
        
        // Agregar cuerpo del constructor personalizado
        if (this.#code.constructor.body) {
            const lines = this.#code.constructor.body.split('\n');
            for (const line of lines) {
                if (line.trim() !== '') {
                    code += `            ${line}\n`;
                }
            }
        }

        // Agregar puertos al struct
        for (const port of this.#inPorts) {
            code += `            ${port.getName()},\n`;
        }
        for (const port of this.#outPorts) {
            code += `            ${port.getName()},\n`;
        }
        
        code += `            component,\n`;
        code += `        }\n`;
        code += `    }\n`;
        code += `}\n\n`;

        // Implementación del trait Atomic
        code += `impl Atomic for ${this.#name} {\n`;
        code += `    fn get_component(&self) -> &Component {\n`;
        code += `        &self.component\n`;
        code += `    }\n\n`;
        
        code += `    fn get_component_mut(&mut self) -> &mut Component {\n`;
        code += `        &mut self.component\n`;
        code += `    }\n\n`;
        
        // Método delta_int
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
        
        // Método delta_ext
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

        // Método lambda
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

        // Método ta
        code += `    fn ta(&self) -> f64 {\n`;
        code += `        self.sigma\n`;
        code += `    }\n`;
        code += `}\n`;

        return code;
    }

    setVertex(vertex) {
        this.#vertex = vertex;
        vertex.atomicObject = this;
        return this;
    }

    // Hacer público el método de reorganización de puertos
    reorganizePorts() {
        this.#reorganizePorts(this.#inPorts);
        this.#reorganizePorts(this.#outPorts);
    }

    // ==================== Eventos de Puertos para AtomicInstance ====================

    /**
     * Registra un callback que se ejecuta cuando se agrega un puerto
     * @param {Function} callback - Función (port, portType) => void
     * @returns {Function} Función para desuscribirse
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
     * Registra un callback que se ejecuta cuando se elimina un puerto
     * @param {Function} callback - Función (port, portType) => void
     * @returns {Function} Función para desuscribirse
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
     * Registra un callback que se ejecuta cuando cambia un puerto
     * @param {Function} callback - Función (port) => void
     * @returns {Function} Función para desuscribirse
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
     * Registra un callback que se ejecuta cuando cambia el tamaño
     * @param {Function} callback - Función (width, height) => void
     * @returns {Function} Función para desuscribirse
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
     * Notifica que se agregó un puerto (llamar desde addInPort/addOutPort)
     * @private
     */
    #notifyPortAdded(port, portType) {
        this.#onPortAddedCallbacks.forEach(callback => callback(port, portType));
    }

    /**
     * Notifica que se eliminó un puerto (llamar desde removeInPort/removeOutPort)
     * @private
     */
    #notifyPortRemoved(port, portType) {
        this.#onPortRemovedCallbacks.forEach(callback => callback(port, portType));
    }

    /**
     * Convierte PascalCase/camelCase a snake_case para nombres de archivos Python
     * @param {string} className - Nombre de la clase en PascalCase
     * @returns {string} Nombre en snake_case
     * @private
     */
    #convertClassNameToSnakeCase(className) {
        return className.replace(/([A-Z])/g, '_$1').toLowerCase().replace(/^_/, '');
    }

    /**
     * Convierte PascalCase a lowerCamelCase para nombres de atributos Java
     * @param {string} className - Nombre de la clase en PascalCase
     * @returns {string} Nombre en lowerCamelCase
     * @private
     */
    #toLowerCamelCase(className) {
        return className.charAt(0).toLowerCase() + className.slice(1);
    }

    /**
     * Notifica que cambió un puerto
     * @param {Port} port - Puerto que cambió
     */
    notifyPortChanged(port) {
        this.#onPortChangedCallbacks.forEach(callback => callback(port));
    }

    /**
     * Notifica que cambió el tamaño
     * @private
     */
    #notifySizeChanged() {
        const geometry = this.#vertex.getGeometry();
        this.#onSizeChangedCallbacks.forEach(callback => callback(geometry.width, geometry.height));
    }
}