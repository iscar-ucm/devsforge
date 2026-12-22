import { RustNoStdHandlers } from "./RustNoStdHandlers.js";

// Rust paths that are part of the language, never Cargo dependencies
const RUST_BUILTIN_MODULES = new Set(['std', 'core', 'alloc', 'crate', 'super', 'self']);

// Rust module name -> Cargo crate name and version, used when a dependency is auto-detected.
// The module name is what appears in `use <module>::...`; it differs from the crate name
// whenever the crate uses dashes, so it cannot be derived reliably in that direction.
const KNOWN_RUST_CRATES = {
    anyhow: { name: 'anyhow', version: '1' },
    bno055: { name: 'bno055', version: '0.4' },
    chrono: { name: 'chrono', version: '0.4' },
    csv: { name: 'csv', version: '1' },
    embassy_futures: { name: 'embassy-futures', version: '0.1' },
    embassy_sync: { name: 'embassy-sync', version: '0.7.2' },
    env_logger: { name: 'env_logger', version: '0.11' },
    itertools: { name: 'itertools', version: '0.13' },
    libm: { name: 'libm', version: '0.2' },
    log: { name: 'log', version: '0.4' },
    nalgebra: { name: 'nalgebra', version: '0.33' },
    plotters: { name: 'plotters', version: '0.3' },
    rand: { name: 'rand', version: '0.8' },
    serde: { name: 'serde', version: '1' },
    serde_json: { name: 'serde_json', version: '1' },
    shtcx: { name: 'shtcx', version: '*' },
    thiserror: { name: 'thiserror', version: '1' },
    tokio: { name: 'tokio', version: '1' }
};

// Overrides for bare-metal Rust No-Std boards, where the default features would pull in `std`
const KNOWN_RUST_NOSTD_CRATES = {
    nalgebra: { name: 'nalgebra', spec: '{ version = "0.34", default-features = false, features = ["libm"] }' }
};

export class RunSimulation {
    // Static Attributes
    static typeSimulation = ['Sequential', 'Parallel'];

    // Boards of the bare-metal Rust No-Std types (Real Time Blocking / Async): esp-hal chip feature,
    // probe-rs chip and Rust target. The C6 core has atomics, so its target is `imac`.
    static RUST_NOSTD_BOARDS = {
        'ESP32-C3': { label: 'ESP32-C3 (ESP32-C3-DevKitC-RUST-1)', chip: 'esp32c3', target: 'riscv32imc-unknown-none-elf' },
        'ESP32-C6': { label: 'ESP32-C6 (ESP32-C6-DevKitC-1 / DevKitM-1)', chip: 'esp32c6', target: 'riscv32imac-unknown-none-elf' }
    };
    static DEFAULT_BOARD = 'ESP32-C3';

    // Run modes of the bare-metal Rust No-Std types => label of the Run button
    static RUN_MODES = { Compile: 'Run Compile', Flash: 'Run Flash', Simulation: 'Run Simulation' };
    static DEFAULT_RUN_MODE = 'Simulation';

    // Texts of the result modal for each run mode
    static RUN_MODE_TEXTS = {
        Compile: {
            noun: 'compilation', progress: 'Compilation in progress...', output: 'Compilation Output:',
            success: 'Compilation completed successfully!', failed: 'Compilation failed!'
        },
        Flash: {
            noun: 'flash', progress: 'Build and flash in progress...', output: 'Build and Flash Output:',
            success: 'Flash completed successfully! The program is running on the board.', failed: 'Flash failed!'
        },
        Simulation: {
            noun: 'simulation', progress: 'Simulation in progress...', output: 'Simulation Output:',
            success: 'Simulation completed successfully!', failed: 'Simulation failed!'
        }
    };

    // Private Attributes
    #diagram = null;
    #diagramManager = null;
    #currentData = null;
    #currentCode = null;
    #codeEditor = null; // Instancia de CodeMirror
    #modalShouldBeHidden = false; // Flag to control the "Running" modal
    #isUpdatingUI = false; // Flag to prevent event listeners during programmatic UI updates
    #abortController = null; // AbortController for stopping ESP32 monitor
    #isRestarting = false; // Flag to suppress finalize when aborting for a new simulation
    #streamRunMode = 'Simulation'; // Run mode of the stream shown in the result modal

