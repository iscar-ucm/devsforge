export class RunSimulation {
    // Static Attributes
    static typeSimulation = ['Sequential', 'Parallel'];

    // Private Attributes
    #diagram = null;
    #diagramManager = null;
    #currentData = null;
    #currentCode = null;
    #codeEditor = null; // Instancia de CodeMirror
    #modalShouldBeHidden = false; // Bandera para controlar el modal running
    #isUpdatingUI = false; // Flag to prevent event listeners during programmatic UI updates

    constructor(diagram, diagramManager = null) {
        this.#diagram = diagram;
        this.#diagramManager = diagramManager;
        this.#currentData = {
            codeLanguage: 'Java',
            className: '',
            description: '',
            typeSimulation: 'Sequential'
        };
        this.#currentCode = null;
        this.#codeEditor = null; // Para almacenar la instancia de CodeMirror
        this.#initializeRunPanel();
        this.#setupEventListeners();
    }

    // Helper methods for language-specific handling
    #getFileExtension(language) {
        if (language === 'Python') return '.py';
        if (language === 'Rust') return '.rs';
        return '.java';
    }

    #getEditorMode(language) {
        if (language === 'Python') return 'python';
        if (language === 'Rust') return 'rust';
        return 'text/x-java';
    }

    #getSimulationFileName(className, language, typeSimulation = 'Sequential') {
        if (language === 'Python') {
            return this.#convertClassNameToSnakeCase(className);
        }
        if (language === 'Rust') {
            return this.#convertClassNameToSnakeCase(className);
        }
        // Java: use className as-is, no automatic suffix
        return className;
    }

    #initializeRunPanel() {
        // The HTML is already in modeling_structure.php, we just need to initialize
        this.#updateSimulationTypeOptions('Java'); // Inicializar con Java por defecto
    }

    #updateSimulationTypeOptions(codeLanguage) {
        const typeSimulationSelect = document.getElementById('typeSimulationSelect');
        const simulationTypeHelp = document.getElementById('simulationTypeHelp');
        if (!typeSimulationSelect) return;

        // Save current value before clearing options
        // When updating UI programmatically (e.g., loading from XML), prioritize data over select value
        const currentValue = this.#isUpdatingUI 
            ? this.#currentData.typeSimulation 
            : (typeSimulationSelect.value || this.#currentData.typeSimulation);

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
        } else if (codeLanguage === 'Rust') {
            // Add Sequential option
            const seqOption = document.createElement('option');
            seqOption.value = 'Sequential';
            seqOption.textContent = 'Sequential';
            typeSimulationSelect.appendChild(seqOption);
            
            // Add Real Time option
            const rtOption = document.createElement('option');
            rtOption.value = 'Real Time';
            rtOption.textContent = 'Real Time';
            typeSimulationSelect.appendChild(rtOption);
            
            simulationTypeHelp.textContent = 'Both Sequential and Real Time simulation types are available for Rust.';
        }

        // Try to restore previous value if it exists in new options
        const availableOptions = Array.from(typeSimulationSelect.options).map(opt => opt.value);
        
        // Determine which value to use
        let valueToRestore;
        if (currentValue && availableOptions.includes(currentValue)) {
            valueToRestore = currentValue;
        } else {
            // Default to first available option
            valueToRestore = availableOptions[0] || 'Sequential';
        }
        
        // Remover listeners anteriores para evitar duplicados
        const newSelect = typeSimulationSelect.cloneNode(true);
        typeSimulationSelect.parentNode.replaceChild(newSelect, typeSimulationSelect);
        
        // NOW set the value AFTER cloning and replacing
        const finalSelect = document.getElementById('typeSimulationSelect');
        finalSelect.value = valueToRestore;
        this.#currentData.typeSimulation = valueToRestore;
        
        // Agregar listener para cambios en el nuevo select
        finalSelect.addEventListener('change', (e) => {
            this.#currentData.typeSimulation = e.target.value;
        });
    }

    #setupEventListeners() {
        // Code Language change
        const codeLanguageSelect = document.getElementById('codeLanguageSelect');
        if (codeLanguageSelect) {
            codeLanguageSelect.addEventListener('change', (e) => {
                // Skip if we're updating UI programmatically (e.g., loading from XML)
                if (this.#isUpdatingUI) return;
                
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
        const generateBtn = document.getElementById('generateSimulationBtn');
        if (generateBtn) {
            generateBtn.addEventListener('click', async () => {
                await this.#generateSimulationFile();
            });
        }

        const editBtn = document.getElementById('editSimulationBtn');
        if (editBtn) {
            editBtn.addEventListener('click', async () => {
                await this.#editSimulationFile();
            });
        }

        const runBtn = document.getElementById('runSimulationBtn');
        if (runBtn) {
            runBtn.addEventListener('click', () => {
                this.#runSimulation();
            });
        }

        // Listen for diagram changes
        this.#setupDiagramListeners();
    }

    #setupDiagramListeners() {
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

    #validateForm() {
        const classNameInput = document.getElementById('classNameInput');
        const isClassNameValid = this.#validateClassName(classNameInput);

        if (!isClassNameValid) {
            classNameInput.focus();
            return false;
        }

        // Verify that there are instances in the Coupled or atomic models
        const instances = this.#getInstancesFromCoupledDiagram();
        if (instances.length === 0) {
            const atomicModels = this.#getAtomicModelsFromDiagram();
            if (atomicModels.length === 0) {
                this.#showModal('Error', 'No instances found in Coupled diagram. Please add instances before generating simulation.');
                return false;
            }
        }

        return true;
    }

    // Generates a new simulation file
    async #generateSimulationFile() {
        if (!this.#validateForm()) {
            return;
        }

        // Collect form data
        this.#collectFormData();

        // Generate code
        this.#currentCode = this.#generateCode();

        // Get file name
        const baseName = this.#getSimulationFileName(
            this.#currentData.className,
            this.#currentData.codeLanguage,
            this.#currentData.typeSimulation
        );
        const fileName = baseName + this.#getFileExtension(this.#currentData.codeLanguage);

        const exists = await this.#checkFileExists(fileName);
        
        if (!exists) {
            // File doesn't exist, save directly
            this.#saveCodeToFile();
        } else {
            // File exists, ask for confirmation
            this.#showOverwriteConfirmation(fileName);
        }
    }

    // Opens the current simulation file for editing
    async #editSimulationFile() {
        this.#collectFormData();
        
        if (!this.#currentData.className) {
            this.#showModal('Error', 'Please enter a Coupled Name first.');
            return;
        }

        const baseName = this.#getSimulationFileName(
            this.#currentData.className,
            this.#currentData.codeLanguage,
            this.#currentData.typeSimulation
        );
        const fileName = baseName + this.#getFileExtension(this.#currentData.codeLanguage);

        const exists = await this.#checkFileExists(fileName);
        
        if (!exists) {
            this.#showModal('Error', `File "${fileName}" does not exist. Use "Generate new simulation file" first.`);
            return;
        }

        // Read and show the file content in editable modal
        try {
            // Obtener la carpeta del proyecto
            const subfolder = this.#diagram.getProjectCodeFolder();
            
            // For Rust, read from src/ subdirectory
            let fileToRead = fileName;
            if (this.#currentData.codeLanguage === 'Rust') {
                fileToRead = `src/${fileName}`;
            }
            
            const response = await fetch('structure_read_file', {
                method: 'POST',
                headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
                body: `filename=${encodeURIComponent(fileToRead)}&subfolder=${encodeURIComponent(subfolder)}`
            });
            const data = await response.json();
            
            if (data.success) {
                this.#showEditCodeModal(data.content, fileName);
            } else {
                this.#showModal('Error', `Could not read file: ${data.error || 'Unknown error'}`);
            }
        } catch (error) {
            this.#showModal('Error', `Error reading file: ${error.message}`);
        }
    }

    // Shows the code editing modal
    #showEditCodeModal(code, fileName) {
        const modal = document.getElementById('codeViewSimulationModal');
        const content = document.getElementById('codeViewSimulationContent');
        const titleEl = document.getElementById('codeViewSimulationModalTitle');
        
        if (!modal || !content) {
            this.#showModal('Error', 'Code editor modal not found');
            return;
        }

        // Update title
        if (titleEl) {
            titleEl.textContent = `Edit: ${fileName}`;
        }

        // Clear previous CodeMirror instance properly
        if (this.#codeEditor) {
            // Get the wrapper element and remove it
            const wrapper = this.#codeEditor.getWrapperElement();
            if (wrapper && wrapper.parentNode) {
                wrapper.parentNode.removeChild(wrapper);
            }
            this.#codeEditor = null;
        }
        
        // Also clear any remaining children
        while (content.firstChild) {
            content.removeChild(content.firstChild);
        }

        // Determine mode based on language
        const mode = this.#getEditorMode(this.#currentData.codeLanguage);

        // Create CodeMirror editor directly (same approach as #showCodeModal)
        this.#codeEditor = CodeMirror(content, {
            value: code || '',
            mode: mode,
            theme: 'default',
            lineNumbers: true,
            matchBrackets: true,
            autoCloseBrackets: true,
            indentUnit: 4,
            tabSize: 4,
            indentWithTabs: false,
            lineWrapping: false,
            scrollbarStyle: 'native',
            viewportMargin: Infinity,
            readOnly: false
        });

        // Show modal
        const bsModal = bootstrap.Modal.getOrCreateInstance(modal);
        
        // Refresh CodeMirror when modal is shown and ensure it's editable
        modal.addEventListener('shown.bs.modal', () => {
            if (this.#codeEditor) {
                this.#codeEditor.refresh();
                this.#codeEditor.setSize('100%', '100%');
                // Focus the editor to enable editing
                this.#codeEditor.focus();
                // Place cursor at the beginning
                this.#codeEditor.setCursor(0, 0);
            }
        }, { once: true });

        bsModal.show();

        // Show and configure save button for edit mode
        const saveBtn = document.getElementById('saveCodeSimulationBtn');
        if (saveBtn) {
            saveBtn.style.display = 'inline-block'; // Show save button
            
            // Remove old listeners by cloning
            const newSaveBtn = saveBtn.cloneNode(true);
            newSaveBtn.style.display = 'inline-block'; // Ensure visibility after clone
            saveBtn.parentNode.replaceChild(newSaveBtn, saveBtn);
            
            newSaveBtn.addEventListener('click', () => {
                this.#saveEditedCode(fileName);
            });
        }
    }

    // Saves the edited code
    async #saveEditedCode(fileName) {
        if (!this.#codeEditor) return;
        
        const content = this.#codeEditor.getValue();
        
        // Obtener la carpeta del proyecto
        const subfolder = this.#diagram.getProjectCodeFolder();
        
        // For Rust, save to src/ subdirectory
        let fileToSave = fileName;
        if (this.#currentData.codeLanguage === 'Rust') {
            fileToSave = `src/${fileName}`;
        }
        
        try {
            const response = await fetch('structure_save_file', {
                method: 'POST',
                headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
                body: `filename=${encodeURIComponent(fileToSave)}&content=${encodeURIComponent(content)}&subfolder=${encodeURIComponent(subfolder)}`
            });
            
            const data = await response.json();
            
            if (data.success) {
                this.#showModal('Success', `File "${fileName}" saved successfully.`);
                // Close the edit modal
                const modal = document.getElementById('codeViewSimulationModal');
                const bsModal = bootstrap.Modal.getInstance(modal);
                if (bsModal) bsModal.hide();
            } else {
                this.#showModal('Error', `Failed to save: ${data.error || 'Unknown error'}`);
            }
        } catch (error) {
            this.#showModal('Error', `Error saving file: ${error.message}`);
        }
    }

    #collectFormData() {
        this.#currentData.codeLanguage = document.getElementById('codeLanguageSelect').value;
        this.#currentData.className = document.getElementById('classNameInput').value.trim();
        this.#currentData.description = document.getElementById('descriptionInput')?.value.trim() || '';
        this.#currentData.typeSimulation = document.getElementById('typeSimulationSelect').value;
    }

    #generateCode() {
        if (this.#currentData.codeLanguage === 'Java') {
            return this.#generateJavaCode();
        } else if (this.#currentData.codeLanguage === 'Python') {
            return this.#generatePythonCode();
        } else if (this.#currentData.codeLanguage === 'Rust') {
            return this.#generateRustCode();
        }
    }

    #generateJavaCode() {
        // Obtener instancias y conexiones del diagrama Coupled
        const instances = this.#getInstancesFromCoupledDiagram();
        const couplings = this.#getCouplingsFromCoupledDiagram();
        
        // Generate description block comment if exists
        let descriptionComment = '';
        if (this.#currentData.description && this.#currentData.description.trim() !== '') {
            const descLines = this.#currentData.description.split('\n');
            descriptionComment = '/**\n';
            descLines.forEach(line => {
                descriptionComment += ` * ${line}\n`;
            });
            descriptionComment += ' */\n';
        }
        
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

        // Generate constructor body
        let constructorBody = `        super(name);

`;

        // Crear instancias de componentes
        if (instances.length > 0) {
            // Add comment header for constructor definitions
            constructorBody += `        // Important! Complete parameters for each of the following constructors:\n`;
            
            instances.forEach(inst => {
                // Build constructor signature comment
                let constructorSignature = `${inst.atomicModelName}(String name`;
                if (inst.constructorParams && inst.constructorParams.trim() !== '') {
                    constructorSignature += `, ${inst.constructorParams.trim()}`;
                }
                constructorSignature += ')';
                
                constructorBody += `        // ${constructorSignature}\n`;
                constructorBody += `        ${inst.atomicModelName} ${inst.instanceName} = new ${inst.atomicModelName}("${inst.instanceName}");\n`;
            });

            // Add components
            constructorBody += `\n`;
            instances.forEach(inst => {
                constructorBody += `        super.addComponent(${inst.instanceName});\n`;
            });
        } else {
            // Fallback: use atomic models directly
            const atomicModels = this.#getAtomicModelsFromDiagram();
            
            if (atomicModels.length > 0) {
                constructorBody += `        // Important! Complete parameters for each of the following constructors:\n`;
            }
            
            atomicModels.forEach(model => {
                constructorBody += `        // ${model.name}(String name)\n`;
                constructorBody += `        ${model.name} ${this.#toLowerCamelCase(model.name)} = new ${model.name}("${this.#toLowerCamelCase(model.name)}");\n`;
            });

            constructorBody += `\n`;
            atomicModels.forEach(model => {
                constructorBody += `        super.addComponent(${this.#toLowerCamelCase(model.name)});\n`;
            });
        }

        // Add couplings
        if (couplings.length > 0) {
            constructorBody += `\n`;
            couplings.forEach(coupling => {
                constructorBody += `        super.addCoupling(${coupling});\n`;
            });
        }

        // Generate coordinator line based on simulation type
        const coordinatorLine = this.#currentData.typeSimulation === 'Parallel' 
            ? `CoordinatorParallel coordinator = new CoordinatorParallel(${this.#toLowerCamelCase(this.#currentData.className)});`
            : `Coordinator coordinator = new Coordinator(${this.#toLowerCamelCase(this.#currentData.className)});`;

        return `${imports}${descriptionComment}public class ${this.#currentData.className} extends Coupled {

    public ${this.#currentData.className}(String name) {
${constructorBody}    }

    public static void main(String args[]) {
        DevsLogger.setup(Level.FINE);
        ${this.#currentData.className} ${this.#toLowerCamelCase(this.#currentData.className)} = new ${this.#currentData.className}("${this.#toLowerCamelCase(this.#currentData.className)}");
        ${coordinatorLine}
        coordinator.initialize();
        coordinator.simulate(Long.MAX_VALUE);
        coordinator.exit();
    }

}`;
    }

    #generatePythonCode() {
        // Obtener instancias y conexiones del diagrama Coupled
        const instances = this.#getInstancesFromCoupledDiagram();
        const couplings = this.#getCouplingsFromCoupledDiagramPython();
        
        // Generate description docstring if exists
        let descriptionDocstring = '';
        if (this.#currentData.description && this.#currentData.description.trim() !== '') {
            descriptionDocstring = '    """';
            const descLines = this.#currentData.description.split('\n');
            if (descLines.length === 1) {
                descriptionDocstring += `${descLines[0]}"""\n\n`;
            } else {
                descriptionDocstring += '\n';
                descLines.forEach(line => {
                    descriptionDocstring += `    ${line}\n`;
                });
                descriptionDocstring += '    """\n\n';
            }
        }

        // Generate imports
        let imports = `import logging
from xdevs import get_logger
from xdevs.sim import Coordinator
from xdevs.models import Coupled`;

        // Generate imports based on instances or atomic models
        if (instances.length > 0) {
            // Usar Set para evitar imports duplicados
            const uniqueModels = [...new Set(instances.map(inst => inst.atomicModelName))];
            uniqueModels.forEach(modelName => {
                imports += `\nfrom ${this.#convertClassNameToSnakeCase(modelName)} import ${modelName}`;
            });
        } else {
            const atomicModels = this.#getAtomicModelsFromDiagram();
            atomicModels.forEach(model => {
                imports += `\nfrom ${this.#convertClassNameToSnakeCase(model.name)} import ${model.name}`;
            });
        }

        imports += `

logger = get_logger(__name__, logging.DEBUG)

`;

        // Generate constructor body
        let constructorBody = `        super().__init__(name)\n\n`;

        // Crear instancias de componentes
        if (instances.length > 0) {
            // Add comment header for constructor definitions
            constructorBody += `        # Important! Complete parameters for each of the following constructors:\n`;
            
            instances.forEach(inst => {
                // Build constructor signature comment (Python style)
                let constructorSignature = `${inst.atomicModelName}(name: str`;
                if (inst.constructorParams && inst.constructorParams.trim() !== '') {
                    // Convert Java params to Python style (simplified)
                    const pythonParams = this.#convertJavaParamsToPython(inst.constructorParams);
                    if (pythonParams) {
                        constructorSignature += `, ${pythonParams}`;
                    }
                }
                constructorSignature += ')';
                
                constructorBody += `        # ${constructorSignature}\n`;
                constructorBody += `        ${inst.instanceName} = ${inst.atomicModelName}("${inst.instanceName}")\n`;
            });

            constructorBody += `\n`;
            instances.forEach(inst => {
                constructorBody += `        self.add_component(${inst.instanceName})\n`;
            });
        } else {
            const atomicModels = this.#getAtomicModelsFromDiagram();
            
            if (atomicModels.length > 0) {
                constructorBody += `        # Important! Complete parameters for each of the following constructors:\n`;
            }
            
            atomicModels.forEach(model => {
                constructorBody += `        # ${model.name}(name: str)\n`;
                constructorBody += `        ${this.#convertClassNameToSnakeCase(model.name)} = ${model.name}("${this.#convertClassNameToSnakeCase(model.name)}")\n`;
            });

            constructorBody += `\n`;
            atomicModels.forEach(model => {
                constructorBody += `        self.add_component(${this.#convertClassNameToSnakeCase(model.name)})\n`;
            });
        }

        // Add couplings
        if (couplings.length > 0) {
            constructorBody += `\n`;
            couplings.forEach(coupling => {
                constructorBody += `        self.add_coupling(${coupling})\n`;
            });
        }

        return `${imports}class ${this.#currentData.className}(Coupled):
${descriptionDocstring}    def __init__(self, name: str):
${constructorBody}

if __name__ == '__main__':
    ${this.#convertClassNameToSnakeCase(this.#currentData.className)} = ${this.#currentData.className}("${this.#convertClassNameToSnakeCase(this.#currentData.className)}")
    coord = Coordinator(${this.#convertClassNameToSnakeCase(this.#currentData.className)})
    coord.initialize()
    coord.simulate()`;
    }

    #generateRustCode() {
        // Get instances and couplings from Coupled diagram
        const instances = this.#getInstancesFromCoupledDiagram();
        const couplings = this.#getCouplingsFromCoupledDiagram();
        const isRealTime = this.#currentData.typeSimulation === 'Real Time';
        
        // Generate description comment if exists
        let descriptionComment = '';
        if (this.#currentData.description && this.#currentData.description.trim() !== '') {
            const descLines = this.#currentData.description.split('\n');
            descriptionComment = '/*\n';
            descLines.forEach(line => {
                descriptionComment += ` * ${line}\n`;
            });
            descriptionComment += ' */\n\n';
        }
        
        // Generate imports based on simulation type
        let imports = '';
        if (isRealTime) {
            imports = `use xdevs::{
    impl_coupled,
    modeling::Coupled,
    simulation::rt::{RootCoordinator, RootCoordinatorConfig},
};

`;
        } else {
            imports = `use xdevs::{
    impl_coupled,
    modeling::Coupled,
    simulation::RootCoordinator,
};

`;
        }

        // Generate pub mod declarations for each unique atomic model
        let pubMods = '';
        const uniqueModels = new Set();
        
        if (instances.length > 0) {
            instances.forEach(inst => {
                uniqueModels.add(inst.atomicModelName);
            });
        } else {
            const atomicModels = this.#getAtomicModelsFromDiagram();
            atomicModels.forEach(model => {
                uniqueModels.add(model.name);
            });
        }
        
        Array.from(uniqueModels).forEach(modelName => {
            const snake_name = this.#convertClassNameToSnakeCase(modelName);
            pubMods += `pub mod ${snake_name};\n`;
            pubMods += `pub mod ${snake_name}_imp;\n`;
        });
        
        // Generate pub use statements
        let pubUses = '\n';
        Array.from(uniqueModels).forEach(modelName => {
            const snake_name = this.#convertClassNameToSnakeCase(modelName);
            pubUses += `pub use ${snake_name}::${modelName};\n`;
        });
        pubUses += '\n';
        
        // Generate struct definition
        const structName = this.#currentData.className;
        let structDef = `pub struct ${structName} {
    coupled: Coupled,
}

`;

        // Generate impl block with constructor
        let implBlock = `impl ${structName} {\n`;
        implBlock += `    pub fn new(name: &str`;
        
        // Add constructor parameters (placeholder, user needs to complete)
        // Get unique constructor parameters from instances
        const constructorParams = new Set();
        if (instances.length > 0) {
            instances.forEach(inst => {
                if (inst.constructorParams && inst.constructorParams.trim() !== '') {
                    // Parse Java-style parameters and convert to Rust
                    const params = inst.constructorParams.split(',').map(p => p.trim());
                    params.forEach(param => {
                        constructorParams.add(param);
                    });
                }
            });
        }
        
        // For now, add generic parameters as comment
        if (constructorParams.size > 0) {
            implBlock += ` /* TODO: Add required parameters */`;
        }
        
        implBlock += `) -> Self {\n`;
        implBlock += `        let mut coupled = Coupled::new(name);\n\n`;
        
        // Create component instances
        if (instances.length > 0) {
            implBlock += `        // Important! Complete parameters for each of the following constructors:\n`;
            instances.forEach(inst => {
                const snake_name = this.#convertClassNameToSnakeCase(inst.instanceName);
                let constructorCall = `${inst.atomicModelName}::new("${snake_name}"`;
                
                // Add placeholder for constructor parameters
                if (inst.constructorParams && inst.constructorParams.trim() !== '') {
                    constructorCall += ` /* , ${inst.constructorParams} */`;
                }
                
                constructorCall += `)`;
                implBlock += `        let ${snake_name} = ${constructorCall};\n`;
            });
            
            implBlock += `\n`;
            
            // Add components to coupled
            instances.forEach(inst =>  {
                const snake_name = this.#convertClassNameToSnakeCase(inst.instanceName);
                implBlock += `        coupled.add_component(Box::new(${snake_name}));\n`;
            });
        } else {
            // Fallback: use atomic models directly
            const atomicModels = this.#getAtomicModelsFromDiagram();
            
            if (atomicModels.length > 0) {
                implBlock += `        // Important! Complete parameters for each of the following constructors:\n`;
            }
            
            atomicModels.forEach(model => {
                const snake_name = this.#convertClassNameToSnakeCase(model.name);
                implBlock += `        let ${snake_name} = ${model.name}::new("${snake_name}");\n`;
            });
            
            implBlock += `\n`;
            
            atomicModels.forEach(model => {
                const snake_name = this.#convertClassNameToSnakeCase(model.name);
                implBlock += `        coupled.add_component(Box::new(${snake_name}));\n`;
            });
        }
        
        // Add internal couplings
        if (couplings.length > 0) {
            implBlock += `\n`;
            couplings.forEach(coupling => {
                // Parse Java-style coupling: "source.port, target.port"
                const parts = coupling.split(',').map(p => p.trim());
                if (parts.length === 2) {
                    const [sourcePart, targetPart] = parts;
                    const [sourceInst, sourcePort] = sourcePart.split('.').map(p => p.trim());
                    const [targetInst, targetPort] = targetPart.split('.').map(p => p.trim());
                    
                    implBlock += `        coupled.add_ic("${sourceInst}", "${sourcePort}", "${targetInst}", "${targetPort}");\n`;
                }
            });
        }
        
        implBlock += `\n        Self { coupled }\n`;
        implBlock += `    }\n`;
        implBlock += `}\n\n`;
        
        // Generate impl_coupled! macro call
        let macroCall = `impl_coupled!(${structName});\n\n`;
        
        // Generate main function based on simulation type
        let mainFn = '';
        
        if (isRealTime) {
            // Real Time simulation
            mainFn = `#[tokio::main]\n`;
            mainFn += `async fn main() {\n`;
            mainFn += `    let subscriber = tracing_subscriber::fmt()\n`;
            mainFn += `        .with_max_level(tracing::Level::DEBUG)\n`;
            mainFn += `        .with_ansi(false)\n`;
            mainFn += `        .finish();\n\n`;
            mainFn += `    // Use that subscriber to process traces emitted after this point\n`;
            mainFn += `    tracing::subscriber::set_global_default(subscriber).unwrap();\n\n`;
            mainFn += `    // Real-time simulation configuration\n`;
            mainFn += `    let time_scale = 1.;\n`;
            mainFn += `    let max_jitter = None;\n`;
            mainFn += `    let output_capacity = Some(10);\n`;
            mainFn += `    let input_buffer = Some(10);\n`;
            mainFn += `    let input_window = None;\n\n`;
            mainFn += `    let config = RootCoordinatorConfig::new(\n`;
            mainFn += `        time_scale,\n`;
            mainFn += `        max_jitter,\n`;
            mainFn += `        output_capacity,\n`;
            mainFn += `        input_buffer,\n`;
            mainFn += `        input_window,\n`;
            mainFn += `    );\n\n`;
            mainFn += `    // TODO: Configure simulation parameters\n`;
            mainFn += `    let ${this.#convertClassNameToSnakeCase(structName)} = ${structName}::new("${this.#convertClassNameToSnakeCase(structName)}");\n`;
            mainFn += `    let coupled: Coupled = ${this.#convertClassNameToSnakeCase(structName)}.into();\n\n`;
            mainFn += `    let simulator = RootCoordinator::new(coupled, config);\n\n`;
            mainFn += `    // TODO: Set appropriate simulation time\n`;
            mainFn += `    simulator.simulate(f64::INFINITY).await;\n`;
            mainFn += `}\n`;
        } else {
            // Sequential simulation
            mainFn = `fn main() {\n`;
            mainFn += `    // TODO: Configure simulation parameters\n`;
            mainFn += `    let ${this.#convertClassNameToSnakeCase(structName)} = ${structName}::new("${this.#convertClassNameToSnakeCase(structName)}");\n`;
            mainFn += `    let coupled: Coupled = ${this.#convertClassNameToSnakeCase(structName)}.into();\n`;
            mainFn += `    let mut simulator = RootCoordinator::new(coupled);\n`;
            mainFn += `    simulator.simulate(f64::INFINITY)\n`;
            mainFn += `}\n`;
        }
        
        return `${descriptionComment}${imports}${pubMods}${pubUses}${structDef}${implBlock}${macroCall}${mainFn}`;
    }

    // Helper method to convert Java parameters to Python type hints
    #convertJavaParamsToPython(javaParams) {
        if (!javaParams || javaParams.trim() === '') return '';
        
        // Map Java types to Python type hints
        const typeMap = {
            'double': 'float',
            'float': 'float',
            'int': 'int',
            'long': 'int',
            'boolean': 'bool',
            'String': 'str',
            'char': 'str'
        };
        
        // Split by comma and process each parameter
        const params = javaParams.split(',').map(param => {
            param = param.trim();
            // Java format: "Type name" or just "Type name"
            const parts = param.split(/\s+/);
            if (parts.length >= 2) {
                const javaType = parts[0];
                const paramName = parts[parts.length - 1];
                const pythonType = typeMap[javaType] || javaType.toLowerCase();
                return `${paramName}: ${pythonType}`;
            }
            return param;
        });
        
        return params.join(', ');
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
                const coupling = `${this.#toLowerCamelCase(sourceAtomicName)}.${sourcePortName}, ${this.#toLowerCamelCase(targetAtomicName)}.${targetPortName}`;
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
                
                const coupling = `${this.#convertClassNameToSnakeCase(sourceAtomicName)}.${sourcePythonPort}, ${this.#convertClassNameToSnakeCase(targetAtomicName)}.${targetPythonPort}`;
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

    #toLowerCamelCase(className) {
        // Convert PascalCase to lowerCamelCase for Java variable names
        return className.charAt(0).toLowerCase() + className.slice(1);
    }

    #saveCodeToFile() {
        const baseName = this.#getSimulationFileName(
            this.#currentData.className,
            this.#currentData.codeLanguage,
            this.#currentData.typeSimulation
        );
        const fileName = baseName + this.#getFileExtension(this.#currentData.codeLanguage);

        // Obtener la carpeta del proyecto
        const subfolder = this.#diagram.getProjectCodeFolder();

        // For Rust, we need to save the main file in src/ subdirectory
        let fileToSave = fileName;
        let folderToUse = subfolder;
        
        if (this.#currentData.codeLanguage === 'Rust') {
            // Save main file in src/ subdirectory
            fileToSave = `src/${fileName}`;
        }

        fetch('structure_save_file', {
            method: 'POST',
            headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
            body: `filename=${encodeURIComponent(fileToSave)}&content=${encodeURIComponent(this.#currentCode)}&subfolder=${encodeURIComponent(folderToUse)}`
        })
        .then(response => {
            if (!response.ok) {
                throw new Error(`HTTP error! status: ${response.status}`);
            }
            return response.json();
        })
        .then(data => {
            if (data.success) {
                // If Rust, also generate and save Cargo.toml
                if (this.#currentData.codeLanguage === 'Rust') {
                    return this.#saveCargoToml(subfolder, baseName);
                }
                return Promise.resolve(data);
            } else {
                throw new Error(data.error || 'Unknown error');
            }
        })
        .then(data => {
            this.#showCodeModal(this.#currentCode, fileName);
            this.#showModal('Success', data.message || 'File saved successfully');
        })
        .catch(error => {
            console.error('Error saving file:', error);
            this.#showModal('Error', 'Error saving file: ' + error.message);
        });
    }

    #generateCargoToml(projectName, mainFileName) {
        const isRealTime = this.#currentData.typeSimulation === 'Real Time';
        
        if (isRealTime) {
            return `[package]
name = "${projectName}"
version = "0.1.0"
edition = "2021"

[[bin]]
name = "${projectName}"
path = "src/${mainFileName}"

[dependencies]
xdevs = { git = "https://github.com/iscar-ucm/xdevs.rs", branch = "main", features = ["rt"] }
tokio = { version = "1", features = ["full"] }
tracing = "0.1"
tracing-subscriber = "0.3"
`;
        } else {
            return `[package]
name = "${projectName}"
version = "0.1.0"
edition = "2021"

[[bin]]
name = "${projectName}"
path = "src/${mainFileName}"

[dependencies]
xdevs = { git = "https://github.com/iscar-ucm/xdevs.rs", branch = "main" }
`;
        }
    }

    async #saveCargoToml(subfolder, baseName) {
        const cargoContent = this.#generateCargoToml(baseName, `${baseName}.rs`);
        
        const response = await fetch('structure_save_file', {
            method: 'POST',
            headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
            body: `filename=${encodeURIComponent('Cargo.toml')}&content=${encodeURIComponent(cargoContent)}&subfolder=${encodeURIComponent(subfolder)}`
        });
        
        if (!response.ok) {
            throw new Error(`HTTP error! status: ${response.status}`);
        }
        
        const data = await response.json();
        if (!data.success) {
            throw new Error(data.error || 'Failed to save Cargo.toml');
        }
        
        return data;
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
        const textSpan = fileNameDisplay ? fileNameDisplay.querySelector('.file-name-text') : null;
        const currentFileName = textSpan ? textSpan.textContent : '';
        const hasXMLFile = currentFileName && 
                          currentFileName !== 'File name: Undefined' && 
                          currentFileName !== 'File name: ';
        
        // If no XML file is shown, check if we can determine and verify the code file
        if (!hasXMLFile) {
            const baseName = this.#getSimulationFileName(
                this.#currentData.className,
                this.#currentData.codeLanguage,
                this.#currentData.typeSimulation
            );
            const codeFileName = baseName + this.#getFileExtension(this.#currentData.codeLanguage);
            
            const codeFileExists = await this.#checkFileExists(codeFileName);
            if (!codeFileExists) {
                this.#showModalWithoutRunning('Error', 'Please save your model first using the Save button before running simulation.');
                return;
            }
        }

        const baseName = this.#getSimulationFileName(
            this.#currentData.className,
            this.#currentData.codeLanguage,
            this.#currentData.typeSimulation
        );
        const fileName = baseName + this.#getFileExtension(this.#currentData.codeLanguage);

        // Verify if we have code in memory OR if the file exists in the system
        if (!this.#currentCode) {
            const fileExists = await this.#checkFileExists(fileName);
            
            if (fileExists) {
                try {
                    this.#currentCode = await this.#readFile(fileName);
                    shouldShowRunningModal = true; // Code loaded successfully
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
            shouldShowRunningModal = true; // We already have code in memory
        }

        // Solo mostrar el modal "Running" si todas las verificaciones pasaron
        if (shouldShowRunningModal) {
            this.#showRunningModal();
        } else {
            return;
        }

        // Run the simulation with streaming
        const formData = new FormData();
        
        // For Rust, the file is in src/ subdirectory
        let fileNameToRun = fileName;
        if (this.#currentData.codeLanguage === 'Rust') {
            fileNameToRun = `src/${fileName}`;
        }
        
        formData.append('fileName', fileNameToRun);
        formData.append('language', this.#currentData.codeLanguage.toLowerCase());
        formData.append('typeSimulation', this.#currentData.typeSimulation);
        
        // Obtener la carpeta del proyecto
        const subfolder = this.#diagram.getProjectCodeFolder();
        formData.append('subfolder', subfolder);

        // Show result modal immediately with streaming output
        this.#showStreamingResultModal();
        
        fetch('run_simulation_stream', {
            method: 'POST',
            body: formData
        })
        .then(response => {
            if (!response.ok) {
                throw new Error(`HTTP error! status: ${response.status}`);
            }
            return response.body;
        })
        .then(body => {
            const reader = body.getReader();
            const decoder = new TextDecoder();
            let buffer = '';
            
            const processStream = ({done, value}) => {
                if (done) {
                    return;
                }
                
                const chunk = decoder.decode(value, {stream: true});
                buffer += chunk;
                const lines = buffer.split('\n\n');
                buffer = lines.pop(); // Keep incomplete line in buffer
                
                for (const line of lines) {
                    if (line.trim() === '') continue;
                    
                    const eventMatch = line.match(/^event: (.+)$/m);
                    const dataMatch = line.match(/^data: (.+)$/m);
                    
                    if (eventMatch && dataMatch) {
                        const event = eventMatch[1];
                        const data = JSON.parse(dataMatch[1]);
                        this.#handleStreamEvent(event, data);
                    } else {
                        console.warn('Could not parse SSE line:', line); // DEBUG
                    }
                }
                
                return reader.read().then(processStream);
            };
            
            return reader.read().then(processStream);
        })
        .catch(error => {
            console.error('Error running simulation:', error);
            this.#appendStreamOutput('❌ Error: ' + error.message, 'error');
            this.#finalizeStreamingResult(false, 'Connection error: ' + error.message);
        });
    }

    #showCodeModal(code, fileName) {
        // Use the modal that is already in the HTML
        const modal = document.getElementById('codeViewSimulationModal');
        if (!modal) {
            console.error('Code view modal element not found');
            return;
        }
        const title = document.getElementById('codeViewSimulationModalTitle');
        const content = document.getElementById('codeViewSimulationContent');
        
        title.textContent = `Generated Code - ${fileName}`;
        
        // Hide save button for view-only mode
        const saveBtn = document.getElementById('saveCodeSimulationBtn');
        if (saveBtn) {
            saveBtn.style.display = 'none';
        }
        
        // Clear previous CodeMirror instance properly
        if (this.#codeEditor) {
            const wrapper = this.#codeEditor.getWrapperElement();
            if (wrapper && wrapper.parentNode) {
                wrapper.parentNode.removeChild(wrapper);
            }
            this.#codeEditor = null;
        }
        
        // Also clear any remaining children
        while (content.firstChild) {
            content.removeChild(content.firstChild);
        }
        
        // Determine mode according to language
        const mode = this.#getEditorMode(this.#currentData.codeLanguage);
        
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
                    // Copy selected content or everything if there is no selection
                    const selection = cm.getSelection();
                    const textToCopy = selection || cm.getValue();
                    navigator.clipboard.writeText(textToCopy);
                }
            }
        });

        // Configure the copy button
        const copyBtn = document.getElementById('copyCodeBtn');
        if (copyBtn) {
            copyBtn.onclick = () => {
                const text = this.#codeEditor.getValue();
                navigator.clipboard.writeText(text).then(() => {
                    // Temporarily change button text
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
        
        // Add event to resize CodeMirror when modal is fully visible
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
            // If modal should be hidden but Bootstrap showed it late, hide it immediately
            if (this.#modalShouldBeHidden) {
                const bootstrapModal = bootstrap.Modal.getInstance(modal);
                if (bootstrapModal) {
                    bootstrapModal.hide();
                }
                // Force manual hiding as well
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

    #showStreamingResultModal() {
        // Hide running modal first
        this.#hideRunningModal();

        const modal = document.getElementById('runResultModal');
        const title = document.getElementById('runResultModalTitle');
        const body = document.getElementById('runResultContent');

        if (!modal || !title || !body) {
            console.error('RunSimulation: Modal elements not found');
            return;
        }

        title.textContent = `Running ${this.#currentData.className} simulation...`;
        
        body.innerHTML = `<div class="alert alert-info mb-3">
    <h6 class="mb-0">⏳ Simulation in progress...</h6>
</div>
<h6>📋 Simulation Output:</h6>
<pre id="streamingOutput" class="bg-light p-3 border rounded" style="max-height: 400px; overflow-y: auto; font-family: 'Courier New', monospace; font-size: 12px; white-space: pre-wrap;"></pre>`;

        const bootstrapModal = new bootstrap.Modal(modal, {
            backdrop: 'static',
            keyboard: false
        });
        bootstrapModal.show();
    }

    #handleStreamEvent(event, data) {
        if (event === 'status') {
            this.#appendStreamOutput('📢 ' + data.message, 'status');
        } else if (event === 'output') {
            this.#appendStreamOutput(data.line, 'output');
        } else if (event === 'complete') {
            this.#finalizeStreamingResult(data.success, data.message);
        } else if (event === 'error') {
            this.#appendStreamOutput('❌ Error: ' + data.message, 'error');
            this.#finalizeStreamingResult(false, data.message);
        }
    }

    #appendStreamOutput(line, type = 'output') {
        const outputElement = document.getElementById('streamingOutput');
        if (outputElement) {
            const span = document.createElement('span');
            
            if (type === 'status') {
                span.style.color = '#0066cc';
                span.style.fontWeight = 'bold';
            } else if (type === 'error') {
                span.style.color = '#dc3545';
                span.style.fontWeight = 'bold';
            }
            
            span.textContent = line + '\n';
            outputElement.appendChild(span);
            
            // Auto-scroll to bottom
            outputElement.scrollTop = outputElement.scrollHeight;
        }
    }

    #finalizeStreamingResult(success, message) {
        const modal = document.getElementById('runResultModal');
        const title = document.getElementById('runResultModalTitle');
        const body = document.getElementById('runResultContent');

        if (!title || !body) return;

        // Update title
        if (success) {
            title.textContent = `Result of the ${this.#currentData.className} simulation - Success`;
        } else {
            title.textContent = `Result of the ${this.#currentData.className} simulation - Error`;
        }

        // Update header in body
        const alertDiv = body.querySelector('.alert');
        if (alertDiv) {
            if (success) {
                alertDiv.className = 'alert alert-success mb-3';
                alertDiv.innerHTML = '<h6 class="mb-0">✅ Simulation completed successfully!</h6>';
            } else {
                alertDiv.className = 'alert alert-danger mb-3';
                alertDiv.innerHTML = `<h6 class="mb-0">❌ Simulation failed!</h6>
<div class="mt-2"><strong>${this.#escapeHtml(message)}</strong></div>`;
            }
        }

        // Enable backdrop dismiss now that execution is complete
        const bootstrapModal = bootstrap.Modal.getInstance(modal);
        if (bootstrapModal) {
            // Re-create modal to remove backdrop: static
            bootstrapModal.dispose();
            const newModal = new bootstrap.Modal(modal, {
                backdrop: true,
                keyboard: true
            });
            newModal.show();
        }
    }

    #showRunResultModal(data) {
        // Hide running modal first using our helper method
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
            title.textContent = `Result of the ${this.#currentData.className} simulation - Success`;
            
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
            title.textContent = `Result of the ${this.#currentData.className} simulation - Error`;
            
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
        // First close the "Running" modal if it is open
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
        }, 300); // Delay de 300ms para asegurar cierre completo
    }

    #showModalWithoutRunning(title, message) {
        // Specific method to show errors WITHOUT trying to close "Running" modal
        // because we know it should not be open
        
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
            // Obtener la carpeta del proyecto
            const subfolder = this.#diagram.getProjectCodeFolder();
            
            // For Rust, check in src/ subdirectory
            let fileToCheck = fileName;
            if (this.#currentData.codeLanguage === 'Rust') {
                fileToCheck = `src/${fileName}`;
            }
            
            const response = await fetch('structure_check_file', {
                method: 'POST',
                headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
                body: `filename=${encodeURIComponent(fileToCheck)}&subfolder=${encodeURIComponent(subfolder)}`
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
            // Obtener la carpeta del proyecto
            const subfolder = this.#diagram.getProjectCodeFolder();
            
            // For Rust, read from src/ subdirectory
            let fileToRead = fileName;
            if (this.#currentData.codeLanguage === 'Rust') {
                fileToRead = `src/${fileName}`;
            }
            
            const response = await fetch('structure_read_file', {
                method: 'POST',
                headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
                body: `filename=${encodeURIComponent(fileToRead)}&subfolder=${encodeURIComponent(subfolder)}`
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
        const modalElement = document.getElementById('confirmOverwriteRunSimulationModal');
        if (!modalElement) {
            console.warn('Overwrite confirmation modal element not found');
            return;
        }
        const modal = new bootstrap.Modal(modalElement);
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

    // Public method to get current simulation data
    getCurrentData() {
        return this.#currentData;
    }

    // Public method to reset the Run form (called when New is selected)
    resetForm() {
        const codeLanguageSelect = document.getElementById('codeLanguageSelect');
        const classNameInput = document.getElementById('classNameInput');
        const descriptionInput = document.getElementById('descriptionInput');
        const typeSimulationSelect = document.getElementById('typeSimulationSelect');
        
        // Reset Code Language
        if (codeLanguageSelect) {
            codeLanguageSelect.value = 'Java';
        }
        
        // Reset Coupled Name
        if (classNameInput) {
            classNameInput.value = '';
            classNameInput.classList.remove('is-valid', 'is-invalid');
        }
        
        // Reset Description
        if (descriptionInput) {
            descriptionInput.value = '';
        }
        
        // Update simulation type options and reset
        this.#updateSimulationTypeOptions('Java');
        if (typeSimulationSelect) {
            typeSimulationSelect.value = 'Sequential';
        }

        // Clear CodeMirror editor if exists
        if (this.#codeEditor) {
            this.#codeEditor = null;
            const content = document.getElementById('codeViewSimulationContent');
            if (content) {
                while (content.firstChild) {
                    content.removeChild(content.firstChild);
                }
            }
        }

        // Reset internal data
        this.#currentData = {
            codeLanguage: 'Java',
            className: '',
            description: '',
            typeSimulation: 'Sequential'
        };

        this.#currentCode = null;
    }

    // Public method to get simulation data for XML export
    getSimulationDataForXML() {
        // Collect current form data before exporting
        this.#collectFormData();
        
        return {
            codeLanguage: this.#currentData.codeLanguage,
            className: this.#currentData.className,
            description: this.#currentData.description,
            typeSimulation: this.#currentData.typeSimulation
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
            // For Java: keep className exactly as it is in XML (which should include Sequential/Parallel suffix if any)
            // This ensures backward compatibility with existing XML files
            this.#currentData.className = simulationData.className;
        }
        if (simulationData.description !== undefined) {
            this.#currentData.description = simulationData.description;
        }
        if (simulationData.typeSimulation) {
            this.#currentData.typeSimulation = simulationData.typeSimulation;
        }
        
        // Update the UI to reflect the loaded data
        this.#updateUIFromData();
        
        // Try to load code from file if it exists to synchronize internal state
        if (this.#currentData.className && this.#currentData.codeLanguage) {
            // Use getSimulationFileName to get the correct filename with suffix
            const baseName = this.#getSimulationFileName(
                this.#currentData.className,
                this.#currentData.codeLanguage,
                this.#currentData.typeSimulation
            );
            const fileName = baseName + this.#getFileExtension(this.#currentData.codeLanguage);
            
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
        // Set flag to prevent event listeners from executing during programmatic updates
        this.#isUpdatingUI = true;
        
        try {
            // Update Code Language
            const codeLanguageSelect = document.getElementById('codeLanguageSelect');
            if (codeLanguageSelect && this.#currentData.codeLanguage) {
                codeLanguageSelect.value = this.#currentData.codeLanguage;
            }
            
            // Update simulation type options based on language (this will also restore the typeSimulation value)
            this.#updateSimulationTypeOptions(this.#currentData.codeLanguage);
            
            // Update Class Name
            const classNameInput = document.getElementById('classNameInput');
            if (classNameInput && this.#currentData.className) {
                classNameInput.value = this.#currentData.className;
                this.#validateClassName(classNameInput);
            }
            
            // Update Description
            const descriptionInput = document.getElementById('descriptionInput');
            if (descriptionInput) {
                descriptionInput.value = this.#currentData.description || '';
            }
        } finally {
            // Always reset flag, even if there's an error
            this.#isUpdatingUI = false;
        }
    }

    // Debug method to examine diagram structure
    #debugDiagramStructure() {
        if (!this.#diagram || !this.#diagram.getGraph()) return;

        // Method kept for compatibility but logs removed
    }

    // Get instances from Coupled diagram
    #getInstancesFromCoupledDiagram() {
        if (!this.#diagramManager) return [];
        
        const coupledDiagram = this.#diagramManager.getCoupledDiagram();
        if (!coupledDiagram || !coupledDiagram.getGraph()) return [];
        
        const graph = coupledDiagram.getGraph();
        const model = graph.getModel();
        const parent = graph.getDefaultParent();
        const cells = model.getChildren(parent) || [];
        
        const instances = [];
        
        cells.forEach(cell => {
            if (!model.isVertex(cell)) return;
            
            // Check if it's an atomic instance (directly in cell)
            let atomicInstance = null;
            
            if (cell.atomicInstanceObject) {
                atomicInstance = cell.atomicInstanceObject;
            } else if (cell.value && cell.value.atomicInstanceObject) {
                atomicInstance = cell.value.atomicInstanceObject;
            } else if (cell.value && cell.value.object && cell.value.object.atomicInstanceObject) {
                atomicInstance = cell.value.object.atomicInstanceObject;
            }
            
            if (atomicInstance && atomicInstance.getAtomicModel && atomicInstance.getName) {
                const atomicModel = atomicInstance.getAtomicModel();
                if (atomicModel) {
                    // Get constructor parameters from the atomic model
                    let constructorParams = '';
                    if (atomicModel.getCode) {
                        constructorParams = atomicModel.getCode('constructor', 'declare') || '';
                    }
                    
                    instances.push({
                        atomicModelName: atomicModel.getName(),
                        instanceName: atomicInstance.getName(),
                        constructorParams: constructorParams
                    });
                }
            }
        });
        
        return instances;
    }

    // Get couplings from Coupled diagram for Java
    #getCouplingsFromCoupledDiagram() {
        if (!this.#diagramManager) return [];
        
        const coupledDiagram = this.#diagramManager.getCoupledDiagram();
        if (!coupledDiagram || !coupledDiagram.getGraph()) return [];
        
        const graph = coupledDiagram.getGraph();
        const parent = graph.getDefaultParent();
        const edges = graph.getChildEdges(parent);
        
        const couplings = [];
        
        edges.forEach(edge => {
            const source = edge.source;
            const target = edge.target;
            
            if (!source || !target) return;
            
            // Get source instance and port
            const sourceInfo = this.#getInstancePortInfo(source, graph);
            const targetInfo = this.#getInstancePortInfo(target, graph);
            
            if (sourceInfo && targetInfo) {
                const coupling = `${sourceInfo.instanceName}.${sourceInfo.portName}, ${targetInfo.instanceName}.${targetInfo.portName}`;
                couplings.push(coupling);
            }
        });
        
        return couplings;
    }

    // Get couplings from Coupled diagram for Python (with snake_case conversion)
    #getCouplingsFromCoupledDiagramPython() {
        if (!this.#diagramManager) return [];
        
        const coupledDiagram = this.#diagramManager.getCoupledDiagram();
        if (!coupledDiagram || !coupledDiagram.getGraph()) return [];
        
        const graph = coupledDiagram.getGraph();
        const parent = graph.getDefaultParent();
        const edges = graph.getChildEdges(parent);
        
        const couplings = [];
        
        edges.forEach(edge => {
            const source = edge.source;
            const target = edge.target;
            
            if (!source || !target) return;
            
            // Get source instance and port
            const sourceInfo = this.#getInstancePortInfo(source, graph);
            const targetInfo = this.#getInstancePortInfo(target, graph);
            
            if (sourceInfo && targetInfo) {
                const sourcePort = this.#convertPortNameToPython(sourceInfo.portName);
                const targetPort = this.#convertPortNameToPython(targetInfo.portName);
                const coupling = `${sourceInfo.instanceName}.${sourcePort}, ${targetInfo.instanceName}.${targetPort}`;
                couplings.push(coupling);
            }
        });
        
        return couplings;
    }

    // Helper to get instance name and port name from a port vertex in Coupled diagram
    #getInstancePortInfo(portVertex, graph) {
        if (!portVertex || !portVertex.parent) return null;
        
        const instanceVertex = portVertex.parent;
        let instanceName = null;
        let portName = null;
        
        // Get instance name from atomicInstanceObject (directly in vertex)
        if (instanceVertex.atomicInstanceObject) {
            instanceName = instanceVertex.atomicInstanceObject.getName();
        } else if (instanceVertex.value && instanceVertex.value.atomicInstanceObject) {
            instanceName = instanceVertex.value.atomicInstanceObject.getName();
        } else if (instanceVertex.value && instanceVertex.value.object && instanceVertex.value.object.atomicInstanceObject) {
            instanceName = instanceVertex.value.object.atomicInstanceObject.getName();
        }
        
        // Get port name from portObject (directly in port vertex)
        if (portVertex.portObject) {
            portName = portVertex.portObject.getName();
        } else if (portVertex.value && portVertex.value.portObject) {
            portName = portVertex.value.portObject.getName();
        } else if (portVertex.value && portVertex.value.object && portVertex.value.object.portObject) {
            portName = portVertex.value.object.portObject.getName();
        } else if (typeof portVertex.value === 'string') {
            portName = portVertex.value.trim();
        } else {
            // Try to get from label
            const label = graph.getLabel(portVertex);
            if (label) {
                portName = label.trim();
            }
        }
        
        if (instanceName && portName) {
            return { instanceName, portName };
        }
        
        return null;
    }
}