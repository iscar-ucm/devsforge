import { Atomic } from "./Atomic.js";
import { AtomicInstance } from "./AtomicInstance.js";

export class FileSimulation {
    // 1. Campos privados de la clase
    #diagramManager = null;
    #diagram = null; // Referencia al diagrama Atomic (compatibilidad)
    #currentFileName = null;
    #fileNameModal = null;
    #confirmSaveModal = null;
    #confirmOverwriteModal = null;
    #messageModal = null;
    #hasUnsavedChanges = false;

    // 2. Declaración de métodos privados
    #initialize = null;
    #initializeModals = null;
    #setupEventListeners = null;
    #handleSave = null;
    #handleSaveAs = null;
    #handleOpen = null;
    #handleNew = null;
    #handleConfirmFileName = null;
    #handleConfirmSave = null;
    #handleConfirmOverwrite = null;
    #handleFileSelection = null;
    #showFileNameModal = null;
    #confirmUnsavedChanges = null;
    #checkFileExists = null;
    #saveFile = null;
    #generateXMLContent = null;
    #createPortElement = null;
    #updateFileNameDisplay = null;

    /**
     * Formatea un string XML con indentación y saltos de línea
     * @param {string} xml - El XML en una sola línea
     * @param {string} indent - Caracteres de indentación (por defecto: 2 espacios)
     * @returns {string} XML formateado
     */
    #formatXML(xml, indent = '  ') {
        let formatted = '';
        const reg = /(>)(<)(\/*)/g;
        xml = xml.replace(reg, '$1\n$2$3');
        let pad = 0;
        xml.split('\n').forEach((node) => {
            let indentLevel = 0;
            if (node.match(/.+<\/\w[^>]*>$/)) {
                indentLevel = 0;
            } else if (node.match(/^<\/\w/)) {
                if (pad !== 0) pad -= 1;
            } else if (node.match(/^<\w([^>]*[^\/])?>.*$/)) {
                indentLevel = 1;
            } else {
                indentLevel = 0;
            }
            formatted += indent.repeat(pad) + node + '\n';
            pad += indentLevel;
        });
        return formatted.trim();
    }
    #readFile = null;
    #loadModelFromXML = null;
    #showErrorMessage = null;
    #showSuccessMessage = null;
    #showConfirmOverwriteModal = null;

    constructor(diagram, diagramManager = null) {
        this.#diagram = diagram;
        this.#diagramManager = diagramManager;
        this.#initializeAllMethods();
        this.#initialize();
    }

    #initializeAllMethods() {
        // Métodos de inicialización
        this.#initialize = () => {
            this.#initializeModals();
            this.#setupEventListeners();
            this.#updateFileNameDisplay();
        };

        this.#initializeModals = () => {
            try {
                this.#fileNameModal = bootstrap.Modal.getOrCreateInstance(document.getElementById('fileNameModal'));
                this.#confirmSaveModal = bootstrap.Modal.getOrCreateInstance(document.getElementById('confirmSaveModal'));
                this.#confirmOverwriteModal = bootstrap.Modal.getOrCreateInstance(document.getElementById('confirmOverwriteFileSimulationModal'));
                this.#messageModal = bootstrap.Modal.getOrCreateInstance(document.getElementById('messageModal'));
            } catch (error) {
                console.error('Error initializing modals:', error);
            }
        };

        this.#setupEventListeners = () => {
            try {
                document.getElementById('save-model')?.addEventListener('click', this.#handleSave);
                document.getElementById('save-as-model')?.addEventListener('click', this.#handleSaveAs);
                document.getElementById('open-model')?.addEventListener('click', this.#handleOpen);
                document.getElementById('new-model')?.addEventListener('click', this.#handleNew);
                document.getElementById('confirmFileName')?.addEventListener('click', this.#handleConfirmFileName);
                document.getElementById('confirmSave')?.addEventListener('click', this.#handleConfirmSave);
                document.getElementById('confirmOverwrite')?.addEventListener('click', this.#handleConfirmOverwrite);

                // Listener de cambios en el diagrama Atomic
                if (this.#diagram?.getGraph()) {
                    this.#diagram.getGraph().getModel().addListener(mxEvent.CHANGE, () => {
                        this.#hasUnsavedChanges = true;
                    });
                }

                // Listener de cambios en el diagrama Coupled
                if (this.#diagramManager) {
                    const coupledDiagram = this.#diagramManager.getCoupledDiagram();
                    if (coupledDiagram?.getGraph()) {
                        coupledDiagram.getGraph().getModel().addListener(mxEvent.CHANGE, () => {
                            this.#hasUnsavedChanges = true;
                        });
                    }
                }
            } catch (error) {
                console.error('Error setting up event listeners:', error);
            }
        };

        // Manejadores de eventos
        this.#handleSave = async (e) => {
            e?.preventDefault();
            if (!this.#currentFileName) {
                this.#showFileNameModal();
            } else {
                document.getElementById('currentFileName').textContent = this.#currentFileName;
                this.#confirmSaveModal.show();
            }
        };

        this.#handleSaveAs = () => {
            this.#showFileNameModal(true);
        };

        this.#handleOpen = async () => {
            if (await this.#confirmUnsavedChanges()) {
                const input = document.createElement('input');
                input.type = 'file';
                input.accept = '.xml';
                input.onchange = this.#handleFileSelection;
                input.click();
            }
        };

        this.#handleNew = async () => {
            if (await this.#confirmUnsavedChanges()) {
                // Limpiar diagrama Atomic
                this.#diagram.clear();
                
                // Limpiar diagrama Coupled si existe DiagramManager
                if (this.#diagramManager) {
                    const coupledDiagram = this.#diagramManager.getCoupledDiagram();
                    if (coupledDiagram) {
                        coupledDiagram.clear();
                    }
                    // Limpiar iconos del toolbox Coupled
                    const coupledToolbar = this.#diagramManager.getCoupledToolbar();
                    if (coupledToolbar) {
                        coupledToolbar.clearAtomicIcons();
                    }
                }
                
                // Limpiar formulario Run
                if (window.appInstance && window.appInstance.getRunSimulation) {
                    const runSimulation = window.appInstance.getRunSimulation();
                    if (runSimulation && runSimulation.resetForm) {
                        runSimulation.resetForm();
                    }
                }
                
                this.#currentFileName = null;
                this.#hasUnsavedChanges = false;
                this.#updateFileNameDisplay();
            }
        };

        this.#handleConfirmFileName = async () => {
            const fileName = document.getElementById('fileName').value;
            if (!fileName) {
                this.#showErrorMessage('File name is required');
                return;
            }

            const fullFileName = fileName.endsWith('.xml') ? fileName : `${fileName}.xml`;
            const exists = await this.#checkFileExists(fullFileName);

            if (exists) {
                // Establecer el nombre de archivo antes de mostrar el modal de confirmación
                this.#currentFileName = fullFileName;
                this.#showConfirmOverwriteModal(fullFileName);
            } else {
                // Establecer el nombre de archivo antes de guardar
                this.#currentFileName = fullFileName;
                await this.#saveFile(fullFileName);
                this.#fileNameModal.hide();
            }
        };

        this.#handleConfirmSave = async () => {
            this.#confirmSaveModal.hide();
            
            // Esperar a que el modal se cierre completamente antes de guardar
            const saveModalElement = document.getElementById('confirmSaveModal');
            saveModalElement.addEventListener('hidden.bs.modal', async () => {
                await this.#saveFile(this.#currentFileName);
            }, { once: true });
        };

        this.#handleConfirmOverwrite = async () => {
            // Primero cerrar el modal de overwrite
            this.#confirmOverwriteModal.hide();
            
            // Esperar a que el modal de overwrite se cierre completamente
            const overwriteModalElement = document.getElementById('confirmOverwriteFileSimulationModal');
            overwriteModalElement.addEventListener('hidden.bs.modal', () => {
                // Ahora cerrar el modal de filename
                this.#fileNameModal.hide();
                
                // Esperar a que el modal de filename se cierre completamente
                const fileNameModalElement = document.getElementById('fileNameModal');
                fileNameModalElement.addEventListener('hidden.bs.modal', async () => {
                    // Ahora sí ejecutar el guardado
                    await this.#saveFile(this.#currentFileName);
                }, { once: true });
            }, { once: true });
        };

        this.#handleFileSelection = async (event) => {
            const file = event.target.files[0];
            if (!file) return;

            try {
                const content = await this.#readFile(file);
                await this.#loadModelFromXML(content);
                this.#currentFileName = file.name;
                this.#hasUnsavedChanges = false;
                this.#updateFileNameDisplay();
                this.#showSuccessMessage('File loaded successfully');
            } catch (error) {
                console.error('Error loading file:', error);
                this.#showErrorMessage('Error loading file');
            }
        };

        // Métodos de utilidad
        this.#showFileNameModal = (isSaveAs = false) => {
            const input = document.getElementById('fileName');
            input.value = isSaveAs ? '' : (this.#currentFileName?.replace('.xml', '') || '');
            this.#fileNameModal.show();
        };

        this.#confirmUnsavedChanges = async () => {
            if (!this.#hasUnsavedChanges) return true;
            
            return new Promise(resolve => {
                const modal = new bootstrap.Modal(document.getElementById('confirmUnsavedModal'));
                document.getElementById('confirmUnsavedYes').onclick = () => {
                    modal.hide();
                    resolve(true);
                };
                document.getElementById('confirmUnsavedNo').onclick = () => {
                    modal.hide();
                    resolve(false);
                };
                modal.show();
            });
        };

        this.#checkFileExists = async (fileName) => {
            try {
                if (!fileName || fileName.trim() === '') {
                    return false;
                }

                // FileSimulation solo maneja archivos XML
                if (!fileName.endsWith('.xml')) {
                    fileName += '.xml';
                }



                const response = await fetch('structure_check_file', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
                    body: `filename=${encodeURIComponent(fileName)}`
                });

                if (!response.ok) {
                    throw new Error(`HTTP error! status: ${response.status}`);
                }

                const data = await response.json();

                
                if (data.error) {
                    console.error('Error checking file:', data.error);
                    return false;
                }
                
                return data.exists;
            } catch (error) {
                console.error('Error checking file:', error);
                return false;
            }
        };

        this.#saveFile = async (fileName) => {
            try {
                // Validar nombre de archivo
                if (!fileName || fileName.trim() === '') {
                    throw new Error('File name is required');
                }

                // FileSimulation solo maneja archivos XML
                if (!fileName.endsWith('.xml')) {
                    fileName += '.xml';
                }

                const xmlContent = this.#generateXMLContent();
                
                if (!xmlContent || xmlContent.trim() === '') {
                    throw new Error('No content to save');
                }

                const response = await fetch('structure_save_file', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
                    body: `filename=${encodeURIComponent(fileName)}&content=${encodeURIComponent(xmlContent)}`
                });
                
                if (!response.ok) {
                    throw new Error(`HTTP error! status: ${response.status}`);
                }
                
                const data = await response.json();

                
                if (data.success) {
                    this.#currentFileName = fileName;
                    this.#hasUnsavedChanges = false;
                    this.#updateFileNameDisplay();
                    this.#showSuccessMessage(data.message || 'File saved successfully');
                    return true;
                } else {
                    throw new Error(data.error || 'Unknown error occurred while saving file');
                }
            } catch (error) {
                console.error('Error saving file:', error);
                this.#showErrorMessage(`Failed to save file: ${error.message}`);
                return false;
            }
        };

        this.#generateXMLContent = () => {
            const doc = document.implementation.createDocument(null, "devsforge", null);
            const root = doc.documentElement;

            // Metadata
            const metadata = doc.createElement("metadata");
            metadata.setAttribute("filename", this.#currentFileName || "");
            metadata.setAttribute("date", new Date().toISOString());
            root.appendChild(metadata);

            // Project data
            const projectData = doc.createElement("project");
            try {
                const project = this.#diagram.getProjectData();
                projectData.setAttribute("codeFolder", project.codeFolder || "");
                projectData.setAttribute("description", project.description || "");
            } catch (error) {
                console.warn('FileSimulation: Could not save project data:', error);
            }
            root.appendChild(projectData);

            // Simulation data from RunSimulation
            const simulationData = doc.createElement("simulation");
            try {
                // Get simulation data from global app instance
                if (window.appInstance && window.appInstance.getRunSimulation) {
                    const runSimulation = window.appInstance.getRunSimulation();
                    const simData = runSimulation.getSimulationDataForXML();
                    
                    simulationData.setAttribute("codeLanguage", simData.codeLanguage || "Java");
                    simulationData.setAttribute("className", simData.className || "");
                    simulationData.setAttribute("description", simData.description || "");
                    simulationData.setAttribute("typeSimulation", simData.typeSimulation || "Sequential");
                    
                    // Add atomic times as child elements
                    for (const [modelName, timeValue] of Object.entries(simData.atomicTimes || {})) {
                        const atomicTime = doc.createElement("atomicTime");
                        atomicTime.setAttribute("model", modelName);
                        atomicTime.setAttribute("time", timeValue);
                        simulationData.appendChild(atomicTime);
                    }
                    

                }
            } catch (error) {
                console.warn('FileSimulation: Could not save simulation data:', error);
            }
            root.appendChild(simulationData);

            // Atomic models
            const atomics = doc.createElement("atomics");
            const graph = this.#diagram.getGraph();
            const parent = this.#diagram.getParent();
            const vertices = graph.getChildVertices(parent);
            const portMap = new Map();

            vertices.forEach(vertex => {
                if (vertex.atomicObject) {
                    const atomic = vertex.atomicObject;
                    const atomicEl = doc.createElement("atomic");
                    
                    // Basic attributes
                    atomicEl.setAttribute("id", vertex.id);
                    atomicEl.setAttribute("name", atomic.getName());
                    atomicEl.setAttribute("description", atomic.getDescription() || "");
                    atomicEl.setAttribute("codeLanguage", atomic.getCodeLanguage() || "Java");
                    
                    // Exact geometry
                    const geometry = vertex.getGeometry().clone();
                    atomicEl.setAttribute("x", geometry.x);
                    atomicEl.setAttribute("y", geometry.y);
                    atomicEl.setAttribute("width", geometry.width);
                    atomicEl.setAttribute("height", geometry.height);

                    // Ports
                    const portsEl = doc.createElement("ports");
                    const processPorts = (ports, type) => {
                        ports.forEach(port => {
                            const portVertex = port.getVertex();
                            const portEl = doc.createElement("port");
                            portEl.setAttribute("id", portVertex.id);
                            portEl.setAttribute("name", port.getName());
                            portEl.setAttribute("type", type);
                            portEl.setAttribute("description", port.getDescription() || "");
                            portEl.setAttribute("dataType", port.getDataType() || "Data");
                            
                            // Port geometry
                            const portGeometry = portVertex.getGeometry().clone();
                            portEl.setAttribute("x", portGeometry.x);
                            portEl.setAttribute("y", portGeometry.y);
                            portEl.setAttribute("width", portGeometry.width);
                            portEl.setAttribute("height", portGeometry.height);
                            portEl.setAttribute("relative", portGeometry.relative ? "true" : "false");
                            if (portGeometry.offset) {
                                portEl.setAttribute("offset-x", portGeometry.offset.x);
                                portEl.setAttribute("offset-y", portGeometry.offset.y);
                            }
                            
                            portsEl.appendChild(portEl);
                            portMap.set(portVertex.id, portVertex);
                        });
                    };

                    processPorts(atomic.getInPorts(), "IN");
                    processPorts(atomic.getOutPorts(), "OUT");
                    atomicEl.appendChild(portsEl);

                    // Code
                    const codeEl = doc.createElement("code");
                    ['libraries', 'attributes', 'constructor', 'initialize', 'exit', 'deltint', 'deltext', 'lambda'].forEach(part => {
                        const partEl = doc.createElement(part);
                        partEl.setAttribute("declare", atomic.getCode(part, 'declare') || "");
                        if (part !== 'attributes' && part !== 'libraries') {
                            partEl.setAttribute("body", atomic.getCode(part, 'body') || "");
                        }
                        codeEl.appendChild(partEl);
                    });
                    atomicEl.appendChild(codeEl);

                    atomics.appendChild(atomicEl);
                }
            });
            root.appendChild(atomics);

            // Connections (Atomic mode)
            const connections = doc.createElement("connections");
            const edges = graph.getChildEdges(parent);
            edges.forEach(edge => {
                const connEl = doc.createElement("connection");
                connEl.setAttribute("id", edge.id);
                connEl.setAttribute("source-port-id", edge.source.id);
                connEl.setAttribute("target-port-id", edge.target.id);
                
                if (edge.geometry) {
                    const geometry = edge.geometry.clone();
                    if (geometry.points && geometry.points.length > 0) {
                        connEl.setAttribute("points", geometry.points.map(p => `${p.x},${p.y}`).join(';'));
                    }
                    if (geometry.sourcePoint) {
                        connEl.setAttribute("source-point", `${geometry.sourcePoint.x},${geometry.sourcePoint.y}`);
                    }
                    if (geometry.targetPoint) {
                        connEl.setAttribute("target-point", `${geometry.targetPoint.x},${geometry.targetPoint.y}`);
                    }
                }
                
                connections.appendChild(connEl);
            });
            root.appendChild(connections);

            // ========== COUPLED MODE DATA ==========
            if (this.#diagramManager) {
                const coupledDiagram = this.#diagramManager.getCoupledDiagram();
                if (coupledDiagram) {
                    const coupledGraph = coupledDiagram.getGraph();
                    const coupledParent = coupledDiagram.getParent();

                    // Coupled instances
                    const coupledEl = doc.createElement("coupled");
                    const instancesEl = doc.createElement("instances");
                    const coupledVertices = coupledGraph.getChildVertices(coupledParent);

                    coupledVertices.forEach(vertex => {
                        if (vertex.atomicInstanceObject) {
                            const instance = vertex.atomicInstanceObject;
                            const instanceEl = doc.createElement("instance");
                            
                            instanceEl.setAttribute("id", vertex.id);
                            instanceEl.setAttribute("name", instance.getName());
                            instanceEl.setAttribute("description", instance.getDescription() || "");
                            instanceEl.setAttribute("atomic-ref", instance.getAtomicModel().getName());
                            
                            // Geometry
                            const geometry = vertex.getGeometry().clone();
                            instanceEl.setAttribute("x", geometry.x);
                            instanceEl.setAttribute("y", geometry.y);
                            instanceEl.setAttribute("width", geometry.width);
                            instanceEl.setAttribute("height", geometry.height);

                            // Guardar puertos de la instancia para mapeo de conexiones
                            const instancePortsEl = doc.createElement("instance-ports");
                            instance.getInPorts().forEach((port, index) => {
                                const portEl = doc.createElement("instance-port");
                                portEl.setAttribute("id", port.getVertex().id);
                                portEl.setAttribute("type", "IN");
                                portEl.setAttribute("name", port.getName());
                                portEl.setAttribute("index", index);
                                instancePortsEl.appendChild(portEl);
                            });
                            instance.getOutPorts().forEach((port, index) => {
                                const portEl = doc.createElement("instance-port");
                                portEl.setAttribute("id", port.getVertex().id);
                                portEl.setAttribute("type", "OUT");
                                portEl.setAttribute("name", port.getName());
                                portEl.setAttribute("index", index);
                                instancePortsEl.appendChild(portEl);
                            });
                            instanceEl.appendChild(instancePortsEl);

                            instancesEl.appendChild(instanceEl);
                        }
                    });
                    coupledEl.appendChild(instancesEl);

                    // Coupled connections
                    const coupledConnections = doc.createElement("coupled-connections");
                    const coupledEdges = coupledGraph.getChildEdges(coupledParent);
                    coupledEdges.forEach(edge => {
                        if (edge.source && edge.target) {
                            const connEl = doc.createElement("coupled-connection");
                            connEl.setAttribute("id", edge.id);
                            connEl.setAttribute("source-port-id", edge.source.id);
                            connEl.setAttribute("target-port-id", edge.target.id);
                            
                            // Guardar estado de validación de tipo de datos
                            const hasDataTypeError = edge.getAttribute('dataTypeError') === 'true';
                            connEl.setAttribute("dataTypeError", hasDataTypeError ? "true" : "false");
                            
                            // Guardar estilo de la arista (color y grosor)
                            const style = coupledGraph.getCellStyle(edge);
                            if (style) {
                                const strokeColor = style[mxConstants.STYLE_STROKECOLOR];
                                const strokeWidth = style[mxConstants.STYLE_STROKEWIDTH];
                                if (strokeColor) {
                                    connEl.setAttribute("strokeColor", strokeColor);
                                }
                                if (strokeWidth) {
                                    connEl.setAttribute("strokeWidth", strokeWidth);
                                }
                            }
                            
                            if (edge.geometry) {
                                const geometry = edge.geometry.clone();
                                if (geometry.points && geometry.points.length > 0) {
                                    connEl.setAttribute("points", geometry.points.map(p => `${p.x},${p.y}`).join(';'));
                                }
                            }
                            
                            coupledConnections.appendChild(connEl);
                        }
                    });
                    coupledEl.appendChild(coupledConnections);

                    root.appendChild(coupledEl);
                }
            }

            // Serializa y formatea el XML
            const rawXml = new XMLSerializer().serializeToString(doc);
            return this.#formatXML(rawXml);
        };

        this.#createPortElement = (doc, port) => {
            const portEl = doc.createElement("port");
            const vertex = port.getVertex();
            portEl.setAttribute("id", vertex.id);
            portEl.setAttribute("name", port.getName());
            portEl.setAttribute("type", port.getPortType());
            portEl.setAttribute("description", port.getDescription() || "");
            portEl.setAttribute("dataType", port.getDataType() || "Data");
            
            const geometry = vertex.getGeometry().clone();
            portEl.setAttribute("x", geometry.x);
            portEl.setAttribute("y", geometry.y);
            portEl.setAttribute("width", geometry.width);
            portEl.setAttribute("height", geometry.height);
            portEl.setAttribute("relative", geometry.relative ? "true" : "false");
            if (geometry.offset) {
                portEl.setAttribute("offset-x", geometry.offset.x);
                portEl.setAttribute("offset-y", geometry.offset.y);
            }
            
            return portEl;
        };

        this.#readFile = (file) => {
            return new Promise((resolve, reject) => {
                const reader = new FileReader();
                reader.onload = e => resolve(e.target.result);
                reader.onerror = e => reject(e);
                reader.readAsText(file);
            });
        };

        this.#loadModelFromXML = async (content) => {
            const parser = new DOMParser();
            const doc = parser.parseFromString(content, "application/xml");
            
            this.#diagram.clear();
            
            const graph = this.#diagram.getGraph();
            const parent = this.#diagram.getParent();
            const model = graph.getModel();
            
            // Leer datos del proyecto antes de comenzar
            let projectDataToLoad = null;
            const projectElement = doc.querySelector("project");
            if (projectElement) {
                projectDataToLoad = {
                    codeFolder: projectElement.getAttribute("codeFolder") || "",
                    description: projectElement.getAttribute("description") || ""
                };
            }

            try {
                model.beginUpdate();
                
                // Load simulation data first
                const simulationElement = doc.querySelector("simulation");
                let simulationData = null;
                if (simulationElement) {
                    simulationData = {
                        codeLanguage: simulationElement.getAttribute("codeLanguage") || "Java",
                        className: simulationElement.getAttribute("className") || "",
                        description: simulationElement.getAttribute("description") || "",
                        typeSimulation: simulationElement.getAttribute("typeSimulation") || "Sequential",
                        atomicTimes: {}
                    };
                    
                    // Load atomic times
                    const atomicTimeElements = simulationElement.querySelectorAll("atomicTime");
                    atomicTimeElements.forEach(atomicTimeEl => {
                        const modelName = atomicTimeEl.getAttribute("model");
                        const timeValue = parseFloat(atomicTimeEl.getAttribute("time")) || 0;
                        if (modelName) {
                            simulationData.atomicTimes[modelName] = timeValue;
                        }
                    });
                    

                }

                const atomics = new Map();
                const ports = new Map();

                // Primera pasada: Crear modelos atómicos
                doc.querySelectorAll('atomic').forEach(atomicEl => {
                    try {
                        const atomicId = atomicEl.getAttribute('id');
                        const atomicName = atomicEl.getAttribute('name');
                        const x = parseFloat(atomicEl.getAttribute('x'));
                        const y = parseFloat(atomicEl.getAttribute('y'));
                        const width = parseFloat(atomicEl.getAttribute('width'));
                        const height = parseFloat(atomicEl.getAttribute('height'));
                        
                        // Crear el modelo atómico directamente con las dimensiones correctas
                        const atomic = new Atomic(
                            graph,
                            parent,
                            atomicId,
                            atomicName,
                            x,
                            y,
                            width,
                            height
                        );

                        atomic.setDescription(atomicEl.getAttribute('description'));
                        atomic.setCodeLanguage(atomicEl.getAttribute('codeLanguage') || 'Java');
                        
                        // 3. Cargar código
                        atomicEl.querySelectorAll('code > *').forEach(partEl => {
                            const partName = partEl.tagName.toLowerCase();
                            atomic.setCode(partName, 'declare', partEl.getAttribute('declare'));
                            if (partName !== 'attributes' && partName !== 'libraries') {
                                atomic.setCode(partName, 'body', partEl.getAttribute('body'));
                            }
                        });
                        
                        // Asegurarse de que los métodos deltint, deltext y lambda tengan los cuerpos correctos
                        const language = atomic.getCodeLanguage();
                        
                        if (language === 'Python') {
                            const methodNameSnake = this.#convertClassNameToSnakeCase(atomic.getName());
                            atomic.setCode('deltint', 'body', `self.${methodNameSnake}_imp.deltint(self)`);
                            atomic.setCode('deltext', 'body', `self.${methodNameSnake}_imp.deltext(e, self)`);
                            atomic.setCode('lambda', 'body', `self.${methodNameSnake}_imp.lambdaf(self)`);
                        } else {
                            const methodNameCamel = this.#toLowerCamelCase(atomic.getName());
                            atomic.setCode('deltint', 'body', `this.${methodNameCamel}Imp.deltint(this);`);
                            atomic.setCode('deltext', 'body', `this.${methodNameCamel}Imp.deltext(e, this);`);
                            atomic.setCode('lambda', 'body', `this.${methodNameCamel}Imp.lambda(this);`);
                        }

                        // Registrar el atomic en el diagrama para evitar duplicados
                        this.#diagram.registerAtomic(atomic);
                        atomics.set(atomicId, atomic);

                        // 4. Cargar puertos manteniendo su posición relativa
                        const inPorts = [];
                        const outPorts = [];

                        atomicEl.querySelectorAll('ports > port').forEach(portEl => {
                            try {
                                const type = portEl.getAttribute('type');
                                const portId = portEl.getAttribute('id');
                                const portName = portEl.getAttribute('name');
                                
                                // Crear puerto según su tipo
                                const port = type === 'IN' ? atomic.addInPort() : atomic.addOutPort();
                                port.setName(portName);
                                port.setDescription(portEl.getAttribute('description'));
                                port.setDataType(portEl.getAttribute('dataType') || 'Data');
                                
                                const portVertex = port.getVertex();
                                if (!portVertex) {
                                    throw new Error(`Failed to create port vertex for ${portName}`);
                                }

                                // Configurar geometría del puerto
                                const geometry = portVertex.getGeometry();
                                geometry.relative = true;
                                
                                // Establecer posición relativa según el tipo de puerto
                                geometry.x = type === 'IN' ? 0 : 1; // 0 para IN (izquierda), 1 para OUT (derecha)
                                geometry.y = parseFloat(portEl.getAttribute('offset-y')) / height; // Posición relativa vertical
                                
                                // Mantener el offset original
                                geometry.offset = new mxPoint(
                                    parseFloat(portEl.getAttribute('offset-x')) || 0,
                                    parseFloat(portEl.getAttribute('offset-y')) || 0
                                );

                                portVertex.setGeometry(geometry);
                                
                                // Agregar el puerto a la lista correspondiente para reorganización
                                if (type === 'IN') {
                                    inPorts.push(port);
                                } else {
                                    outPorts.push(port);
                                }
                                
                                ports.set(portId, port);
                            } catch (portError) {
                                console.error('Error loading port:', portError);
                            }
                        });

                        // Reorganizar puertos para mantener el espaciado correcto
                        atomic.reorganizePorts();
                        
                    } catch (atomicError) {
                        console.error('Error loading atomic:', atomicError);
                    }
                });

                // Segunda pasada: Crear conexiones
                doc.querySelectorAll('connection').forEach(connEl => {
                    try {
                        const sourcePortId = connEl.getAttribute('source-port-id');
                        const targetPortId = connEl.getAttribute('target-port-id');
                        const sourcePort = ports.get(sourcePortId);
                        const targetPort = ports.get(targetPortId);
                        
                        if (sourcePort?.getVertex() && targetPort?.getVertex()) {
                            const edge = graph.insertEdge(
                                parent, 
                                connEl.getAttribute('id'),
                                '', 
                                sourcePort.getVertex(),
                                targetPort.getVertex()
                            );

                            // Restaurar geometría de la conexión
                            const points = connEl.getAttribute('points');
                            if (points) {
                                const geometry = new mxGeometry();
                                geometry.points = points.split(';').map(point => {
                                    const [x, y] = point.split(',');
                                    return new mxPoint(parseFloat(x), parseFloat(y));
                                });
                                edge.setGeometry(geometry);
                            }
                        }
                    } catch (connError) {
                        console.error('Error creating connection:', connError);
                    }
                });

                // Apply simulation data to RunSimulation after loading is complete
                if (simulationData) {
                    setTimeout(async () => {
                        try {
                            if (window.appInstance && window.appInstance.getRunSimulation) {
                                const runSimulation = window.appInstance.getRunSimulation();
                                await runSimulation.loadSimulationDataFromXML(simulationData);

                            }
                        } catch (error) {
                            console.warn('FileSimulation: Could not apply simulation data:', error);
                        }
                    }, 500); // Delay to ensure UI is ready
                }

                // ========== LOAD COUPLED MODE DATA ==========
                if (this.#diagramManager) {
                    const coupledDiagram = this.#diagramManager.getCoupledDiagram();
                    const coupledToolbar = this.#diagramManager.getCoupledToolbar();
                    
                    if (coupledDiagram) {
                        // Limpiar el diagrama Coupled primero
                        coupledDiagram.clear();
                        
                        // Actualizar iconos del toolbox Coupled con los atomics cargados
                        if (coupledToolbar) {
                            coupledToolbar.updateFromAtomics(Array.from(atomics.values()));
                        }

                        const coupledGraph = coupledDiagram.getGraph();
                        const coupledParent = coupledDiagram.getParent();
                        const coupledModel = coupledGraph.getModel();
                        const instancePorts = new Map(); // Mapa de puerto id -> puerto object

                        try {
                            coupledModel.beginUpdate();

                            // Cargar instancias
                            const instancesMap = new Map();
                            doc.querySelectorAll('coupled > instances > instance').forEach(instanceEl => {
                                try {
                                    const instanceId = instanceEl.getAttribute('id');
                                    const instanceName = instanceEl.getAttribute('name');
                                    const description = instanceEl.getAttribute('description') || '';
                                    const atomicRefName = instanceEl.getAttribute('atomic-ref');
                                    const x = parseFloat(instanceEl.getAttribute('x'));
                                    const y = parseFloat(instanceEl.getAttribute('y'));

                                    // Buscar el Atomic referenciado
                                    let atomicModel = null;
                                    atomics.forEach(atomic => {
                                        if (atomic.getName() === atomicRefName) {
                                            atomicModel = atomic;
                                        }
                                    });

                                    if (atomicModel) {
                                        const instance = new AtomicInstance(
                                            coupledGraph,
                                            coupledParent,
                                            atomicModel,
                                            instanceId,
                                            x,
                                            y,
                                            'shape=rectangle;rounded=1;arcSize=20;'
                                        );

                                        instance.setName(instanceName);
                                        instance.setDescription(description);

                                        // Registrar la instancia
                                        coupledDiagram.registerAtomicInstance(instance);
                                        instancesMap.set(instanceId, instance);

                                        // Mapear los puertos guardados en XML a los puertos actuales de la instancia
                                        // usando nombre + tipo + índice para el mapeo
                                        const savedPorts = instanceEl.querySelectorAll('instance-port');
                                        savedPorts.forEach(savedPortEl => {
                                            const savedPortId = savedPortEl.getAttribute('id');
                                            const portType = savedPortEl.getAttribute('type');
                                            const portName = savedPortEl.getAttribute('name');
                                            const portIndex = parseInt(savedPortEl.getAttribute('index') || '0');

                                            // Buscar el puerto correspondiente en la instancia recién creada
                                            const portsArray = portType === 'IN' ? instance.getInPorts() : instance.getOutPorts();
                                            let matchedPort = portsArray[portIndex]; // Por índice primero
                                            
                                            // Si no coincide por índice, buscar por nombre
                                            if (!matchedPort || matchedPort.getName() !== portName) {
                                                matchedPort = portsArray.find(p => p.getName() === portName);
                                            }

                                            if (matchedPort) {
                                                // Mapear el ID guardado al puerto actual
                                                instancePorts.set(savedPortId, matchedPort);
                                            }
                                        });
                                    }
                                } catch (instanceError) {
                                    console.error('Error loading instance:', instanceError);
                                }
                            });

                            // Cargar conexiones del Coupled
                            doc.querySelectorAll('coupled > coupled-connections > coupled-connection').forEach(connEl => {
                                try {
                                    const sourcePortId = connEl.getAttribute('source-port-id');
                                    const targetPortId = connEl.getAttribute('target-port-id');
                                    const sourcePort = instancePorts.get(sourcePortId);
                                    const targetPort = instancePorts.get(targetPortId);

                                    if (sourcePort?.getVertex() && targetPort?.getVertex()) {
                                        const edge = coupledGraph.insertEdge(
                                            coupledParent,
                                            connEl.getAttribute('id'),
                                            '',
                                            sourcePort.getVertex(),
                                            targetPort.getVertex()
                                        );

                                        // Restaurar geometría
                                        const points = connEl.getAttribute('points');
                                        if (points) {
                                            const geometry = new mxGeometry();
                                            geometry.points = points.split(';').map(point => {
                                                const [px, py] = point.split(',');
                                                return new mxPoint(parseFloat(px), parseFloat(py));
                                            });
                                            edge.setGeometry(geometry);
                                        }
                                        
                                        // Restaurar atributo de error de tipo de datos
                                        const dataTypeError = connEl.getAttribute('dataTypeError');
                                        if (dataTypeError) {
                                            edge.setAttribute('dataTypeError', dataTypeError);
                                        }
                                        
                                        // Restaurar estilo de la arista (color y grosor)
                                        const strokeColor = connEl.getAttribute('strokeColor');
                                        const strokeWidth = connEl.getAttribute('strokeWidth');
                                        
                                        if (strokeColor) {
                                            coupledGraph.setCellStyles(mxConstants.STYLE_STROKECOLOR, strokeColor, [edge]);
                                        }
                                        if (strokeWidth) {
                                            coupledGraph.setCellStyles(mxConstants.STYLE_STROKEWIDTH, strokeWidth, [edge]);
                                        }
                                    }
                                } catch (connError) {
                                    console.error('Error creating coupled connection:', connError);
                                }
                            });

                        } finally {
                            coupledModel.endUpdate();
                            coupledGraph.refresh();
                            
                            // Después de cargar, revalidar todas las conexiones para actualizar el estado
                            // en caso de que los tipos de datos hayan cambiado en los modelos Atomic
                            if (coupledDiagram && coupledDiagram.revalidateAllEdges) {
                                setTimeout(() => {
                                    coupledDiagram.revalidateAllEdges();
                                }, 100);
                            }
                        }
                    }
                }

            } finally {
                model.endUpdate();
                graph.refresh();
                
                // Cargar datos del proyecto después de que el DOM esté completamente actualizado
                if (projectDataToLoad) {
                    this.#diagram.setProjectData(projectDataToLoad);
                }
                
                // Disparar evento para notificar que se cargó un archivo XML

                const event = new CustomEvent('xmlFileLoaded', { 
                    detail: { 
                        atomicsCount: doc.querySelectorAll('atomic').length,
                        timestamp: new Date()
                    } 
                });
                document.dispatchEvent(event);
                
                // También notificar a la aplicación si está disponible
                if (window.appInstance && window.appInstance.refreshRunSimulation) {
                    setTimeout(() => {
                        window.appInstance.refreshRunSimulation();
                    }, 300);
                }
            }
        };

        this.#showErrorMessage = (message) => {
            document.getElementById('messageModalLabel').textContent = 'Error';
            document.getElementById('messageModalBody').textContent = message;
            this.#messageModal.show();
        };

        this.#showSuccessMessage = (message) => {
            document.getElementById('messageModalLabel').textContent = 'Success';
            document.getElementById('messageModalBody').textContent = message;
            this.#messageModal.show();
        };

        this.#showConfirmOverwriteModal = (fileName) => {
            document.getElementById('overwrite-file-simulation-message').textContent = 
                `File ${fileName} already exists. Do you want to overwrite it?`;
            this.#confirmOverwriteModal.show();
        };

        this.#updateFileNameDisplay = () => {
            const fileName = this.#currentFileName || 'Undefined';
            
            // Actualizar display del modo Atomic
            const displayElement = document.getElementById('file-name-display');
            if (displayElement) {
                const textSpan = displayElement.querySelector('.file-name-text');
                if (textSpan) {
                    textSpan.textContent = `File name: ${fileName}`;
                }
            }
            
            // Actualizar display del modo Coupled
            const coupledDisplayElement = document.getElementById('coupled-file-name-display');
            if (coupledDisplayElement) {
                const textSpan = coupledDisplayElement.querySelector('.file-name-text');
                if (textSpan) {
                    textSpan.textContent = `File name: ${fileName}`;
                }
            }
            
            // Actualizar campo del proyecto
            this.#diagram.updateProjectFileName();
        };
    }

    // Helper: Convert PascalCase to snake_case for Python
    #convertClassNameToSnakeCase(className) {
        return className.replace(/([A-Z])/g, '_$1').toLowerCase().replace(/^_/, '');
    }

    // Helper: Convert PascalCase to lowerCamelCase for Java
    #toLowerCamelCase(className) {
        return className.charAt(0).toLowerCase() + className.slice(1);
    }
}