    constructor(diagram, diagramManager = null) {
        this.#diagram = diagram;
        this.#diagramManager = diagramManager;
        this.#currentData = {
            codeLanguage: 'Java',
            className: '',
            description: '',
            typeSimulation: 'Sequential',
            targetBoard: RunSimulation.DEFAULT_BOARD,
            runMode: RunSimulation.DEFAULT_RUN_MODE
        };
        this.#currentCode = null;
        this.#codeEditor = null; // Stores the CodeMirror instance
        this.#initializeRunPanel();
        this.#setupEventListeners();
    }

    // Helper methods for language-specific handling
    #getFileExtension(language) {
        if (language === 'Python') return '.py';
        if (language === 'Rust' || language === 'Rust No-Std') return '.rs';
        return '.java';
    }

    #getEditorMode(language) {
        if (language === 'Python') return 'python';
        if (language === 'Rust' || language === 'Rust No-Std') return 'rust';
        return 'text/x-java';
    }

    #getSimulationFileName(className, language, typeSimulation = 'Sequential') {
        if (language === 'Python') {
            return this.#convertClassNameToSnakeCase(className);
        }
        if (language === 'Rust' || language === 'Rust No-Std') {
            return this.#convertClassNameToSnakeCase(className);
        }
        // Java: use className as-is, no automatic suffix
        return className;
    }

    #initializeRunPanel() {
        // The HTML is already in modeling_structure.php, we just need to initialize
        this.#updateSimulationTypeOptions('Java'); // Initialize with Java by default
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

        // Clear existing options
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
            
            // Add Real Time ESP32-C3-DevKitC-RUST option
            const rtEsp32Option = document.createElement('option');
            rtEsp32Option.value = 'Real Time ESP32-C3';
            rtEsp32Option.textContent = 'Real Time ESP32-C3-DevKitC-RUST-1 WS2812';
            typeSimulationSelect.appendChild(rtEsp32Option);
            
            simulationTypeHelp.textContent = 'Sequential, Real Time and Real Time ESP32-C3-DevKitC-RUST simulation types are available for Rust.';
        } else if (codeLanguage === 'Rust No-Std') {
            // Add Real Time No-Std option (blocking busy-wait)
            const rtBlockingOption = document.createElement('option');
            rtBlockingOption.value = 'Real Time Blocking';
            rtBlockingOption.textContent = 'Real Time Blocking (busy-wait)';
            typeSimulationSelect.appendChild(rtBlockingOption);
            
            // Add Real Time No-Std Async option (Embassy async)
            const rtAsyncOption = document.createElement('option');
            rtAsyncOption.value = 'Real Time Async';
            rtAsyncOption.textContent = 'Real Time Async (Embassy)';
            typeSimulationSelect.appendChild(rtAsyncOption);
            
            // Add Real Time Simulation option (SIL on the host PC, no hardware)
            const rtHostOption = document.createElement('option');
            rtHostOption.value = 'Real Time Simulation';
            rtHostOption.textContent = 'Real Time Simulation (Host PC)';
            typeSimulationSelect.appendChild(rtHostOption);
            
            simulationTypeHelp.textContent = 'Real Time Blocking (busy-wait) and Real Time Async (Embassy) run bare-metal on the selected board. Real Time Simulation runs on the host PC and needs no hardware.';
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
        
        // Remove previous listeners to avoid duplicates
        const newSelect = typeSimulationSelect.cloneNode(true);
        typeSimulationSelect.parentNode.replaceChild(newSelect, typeSimulationSelect);
        
        // NOW set the value AFTER cloning and replacing
        const finalSelect = document.getElementById('typeSimulationSelect');
        finalSelect.value = valueToRestore;
        this.#currentData.typeSimulation = valueToRestore;
        this.#updateHardwareOptions();
        
        // Add a listener for changes on the new select
        finalSelect.addEventListener('change', (e) => {
            this.#currentData.typeSimulation = e.target.value;
            this.#updateHardwareOptions();
        });
    }

    #isRustNoStdHardware() {
        return this.#currentData.codeLanguage === 'Rust No-Std'
            && this.#currentData.typeSimulation !== 'Real Time Simulation';
    }

    #boardInfo() {
        return RunSimulation.RUST_NOSTD_BOARDS[this.#currentData.targetBoard]
            || RunSimulation.RUST_NOSTD_BOARDS[RunSimulation.DEFAULT_BOARD];
    }

    #runMode() {
        return this.#isRustNoStdHardware() && RunSimulation.RUN_MODES[this.#currentData.runMode]
            ? this.#currentData.runMode : RunSimulation.DEFAULT_RUN_MODE;
    }

    // Target Board and Run Mode only apply to the bare-metal Rust No-Std types
    #updateHardwareOptions() {
        const hardware = this.#isRustNoStdHardware();
        const group = document.getElementById('targetBoardGroup');
        const select = document.getElementById('targetBoardSelect');
        if (group && select) {
            if (select.options.length === 0) {
                Object.entries(RunSimulation.RUST_NOSTD_BOARDS).forEach(([value, board]) => {
                    const option = document.createElement('option');
                    option.value = value;
                    option.textContent = board.label;
                    select.appendChild(option);
                });
            }
            select.value = RunSimulation.RUST_NOSTD_BOARDS[this.#currentData.targetBoard]
                ? this.#currentData.targetBoard : RunSimulation.DEFAULT_BOARD;
            group.style.display = hardware ? '' : 'none';
        }

        const modeGroup = document.getElementById('runModeGroup');
        const modeSelect = document.getElementById('runModeSelect');
        if (modeGroup && modeSelect) {
            modeSelect.value = RunSimulation.RUN_MODES[this.#currentData.runMode]
                ? this.#currentData.runMode : RunSimulation.DEFAULT_RUN_MODE;
            modeGroup.style.display = hardware ? '' : 'none';
        }

        const runBtn = document.getElementById('runSimulationBtn');
        if (runBtn) runBtn.textContent = RunSimulation.RUN_MODES[this.#runMode()];
    }

    // Project, Code and Run tabs share the language: every combo dispatches `code-language-change`
    #applyCodeLanguage(language) {
        this.#currentData.codeLanguage = language;
        ['codeLanguageSelect', 'project-code-language'].forEach(id => {
            const select = document.getElementById(id);
            if (select) select.value = language;
        });
        this.#updateSimulationTypeOptions(language);
    }

    #setupEventListeners() {
        // Code Language change (Run tab), synchronised with the Project and Code tabs
        const dispatchLanguage = (e) => {
            // Skip if we're updating UI programmatically (e.g., loading from XML)
            if (this.#isUpdatingUI) return;
            document.dispatchEvent(new CustomEvent('code-language-change', { detail: { language: e.target.value } }));
        };
        document.addEventListener('code-language-change', (e) => this.#applyCodeLanguage(e.detail.language));
        document.getElementById('project-code-language')?.addEventListener('change', dispatchLanguage);
        const codeLanguageSelect = document.getElementById('codeLanguageSelect');
        if (codeLanguageSelect) {
            codeLanguageSelect.addEventListener('change', dispatchLanguage);
        } else {
            console.error('RunSimulation: codeLanguageSelect not found');
        }

        document.getElementById('targetBoardSelect')?.addEventListener('change', (e) => {
            this.#currentData.targetBoard = e.target.value;
        });

        document.getElementById('runModeSelect')?.addEventListener('change', (e) => {
            this.#currentData.runMode = e.target.value;
            this.#updateHardwareOptions();
        });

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

        // Buttons of the Handler tab
        document.addEventListener('handler-file-action', event => {
            this.#handleHandlerFileAction(event.detail.action, event.detail.name);
        });

        // Listen for diagram changes
        this.#setupDiagramListeners();
    }

    #setupDiagramListeners() {
        // Listener to clear the CodeMirror editor when the modal closes
        const codeModal = document.getElementById('codeViewSimulationModal');
        if (codeModal) {
            codeModal.addEventListener('hidden.bs.modal', () => {
                if (this.#codeEditor) {
                    this.#codeEditor = null;
                    // Clear the container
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
            // Get the project folder
            const subfolder = this.#diagram.getProjectCodeFolder();
            
            // For Rust, read from src/ subdirectory
            let fileToRead = fileName;
            if (this.#currentData.codeLanguage === 'Rust No-Std') {
                fileToRead = `src/bin/${fileName}`;
            } else if (this.#currentData.codeLanguage === 'Rust') {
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

    // Shows the code editing modal; `savePath` (relative to the project folder) overrides the main file path
    #showEditCodeModal(code, fileName, savePath = null) {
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
                this.#saveEditedCode(fileName, savePath);
            });
        }
    }

    // Saves the edited code
    async #saveEditedCode(fileName, savePath = null) {
        if (!this.#codeEditor) return;
        
        const content = this.#codeEditor.getValue();
        
        // Get the project folder
        const subfolder = this.#diagram.getProjectCodeFolder();
        
        // For Rust, save to src/ subdirectory
        let fileToSave = fileName;
        if (savePath) {
            fileToSave = savePath;
        } else if (this.#currentData.codeLanguage === 'Rust No-Std') {
            fileToSave = `src/bin/${fileName}`;
        } else if (this.#currentData.codeLanguage === 'Rust') {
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
        const targetBoardSelect = document.getElementById('targetBoardSelect');
        if (targetBoardSelect?.value) {
            this.#currentData.targetBoard = targetBoardSelect.value;
        }
        const runModeSelect = document.getElementById('runModeSelect');
        if (runModeSelect?.value) {
            this.#currentData.runMode = runModeSelect.value;
        }
    }

    #generateCode() {
        if (this.#currentData.codeLanguage === 'Java') {
            return this.#generateJavaCode();
        } else if (this.#currentData.codeLanguage === 'Python') {
            return this.#generatePythonCode();
        } else if (this.#currentData.codeLanguage === 'Rust') {
            if (this.#currentData.typeSimulation === 'Real Time ESP32-C3') {
                return this.#generateRustEsp32RtCode();
            }
            return this.#generateRustCode();
        } else if (this.#currentData.codeLanguage === 'Rust No-Std') {
            if (this.#currentData.typeSimulation === 'Real Time Simulation') {
                return this.#generateRustHostCode();
            }
            return this.#generateRustNoStdCode();
        }
    }

    #generateJavaCode() {
        // Get instances and couplings from the Coupled diagram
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

        const javaExt = this.#javaInterface();
        if (javaExt.fields) {
            imports = imports.replace('import xdevs.core.modeling.Coupled;', 'import xdevs.core.modeling.Coupled;\nimport xdevs.core.modeling.Port;');
        }

        // Generate constructor body
        let constructorBody = `        super(name);

`;
        constructorBody += javaExt.addPorts;

        // Create component instances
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
        constructorBody += javaExt.couplings;

        // Generate coordinator line based on simulation type
        const coordinatorLine = this.#currentData.typeSimulation === 'Parallel' 
            ? `CoordinatorParallel coordinator = new CoordinatorParallel(${this.#toLowerCamelCase(this.#currentData.className)});`
            : `Coordinator coordinator = new Coordinator(${this.#toLowerCamelCase(this.#currentData.className)});`;

        return `${imports}${descriptionComment}public class ${this.#currentData.className} extends Coupled {

${javaExt.fields}    public ${this.#currentData.className}(String name) {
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
        // Get instances and couplings from the Coupled diagram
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
            // Use a Set to avoid duplicate imports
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
        const pyExt = this.#pythonInterface();
        constructorBody += pyExt.addPorts;
        if (pyExt.addPorts) {
            imports = imports.replace('from xdevs.models import Coupled\n', 'from xdevs.models import Coupled, Port\n');
        }

        // Create component instances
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
        constructorBody += pyExt.couplings;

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

        // Rust variable/component name for each diagram instance name
        const rustNames = new Map();
        instances.forEach(inst => {
            rustNames.set(inst.instanceName, this.#toRustInstanceName(inst.instanceName, inst.atomicModelName));
        });
        const toRustName = (instanceName) => rustNames.get(instanceName) || this.#convertClassNameToSnakeCase(instanceName);
        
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
        
        const stdExt = this.#rustStdInterface(toRustName);
        implBlock += `) -> Self {\n`;
        implBlock += `        let mut coupled = Coupled::new(name);\n\n`;
        implBlock += stdExt.ports;
        
        // Create component instances
        if (instances.length > 0) {
            implBlock += `        // Important! Complete parameters for each of the following constructors:\n`;
            instances.forEach(inst => {
                const snake_name = toRustName(inst.instanceName);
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
                const snake_name = toRustName(inst.instanceName);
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
                    
                    implBlock += `        coupled.add_ic("${toRustName(sourceInst)}", "${sourcePort}", "${toRustName(targetInst)}", "${targetPort}");\n`;
                }
            });
        }
        implBlock += stdExt.couplings;
        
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

    #generateRustEsp32RtCode() {
        // Get instances and couplings from Coupled diagram
        const instances = this.#getInstancesFromCoupledDiagram();
        const couplings = this.#getCouplingsFromCoupledDiagram();
        const structName = this.#currentData.className;
        
        const rustNames = new Map();
        instances.forEach(inst => {
            rustNames.set(inst.instanceName, this.#toRustInstanceName(inst.instanceName, inst.atomicModelName));
        });
        const toRustName = (name) => rustNames.get(name) || this.#convertClassNameToSnakeCase(name);
        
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
        
        // Generate imports
        let imports = `use xdevs::{impl_coupled, modeling::Coupled};\n\n`;
        
        // Generate pub mod declarations
        let pubMods = 'pub mod hardware;\npub mod rt;\n';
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
        
        // Generate Coupled struct
        let structDef = `pub struct ${structName} {\n`;
        structDef += `    coupled: Coupled,\n`;
        structDef += `}\n\n`;
        
        // Generate impl block with constructor
        let implBlock = `impl ${structName} {\n`;
        implBlock += `    /// Creates the coupled system with configurable parameters.\n`;
        implBlock += `    pub fn new(name: &str`;
        
        // Add constructor parameters from instances
        if (instances.length > 0) {
            instances.forEach(inst => {
                if (inst.constructorParams && inst.constructorParams.trim() !== '') {
                    implBlock += ` /* , TODO: add parameters */`;
                }
            });
        }
        
        const stdExt = this.#rustStdInterface(toRustName);
        implBlock += `) -> Self {\n`;
        implBlock += `        let mut coupled = Coupled::new(name);\n\n`;
        implBlock += stdExt.ports;
        
        // Create component instances
        if (instances.length > 0) {
            implBlock += `        // Important! Complete parameters for each of the following constructors:\n`;
            instances.forEach(inst => {
                const snake_name = toRustName(inst.instanceName);
                let constructorCall = `${inst.atomicModelName}::new("${snake_name}"`;
                if (inst.constructorParams && inst.constructorParams.trim() !== '') {
                    constructorCall += ` /* , ${inst.constructorParams} */`;
                }
                constructorCall += `)`;
                implBlock += `        let ${snake_name} = ${constructorCall};\n`;
            });
            
            implBlock += `\n`;
            instances.forEach(inst => {
                const snake_name = toRustName(inst.instanceName);
                implBlock += `        coupled.add_component(Box::new(${snake_name}));\n`;
            });
        } else {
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
            implBlock += `\n        // Internal couplings\n`;
            couplings.forEach(coupling => {
                const parts = coupling.split(',').map(p => p.trim());
                if (parts.length === 2) {
                    const [sourcePart, targetPart] = parts;
                    const [sourceInst, sourcePort] = sourcePart.split('.').map(p => p.trim());
                    const [targetInst, targetPort] = targetPart.split('.').map(p => p.trim());
                    implBlock += `        coupled.add_ic("${toRustName(sourceInst)}", "${sourcePort}", "${toRustName(targetInst)}", "${targetPort}");\n`;
                }
            });
        }
        implBlock += stdExt.couplings;
        
        implBlock += `\n        Self { coupled }\n`;
        implBlock += `    }\n`;
        implBlock += `}\n\n`;
        
        // impl_coupled! macro
        let macroCall = `impl_coupled!(${structName});\n\n`;
        
        // Generate main function for ESP32
        let mainFn = `fn main() -> anyhow::Result<()> {\n`;
        mainFn += `    // Initialize the ESP-IDF runtime (logger, allocator, etc.)\n`;
        mainFn += `    esp_idf_svc::sys::link_patches();\n`;
        mainFn += `    esp_idf_svc::log::EspLogger::initialize_default();\n\n`;
        mainFn += `    log::info!("=== xDEVS RT simulation: ${structName} ===");\n`;
        mainFn += `    log::info!("Initializing hardware...");\n\n`;
        mainFn += `    // Initialize hardware\n`;
        mainFn += `    hardware::init_hardware()?;\n\n`;
        mainFn += `    // Simulation parameters (configurable)\n`;
        mainFn += `    let time_scale = 1.0;          // 1.0 = real time\n\n`;
        mainFn += `    log::info!("Parameters:");\n`;
        mainFn += `    log::info!("  Time scale: {time_scale}x");\n\n`;
        mainFn += `    // Create the coupled DEVS model\n`;
        mainFn += `    // TODO: Complete constructor parameters\n`;
        mainFn += `    let system = ${structName}::new(\n`;
        mainFn += `        "${this.#convertClassNameToSnakeCase(structName)}",\n`;
        mainFn += `    );\n`;
        mainFn += `    let coupled: Coupled = system.into();\n\n`;
        mainFn += `    // Create a simple RT coordinator (uses std::thread::sleep instead of tokio)\n`;
        mainFn += `    let mut simulator = rt::SimpleRtCoordinator::new(coupled, time_scale);\n\n`;
        mainFn += `    // Run the simulation\n`;
        mainFn += `    log::info!("Starting simulation loop...");\n`;
        mainFn += `    simulator.simulate(f64::INFINITY);\n\n`;
        mainFn += `    Ok(())\n`;
        mainFn += `}\n`;
        
        return `${descriptionComment}${imports}${pubMods}${pubUses}${structDef}${implBlock}${macroCall}${mainFn}`;
    }

    // Real Time Simulation: same DEVS model as the bare-metal types, but runs on the host,
    // so there is no no_std header, no hardware setup and no panic handler.
    #generateRustHostCode() {
        const instances = this.#getInstancesFromCoupledDiagram();
        const couplings = this.#getCouplingsFromCoupledDiagram();
        const structName = this.#currentData.className;

        const rustNames = new Map();
        instances.forEach(inst => {
            rustNames.set(inst.instanceName, this.#toRustInstanceName(inst.instanceName, inst.atomicModelName));
        });
        const toRustName = (name) => rustNames.get(name) || this.#convertClassNameToSnakeCase(name);

        let descriptionComment = '';
        if (this.#currentData.description && this.#currentData.description.trim() !== '') {
            descriptionComment = `//! ${this.#currentData.description.split('\n').join('\n//! ')}\n\n`;
        }

        const uniqueModels = new Set();
        if (instances.length > 0) {
            instances.forEach(inst => uniqueModels.add(inst.atomicModelName));
        } else {
            this.#getAtomicModelsFromDiagram().forEach(model => uniqueModels.add(model.name));
        }

        let modules = `// ------------------ Modules ------------------\n`;
        Array.from(uniqueModels).forEach(modelName => {
            const snakeName = this.#convertClassNameToSnakeCase(modelName);
            modules += `#[path = "../${snakeName}.rs"]\nmod ${snakeName};\n`;
        });
        this.#rustLocalModules(uniqueModels).forEach(name => {
            modules += `#[path = "../${name}.rs"]\nmod ${name};\n`;
        });
        const handlers = this.#rustNoStdHandlers();
        if (handlers.isActive()) modules += `\n${handlers.modules().trimEnd()}\n`;
        modules += `\n// ------------------ Coupled DEVS model ------------------\n\n`;

        const nsExt = this.#rustNoStdInterface(toRustName);
        let componentMacro = `${nsExt.imports}xdevs::component!(\n`;
        componentMacro += `    ident = ${structName},\n`;
        componentMacro += nsExt.ports;
        componentMacro += `    components = {\n`;

        const componentNames = [];
        if (instances.length > 0) {
            instances.forEach(inst => {
                const instName = toRustName(inst.instanceName);
                const modelModule = this.#convertClassNameToSnakeCase(inst.atomicModelName);
                componentNames.push(instName);
                componentMacro += `        ${instName}: ${modelModule}::${inst.atomicModelName},\n`;
            });
        } else {
            this.#getAtomicModelsFromDiagram().forEach(model => {
                const snakeName = this.#convertClassNameToSnakeCase(model.name);
                componentNames.push(snakeName);
                componentMacro += `        ${snakeName}: ${snakeName}::${model.name},\n`;
            });
        }
        componentMacro += `    },\n`;

        if (couplings.length > 0 || nsExt.hasCouplings) {
            componentMacro += `    couplings = {\n`;
            componentMacro += nsExt.eic;
            couplings.forEach(coupling => {
                const parts = coupling.split(',').map(p => p.trim());
                if (parts.length !== 2) return;
                const [sourceInst, sourcePort] = parts[0].split('.').map(p => p.trim());
                const [targetInst, targetPort] = parts[1].split('.').map(p => p.trim());
                componentMacro += `        ${toRustName(sourceInst)}.${sourcePort} -> ${toRustName(targetInst)}.${targetPort},\n`;
            });
            componentMacro += nsExt.eoc;
            componentMacro += `    }\n`;
        }
        componentMacro += `);\n\n`;

        // Everything inside main is commented out so the generated project compiles as-is
        let mainFn = `// ------------------ Main ------------------\n\n`;
        mainFn += `// use xdevs::simulator::{Config, Simulator};\n\n`;
        mainFn += `fn main() {\n`;
        mainFn += `    // TODO: Configure simulation parameters\n`;
        mainFn += `    // let total_time = 100.0;\n`;
        mainFn += `    // let time_scale = 1.0;\n\n`;
        mainFn += handlers.initLines();
        mainFn += `    // ------------------ DEVS Models ------------------\n\n`;
        mainFn += `    // Important! Complete parameters for each of the following constructors:\n`;

        if (instances.length > 0) {
            instances.forEach(inst => {
                const instName = toRustName(inst.instanceName);
                const modelModule = this.#convertClassNameToSnakeCase(inst.atomicModelName);
                mainFn += `    // let ${instName} = ${modelModule}::${inst.atomicModelName}::new(${modelModule}::${inst.atomicModelName}State::new(/* ... */));\n`;
            });
        } else {
            this.#getAtomicModelsFromDiagram().forEach(model => {
                const snakeName = this.#convertClassNameToSnakeCase(model.name);
                mainFn += `    // let ${snakeName} = ${snakeName}::${model.name}::new(${snakeName}::${model.name}State::new(/* ... */));\n`;
            });
        }

        mainFn += `\n    // The component order decides the tie-break between simultaneous events\n`;
        mainFn += `    // let coupled_model = ${structName}::new(${componentNames.join(', ')});\n\n`;
        mainFn += `    // ------------------ Simulation ------------------\n\n`;
        mainFn += `    // let mut simulator = Simulator::new(coupled_model);\n`;
        mainFn += `    // let sim_config = Config::new(0.0, total_time, time_scale, None);\n\n`;
        if (handlers.isActive()) {
            mainFn += `    // Real-time simulation on the host with the Input/Output Handlers\n`;
            handlers.simulationLines(['xdevs::simulator::std::sleep(&sim_config)']).forEach(line => {
                mainFn += line ? `    // ${line}\n` : `\n`;
            });
            mainFn += `}\n`;
            return `${descriptionComment}${modules}${componentMacro}${mainFn}`;
        }
        mainFn += `    // Real-time simulation with a blocking wait on the host\n`;
        mainFn += `    // simulator.simulate_rt(\n`;
        mainFn += `    //     &sim_config,\n`;
        mainFn += `    //     xdevs::simulator::std::sleep(&sim_config),\n`;
        mainFn += `    //     |_| {},\n`;
        mainFn += `    // );\n`;
        mainFn += `}\n`;

        return `${descriptionComment}${modules}${componentMacro}${mainFn}`;
    }

    #generateRustNoStdCode() {
        // Get instances and couplings from Coupled diagram
        const instances = this.#getInstancesFromCoupledDiagram();
        const couplings = this.#getCouplingsFromCoupledDiagram();
        const structName = this.#currentData.className;
        const isAsync = this.#currentData.typeSimulation === 'Real Time Async';
        
        const rustNames = new Map();
        instances.forEach(inst => {
            rustNames.set(inst.instanceName, this.#toRustInstanceName(inst.instanceName, inst.atomicModelName));
        });
        const toRustName = (name) => rustNames.get(name) || this.#convertClassNameToSnakeCase(name);
        
        // Generate description comment if exists
        let descriptionComment = '';
        if (this.#currentData.description && this.#currentData.description.trim() !== '') {
            const descLines = this.#currentData.description.split('\n');
            descriptionComment = '//! ';
            descriptionComment += descLines.join('\n//! ');
            descriptionComment += '\n\n';
        }
        
        // Generate no_std header
        let header = `#![no_std]\n#![no_main]\n#![deny(clippy::large_stack_frames)]\n\n`;
        
        // Generate module includes via #[path = "..."]
        let modules = '';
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
        
        // Add hardware module
        modules += `// ------------------ Modules ------------------\n`;
        modules += `#[path = "../hardware.rs"]\nmod hardware;\n`;
        
        Array.from(uniqueModels).forEach(modelName => {
            const snake_name = this.#convertClassNameToSnakeCase(modelName);
            modules += `#[path = "../${snake_name}.rs"]\nmod ${snake_name};\n`;
        });
        this.#rustLocalModules(uniqueModels).forEach(name => {
            modules += `#[path = "../${name}.rs"]\nmod ${name};\n`;
        });
        
        modules += `\n`;
        const handlers = this.#rustNoStdHandlers();
        modules += handlers.modules();
        
        // Generate coupled model using xdevs::component! macro
        modules += `// ------------------ Coupled DEVS model ------------------\n\n`;
        
        const nsExt = this.#rustNoStdInterface(toRustName);
        let componentMacro = `${nsExt.imports}xdevs::component!(\n`;
        componentMacro += `    ident = ${structName},\n`;
        componentMacro += nsExt.ports;
        componentMacro += `    components = {\n`;
        
        if (instances.length > 0) {
            instances.forEach(inst => {
                const instName = toRustName(inst.instanceName);
                const modelModule = this.#convertClassNameToSnakeCase(inst.atomicModelName);
                componentMacro += `        ${instName}: ${modelModule}::${inst.atomicModelName},\n`;
            });
        } else {
            const atomicModels = this.#getAtomicModelsFromDiagram();
            atomicModels.forEach(model => {
                const snake_name = this.#convertClassNameToSnakeCase(model.name);
                componentMacro += `        ${snake_name}: ${snake_name}::${model.name},\n`;
            });
        }
        componentMacro += `    },\n`;
        
        // Couplings
        if (couplings.length > 0 || nsExt.hasCouplings) {
            componentMacro += `    couplings = {\n`;
            componentMacro += nsExt.eic;
            couplings.forEach(coupling => {
                const parts = coupling.split(',').map(p => p.trim());
                if (parts.length === 2) {
                    const [sourcePart, targetPart] = parts;
                    const [sourceInst, sourcePort] = sourcePart.split('.').map(p => p.trim());
                    const [targetInst, targetPort] = targetPart.split('.').map(p => p.trim());
                    const srcSnake = toRustName(sourceInst);
                    const tgtSnake = toRustName(targetInst);
                    componentMacro += `        ${srcSnake}.${sourcePort} -> ${tgtSnake}.${targetPort},\n`;
                }
            });
            componentMacro += nsExt.eoc;
            componentMacro += `    }\n`;
        }
        componentMacro += `);\n\n`;
        
        // Generate imports section (after coupled, before main)
        let imports = `// ------------------ Main ------------------\n\n`;
        if (isAsync) {
            imports += `use embassy_executor::Spawner;\n`;
            imports += `use embassy_time::{Duration, Timer};\n`;
        }
        imports += `use esp_hal::clock::CpuClock;\n`;
        imports += `use esp_hal::time::Rate;\n`;
        imports += `use esp_hal::timer::timg::TimerGroup;\n`;
        if (!isAsync) {
            imports += `use esp_hal::time::Instant;\n`;
        }
        imports += `use rtt_target::rprintln;\n`;
        imports += `\n`;
        
        // Panic handler and boot macro
        let bootSection = `#[panic_handler]\n`;
        bootSection += `fn panic(panic_info: &core::panic::PanicInfo) -> ! {\n`;
        bootSection += `    rprintln!("{}", panic_info);\n`;
        bootSection += `    loop {}\n`;
        bootSection += `}\n\n`;
        bootSection += `esp_bootloader_esp_idf::esp_app_desc!();\n\n`;
        
        // Simulation time constant
        let simConfig = `const SIM_TIME: f64 = f64::INFINITY;\n\n`;
        
        // Generate main function based on simulation type
        let mainFn = '';
        
        if (isAsync) {
            mainFn += `#[allow(clippy::large_stack_frames)]\n`;
            mainFn += `#[esp_rtos::main]\n`;
            mainFn += `async fn main(_spawner: Spawner) -> ! {\n`;
        } else {
            mainFn += `#[allow(clippy::large_stack_frames)]\n`;
            mainFn += `#[esp_hal::main]\n`;
            mainFn += `fn main() -> ! {\n`;
        }
        
        mainFn += `    rtt_target::rtt_init_print!();\n\n`;
        mainFn += `    let config = esp_hal::Config::default().with_cpu_clock(CpuClock::max());\n`;
        mainFn += `    let peripherals = esp_hal::init(config);\n\n`;
        
        // Runtime initialization (needed for both blocking and async)
        mainFn += `    // Initialize timer and runtime\n`;
        mainFn += `    let timg0 = TimerGroup::new(peripherals.TIMG0);\n`;
        mainFn += `    let sw_interrupt =\n`;
        mainFn += `        esp_hal::interrupt::software::SoftwareInterruptControl::new(peripherals.SW_INTERRUPT);\n`;
        mainFn += `    esp_rtos::start(timg0.timer0, sw_interrupt.software_interrupt0);\n\n`;
        
        mainFn += `    rprintln!("=== xDEVS No-Std Simulation: ${structName} ===");\n\n`;
        
        // Hardware initialization section
        mainFn += `    // ------------------ Hardware initialization ------------------\n\n`;
        mainFn += `    // TODO: Initialize hardware peripherals needed by your components\n`;
        mainFn += `    // Examples:\n`;
        mainFn += `    //   let i2c = esp_hal::i2c::master::I2c::new(peripherals.I2C0, config)\n`;
        mainFn += `    //       .unwrap().with_sda(peripherals.GPIO10).with_scl(peripherals.GPIO8);\n`;
        mainFn += `    //   let rmt = esp_hal::rmt::Rmt::new(peripherals.RMT, Rate::from_mhz(80)).unwrap();\n`;
        mainFn += `    //   let channel = rmt.channel0.configure_tx(&TxChannelConfig::default()).unwrap();\n\n`;
        mainFn += handlers.initLines();
        
        // DEVS models section
        mainFn += `    // ------------------ DEVS Models ------------------\n\n`;
        mainFn += `    // TODO: Create atomic component instances\n`;
        
        // Add component instantiation comments based on actual diagram models
        if (instances.length > 0) {
            instances.forEach(inst => {
                const instName = toRustName(inst.instanceName);
                const modelModule = this.#convertClassNameToSnakeCase(inst.atomicModelName);
                mainFn += `    // let ${instName}_model = ${modelModule}::${inst.atomicModelName}::new(${modelModule}::${inst.atomicModelName}State { /* fields */ });\n`;
            });
        } else {
            const atomicModels = this.#getAtomicModelsFromDiagram();
            atomicModels.forEach(model => {
                const snake_name = this.#convertClassNameToSnakeCase(model.name);
                mainFn += `    // let ${snake_name}_model = ${snake_name}::${model.name}::new(${snake_name}::${model.name}State { /* fields */ });\n`;
            });
        }
        
        mainFn += `\n`;
        mainFn += `    // Create the coupled model\n`;
        mainFn += `    // let coupled_model = ${structName}::new(\n`;
        
        if (instances.length > 0) {
            instances.forEach(inst => {
                mainFn += `    //     ${toRustName(inst.instanceName)}_model,\n`;
            });
        } else {
            const atomicModels = this.#getAtomicModelsFromDiagram();
            atomicModels.forEach(model => {
                const snake_name = this.#convertClassNameToSnakeCase(model.name);
                mainFn += `    //     ${snake_name}_model,\n`;
            });
        }
        mainFn += `    // );\n\n`;
        
        // Simulation execution
        mainFn += `    // ------------------ Simulation ------------------\n\n`;
        mainFn += `    // let mut simulator = xdevs::simulator::Simulator::new(coupled_model);\n`;
        mainFn += `    // let sim_config = xdevs::simulator::Config::new(0.0, SIM_TIME, 1.0, None);\n\n`;
        mainFn += `    // rprintln!("Starting simulation...");\n\n`;
        
        if (handlers.isActive()) {
            const defaultInput = isAsync
                ? ['xdevs::simulator::embassy::SleepAsync::new()']
                : ['|t, t_until, _| {',
                    '    let t_wait = if t_until > t { t_until - t } else { 0.0 };',
                    '    let now = Instant::now();',
                    '    while now.elapsed().as_millis() < (t_wait * 1000.0) as u64 {}',
                    '    t_until',
                    '}'];
            mainFn += isAsync
                ? `    // Real-time async simulation (Embassy) with the Input/Output Handlers\n`
                : `    // Real-time blocking simulation (busy-wait) with the Input/Output Handlers\n`;
            handlers.simulationLines(defaultInput).forEach(line => {
                mainFn += line ? `    // ${line}\n` : `\n`;
            });
            mainFn += `\n    // rprintln!("Simulation finished!");\n\n`;
            if (isAsync) {
                mainFn += `    loop {\n`;
                mainFn += `        Timer::after(Duration::from_secs(1)).await;\n`;
                mainFn += `    }\n`;
            } else {
                mainFn += `    loop {\n`;
                mainFn += `        let now = Instant::now();\n`;
                mainFn += `        while now.elapsed().as_millis() < 5000 {}\n`;
                mainFn += `    }\n`;
            }
        } else if (isAsync) {
            mainFn += `    // Real-time async simulation (Embassy)\n`;
            mainFn += `    // simulator\n`;
            mainFn += `    //     .simulate_rt_async(\n`;
            mainFn += `    //         &sim_config,\n`;
            mainFn += `    //         xdevs::simulator::embassy::SleepAsync::new(),\n`;
            mainFn += `    //         |_| {},\n`;
            mainFn += `    //     )\n`;
            mainFn += `    //     .await;\n\n`;
            mainFn += `    // rprintln!("Simulation finished!");\n\n`;
            mainFn += `    loop {\n`;
            mainFn += `        Timer::after(Duration::from_secs(1)).await;\n`;
            mainFn += `    }\n`;
        } else {
            mainFn += `    // Real-time blocking simulation (busy-wait)\n`;
            mainFn += `    // simulator.simulate_rt(\n`;
            mainFn += `    //     &sim_config,\n`;
            mainFn += `    //     |t, t_until, _| {\n`;
            mainFn += `    //         let t_wait = if t_until > t { t_until - t } else { 0.0 };\n`;
            mainFn += `    //         let now = Instant::now();\n`;
            mainFn += `    //         while now.elapsed().as_millis() < (t_wait * 1000.0) as u64 {}\n`;
            mainFn += `    //         t_until\n`;
            mainFn += `    //     },\n`;
            mainFn += `    //     |_| {},\n`;
            mainFn += `    // );\n\n`;
            mainFn += `    // rprintln!("Simulation finished!");\n\n`;
            mainFn += `    loop {\n`;
            mainFn += `        let now = Instant::now();\n`;
            mainFn += `        while now.elapsed().as_millis() < 5000 {}\n`;
            mainFn += `    }\n`;
        }
        
        mainFn += `}\n`;
        
        return `${descriptionComment}${header}${modules}${componentMacro}${imports}${bootSection}${simConfig}${mainFn}`;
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

    // Converts an instance name to Rust snake_case using the model class name as reference,
    // so an instance named "lightsensor" of class LightSensor becomes "light_sensor"
    #toRustInstanceName(instanceName, modelName) {
        if (!instanceName) return '';

        if (/[A-Z_]/.test(instanceName)) {
            return this.#convertClassNameToSnakeCase(instanceName);
        }

        if (modelName) {
            const lowerModel = modelName.toLowerCase();
            if (instanceName.toLowerCase().startsWith(lowerModel)) {
                const suffix = instanceName.slice(lowerModel.length);
                const snakeModel = this.#convertClassNameToSnakeCase(modelName);
                return suffix ? `${snakeModel}_${suffix}` : snakeModel;
            }
        }

        return instanceName;
    }

    #toLowerCamelCase(className) {
        // Convert PascalCase to lowerCamelCase for Java variable names
        return className.charAt(0).toLowerCase() + className.slice(1);
    }

    async #saveCodeToFile() {
        const baseName = this.#getSimulationFileName(
            this.#currentData.className,
            this.#currentData.codeLanguage,
            this.#currentData.typeSimulation
        );
        const fileName = baseName + this.#getFileExtension(this.#currentData.codeLanguage);

        // Get the project folder
        const subfolder = this.#diagram.getProjectCodeFolder();

        // For Rust, we need to save the main file in src/ subdirectory
        let fileToSave = fileName;
        let folderToUse = subfolder;
        
        if (this.#currentData.codeLanguage === 'Rust No-Std') {
            // Save main file in src/bin/ subdirectory for no_std binary targets
            fileToSave = `src/bin/${fileName}`;
        } else if (this.#currentData.codeLanguage === 'Rust') {
            // Save main file in src/ subdirectory
            fileToSave = `src/${fileName}`;
        }

        // Modules added by hand to the main file are only visible before it gets overwritten
        const isRust = this.#currentData.codeLanguage === 'Rust' || this.#currentData.codeLanguage === 'Rust No-Std';
        const previousMainSource = isRust ? await this.#readProjectFile(fileToSave, folderToUse) : null;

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
                if (this.#currentData.codeLanguage === 'Rust' || this.#currentData.codeLanguage === 'Rust No-Std') {
                    return this.#saveCargoToml(subfolder, baseName, previousMainSource)
                        .then(() => {
                            // For ESP32, also generate .cargo/config.toml, build.rs, sdkconfig.defaults
                            if (this.#currentData.typeSimulation === 'Real Time ESP32-C3') {
                                return this.#saveEsp32ProjectFiles(subfolder);
                            }
                            // For Rust No-Std, also generate project support files
                            if (this.#currentData.codeLanguage === 'Rust No-Std'
                                && this.#currentData.typeSimulation !== 'Real Time Simulation') {
                                return this.#saveRustNoStdProjectFiles(subfolder);
                            }
                            return Promise.resolve(data);
                        });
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

    async #generateCargoToml(projectName, mainFileName, existingContent = null, previousMainSource = null) {
        const isRealTime = this.#currentData.typeSimulation === 'Real Time';
        const isEsp32Rt = this.#currentData.typeSimulation === 'Real Time ESP32-C3';
        const isRustNoStd = this.#currentData.codeLanguage === 'Rust No-Std';
        const isRustNoStdAsync = this.#currentData.typeSimulation === 'Real Time Async';
        const isRustNoStdHost = this.#currentData.typeSimulation === 'Real Time Simulation';

        const extraDeps = await this.#buildExtraDependencies(existingContent, previousMainSource);
        
        if (isRustNoStd) {
            // Rust No-Std: bare-metal ESP32 (selected board) with xdevs-no-std
            const chip = this.#boardInfo().chip;
            let deps = '';
            
            if (isRustNoStdHost) {
                deps = `xdevs-no-std = { version = "=0.3.0", features = ["std"] }`;
            } else if (isRustNoStdAsync) {
                deps = `esp-hal = { version = "~1.1.0", features = ["${chip}", "unstable"] }
esp-rtos = { version = "0.3.0", features = ["embassy", "${chip}"] }
esp-bootloader-esp-idf = { version = "0.5.0", features = ["${chip}"] }
embassy-executor = { version = "0.10.0" }
embassy-time = "0.5.0"
rtt-target = "0.6.2"
critical-section = "1.2.0"
static_cell = "2.1.1"
xdevs-no-std = { version = "=0.3.0", features = ["embassy"] }`;
            } else {
                deps = `esp-hal = { version = "~1.1.0", features = ["${chip}", "unstable"] }
esp-rtos = { version = "0.3.0", features = ["${chip}"] }
esp-bootloader-esp-idf = { version = "0.5.0", features = ["${chip}"] }
rtt-target = "0.6.2"
critical-section = "1.2.0"
static_cell = "2.1.1"
xdevs-no-std = "=0.3.0"`;
            }
            
            let bins = '';
            if (isRustNoStdAsync) {
                bins = `[[bin]]
name = "${mainFileName.replace('.rs', '')}"
path = "src/bin/${mainFileName}"`;
            } else {
                bins = `[[bin]]
name = "${mainFileName.replace('.rs', '')}"
path = "src/bin/${mainFileName}"`;
            }
            
            return `[package]
edition = "2024"
name = "${projectName}"
rust-version = "1.88"
version = "0.1.0"

${bins}

[dependencies]
${deps}${extraDeps}

[profile.dev]
opt-level = "s"

[profile.release]
codegen-units = 1
debug = 2
lto = 'fat'
opt-level = 's'
`;
        } else if (isEsp32Rt) {
            return `[package]
name = "${projectName}"
version = "0.1.0"
edition = "2021"

[[bin]]
name = "${projectName}"
path = "src/${mainFileName}"

[dependencies]
esp-idf-svc = { version = "0.52", features = ["binstart"] }
esp-idf-hal = { version = "0.46", features = ["rmt-legacy"] }
esp-idf-sys = { version = "0.37", features = ["binstart"] }
log = "0.4"
anyhow = "1"
xdevs = "=0.4.0"${extraDeps}

[build-dependencies]
embuild = { version = "0.33", features = ["espidf"] }

[profile.release]
opt-level = "s"

[profile.dev]
debug = true
opt-level = "z"
`;
        } else if (isRealTime) {
            return `[package]
name = "${projectName}"
version = "0.1.0"
edition = "2021"

[[bin]]
name = "${projectName}"
path = "src/${mainFileName}"

[dependencies]
xdevs = { version = "=0.4.0", features = ["rt"] }
tokio = { version = "1", features = ["full"] }
tracing = "0.1"
tracing-subscriber = "0.3"${extraDeps}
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
xdevs = "=0.4.0"${extraDeps}
`;
        }
    }

    // Rust module names already provided by each project template, so they are never re-added
    #getRustBaseDependencyKeys() {
        const isRealTime = this.#currentData.typeSimulation === 'Real Time';
        const isEsp32Rt = this.#currentData.typeSimulation === 'Real Time ESP32-C3';
        const isRustNoStd = this.#currentData.codeLanguage === 'Rust No-Std';

        const keys = new Set(['xdevs']);
        let templateKeys = [];

        if (isRustNoStd) {
            templateKeys = this.#currentData.typeSimulation === 'Real Time Simulation'
                ? ['xdevs_no_std']
                : ['esp_hal', 'esp_rtos', 'esp_bootloader_esp_idf', 'embassy_executor',
                   'embassy_time', 'rtt_target', 'critical_section', 'static_cell', 'xdevs_no_std'];
        } else if (isEsp32Rt) {
            templateKeys = ['esp_idf_svc', 'esp_idf_hal', 'esp_idf_sys', 'log', 'anyhow', 'embuild'];
        } else if (isRealTime) {
            templateKeys = ['tokio', 'tracing', 'tracing_subscriber'];
        }

        templateKeys.forEach(key => keys.add(key));
        return keys;
    }

    // Builds the extra `[dependencies]` block: entries already present in Cargo.toml are kept
    // as they are, and anything else used by the sources is added with a sensible version.
    async #buildExtraDependencies(existingContent, previousMainSource) {
        const seen = this.#getRustBaseDependencyKeys();
        const lines = [];

        // Dependencies written by hand take precedence over auto-detection
        if (existingContent) {
            for (const [key, line] of this.#parseCargoDependencies(existingContent)) {
                if (seen.has(key)) continue;
                lines.push(line);
                seen.add(key);
            }
        }

        const modules = new Set();
        const explicitExternal = new Set();
        const { sources, localModules } = await this.#collectRustSources(previousMainSource);
        sources.forEach(source => this.#extractCrateNames(source, modules, explicitExternal));

        // Rust 2018 uniform paths allow `use my_module::Item`, so local modules look like crates.
        // A leading `::` is the way to reach a crate shadowed by a local module, so it always wins.
        localModules.forEach(name => {
            if (!explicitExternal.has(name)) seen.add(name);
        });

        for (const moduleName of Array.from(modules).sort()) {
            if (seen.has(moduleName) || RUST_BUILTIN_MODULES.has(moduleName)) continue;
            const noStd = this.#isRustNoStdHardware() ? KNOWN_RUST_NOSTD_CRATES[moduleName] : null;
            const known = KNOWN_RUST_CRATES[moduleName];
            if (noStd) lines.push(`${noStd.name} = ${noStd.spec}`);
            else lines.push(known
                ? `${known.name} = "${known.version}"`
                : `${moduleName.replace(/_/g, '-')} = "*" # TODO: check crate name and version`);
            seen.add(moduleName);
        }

        return lines.length > 0 ? `\n\n# Additional dependencies\n${lines.join('\n')}` : '';
    }

    // Every Rust source of the project: model libraries plus each .rs file on disk
    async #collectRustSources(previousMainSource = null) {
        const subfolder = this.#diagram.getProjectCodeFolder();
        const sources = [];
        const localModules = new Set();

        this.#getAtomicModelsFromCoupledInstances().forEach(atomicModel => {
            const libraries = atomicModel.getCode ? atomicModel.getCode('libraries', 'declare') : '';
            if (libraries) sources.push(libraries);
        });

        // The main file is about to be overwritten, so its hand-written `use` lines are read first
        if (previousMainSource) sources.push(previousMainSource);

        for (const file of await this.#listProjectFiles(subfolder, 'rs')) {
            const moduleName = file.split('/').pop().replace(/\.rs$/, '');
            localModules.add(moduleName);

            const content = await this.#readProjectFile(file, subfolder);
            if (content) sources.push(content);
        }

        return { sources, localModules };
    }

    // Lists the project files with the given extension; returns an empty list on failure
    async #listProjectFiles(subfolder, extension) {
        try {
            const response = await fetch('structure_list_files', {
                method: 'POST',
                headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
                body: `subfolder=${encodeURIComponent(subfolder)}&extension=${encodeURIComponent(extension)}`
            });
            const data = await response.json();
            return data.success ? data.files : [];
        } catch (error) {
            console.warn('RunSimulation: could not list project files, dependency detection skipped', error);
            return [];
        }
    }

    // Unique atomic models behind the instances of the Coupled diagram
    #getAtomicModelsFromCoupledInstances() {
        const coupledDiagram = this.#diagramManager?.getCoupledDiagram();
        if (!coupledDiagram || !coupledDiagram.getGraph()) return [];

        const graph = coupledDiagram.getGraph();
        const model = graph.getModel();
        const cells = model.getChildren(graph.getDefaultParent()) || [];
        const modelsByName = new Map();

        cells.forEach(cell => {
            if (!model.isVertex(cell)) return;

            const atomicInstance = cell.atomicInstanceObject ||
                (cell.value && cell.value.atomicInstanceObject) ||
                (cell.value && cell.value.object && cell.value.object.atomicInstanceObject);

            const atomicModel = atomicInstance?.getAtomicModel ? atomicInstance.getAtomicModel() : null;
            if (atomicModel?.getName && !modelsByName.has(atomicModel.getName())) {
                modelsByName.set(atomicModel.getName(), atomicModel);
            }
        });

        return Array.from(modelsByName.values());
    }

    // Best-effort read of a project file; returns null when it does not exist
    async #readProjectFile(path, subfolder) {
        try {
            const response = await fetch('structure_read_file', {
                method: 'POST',
                headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
                body: `filename=${encodeURIComponent(path)}&subfolder=${encodeURIComponent(subfolder)}`
            });
            const data = await response.json();
            return data.success ? data.content : null;
        } catch (error) {
            return null;
        }
    }

    // Maps the [dependencies] section to Rust module names, which is how `use` refers to them
    #parseCargoDependencies(content) {
        const dependencies = new Map();
        let inDependencies = false;

        for (const rawLine of content.split(/\r?\n/)) {
            const line = rawLine.trim();

            if (line.startsWith('[')) {
                inDependencies = line === '[dependencies]';
                continue;
            }
            if (!inDependencies || line === '' || line.startsWith('#')) continue;

            const separator = line.indexOf('=');
            if (separator <= 0) continue;

            dependencies.set(line.slice(0, separator).trim().replace(/-/g, '_'), line);
        }

        return dependencies;
    }

    // Collects the root module of every `use` statement, tracking those written as `use ::crate`
    #extractCrateNames(source, modules, explicitExternal) {
        const useRegex = /^\s*(?:pub\s+)?use\s+(::)?([a-zA-Z_][a-zA-Z0-9_]*)/;

        for (const line of source.split(/\r?\n/)) {
            const match = line.match(useRegex);
            if (!match) continue;

            modules.add(match[2]);
            if (match[1]) explicitExternal.add(match[2]);
        }
    }

    // Adds the dependencies used by the sources to Cargo.toml, leaving the rest of the file intact
    async #ensureCargoDependencies(subfolder, baseName) {
        const existingContent = await this.#readProjectFile('Cargo.toml', subfolder);
        if (!existingContent) {
            return this.#saveCargoToml(subfolder, baseName);
        }

        const extraDeps = await this.#buildExtraDependencies(existingContent, null);
        if (!extraDeps) return;

        const existingKeys = this.#parseCargoDependencies(existingContent);
        const missing = extraDeps.split('\n').filter(line => {
            const separator = line.indexOf('=');
            if (separator <= 0 || line.trim().startsWith('#')) return false;
            return !existingKeys.has(line.slice(0, separator).trim().replace(/-/g, '_'));
        });

        if (missing.length === 0) return;

        const updated = this.#appendCargoDependencies(existingContent, missing);
        await fetch('structure_save_file', {
            method: 'POST',
            headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
            body: `filename=${encodeURIComponent('Cargo.toml')}&content=${encodeURIComponent(updated)}&subfolder=${encodeURIComponent(subfolder)}`
        });
    }

    // Inserts dependency lines at the end of the [dependencies] section
    #appendCargoDependencies(content, dependencyLines) {
        const lines = content.split(/\r?\n/);
        const header = lines.findIndex(line => line.trim() === '[dependencies]');
        const block = content.includes('# Additional dependencies')
            ? dependencyLines
            : ['# Additional dependencies', ...dependencyLines];

        if (header === -1) {
            return `${content.replace(/\s*$/, '')}\n\n[dependencies]\n${dependencyLines.join('\n')}\n`;
        }

        let end = lines.length;
        for (let i = header + 1; i < lines.length; i++) {
            if (lines[i].trim().startsWith('[')) {
                end = i;
                break;
            }
        }
        while (end > header + 1 && lines[end - 1].trim() === '') end--;

        lines.splice(end, 0, '', ...block);
        return lines.join('\n');
    }

    async #saveCargoToml(subfolder, baseName, previousMainSource = null) {
        const existingContent = await this.#readProjectFile('Cargo.toml', subfolder);
        const cargoContent = await this.#generateCargoToml(baseName, `${baseName}.rs`, existingContent, previousMainSource);
        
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

    async #saveEsp32ProjectFiles(subfolder) {
        // Generate .cargo/config.toml for ESP32-C3
        const cargoConfig = `[build]
target = "riscv32imc-esp-espidf"

[target.riscv32imc-esp-espidf]
linker = "ldproxy"
runner = "espflash flash --monitor"

[unstable]
build-std = ["std", "panic_abort"]

[env]
MCU = "esp32c3"
ESP_IDF_VERSION = "v5.3.2"
`;

        // Generate build.rs
        const buildRs = `fn main() {
    embuild::espidf::sysenv::output();
}
`;

        // Generate sdkconfig.defaults
        const sdkconfig = `CONFIG_BLINK_LED_STRIP=y
CONFIG_BLINK_LED_STRIP_BACKEND_RMT=y
CONFIG_BLINK_GPIO=2
CONFIG_BLINK_PERIOD=1000
`;

        // Save .cargo/config.toml
        await fetch('structure_save_file', {
            method: 'POST',
            headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
            body: `filename=${encodeURIComponent('.cargo/config.toml')}&content=${encodeURIComponent(cargoConfig)}&subfolder=${encodeURIComponent(subfolder)}`
        });

        // Save build.rs
        await fetch('structure_save_file', {
            method: 'POST',
            headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
            body: `filename=${encodeURIComponent('build.rs')}&content=${encodeURIComponent(buildRs)}&subfolder=${encodeURIComponent(subfolder)}`
        });

        // Save sdkconfig.defaults
        await fetch('structure_save_file', {
            method: 'POST',
            headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
            body: `filename=${encodeURIComponent('sdkconfig.defaults')}&content=${encodeURIComponent(sdkconfig)}&subfolder=${encodeURIComponent(subfolder)}`
        });

        // Generate rust-toolchain.toml (esp channel from Espressif, patched for ESP-IDF)
        const rustToolchain = `[toolchain]
channel = "esp"
components = ["rust-src"]
`;

        // Save rust-toolchain.toml
        await fetch('structure_save_file', {
            method: 'POST',
            headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
            body: `filename=${encodeURIComponent('rust-toolchain.toml')}&content=${encodeURIComponent(rustToolchain)}&subfolder=${encodeURIComponent(subfolder)}`
        });

        return { success: true, message: 'ESP32 project files generated successfully' };
    }

    async #saveRustNoStdProjectFiles(subfolder) {
        const isAsync = this.#currentData.typeSimulation === 'Real Time Async';
        const { chip, target } = this.#boardInfo();
        
        // Generate .cargo/config.toml for the bare-metal board
        const cargoConfig = `[target.${target}]
runner = "probe-rs run --chip=${chip} --preverify --no-location"

[env]

[build]
rustflags = ["-C", "force-frame-pointers"]
target = "${target}"

[unstable]
build-std = ["core"]
`;

        // Generate rust-toolchain.toml (stable with RISC-V target)
        const rustToolchain = `[toolchain]
channel    = "stable"
components = ["rust-src"]
targets = ["${target}"]
`;

        // Generate build.rs (linker script handling)
        const buildRs = `fn main() {
    println!("cargo:rustc-link-arg=-Tlinkall.x");
}
`;

        // Generate hardware.rs template
        const hardwareRs = `//! Hardware abstraction module
//! Define hardware-specific types, constants, and helper functions here.
//!
//! This module provides an abstraction layer between your DEVS atomic models
//! and the physical hardware peripherals (GPIO, I2C, SPI, RMT, ADC, etc.).

#![allow(dead_code)]

// TODO: Import the hardware peripherals you need for your project
// Examples:
// use esp_hal::gpio::{Level, Output, Input, Pull};
// use esp_hal::i2c::master::I2c;
// use esp_hal::rmt::{PulseCode, Channel, Tx};
// use esp_hal::adc::{Adc, AdcConfig, AdcPin};
// use esp_hal::spi::master::Spi;

// TODO: Define hardware types, enums, constants, and helper functions
// that your atomic model implementations will use.
`;

        // Save .cargo/config.toml
        await fetch('structure_save_file', {
            method: 'POST',
            headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
            body: `filename=${encodeURIComponent('.cargo/config.toml')}&content=${encodeURIComponent(cargoConfig)}&subfolder=${encodeURIComponent(subfolder)}`
        });

        // Save rust-toolchain.toml
        await fetch('structure_save_file', {
            method: 'POST',
            headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
            body: `filename=${encodeURIComponent('rust-toolchain.toml')}&content=${encodeURIComponent(rustToolchain)}&subfolder=${encodeURIComponent(subfolder)}`
        });

        // Save build.rs
        await fetch('structure_save_file', {
            method: 'POST',
            headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
            body: `filename=${encodeURIComponent('build.rs')}&content=${encodeURIComponent(buildRs)}&subfolder=${encodeURIComponent(subfolder)}`
        });

        // Save src/hardware.rs only once: it is a template for user code
        if (!(await this.#projectFileExists('src/hardware.rs', subfolder))) {
            await this.#writeProjectFile('src/hardware.rs', hardwareRs, subfolder);
        }

        return { success: true, message: 'Rust No-Std project files generated successfully' };
    }

    async #runSimulation() {
        // Reset the modal control flag
        this.#modalShouldBeHidden = false;
        
        // Control variable to decide whether to show the "Running" modal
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

        // Only show the "Running" modal if all checks passed
        if (shouldShowRunningModal) {
            this.#showRunningModal();
        } else {
            return;
        }

        // Run the simulation with streaming
        const formData = new FormData();
        
        // For Rust, the file is in src/ subdirectory
        let fileNameToRun = fileName;
        if (this.#currentData.codeLanguage === 'Rust No-Std') {
            fileNameToRun = `src/bin/${fileName}`;
        } else if (this.#currentData.codeLanguage === 'Rust') {
            fileNameToRun = `src/${fileName}`;
        }
        
        formData.append('fileName', fileNameToRun);
        formData.append('language', this.#currentData.codeLanguage === 'Rust No-Std' ? 'rust-no-std' : this.#currentData.codeLanguage.toLowerCase());
        formData.append('typeSimulation', this.#currentData.typeSimulation);
        if (this.#isRustNoStdHardware()) {
            formData.append('targetBoard', this.#currentData.targetBoard);
            formData.append('runMode', this.#runMode());
        }
        
        // Get the project folder
        const subfolder = this.#diagram.getProjectCodeFolder();
        formData.append('subfolder', subfolder);

        // Crates used by the sources may have been added since the project was generated
        if (this.#currentData.codeLanguage === 'Rust' || this.#currentData.codeLanguage === 'Rust No-Std') {
            await this.#ensureCargoDependencies(subfolder, baseName);
        }

        // Show result modal immediately with streaming output
        this.#showStreamingResultModal();
        
        // Abort any previous simulation stream before starting a new one
        if (this.#abortController) {
            this.#isRestarting = true; // Suppress finalize from the old stream's AbortError
            this.#abortController.abort();
        }
        
        // Reset restart flag after a tick (old catch handler will have fired by then)
        setTimeout(() => { this.#isRestarting = false; }, 0);
        
        // Create AbortController for stopping the stream
        this.#abortController = new AbortController();
        
        fetch('run_simulation_stream', {
            method: 'POST',
            body: formData,
            signal: this.#abortController.signal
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
                    this.#abortController = null; // Stream completed normally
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
            if (error.name === 'AbortError') {
                // Only finalize if this was a user-initiated stop, not a restart
                if (!this.#isRestarting) {
                    this.#appendStreamOutput('🛑 Monitor stopped by user.', 'status');
                    this.#finalizeStreamingResult(true, 'Monitor stopped by user. Program continues running on ESP32.');
                }
            } else {
                console.error('Error running simulation:', error);
                this.#appendStreamOutput('❌ Error: ' + error.message, 'error');
                this.#finalizeStreamingResult(false, 'Connection error: ' + error.message);
            }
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
        
        // Create the CodeMirror editor directly in the div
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

        // Show the modal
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
        
        // Check whether an instance already exists
        let bootstrapModal = bootstrap.Modal.getInstance(modal);
        if (!bootstrapModal) {
            bootstrapModal = new bootstrap.Modal(modal);
        }
        
        // Event listener to detect when Bootstrap shows the modal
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
                
                // Clear backdrops
                const backdrops = document.querySelectorAll('.modal-backdrop');
                backdrops.forEach(backdrop => backdrop.remove());
                
                // Clear body
                document.body.classList.remove('modal-open');
                document.body.style.overflow = '';
                document.body.style.paddingRight = '';
            }
        }, { once: true });
        
        bootstrapModal.show();
    }

    #hideRunningModal() {
        // Mark that the modal must stay hidden
        this.#modalShouldBeHidden = true;
        
        const modal = document.getElementById('runningSimulationModal');
        if (modal) {
            // Try to close with the existing instance
            const bootstrapModal = bootstrap.Modal.getInstance(modal);
            if (bootstrapModal) {
                bootstrapModal.hide();
            }
            
            // Force immediate cleanup (do not wait for Bootstrap)
            modal.classList.remove('show', 'fade');
            modal.style.display = 'none';
            modal.setAttribute('aria-hidden', 'true');
            modal.removeAttribute('aria-modal');
            modal.removeAttribute('role');
            
            // Remove all backdrops
            const backdrops = document.querySelectorAll('.modal-backdrop');
            backdrops.forEach(backdrop => backdrop.remove());
            
            // Clear body completely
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

        this.#streamRunMode = this.#runMode();
        const texts = RunSimulation.RUN_MODE_TEXTS[this.#streamRunMode];
        title.textContent = this.#streamRunMode === RunSimulation.DEFAULT_RUN_MODE
            ? `Running ${this.#currentData.className} simulation...`
            : `${RunSimulation.RUN_MODES[this.#streamRunMode]}: ${this.#currentData.className} on ${this.#currentData.targetBoard}...`;
        
        body.innerHTML = `<div class="alert alert-info mb-3">
    <h6 class="mb-0">⏳ ${texts.progress}</h6>
</div>
<h6>📋 ${texts.output}</h6>
<pre id="streamingOutput" class="bg-light p-3 border rounded" style="max-height: 400px; overflow-y: auto; font-family: 'Courier New', monospace; font-size: 12px; white-space: pre-wrap;"></pre>`;

        // Remove old close listener if any
        if (this._modalCloseHandler) {
            modal.removeEventListener('hidden.bs.modal', this._modalCloseHandler);
        }
        
        // When modal is closed (X button or backdrop), kill probe-rs and abort stream
        this._modalCloseHandler = () => {
            if (this.#abortController) {
                // Kill probe-rs on server
                fetch('run_simulation_stream', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
                    body: 'action=kill_probe_rs'
                }).catch(() => {});
                this.#abortController.abort();
                this.#abortController = null;
            }
        };
        modal.addEventListener('hidden.bs.modal', this._modalCloseHandler);

        const bootstrapModal = new bootstrap.Modal(modal, {
            backdrop: 'static',
            keyboard: false
        });
        bootstrapModal.show();
    }

    #handleStreamEvent(event, data) {
        if (event === 'status') {
            this.#appendStreamOutput('📢 ' + data.message, 'status');
            // Show Stop Monitor button when entering flash/monitor phase (only Simulation opens a monitor)
            if (data.phase === 'flash' && this.#streamRunMode === RunSimulation.DEFAULT_RUN_MODE) {
                this.#showStopMonitorButton();
            }
        } else if (event === 'output') {
            this.#appendStreamOutput(data.line, 'output');
        } else if (event === 'complete') {
            this.#hideStopMonitorButton();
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

    #showStopMonitorButton() {
        // Add Stop Monitor button below the output area
        const existingBtn = document.getElementById('stopMonitorBtn');
        if (existingBtn) return; // Already shown

        const outputElement = document.getElementById('streamingOutput');
        if (outputElement && outputElement.parentNode) {
            const btn = document.createElement('button');
            btn.id = 'stopMonitorBtn';
            btn.className = 'btn btn-warning mt-2';
            btn.innerHTML = '<i class="fas fa-stop-circle"></i> Stop Monitor';
            btn.onclick = () => {
                // Kill probe-rs process on server before aborting the stream
                fetch('run_simulation_stream', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
                    body: 'action=kill_probe_rs'
                }).catch(() => {}); // Fire and forget
                if (this.#abortController) {
                    this.#abortController.abort();
                }
            };
            outputElement.parentNode.insertBefore(btn, outputElement.nextSibling);
        }
    }

    #hideStopMonitorButton() {
        const btn = document.getElementById('stopMonitorBtn');
        if (btn) btn.remove();
    }

    #finalizeStreamingResult(success, message) {
        this.#hideStopMonitorButton();
        const modal = document.getElementById('runResultModal');
        const title = document.getElementById('runResultModalTitle');
        const body = document.getElementById('runResultContent');

        if (!title || !body) return;

        // Update title
        const texts = RunSimulation.RUN_MODE_TEXTS[this.#streamRunMode];
        if (success) {
            title.textContent = `Result of the ${this.#currentData.className} ${texts.noun} - Success`;
        } else {
            title.textContent = `Result of the ${this.#currentData.className} ${texts.noun} - Error`;
        }

        // Update header in body
        const alertDiv = body.querySelector('.alert');
        if (alertDiv) {
            if (success) {
                alertDiv.className = 'alert alert-success mb-3';
                alertDiv.innerHTML = `<h6 class="mb-0">✅ ${texts.success}</h6>`;
            } else {
                alertDiv.className = 'alert alert-danger mb-3';
                alertDiv.innerHTML = `<h6 class="mb-0">❌ ${texts.failed}</h6>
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
        
        // Delay to make sure the "Running" modal closes completely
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
        }, 300); // 300 ms delay to ensure a complete close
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
            // Get the project folder
            const subfolder = this.#diagram.getProjectCodeFolder();
            
            // For Rust, check in src/ subdirectory
            let fileToCheck = fileName;
            if (this.#currentData.codeLanguage === 'Rust No-Std') {
                fileToCheck = `src/bin/${fileName}`;
            } else if (this.#currentData.codeLanguage === 'Rust') {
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
            // Get the project folder
            const subfolder = this.#diagram.getProjectCodeFolder();
            
            // For Rust, read from src/ subdirectory
            let fileToRead = fileName;
            if (this.#currentData.codeLanguage === 'Rust No-Std') {
                fileToRead = `src/bin/${fileName}`;
            } else if (this.#currentData.codeLanguage === 'Rust') {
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
    #showOverwriteConfirmation(fileName, onConfirm = () => this.#saveCodeToFile()) {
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
            onConfirm();
        });
        
        modal.show();
    }

    // Public method to get current simulation data
    getCurrentData() {
        return this.#currentData;
    }

    // Main simulation source for the current diagram and Run form, without saving anything
    generateCodePreview() {
        this.#collectFormData();
        return this.#generateCode();
    }

    // Rust No-Std handler files ([{ path, content, overwrite }]) for the current diagram and Run form
    generateHandlerFilesPreview() {
        this.#collectFormData();
        return this.#currentData.codeLanguage === 'Rust No-Std' ? this.#rustNoStdHandlers().files() : [];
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
        const projectLanguageSelect = document.getElementById('project-code-language');
        if (projectLanguageSelect) {
            projectLanguageSelect.value = 'Java';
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
            typeSimulation: 'Sequential',
            targetBoard: RunSimulation.DEFAULT_BOARD,
            runMode: RunSimulation.DEFAULT_RUN_MODE
        };
        this.#updateHardwareOptions();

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
            typeSimulation: this.#currentData.typeSimulation,
            targetBoard: this.#isRustNoStdHardware() ? this.#currentData.targetBoard : null,
            runMode: this.#runMode()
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
        this.#currentData.targetBoard = simulationData.targetBoard || RunSimulation.DEFAULT_BOARD;
        this.#currentData.runMode = simulationData.runMode || RunSimulation.DEFAULT_RUN_MODE;
        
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
            const projectLanguageSelect = document.getElementById('project-code-language');
            if (projectLanguageSelect && this.#currentData.codeLanguage) {
                projectLanguageSelect.value = this.#currentData.codeLanguage;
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

    // Project modules other than the atomics that the atomic libraries reach as `crate::<module>::` (e.g. `types`)
    #rustLocalModules(modelNames) {
        const own = new Set(['hardware']);
        Array.from(modelNames).forEach(name => {
            const snake = this.#convertClassNameToSnakeCase(name);
            own.add(snake).add(`${snake}_imp`);
        });
        const modules = new Set();
        this.#getAtomicModelsFromCoupledInstances().forEach(atomicModel => {
            const libraries = atomicModel.getCode ? (atomicModel.getCode('libraries', 'declare') || '') : '';
            for (const match of libraries.matchAll(/\bcrate::(\w+)::/g)) {
                if (!own.has(match[1])) modules.add(match[1]);
            }
        });
        return Array.from(modules).sort();
    }

    // Input/Output Handlers of the root coupled model for the Rust No-Std generators
    #rustNoStdHandlers() {
        return new RustNoStdHandlers(this.#getExternalInterface(), this.#currentData.className,
            this.#currentData.typeSimulation, ports => this.#rustRootPortTypeImports({ inPorts: ports, outPorts: [] }));
    }

    // ==================== Handler tab: handler files (Rust No-Std) ====================

    async #handleHandlerFileAction(action, name) {
        this.#collectFormData();
        if (this.#currentData.codeLanguage !== 'Rust No-Std') {
            this.#showModalWithoutRunning('Information', 'Handler files are generated for Rust No-Std only. Select it as Code Language in the Run tab.');
            return;
        }
        if (!this.#currentData.className) {
            this.#showModalWithoutRunning('Error', 'Please enter a Coupled Name in the Run tab first: the handler files use it.');
            return;
        }

        const files = this.#rustNoStdHandlers().files();
        const generated = files.find(f => f.path === `src/${name}.rs`);
        const implementation = files.find(f => f.path === `src/${name}_imp.rs`);
        if (!generated) {
            this.#showModalWithoutRunning('Information', `No code is generated for handler "${name}" with its current type and the simulation type "${this.#currentData.typeSimulation}".`);
            return;
        }
        const subfolder = this.#diagram.getProjectCodeFolder();

        if (action === 'view') {
            this.#showCodeModal(generated.content, `${name}.rs`);
        } else if (action === 'save') {
            // With several Input Handlers their shared bridge depends on every one of them
            const isInput = this.#getExternalInterface()?.handlers.find(h => h.name === name)?.direction === 'IN';
            const bridge = isInput ? files.find(f => f.path === 'src/input_handler.rs') : null;
            await this.#writeWithConfirmation(bridge ? [generated, bridge] : [generated], subfolder);
        } else if (action === 'generate-imp') {
            await this.#writeWithConfirmation([implementation], subfolder);
        } else if (action === 'edit-imp') {
            const content = await this.#readProjectFile(implementation.path, subfolder);
            if (content === null) {
                this.#showModalWithoutRunning('Error', `The implementation file ${name}_imp.rs does not exist, you must generate it first.`);
                return;
            }
            this.#showEditCodeModal(content, `${name}_imp.rs`, implementation.path);
        }
    }

    // Writes the files, asking first when any of them already exists
    async #writeWithConfirmation(files, subfolder) {
        const existing = [];
        for (const file of files) {
            if (await this.#projectFileExists(file.path, subfolder)) existing.push(file.path.split('/').pop());
        }
        const write = async () => {
            try {
                for (const file of files) await this.#writeProjectFile(file.path, file.content, subfolder);
                this.#showModalWithoutRunning('Success', `Saved: ${files.map(f => f.path).join(', ')}`);
            } catch (error) {
                this.#showModalWithoutRunning('Error', `Error saving file: ${error.message}`);
            }
        };
        if (existing.length === 0) {
            await write();
        } else {
            this.#showOverwriteConfirmation(existing.join('", "'), write);
        }
    }

    async #projectFileExists(path, subfolder) {
        const response = await fetch('structure_check_file', {
            method: 'POST',
            headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
            body: `filename=${encodeURIComponent(path)}&subfolder=${encodeURIComponent(subfolder)}`
        });
        return (await response.json()).exists;
    }

    async #writeProjectFile(path, content, subfolder) {
        const response = await fetch('structure_save_file', {
            method: 'POST',
            headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
            body: `filename=${encodeURIComponent(path)}&content=${encodeURIComponent(content)}&subfolder=${encodeURIComponent(subfolder)}`
        });
        const data = await response.json();
        if (!data.success) throw new Error(`${path}: ${data.error || 'Unknown error'}`);
    }

    // External interface of the root coupled model (root ports, EIC, EOC, handlers); null when closed
    #getExternalInterface() {
        const coupledInterface = this.#diagramManager?.getCoupledDiagram()?.getCoupledInterface();
        return coupledInterface ? coupledInterface.describe() : null;
    }

    // Root port fields, addInPort/addOutPort calls and EIC/EOC for xDEVS Java; all empty when closed
    #javaInterface() {
        const ext = this.#getExternalInterface();
        const pieces = { fields: '', addPorts: '', couplings: '' };
        if (!ext) return pieces;

        const boxed = { int: 'Integer', long: 'Long', double: 'Double', float: 'Float', boolean: 'Boolean', char: 'Character', short: 'Short', byte: 'Byte' };
        const javaType = dataType => boxed[dataType] || (dataType === 'Data' ? 'Object' : dataType);
        ext.inPorts.forEach(p => {
            pieces.fields += `    public Port<${javaType(p.dataType)}> ${p.name} = new Port<>("${p.name}");\n`;
            pieces.addPorts += `        super.addInPort(${p.name});\n`;
        });
        ext.outPorts.forEach(p => {
            pieces.fields += `    public Port<${javaType(p.dataType)}> ${p.name} = new Port<>("${p.name}");\n`;
            pieces.addPorts += `        super.addOutPort(${p.name});\n`;
        });
        if (pieces.fields) pieces.fields += `\n`;
        if (pieces.addPorts) pieces.addPorts += `\n`;

        const lines = [
            ...ext.eics.map(c => `        super.addCoupling(${c.port}, ${c.instance}.${c.instancePort});\n`),
            ...ext.eocs.map(c => `        super.addCoupling(${c.instance}.${c.instancePort}, ${c.port});\n`)
        ];
        if (lines.length > 0) pieces.couplings = `\n${lines.join('')}`;
        return pieces;
    }

    // Root ports and EIC/EOC for xdevs.py; all empty when closed
    #pythonInterface() {
        const ext = this.#getExternalInterface();
        const pieces = { addPorts: '', couplings: '' };
        if (!ext) return pieces;

        const pyType = dataType => (dataType === 'Data' ? 'object' : dataType);
        const pyName = name => this.#convertPortNameToPython(name);
        ext.inPorts.forEach(p => {
            pieces.addPorts += `        self.${pyName(p.name)} = Port(${pyType(p.dataType)}, "${pyName(p.name)}")\n`;
            pieces.addPorts += `        self.add_in_port(self.${pyName(p.name)})\n`;
        });
        ext.outPorts.forEach(p => {
            pieces.addPorts += `        self.${pyName(p.name)} = Port(${pyType(p.dataType)}, "${pyName(p.name)}")\n`;
            pieces.addPorts += `        self.add_out_port(self.${pyName(p.name)})\n`;
        });
        if (pieces.addPorts) pieces.addPorts += `\n`;

        const lines = [
            ...ext.eics.map(c => `        self.add_coupling(self.${pyName(c.port)}, ${c.instance}.${pyName(c.instancePort)})\n`),
            ...ext.eocs.map(c => `        self.add_coupling(${c.instance}.${pyName(c.instancePort)}, self.${pyName(c.port)})\n`)
        ];
        if (lines.length > 0) pieces.couplings = `\n${lines.join('')}`;
        return pieces;
    }

    // Root ports and EIC/EOC for xdevs.rs (`add_in_port`, `add_eic`, ...); all empty when closed
    #rustStdInterface(toRustName) {
        const ext = this.#getExternalInterface();
        const pieces = { ports: '', couplings: '' };
        if (!ext) return pieces;

        this.#rustRootPortTypeImports(ext).forEach(line => { pieces.ports += `        ${line}\n`; });
        ext.inPorts.forEach(p => { pieces.ports += `        coupled.add_in_port::<${p.dataType}>("${p.name}");\n`; });
        ext.outPorts.forEach(p => { pieces.ports += `        coupled.add_out_port::<${p.dataType}>("${p.name}");\n`; });
        if (pieces.ports) pieces.ports += `\n`;

        const lines = [
            ...ext.eics.map(c => `        coupled.add_eic("${c.port}", "${toRustName(c.instance)}", "${c.instancePort}");\n`),
            ...ext.eocs.map(c => `        coupled.add_eoc("${toRustName(c.instance)}", "${c.instancePort}", "${c.port}");\n`)
        ];
        if (lines.length > 0) pieces.couplings = `\n${lines.join('')}`;
        return pieces;
    }

    // Pieces of the `component!` macro for the root ports; all empty when the model is closed
    #rustNoStdInterface(toRustName) {
        const ext = this.#getExternalInterface();
        const pieces = { imports: '', ports: '', eic: '', eoc: '', hasCouplings: false };
        if (!ext) return pieces;

        const imports = this.#rustRootPortTypeImports(ext);
        if (imports.length > 0) pieces.imports = `${imports.join('\n')}\n\n`;

        if (ext.inPorts.length > 0) {
            pieces.ports += `    input = {\n`;
            ext.inPorts.forEach(p => { pieces.ports += `        ${p.name}<${p.dataType}>,\n`; });
            pieces.ports += `    },\n`;
        }
        if (ext.outPorts.length > 0) {
            pieces.ports += `    output = {\n`;
            ext.outPorts.forEach(p => { pieces.ports += `        ${p.name}<${p.dataType}>,\n`; });
            pieces.ports += `    },\n`;
        }
        ext.eics.forEach(c => { pieces.eic += `        ${c.port} -> ${toRustName(c.instance)}.${c.instancePort},\n`; });
        ext.eocs.forEach(c => { pieces.eoc += `        ${toRustName(c.instance)}.${c.instancePort} -> ${c.port},\n`; });
        pieces.hasCouplings = ext.eics.length > 0 || ext.eocs.length > 0;
        return pieces;
    }

    // `use` lines of the atomic libraries that bring the root port data types into scope
    #rustRootPortTypeImports(ext) {
        const primitive = /^(u8|u16|u32|u64|u128|usize|i8|i16|i32|i64|i128|isize|f32|f64|bool|char|String|&str)$/;
        const types = new Set();
        [...ext.inPorts, ...ext.outPorts].forEach(port => {
            const base = (port.dataType || '').split(',')[0].trim();
            if (/^[A-Za-z_]\w*$/.test(base) && !primitive.test(base)) types.add(base);
        });

        const lines = [];
        if (types.size === 0) return lines;

        // Module path of each needed type, taken from `use path::Type;` / `use path::{A, B};`
        const pathOfType = new Map();
        this.#getAtomicModelsFromCoupledInstances().forEach(atomicModel => {
            const libraries = atomicModel.getCode ? (atomicModel.getCode('libraries', 'declare') || '') : '';
            libraries.split(/\r?\n/).forEach(rawLine => {
                const match = rawLine.trim().match(/^use\s+([\w:]+)::(?:\{([^}]*)\}|(\w+))\s*;/);
                if (!match) return;
                const items = match[2] ? match[2].split(',').map(s => s.trim()) : [match[3]];
                items.forEach(item => {
                    if (types.has(item) && !pathOfType.has(item)) pathOfType.set(item, match[1]);
                });
            });
        });

        const typesByPath = new Map();
        pathOfType.forEach((path, type) => {
            if (!typesByPath.has(path)) typesByPath.set(path, []);
            typesByPath.get(path).push(type);
        });
        typesByPath.forEach((names, path) => {
            lines.push(names.length === 1 ? `use ${path}::${names[0]};` : `use ${path}::{${names.join(', ')}};`);
        });
        return lines;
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