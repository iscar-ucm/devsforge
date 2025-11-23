export class RunSimulation {
    // Static Attributes
    static typeSimulation = ['Sequential', 'Parallel'];

    // Private Attributes
    #diagram = null;
    #currentData = null;
    #currentCode = null;
    #codeEditor = null; // Instancia de CodeMirror
    #modalShouldBeHidden = false; // Bandera para controlar el modal running

    constructor(diagram) {
        this.#diagram = diagram;
        this.#currentData = {
            codeLanguage: 'Java',
            className: '',
            atomicTimes: {},
            typeSimulation: 'Sequential'
        };
        this.#currentCode = null;
        this.#codeEditor = null; // Para almacenar la instancia de CodeMirror
        this.#initializeRunPanel();
        this.#setupEventListeners();
    }

    #initializeRunPanel() {
        // El HTML ya está en index.html, solo necesitamos inicializar
        this.#updateAtomicModels();
        this.#updateSimulationTypeOptions('Java'); // Inicializar con Java por defecto
    }

    #updateSimulationTypeOptions(codeLanguage) {
        const typeSimulationSelect = document.getElementById('typeSimulationSelect');
        const simulationTypeHelp = document.getElementById('simulationTypeHelp');
        if (!typeSimulationSelect) return;

        // Limpiar opciones existentes
        typeSimulationSelect.innerHTML = '';

        if (codeLanguage === 'Java') {
            RunSimulation.typeSimulation.forEach(type => {
                const option = document.createElement('option');
                option.value = type;
                option.textContent = type;
                typeSimulationSelect.appendChild(option);
            });
            simulationTypeHelp.textContent = 'Both Sequential and Parallel simulation types are available for Java.';
        } else if (codeLanguage === 'Python') {
            const option = document.createElement('option');
            option.value = 'Sequential';
            option.textContent = 'Sequential';
            typeSimulationSelect.appendChild(option);
            simulationTypeHelp.textContent = 'Only Sequential simulation type is available for Python.';
        }

        // Actualizar el valor en currentData
        this.#currentData.typeSimulation = 'Sequential';
        
        // Remover listeners anteriores para evitar duplicados
        const newSelect = typeSimulationSelect.cloneNode(true);
        typeSimulationSelect.parentNode.replaceChild(newSelect, typeSimulationSelect);
        
        // Agregar listener para cambios en el nuevo select
        document.getElementById('typeSimulationSelect').addEventListener('change', (e) => {
            this.#currentData.typeSimulation = e.target.value;
        });
    }

    #setupEventListeners() {
        // Code Language change
        const codeLanguageSelect = document.getElementById('codeLanguageSelect');
        if (codeLanguageSelect) {
            codeLanguageSelect.addEventListener('change', (e) => {
                this.#currentData.codeLanguage = e.target.value;
                this.#updateSimulationTypeOptions(e.target.value);
            });
        } else {
            console.error('RunSimulation: codeLanguageSelect not found');
        }

        // Class Name validation
        const classNameInput = document.getElementById('classNameInput');
        if (classNameInput) {
            classNameInput.addEventListener('input', (e) => {
                this.#validateClassName(e.target);
            });
        } else {
            console.error('RunSimulation: classNameInput not found');
        }

        // Button event listeners
        const saveBtn = document.getElementById('saveSimulationBtn');
        if (saveBtn) {
            saveBtn.addEventListener('click', async () => {
                await this.#saveSimulation();
            });
        } else {
            console.error('RunSimulation: saveSimulationBtn not found');
        }

        const resetBtn = document.getElementById('resetSimulationBtn');
        if (resetBtn) {
            resetBtn.addEventListener('click', () => {
                this.#resetForm();
            });
        } else {
            console.error('RunSimulation: resetSimulationBtn not found');
        }

        const viewBtn = document.getElementById('viewCodeBtn');
        if (viewBtn) {
            viewBtn.addEventListener('click', async () => {
                await this.#viewCode();
            });
        } else {
            console.error('RunSimulation: viewCodeBtn not found');
        }

        const runBtn = document.getElementById('runSimulationBtn');
        if (runBtn) {
            runBtn.addEventListener('click', () => {
                this.#runSimulation();
            });
        } else {
            console.error('RunSimulation: runSimulationBtn not found');
        }

        // Listen for diagram changes
        this.#setupDiagramListeners();
    }

    #setupDiagramListeners() {
        // Listen for model changes in the diagram
        if (this.#diagram && this.#diagram.getGraph()) {
            const graph = this.#diagram.getGraph();
            const model = graph.getModel();
            
            // Listen for changes to the model
            model.addListener(mxEvent.CHANGE, (sender, evt) => {
                setTimeout(() => {
                    this.#updateAtomicModels();
                }, 100);
            });
            
            // Listen for additions/removals
            model.addListener(mxEvent.NOTIFY, (sender, evt) => {
                setTimeout(() => {
                    this.#updateAtomicModels();
                }, 100);
            });
        }

        // Agregar un listener global para cuando se cargue un archivo XML
        document.addEventListener('xmlFileLoaded', (event) => {
            // Múltiples intentos con retrasos progresivos para asegurar que el XML se cargue completamente
            setTimeout(() => this.#updateAtomicModels(), 100);
            setTimeout(() => this.#updateAtomicModels(), 500);
            setTimeout(() => this.#updateAtomicModels(), 1000);
        });

        // Listener para limpiar el editor CodeMirror cuando se cierra el modal
        const codeModal = document.getElementById('codeViewSimulationModal');
        if (codeModal) {
            codeModal.addEventListener('hidden.bs.modal', () => {
                if (this.#codeEditor) {
                    this.#codeEditor = null;
                    // Limpiar el contenedor
                    const content = document.getElementById('codeViewSimulationContent');
                    if (content) {
                        while (content.firstChild) {
                            content.removeChild(content.firstChild);
                        }
                    }
                }
            });
        }
    }

    #validateClassName(input) {
        const value = input.value.trim();
        const isValid = value.length > 0 && !/\s/.test(value);
        
        if (isValid) {
            input.classList.remove('is-invalid');
            input.classList.add('is-valid');
        } else {
            input.classList.remove('is-valid');
            input.classList.add('is-invalid');
        }
        
        return isValid;
    }

    #updateAtomicModels() {
        const container = document.getElementById('atomicModelsContainer');
        if (!container) return;

        const atomicModels = this.#getAtomicModelsFromDiagram();
        
        // Clear existing atomic times for models that no longer exist
        const currentModelNames = atomicModels.map(model => model.name.toLowerCase());
        for (const modelName in this.#currentData.atomicTimes) {
            if (!currentModelNames.includes(modelName.toLowerCase())) {
                delete this.#currentData.atomicTimes[modelName];
            }
        }

        if (atomicModels.length === 0) {
            container.innerHTML = '<p class="text-muted">No atomic models found in the diagram.</p>';
            return;
        }

        let html = '';
        atomicModels.forEach(model => {
            const currentValue = this.#currentData.atomicTimes[model.name] || '';
            html += `
                <div class="mb-2">
                    <label for="time_${model.name}" class="form-label">${model.name} (time):</label>
                    <input type="number" class="form-control atomic-time-input" 
                           id="time_${model.name}" data-model="${model.name}" 
                           value="${currentValue}" min="0" step="0.1">
                </div>
            `;
        });

        container.innerHTML = html;

        // Add event listeners to the new inputs
        container.querySelectorAll('.atomic-time-input').forEach(input => {
            input.addEventListener('input', (e) => {
                const modelName = e.target.getAttribute('data-model');
                this.#currentData.atomicTimes[modelName] = parseFloat(e.target.value) || 0;
            });
        });
    }

    #getAtomicModelsFromDiagram() {
        if (!this.#diagram || !this.#diagram.getGraph()) return [];

        const graph = this.#diagram.getGraph();
        const model = graph.getModel();
        const parent = graph.getDefaultParent();
        const vertices = model.getChildVertices(parent);

        const atomicModels = [];

        vertices.forEach((vertex, index) => {
            
            // Check if this vertex has the atomic style or contains atomic object
            const style = vertex.getStyle();
            
            let isAtomic = false;
            let atomicObject = null;
            let modelName = null;
            
            // Method 1: Check by style first
            if (style && style.includes('atomic')) {
                isAtomic = true;
            }
            
            // Method 2: Check by vertex value structure
            if (vertex.value && typeof vertex.value === 'object') {
                if (vertex.value.atomicObject) {
                    atomicObject = vertex.value.atomicObject;
                    isAtomic = true;
                } else if (vertex.value.object && vertex.value.object.atomicObject) {
                    atomicObject = vertex.value.object.atomicObject;
                    isAtomic = true;
                }
            }
            
            // Method 3: Check if vertex has specific atomic properties or classes
            if (!isAtomic && vertex.value) {
                // Check if it's an instance of Atomic class (if available)
                if (typeof vertex.value === 'object' && vertex.value.constructor && vertex.value.constructor.name) {
                    const constructorName = vertex.value.constructor.name;
                    if (constructorName === 'Atomic' || constructorName.includes('Atomic')) {
                        isAtomic = true;
                        atomicObject = vertex.value;
                    }
                }
            }
            
            // Method 4: Check by label pattern (fallback for XML loaded models)
            if (!isAtomic) {
                const label = graph.getLabel(vertex);
                // If vertex has a meaningful label and no style indicating it's not atomic
                if (label && label.trim() && !style.includes('coupled') && !style.includes('port')) {
                    // Check if it looks like an atomic model (not obviously a coupled model or port)
                    if (!label.toLowerCase().includes('coupled') && !label.toLowerCase().includes('port')) {
                        isAtomic = true;
                        modelName = label.trim();
                    }
                }
            }
            
            if (isAtomic) {
                if (atomicObject && atomicObject.getName) {
                    modelName = atomicObject.getName();
                    
                    atomicModels.push({
                        name: modelName,
                        vertex: vertex,
                        atomicObject: atomicObject
                    });
                } else if (modelName) {
                    atomicModels.push({
                        name: modelName,
                        vertex: vertex,
                        atomicObject: null
                    });
                } else {
                    // Last resort: try to get name from vertex label
                    const label = graph.getLabel(vertex);
                    if (label && label.trim()) {
                        atomicModels.push({
                            name: label.trim(),
                            vertex: vertex,
                            atomicObject: atomicObject
                        });
                    }
                }
            }
        });


        
        return atomicModels;
    }

    async #saveSimulation() {
        if (!this.#validateForm()) {
            return;
        }

        // Collect all form data
        this.#collectFormData();

        // Generate code
        this.#currentCode = this.#generateCode();

        // Check if file exists before saving
        const fileName = this.#currentData.codeLanguage === 'Java' 
            ? `${this.#currentData.className}.java`
            : `${this.#convertClassNameToSnakeCase(this.#currentData.className)}.py`;

        const exists = await this.#checkFileExists(fileName);
        
        if (!exists) {
            // File doesn't exist, save directly
            this.#saveCodeToFile();
        } else {
            // File exists, ask for confirmation
            this.#showOverwriteConfirmation(fileName);
        }
    }

    #validateForm() {
        const classNameInput = document.getElementById('classNameInput');
        const isClassNameValid = this.#validateClassName(classNameInput);

        if (!isClassNameValid) {
            classNameInput.focus();
            return false;
        }

        const atomicModels = this.#getAtomicModelsFromDiagram();
        if (atomicModels.length === 0) {
            this.#showModal('Error', 'No atomic models found in the diagram. Please add atomic models before running simulation.');
            return false;
        }

        // Validate that all atomic models have time values
        for (const model of atomicModels) {
            const timeValue = this.#currentData.atomicTimes[model.name];
            if (timeValue === undefined || timeValue === null || timeValue === '') {
                this.#showModal('Error', `Please enter a time value for atomic model: ${model.name}`);
                document.getElementById(`time_${model.name}`).focus();
                return false;
            }
        }

        return true;
    }

    #collectFormData() {
        this.#currentData.codeLanguage = document.getElementById('codeLanguageSelect').value;
        this.#currentData.className = document.getElementById('classNameInput').value.trim();
        this.#currentData.typeSimulation = document.getElementById('typeSimulationSelect').value;

        // Atomic times are already collected via event listeners
    }

    #generateCode() {
        if (this.#currentData.codeLanguage === 'Java') {
            return this.#generateJavaCode();
        } else {
            return this.#generatePythonCode();
        }
    }

    #generateJavaCode() {
        // Debug diagram structure before trying to get couplings
        this.#debugDiagramStructure();
        
        const atomicModels = this.#getAtomicModelsFromDiagram();
        const couplings = this.#getCouplings();
        
        // Generate imports
        let imports = `import java.util.logging.Level;
import xdevs.core.modeling.Coupled;
import xdevs.core.simulation.Coordinator;`;
        
        if (this.#currentData.typeSimulation === 'Parallel') {
            imports += `
import xdevs.core.simulation.parallel.CoordinatorParallel;`;
        }
        
        imports += `
import xdevs.core.util.DevsLogger;

`;

        // Generate constructor parameters and variables
        let constructorParams = `String name`;
        let constructorBody = `    super(name);

`;
        let mainParams = `"${this.#currentData.className.toLowerCase()}"`;

        atomicModels.forEach(model => {
            const timeValue = this.#currentData.atomicTimes[model.name] || 0;
            constructorParams += `, double ${model.name.toLowerCase()}Time`;
            constructorBody += `        ${model.name} ${model.name.toLowerCase()} = new ${model.name}("${model.name.toLowerCase()}", ${model.name.toLowerCase()}Time);
`;
            mainParams += `, ${timeValue}`;
        });

        // Add components
        constructorBody += `
`;
        atomicModels.forEach(model => {
            constructorBody += `        super.addComponent(${model.name.toLowerCase()});
`;
        });

        // Add couplings
        if (couplings.length > 0) {
            constructorBody += `
`;
            couplings.forEach(coupling => {
                constructorBody += `        super.addCoupling(${coupling});
`;
            });
        }

        // Generate coordinator line based on simulation type
        const coordinatorLine = this.#currentData.typeSimulation === 'Parallel' 
            ? `CoordinatorParallel coordinator = new CoordinatorParallel(${this.#currentData.className.toLowerCase()});`
            : `Coordinator coordinator = new Coordinator(${this.#currentData.className.toLowerCase()});`;

        return `${imports}public class ${this.#currentData.className} extends Coupled {

    public ${this.#currentData.className}(${constructorParams}) {
${constructorBody}    }

    public static void main(String args[]) {
        DevsLogger.setup(Level.FINE);
        ${this.#currentData.className} ${this.#currentData.className.toLowerCase()} = new ${this.#currentData.className}(${mainParams});
        ${coordinatorLine}
        coordinator.initialize();
        coordinator.simulate(Long.MAX_VALUE);
        coordinator.exit();
    }

}`;
    }

    #generatePythonCode() {
        const atomicModels = this.#getAtomicModelsFromDiagram();
        const couplings = this.#getCouplingsPython();

        // Generate imports
        let imports = `import logging
from xdevs import get_logger
from xdevs.sim import Coordinator
from xdevs.models import Coupled`;

        atomicModels.forEach(model => {
            imports += `
from ${model.name.toLowerCase()} import ${model.name}`;
        });

        imports += `

logger = get_logger(__name__, logging.DEBUG)

`;

        // Generate constructor parameters
        let constructorParams = `name: str`;
        let constructorBody = `        super().__init__(name)

`;
        let mainParams = `"${this.#currentData.className.toLowerCase()}"`;

        atomicModels.forEach(model => {
            const timeValue = this.#currentData.atomicTimes[model.name] || 0;
            constructorParams += `, ${model.name.toLowerCase()}_time: float`;
            constructorBody += `        ${model.name.toLowerCase()} = ${model.name}("${model.name.toLowerCase()}", ${model.name.toLowerCase()}_time)
`;
            mainParams += `, ${timeValue}`;
        });

        // Add components
        constructorBody += `
`;
        atomicModels.forEach(model => {
            constructorBody += `        self.add_component(${model.name.toLowerCase()})
`;
        });

        // Add couplings
        if (couplings.length > 0) {
            constructorBody += `
`;
            couplings.forEach(coupling => {
                constructorBody += `        self.add_coupling(${coupling})
`;
            });
        }

        return `${imports}class ${this.#currentData.className}(Coupled):
    def __init__(self, ${constructorParams}):
${constructorBody}
if __name__ == '__main__':
    ${this.#currentData.className.toLowerCase()} = ${this.#currentData.className}(${mainParams})
    coord = Coordinator(${this.#currentData.className.toLowerCase()})
    coord.initialize()
    coord.simulate()`;
    }

    #getCouplings() {
        if (!this.#diagram || !this.#diagram.getGraph()) return [];

        const graph = this.#diagram.getGraph();
        const model = graph.getModel();
        const parent = graph.getDefaultParent();
        const edges = model.getChildEdges(parent);

        const couplings = [];

        edges.forEach((edge, index) => {            const source = edge.source;
            const target = edge.target;

            if (!source || !target) {
                return;
            }



            // Get source information - multiple detection methods
            let sourceAtomic = null;
            let sourcePortName = null;
            let sourceAtomicName = null;

            // Method 1: Check if source has atomicObject in parent (created via interface)
            if (source.parent && source.parent.value && source.parent.value.atomicObject) {
                sourceAtomic = source.parent.value.atomicObject;
                sourceAtomicName = sourceAtomic.getName();
                if (source.value && source.value.portObject) {
                    sourcePortName = source.value.portObject.getName();
                }
            }
            // Method 2: Check if source is a port style and has parent with atomic style
            else if (source.getStyle() && source.getStyle().includes('port') && source.parent) {
                sourceAtomicName = this.#getAtomicNameFromVertex(source.parent, graph);
                sourcePortName = this.#getPortNameFromVertex(source, graph);
            }
            // Method 3: Check if source itself contains port information in value
            else if (source.value && typeof source.value === 'string') {
                // Try to extract port name from label/value
                sourcePortName = source.value.trim();
                if (source.parent) {
                    sourceAtomicName = this.#getAtomicNameFromVertex(source.parent, graph);
                }
            }
            // Method 4: Use labels as fallback
            else {
                const sourceLabel = graph.getLabel(source);
                if (sourceLabel && source.parent) {
                    sourcePortName = sourceLabel.trim();
                    sourceAtomicName = this.#getAtomicNameFromVertex(source.parent, graph);
                }
            }

            // Get target information - multiple detection methods
            let targetAtomic = null;
            let targetPortName = null;
            let targetAtomicName = null;

            // Method 1: Check if target has atomicObject in parent (created via interface)
            if (target.parent && target.parent.value && target.parent.value.atomicObject) {
                targetAtomic = target.parent.value.atomicObject;
                targetAtomicName = targetAtomic.getName();
                if (target.value && target.value.portObject) {
                    targetPortName = target.value.portObject.getName();
                }
            }
            // Method 2: Check if target is a port style and has parent with atomic style
            else if (target.getStyle() && target.getStyle().includes('port') && target.parent) {
                targetAtomicName = this.#getAtomicNameFromVertex(target.parent, graph);
                targetPortName = this.#getPortNameFromVertex(target, graph);
            }
            // Method 3: Check if target itself contains port information in value
            else if (target.value && typeof target.value === 'string') {
                // Try to extract port name from label/value
                targetPortName = target.value.trim();
                if (target.parent) {
                    targetAtomicName = this.#getAtomicNameFromVertex(target.parent, graph);
                }
            }
            // Method 4: Use labels as fallback
            else {
                const targetLabel = graph.getLabel(target);
                if (targetLabel && target.parent) {
                    targetPortName = targetLabel.trim();
                    targetAtomicName = this.#getAtomicNameFromVertex(target.parent, graph);
                }
            }

            if (sourceAtomicName && targetAtomicName && sourcePortName && targetPortName) {
                const coupling = `${sourceAtomicName.toLowerCase()}.${sourcePortName}, ${targetAtomicName.toLowerCase()}.${targetPortName}`;
                couplings.push(coupling);
            }
        });


        return couplings;
    }

    // Helper method to extract atomic name from a vertex
    #getAtomicNameFromVertex(vertex, graph) {
        if (!vertex) return null;
        
        // Method 1: From atomicObject
        if (vertex.value && vertex.value.atomicObject && vertex.value.atomicObject.getName) {
            return vertex.value.atomicObject.getName();
        }
        
        // Method 2: From nested object
        if (vertex.value && vertex.value.object && vertex.value.object.atomicObject && vertex.value.object.atomicObject.getName) {
            return vertex.value.object.atomicObject.getName();
        }
        
        // Method 3: From label
        const label = graph.getLabel(vertex);
        if (label && label.trim()) {
            return label.trim();
        }
        
        // Method 4: From string value
        if (vertex.value && typeof vertex.value === 'string' && vertex.value.trim()) {
            return vertex.value.trim();
        }
        
        return null;
    }

    // Helper method to extract port name from a vertex
    #getPortNameFromVertex(vertex, graph) {
        if (!vertex) return null;
        
        // Method 1: From portObject
        if (vertex.value && vertex.value.portObject && vertex.value.portObject.getName) {
            return vertex.value.portObject.getName();
        }
        
        // Method 2: From nested object
        if (vertex.value && vertex.value.object && vertex.value.object.portObject && vertex.value.object.portObject.getName) {
            return vertex.value.object.portObject.getName();
        }
        
        // Method 3: From label
        const label = graph.getLabel(vertex);
        if (label && label.trim()) {
            return label.trim();
        }
        
        // Method 4: From string value
        if (vertex.value && typeof vertex.value === 'string' && vertex.value.trim()) {
            return vertex.value.trim();
        }
        
        return null;
    }

    #getCouplingsPython() {
        if (!this.#diagram || !this.#diagram.getGraph()) return [];

        const graph = this.#diagram.getGraph();
        const model = graph.getModel();
        const parent = graph.getDefaultParent();
        const edges = model.getChildEdges(parent);

        const couplings = [];

        edges.forEach((edge, index) => {            const source = edge.source;
            const target = edge.target;

            if (!source || !target) {
                return;
            }

            // Get source information - multiple detection methods
            let sourceAtomicName = null;
            let sourcePortName = null;

            // Method 1: Check if source has atomicObject in parent (created via interface)
            if (source.parent && source.parent.value && source.parent.value.atomicObject) {
                sourceAtomicName = source.parent.value.atomicObject.getName();
                if (source.value && source.value.portObject) {
                    sourcePortName = source.value.portObject.getName();
                }
            }
            // Method 2: Check if source is a port style and has parent with atomic style
            else if (source.getStyle() && source.getStyle().includes('port') && source.parent) {
                sourceAtomicName = this.#getAtomicNameFromVertex(source.parent, graph);
                sourcePortName = this.#getPortNameFromVertex(source, graph);
            }
            // Method 3: Check if source itself contains port information in value
            else if (source.value && typeof source.value === 'string') {
                sourcePortName = source.value.trim();
                if (source.parent) {
                    sourceAtomicName = this.#getAtomicNameFromVertex(source.parent, graph);
                }
            }
            // Method 4: Use labels as fallback
            else {
                const sourceLabel = graph.getLabel(source);
                if (sourceLabel && source.parent) {
                    sourcePortName = sourceLabel.trim();
                    sourceAtomicName = this.#getAtomicNameFromVertex(source.parent, graph);
                }
            }

            // Get target information - multiple detection methods
            let targetAtomicName = null;
            let targetPortName = null;

            // Method 1: Check if target has atomicObject in parent (created via interface)
            if (target.parent && target.parent.value && target.parent.value.atomicObject) {
                targetAtomicName = target.parent.value.atomicObject.getName();
                if (target.value && target.value.portObject) {
                    targetPortName = target.value.portObject.getName();
                }
            }
            // Method 2: Check if target is a port style and has parent with atomic style
            else if (target.getStyle() && target.getStyle().includes('port') && target.parent) {
                targetAtomicName = this.#getAtomicNameFromVertex(target.parent, graph);
                targetPortName = this.#getPortNameFromVertex(target, graph);
            }
            // Method 3: Check if target itself contains port information in value
            else if (target.value && typeof target.value === 'string') {
                targetPortName = target.value.trim();
                if (target.parent) {
                    targetAtomicName = this.#getAtomicNameFromVertex(target.parent, graph);
                }
            }
            // Method 4: Use labels as fallback
            else {
                const targetLabel = graph.getLabel(target);
                if (targetLabel && target.parent) {
                    targetPortName = targetLabel.trim();
                    targetAtomicName = this.#getAtomicNameFromVertex(target.parent, graph);
                }
            }

            if (sourceAtomicName && targetAtomicName && sourcePortName && targetPortName) {
                const sourcePythonPort = this.#convertPortNameToPython(sourcePortName);
                const targetPythonPort = this.#convertPortNameToPython(targetPortName);
                
                const coupling = `${sourceAtomicName.toLowerCase()}.${sourcePythonPort}, ${targetAtomicName.toLowerCase()}.${targetPythonPort}`;
                couplings.push(coupling);
            }
        });


        return couplings;
    }

    #convertPortNameToPython(portName) {
        // Convert camelCase to snake_case for Python
        return portName.replace(/([A-Z])/g, '_$1').toLowerCase();
    }

    #convertClassNameToSnakeCase(className) {
        // Convert PascalCase/camelCase to snake_case for Python file names
        return className.replace(/([A-Z])/g, '_$1').toLowerCase().replace(/^_/, '');
    }

    #saveCodeToFile() {
        const fileName = this.#currentData.codeLanguage === 'Java' 
            ? `${this.#currentData.className}.java`
            : `${this.#convertClassNameToSnakeCase(this.#currentData.className)}.py`;



        fetch('structure_save_file', {
            method: 'POST',
            headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
            body: `filename=${encodeURIComponent(fileName)}&content=${encodeURIComponent(this.#currentCode)}`
        })
        .then(response => {
            if (!response.ok) {
                throw new Error(`HTTP error! status: ${response.status}`);
            }
            return response.json();
        })
        .then(data => {
            if (data.success) {
                this.#showCodeModal(this.#currentCode, fileName);
                this.#showModal('Success', data.message || 'File saved successfully');
            } else {
                this.#showModal('Error', 'Failed to save file: ' + (data.error || 'Unknown error'));
            }
        })
        .catch(error => {
            console.error('Error saving file:', error);
            this.#showModal('Error', 'Error saving file: ' + error.message);
        });
    }

    #resetForm() {
        const codeLanguageSelect = document.getElementById('codeLanguageSelect');
        const classNameInput = document.getElementById('classNameInput');
        
        codeLanguageSelect.value = 'Java';
        classNameInput.value = '';
        classNameInput.classList.remove('is-valid', 'is-invalid');

        // Actualizar opciones de tipo de simulación basado en el lenguaje
        this.#updateSimulationTypeOptions('Java');

        // Reset atomic times
        document.querySelectorAll('.atomic-time-input').forEach(input => {
            input.value = '';
        });

        // Limpiar editor CodeMirror si existe
        if (this.#codeEditor) {
            this.#codeEditor = null;
            // Limpiar el contenedor
            const content = document.getElementById('codeViewSimulationContent');
            if (content) {
                while (content.firstChild) {
                    content.removeChild(content.firstChild);
                }
            }
        }

        this.#currentData = {
            codeLanguage: 'Java',
            className: '',
            atomicTimes: {},
            typeSimulation: 'Sequential'
        };

        this.#currentCode = null;
    }

    async #viewCode() {
        // Use the same validation as Save
        if (!this.#validateForm()) {
            return;
        }
        
        // Collect current form data
        this.#collectFormData();
        
        // Check if we have a saved model file (XML) or if the corresponding code file exists
        const fileNameDisplay = document.getElementById('file-name-display');
        const currentFileName = fileNameDisplay ? fileNameDisplay.textContent : '';
        const hasXMLFile = currentFileName && 
                          currentFileName !== 'File name: Undefined' && 
                          currentFileName !== 'File name: ';
        
        // If no XML file is shown, check if we can determine and verify the code file
        if (!hasXMLFile) {
            const codeFileName = this.#currentData.codeLanguage === 'Java' 
                ? `${this.#currentData.className}.java`
                : `${this.#convertClassNameToSnakeCase(this.#currentData.className)}.py`;
            
            const codeFileExists = await this.#checkFileExists(codeFileName);
            if (!codeFileExists) {
                this.#showModal('Information', 'Please save your model first using the Save button before viewing code.');
                return;
            }
        }

        const fileName = this.#currentData.codeLanguage === 'Java' 
            ? `${this.#currentData.className}.java`
            : `${this.#convertClassNameToSnakeCase(this.#currentData.className)}.py`;

        // Check if file exists
        const exists = await this.#checkFileExists(fileName);
        
        if (exists) {
            // File exists, read and show it
            const content = await this.#readFile(fileName);
            if (content !== null) {
                this.#showCodeModal(content, fileName);
            } else {
                this.#showModal('Error', 'Failed to read the existing file.');
            }
        } else {
            // File doesn't exist, check if we have generated code
            if (!this.#currentCode) {
                this.#showModal('Information', 'No file exists and no code generated yet. Please save the simulation first to generate the code.');
                return;
            }
            // Show the generated code
            this.#showCodeModal(this.#currentCode, fileName);
        }
    }

    async #runSimulation() {
        // Resetear bandera de control de modal
        this.#modalShouldBeHidden = false;
        
        // Variable de control para determinar si debemos mostrar el modal "Running"
        let shouldShowRunningModal = false;
        
        // Use the same validation as Save
        if (!this.#validateForm()) {
            return;
        }
        
        // Collect current form data
        this.#collectFormData();
        
        // Check if we have a saved model file (XML) or if the corresponding code file exists
        const fileNameDisplay = document.getElementById('file-name-display');
        const currentFileName = fileNameDisplay ? fileNameDisplay.textContent : '';
        const hasXMLFile = currentFileName && 
                          currentFileName !== 'File name: Undefined' && 
                          currentFileName !== 'File name: ';
        
        // If no XML file is shown, check if we can determine and verify the code file
        if (!hasXMLFile) {
            const codeFileName = this.#currentData.codeLanguage === 'Java' 
                ? `${this.#currentData.className}.java`
                : `${this.#convertClassNameToSnakeCase(this.#currentData.className)}.py`;
            
            const codeFileExists = await this.#checkFileExists(codeFileName);
            if (!codeFileExists) {
                this.#showModalWithoutRunning('Error', 'Please save your model first using the Save button before running simulation.');
                return;
            }
        }

        const fileName = this.#currentData.codeLanguage === 'Java' 
            ? `${this.#currentData.className}.java`
            : `${this.#convertClassNameToSnakeCase(this.#currentData.className)}.py`;

        // Verificar si tenemos código en memoria O si el archivo existe en el sistema
        if (!this.#currentCode) {
            const fileExists = await this.#checkFileExists(fileName);
            
            if (fileExists) {
                try {
                    this.#currentCode = await this.#readFile(fileName);
                    shouldShowRunningModal = true; // Código cargado correctamente
                } catch (error) {
                    console.error('Error loading file from system:', error);

                    this.#showModalWithoutRunning('Error', 'Failed to load existing file. Please save the simulation first.');

                    return;
                }
            } else {
                this.#showModalWithoutRunning('Error', 'No code generated yet. Please save the simulation first.');
                return;
            }
        } else {
            shouldShowRunningModal = true; // Ya tenemos código en memoria
        }

        // Solo mostrar el modal "Running" si todas las verificaciones pasaron
        if (shouldShowRunningModal) {
            this.#showRunningModal();
        } else {
            return;
        }

        // Run the simulation
        const formData = new FormData();
        formData.append('fileName', fileName);
        formData.append('language', this.#currentData.codeLanguage.toLowerCase());

        fetch('run_simulation', {
            method: 'POST',
            body: formData
        })
        .then(response => {
            if (!response.ok) {
                throw new Error(`HTTP error! status: ${response.status}`);
            }
            return response.json();
        })
        .then(data => {
            this.#showRunResultModal(data);
        })
        .catch(error => {
            console.error('Error running simulation:', error);
            // Cerrar el modal "Running" y mostrar error
            this.#hideRunningModal();
            setTimeout(() => {
                this.#showModalWithoutRunning('Error', 'Error running simulation: ' + error.message);
            }, 250);
        });
    }

    #showCodeModal(code, fileName) {
        // Usar el modal que ya está en el HTML
        const modal = document.getElementById('codeViewSimulationModal');
        const title = document.getElementById('codeViewSimulationModalTitle');
        const content = document.getElementById('codeViewSimulationContent');
        
        title.textContent = `Generated Code - ${fileName}`;
        
        // Limpiar contenido anterior
        while (content.firstChild) {
            content.removeChild(content.firstChild);
        }
        
        // Determinar el modo según la extensión del archivo
        const mode = fileName.endsWith('.java') ? 'text/x-java' : 'python';
        
        // Crear editor CodeMirror directamente en el div
        this.#codeEditor = CodeMirror(content, {
            value: code,
            mode: mode,
            lineNumbers: true,
            theme: 'default',
            readOnly: true,
            lineWrapping: false,
            scrollbarStyle: 'native',
            extraKeys: {
                "Ctrl-A": "selectAll",
                "Ctrl-C": function(cm) {
                    // Copiar el contenido seleccionado o todo si no hay selección
                    const selection = cm.getSelection();
                    const textToCopy = selection || cm.getValue();
                    navigator.clipboard.writeText(textToCopy);
                }
            }
        });

        // Configurar el botón de copiar
        const copyBtn = document.getElementById('copyCodeBtn');
        if (copyBtn) {
            copyBtn.onclick = () => {
                const text = this.#codeEditor.getValue();
                navigator.clipboard.writeText(text).then(() => {
                    // Cambiar temporalmente el texto del botón
                    const originalText = copyBtn.textContent;
                    copyBtn.textContent = 'Copied!';
                    copyBtn.classList.remove('btn-outline-secondary');
                    copyBtn.classList.add('btn-success');
                    
                    setTimeout(() => {
                        copyBtn.textContent = originalText;
                        copyBtn.classList.remove('btn-success');
                        copyBtn.classList.add('btn-outline-secondary');
                    }, 1500);
                });
            };
        }

        // Mostrar el modal
        const bootstrapModal = new bootstrap.Modal(modal);
        
        // Agregar evento para redimensionar CodeMirror cuando el modal esté completamente visible
        modal.addEventListener('shown.bs.modal', () => {
            if (this.#codeEditor) {
                this.#codeEditor.refresh();
                this.#codeEditor.setSize('100%', '100%');
            }
        }, { once: true });
        
        bootstrapModal.show();
    }

    #showRunningModal() {
        const modal = document.getElementById('runningSimulationModal');
        if (!modal) {
            this.#showModal('Error', 'Running modal not found. Please check the HTML structure.');
            return;
        }
        
        // Verificar si ya existe una instancia
        let bootstrapModal = bootstrap.Modal.getInstance(modal);
        if (!bootstrapModal) {
            bootstrapModal = new bootstrap.Modal(modal);
        }
        
        // Event listener para detectar cuando Bootstrap muestra el modal
        modal.addEventListener('shown.bs.modal', (e) => {
            // Si el modal debería estar oculto pero Bootstrap lo mostró tarde, ocultarlo inmediatamente
            if (this.#modalShouldBeHidden) {
                const bootstrapModal = bootstrap.Modal.getInstance(modal);
                if (bootstrapModal) {
                    bootstrapModal.hide();
                }
                // Forzar ocultación manual también
                modal.classList.remove('show');
                modal.style.display = 'none';
                modal.setAttribute('aria-hidden', 'true');
                
                // Limpiar backdrops
                const backdrops = document.querySelectorAll('.modal-backdrop');
                backdrops.forEach(backdrop => backdrop.remove());
                
                // Limpiar body
                document.body.classList.remove('modal-open');
                document.body.style.overflow = '';
                document.body.style.paddingRight = '';
            }
        }, { once: true });
        
        bootstrapModal.show();
    }

    #hideRunningModal() {
        // Marcar que el modal debe permanecer oculto
        this.#modalShouldBeHidden = true;
        
        const modal = document.getElementById('runningSimulationModal');
        if (modal) {
            // Intentar cerrar con instancia existente
            const bootstrapModal = bootstrap.Modal.getInstance(modal);
            if (bootstrapModal) {
                bootstrapModal.hide();
            }
            
            // Forzar limpieza inmediata (no esperar a Bootstrap)
            modal.classList.remove('show', 'fade');
            modal.style.display = 'none';
            modal.setAttribute('aria-hidden', 'true');
            modal.removeAttribute('aria-modal');
            modal.removeAttribute('role');
            
            // Remover todos los backdrops
            const backdrops = document.querySelectorAll('.modal-backdrop');
            backdrops.forEach(backdrop => backdrop.remove());
            
            // Limpiar body completamente
            document.body.classList.remove('modal-open');
            document.body.style.overflow = '';
            document.body.style.paddingRight = '';
        }
    }

    #showRunResultModal(data) {
        // Hide running modal first usando nuestro método helper
        this.#hideRunningModal();

        const modal = document.getElementById('runResultModal');
        const title = document.getElementById('runResultModalTitle');
        const body = document.getElementById('runResultContent');

        // Check if elements exist
        if (!modal || !title || !body) {
            console.error('RunSimulation: Modal elements not found', {
                modal: !!modal,
                title: !!title,
                body: !!body
            });
            this.#showModal('Error', 'Modal elements not found. Please check the HTML structure.');
            return;
        }



        if (data.success) {
            title.textContent = 'Simulation Result - Success';
            
            // Show the main output
            let outputText = '';
            if (data.output && data.output.length > 0) {
                outputText = Array.isArray(data.output) ? data.output.join('\n') : data.output;
            } else if (data.run && data.run.output && data.run.output.length > 0) {
                outputText = data.run.output.join('\n');
            } else {
                outputText = 'Simulation completed successfully but no output was generated.';
            }
            
            body.innerHTML = `<div class="alert alert-success mb-3">
    <h6 class="mb-0">✅ Simulation completed successfully!</h6>
</div>
<h6>📋 Simulation Output:</h6>
<pre class="bg-light p-3 border rounded" style="max-height: 400px; overflow-y: auto; font-family: 'Courier New', monospace; font-size: 12px;">${this.#escapeHtml(outputText)}</pre>`;

            // Add compilation info if available
            if (data.compile && data.compile.output && data.compile.output.length > 0) {
                body.innerHTML += `<h6 class="mt-3">🔧 Compilation Messages:</h6>
<pre class="bg-info text-white p-3 border rounded" style="max-height: 200px; overflow-y: auto; font-family: 'Courier New', monospace; font-size: 11px;">${this.#escapeHtml(data.compile.output.join('\n'))}</pre>`;
            }
            
        } else {
            title.textContent = 'Simulation Result - Error';
            
            // Determine error details
            let errorText = data.error || 'Unknown error occurred.';
            let outputText = '';
            
            if (data.output) {
                outputText = Array.isArray(data.output) ? data.output.join('\n') : data.output;
            } else if (data.compile && data.compile.status !== 0 && data.compile.output) {
                outputText = data.compile.output.join('\n');
                errorText = 'Compilation failed';
            } else if (data.run && data.run.status !== 0 && data.run.output) {
                outputText = data.run.output.join('\n');
                errorText = 'Runtime error';
            }
            
            body.innerHTML = `<div class="alert alert-danger mb-3">
    <h6 class="mb-0">❌ Simulation failed!</h6>
</div>
<h6>🚫 Error Details:</h6>
<div class="alert alert-warning">
    <strong>${this.#escapeHtml(errorText)}</strong>
</div>`;

            if (outputText) {
                body.innerHTML += `<h6 class="mt-3">📋 Output/Error Details:</h6>
<pre class="bg-danger text-white p-3 border rounded" style="max-height: 300px; overflow-y: auto; font-family: 'Courier New', monospace; font-size: 12px;">${this.#escapeHtml(outputText)}</pre>`;
            }
        }

        const bootstrapModal = new bootstrap.Modal(modal);
        bootstrapModal.show();
    }

    #showModal(title, message) {
        // Primero cerrar el modal "Running" si está abierto
        this.#hideRunningModal();
        
        // Delay para asegurar que el modal "Running" se cierre completamente
        setTimeout(() => {
            const modal = document.getElementById('runSimulationMessageModal');
            const titleElement = document.getElementById('runSimulationMessageTitle');
            const contentElement = document.getElementById('runSimulationMessageContent');
            
            if (!modal || !titleElement || !contentElement) {
                console.error('RunSimulation: Message modal elements not found', {
                    modal: !!modal,
                    title: !!titleElement,
                    content: !!contentElement
                });
                // Fallback to browser alert
                alert(`${title}: ${message}`);
                return;
            }
            
            titleElement.textContent = title;
            contentElement.textContent = message;
            
            const bootstrapModal = new bootstrap.Modal(modal);
            bootstrapModal.show();
        }, 200); // Delay de 200ms para asegurar cierre completo
    }

    #showModalWithoutRunning(title, message) {
        // Método específico para mostrar errores SIN intentar cerrar modal "Running"
        // porque sabemos que no debería estar abierto
        
        const modal = document.getElementById('runSimulationMessageModal');
        const titleElement = document.getElementById('runSimulationMessageTitle');
        const contentElement = document.getElementById('runSimulationMessageContent');
        
        if (!modal || !titleElement || !contentElement) {
            // Fallback to browser alert
            alert(`${title}: ${message}`);
            return;
        }
        titleElement.textContent = title;
        contentElement.textContent = message;
        
        const bootstrapModal = new bootstrap.Modal(modal);
        bootstrapModal.show();
    }

    #escapeHtml(text) {
        const div = document.createElement('div');
        div.textContent = text;
        return div.innerHTML;
    }

    // Function to check if file exists
    async #checkFileExists(fileName) {
        try {
            const response = await fetch('structure_check_file', {
                method: 'POST',
                headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
                body: `filename=${encodeURIComponent(fileName)}`
            });
            const data = await response.json();
            return data.exists;
        } catch (error) {
            console.error('Error checking file:', error);
            return false;
        }
    }

    // Function to read file content
    async #readFile(fileName) {
        try {
            const response = await fetch('structure_read_file', {
                method: 'POST',
                headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
                body: `filename=${encodeURIComponent(fileName)}`
            });
            const data = await response.json();
            
            if (data.success) {
                return data.content;
            } else {
                console.error('Error reading file:', data.error);
                return null;
            }
        } catch (error) {
            console.error('Error reading file:', error);
            return null;
        }
    }

    // Function to show overwrite confirmation modal
    #showOverwriteConfirmation(fileName) {
        const modal = new bootstrap.Modal(document.getElementById('confirmOverwriteRunSimulationModal'));
        const messageElement = document.getElementById('overwrite-run-simulation-message');
        
        messageElement.textContent = `The file "${fileName}" already exists. Do you want to overwrite it?`;
        
        // Remove any existing listeners
        const confirmBtn = document.getElementById('confirmOverwriteRunSimulation');
        const newBtn = confirmBtn.cloneNode(true);
        confirmBtn.parentNode.replaceChild(newBtn, confirmBtn);
        
        // Add new listener
        document.getElementById('confirmOverwriteRunSimulation').addEventListener('click', () => {
            modal.hide();
            this.#saveCodeToFile();
        });
        
        modal.show();
    }

    // Public method to refresh atomic models when diagram changes
    refreshAtomicModels() {
        this.#updateAtomicModels();
    }

    // Public method to force update atomic models (useful after XML load)
    forceUpdateAtomicModels() {
        // Multiple attempts with progressive delays to ensure complete loading
        setTimeout(() => {
            this.#updateAtomicModels();
        }, 100);
        setTimeout(() => {
            this.#updateAtomicModels();
        }, 500);
        setTimeout(() => {
            this.#updateAtomicModels();
            // Also debug the diagram structure to help with troubleshooting
            this.#debugDiagramStructure();
        }, 1000);
    }

    // Public method to get current simulation data
    getCurrentData() {
        return this.#currentData;
    }

    // Public method to get simulation data for XML export
    getSimulationDataForXML() {
        // Collect current form data before exporting
        this.#collectFormData();
        
        return {
            codeLanguage: this.#currentData.codeLanguage,
            className: this.#currentData.className,
            typeSimulation: this.#currentData.typeSimulation,
            atomicTimes: { ...this.#currentData.atomicTimes } // Copy to avoid reference issues
        };
    }

    // Public method to load simulation data from XML
    async loadSimulationDataFromXML(simulationData) {
        if (!simulationData) return;
        

        
        // Update internal data
        if (simulationData.codeLanguage) {
            this.#currentData.codeLanguage = simulationData.codeLanguage;
        }
        if (simulationData.className) {
            this.#currentData.className = simulationData.className;
        }
        if (simulationData.typeSimulation) {
            this.#currentData.typeSimulation = simulationData.typeSimulation;
        }
        if (simulationData.atomicTimes) {
            this.#currentData.atomicTimes = { ...simulationData.atomicTimes };
        }
        
        // Update the UI to reflect the loaded data
        this.#updateUIFromData();
        
        // Intentar cargar el código del archivo si existe para sincronizar el estado interno
        if (this.#currentData.className && this.#currentData.codeLanguage) {
            const fileName = this.#currentData.codeLanguage === 'Java' 
                ? `${this.#currentData.className}.java`
                : `${this.#convertClassNameToSnakeCase(this.#currentData.className)}.py`;
            
            const fileExists = await this.#checkFileExists(fileName);
            
            if (fileExists) {
                try {
                    this.#currentCode = await this.#readFile(fileName);
                } catch (error) {
                    console.warn('RunSimulation: Could not load associated file, but XML data loaded successfully:', error);
                    this.#currentCode = null;
                }
            } else {
                this.#currentCode = null;
            }
        }
    }

    // Private method to update UI elements from current data
    #updateUIFromData() {
        // Update Code Language
        const codeLanguageSelect = document.getElementById('codeLanguageSelect');
        if (codeLanguageSelect && this.#currentData.codeLanguage) {
            codeLanguageSelect.value = this.#currentData.codeLanguage;
            this.#updateSimulationTypeOptions(this.#currentData.codeLanguage);
        }
        
        // Update Class Name
        const classNameInput = document.getElementById('classNameInput');
        if (classNameInput && this.#currentData.className) {
            classNameInput.value = this.#currentData.className;
            this.#validateClassName(classNameInput);
        }
        
        // Update Type Simulation (after updating options)
        setTimeout(() => {
            const typeSimulationSelect = document.getElementById('typeSimulationSelect');
            if (typeSimulationSelect && this.#currentData.typeSimulation) {
                typeSimulationSelect.value = this.#currentData.typeSimulation;
            }
        }, 100);
        
        // Update atomic models and their time values
        // This needs to be delayed to ensure atomic models are detected first
        setTimeout(() => {
            this.#updateAtomicModels();
            this.#applyAtomicTimesFromData();
        }, 200);
    }

    // Private method to apply atomic times from loaded data
    #applyAtomicTimesFromData() {
        if (!this.#currentData.atomicTimes) return;
        
        for (const [modelName, timeValue] of Object.entries(this.#currentData.atomicTimes)) {
            const input = document.getElementById(`time_${modelName}`);
            if (input) {
                input.value = timeValue;
                // Trigger input event to update internal data
                input.dispatchEvent(new Event('input'));
            }
        }
    }

    // Debug method to examine diagram structure
    #debugDiagramStructure() {
        if (!this.#diagram || !this.#diagram.getGraph()) return;

        // Method kept for compatibility but logs removed
    }
}