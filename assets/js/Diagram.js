import { Atomic } from "./Atomic.js";
import { Port } from "./Port.js";
import { AtomicInstance } from "./AtomicInstance.js";

export class Diagram {
    #container = null;
    #model = null;
    #graph = null;
    #parent = null;
    #title = 'Title';
    #description = 'Description';
    #connectable = true;
    #atomicMap = new Map();
    #instanceMap = new Map(); // Map of AtomicInstance for Coupled mode
    #codeEditors = {};
    #onAtomicAddedCallbacks = [];
    #onAtomicRemovedCallbacks = [];
    #onAtomicRenamedCallbacks = [];
    #onInstanceAddedCallbacks = [];
    #onInstanceRemovedCallbacks = [];
    #tooltipElement = null; // DOM element for error tooltip
    #selectedEdgeWithTooltip = null; // Currently selected edge
    #tooltipShownForCurrentEdge = false; // If the tooltip has already been shown for the current selection
    #coupledInterface = null; // External interface of the root coupled model (Coupled diagram only)
    #projectData = {
        fileName: 'Undefined',
        codeFolder: '',
        description: ''
    }; // Project data

    constructor(container, attrDiagram = {}) {
        if (!mxClient.isBrowserSupported()) {
            mxUtils.error('Browser is not supported!', 200, false);
        } else {
            if (!container) throw new Error('Container is required');
            if (typeof container !== 'object' || !container.nodeName) throw new Error('Invalid container element');
            this.#container = container;
            this.#model = new mxGraphModel();
            this.#graph = new mxGraph(this.#container, this.#model);
            this.#parent = this.#graph.getDefaultParent();
            this.#title = attrDiagram.title || this.#title;
            this.#description = attrDiagram.description || this.#description;
            this.#connectable = attrDiagram.connectable !== undefined ? attrDiagram.connectable : true;
            // Add a reference to this Diagram in the graph so AtomicInstance can access it
            this.#graph.diagram = this;
            this.#init();
        }
    }

    #init() {
        new mxRubberband(this.#graph);
        this.#graph.setDropEnabled(true);
        this.#graph.setPanning(true);
        this.#graph.setConnectable(this.#connectable);
        this.#configureStyles();
        this.#graph.isCellEditable = function(cell) {
            return !(cell.atomicObject instanceof Atomic || cell.portObject instanceof Port);
        };
        this.#configurePortLabels();
        this.#graph.popupMenuHandler = new mxPopupMenuHandler(this.#graph);
        mxEvent.disableContextMenu(this.#container);
        this.#setupContextMenu();
        this.#configureConnectionConstraints();
        this.#configureScroll();
        this.#configurePortCursor();
        this.#graph.getSelectionModel().addListener(mxEvent.CHANGE, this.#handleSelectionChange.bind(this));
        this.#graph.setConstrainChildren(true);
        this.#graph.setAllowDanglingEdges(false);
        this.#setupProjectForm();
        document.addEventListener('code-language-change', e => this.#applyCodeLanguage(e.detail.language));
    }

    // One language per project: the Project, Code and Run combos all dispatch `code-language-change`
    #applyCodeLanguage(language) {
        this.#atomicMap.forEach(atomic => {
            if (atomic.getCodeLanguage() !== language) atomic.setCodeLanguage(language);
        });
        const codeLanguageSelect = document.getElementById('code-language');
        if (codeLanguageSelect) codeLanguageSelect.value = language;
        const selected = this.getSelectedAtomic();
        if (selected) {
            this.#updateLanguageSpecificLabels(language);
            this.#updateSpecificMethodEditors(selected);
        }
    }

    // Display only: the model, the XML and the generated code keep the full port names
    #configurePortLabels() {
        const graph = this.#graph;
        const oldGetLabel = graph.getLabel;
        graph.getLabel = function(cell) {
            if (cell && cell.portObject instanceof Port) return Port.shortName(cell.portObject.getName());
            return oldGetLabel.apply(this, arguments);
        };

        graph.setTooltips(true);
        graph.getTooltipForCell = function(cell) {
            if (cell && cell.portObject instanceof Port) {
                return `${cell.portObject.getName()} : ${cell.portObject.getDataType()}`;
            }
            return null;
        };
    }

    #setupProjectForm() {
        // Initialize the File Name field with the current value
        this.updateProjectFileName();
        
        // Configure project Save button
        document.getElementById('project-save').onclick = async () => {
            const codeFolder = document.getElementById('project-code-folder').value.trim();
            const description = document.getElementById('project-description').value;
            
            // If there is a Code Folder value, create the folder
            if (codeFolder) {
                try {
                    const response = await fetch('structure_create_folder', {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
                        body: `subfolder=${encodeURIComponent(codeFolder)}`
                    });
                    
                    const data = await response.json();
                    
                    if (!data.success) {
                        this.#showErrorMessage(`Error creating folder: ${data.error}`);
                        return;
                    }
                    
                    // Show an informational message about the folder
                    const folderMsg = data.exists 
                        ? `Folder "${data.path}" already exists.` 
                        : `Folder "${data.path}" created successfully.`;
                    
                    this.#projectData.codeFolder = codeFolder;
                    this.#projectData.description = description;
                    
                    this.#showSuccessMessage(`Project properties saved successfully. ${folderMsg}`);
                } catch (error) {
                    console.error('Error creating folder:', error);
                    this.#showErrorMessage('Error creating folder. Check console for details.');
                }
            } else {
                // Without specific folder, just save data
                this.#projectData.codeFolder = '';
                this.#projectData.description = description;
                this.#showSuccessMessage('Project properties saved successfully.');
            }
        };
        
        // Configure project Reset button
        document.getElementById('project-reset').onclick = () => {
            document.getElementById('project-code-folder').value = this.#projectData.codeFolder;
            document.getElementById('project-description').value = this.#projectData.description;
            
            this.#showSuccessMessage('Project properties have been reset to their previous saved state.');
        };
    }

    #handleSelectionChange() {
        const cells = this.#graph.getSelectionCells();
        const defaultContent = document.getElementById('atomic-default-content');
        const atomicPropertiesForm = document.getElementById('atomic-properties-form');
        const portPropertiesForm = document.getElementById('port-properties-form');
        const codeDefaultContent = document.getElementById('code-default-content');
        const atomicCodeForm = document.getElementById('atomic-code-form');

        // Detect edge selection change to reset tooltip
        if (cells && cells.length > 0) {
            const cell = cells[0];
            if (cell.isEdge && cell.isEdge()) {
                // If it is a different edge than the previous one, reset state
                if (this.#selectedEdgeWithTooltip !== cell) {
                    this.#selectedEdgeWithTooltip = cell;
                    this.#tooltipShownForCurrentEdge = false;
                    // Hide the tooltip if it was visible
                    if (this.#tooltipElement) {
                        this.#tooltipElement.style.display = 'none';
                    }
                }
            } else {
                // Not an edge, fully reset state
                if (this.#selectedEdgeWithTooltip !== null) {
                    this.#selectedEdgeWithTooltip = null;
                    this.#tooltipShownForCurrentEdge = false;
                    if (this.#tooltipElement) {
                        this.#tooltipElement.style.display = 'none';
                    }
                }
            }
        } else {
            // No selection, reset state
            if (this.#selectedEdgeWithTooltip !== null) {
                this.#selectedEdgeWithTooltip = null;
                this.#tooltipShownForCurrentEdge = false;
                if (this.#tooltipElement) {
                    this.#tooltipElement.style.display = 'none';
                }
            }
        }

        if (!cells || cells.length === 0) {
            this.#coupledInterface?.handleSelection(null);
            this.#showDefaultView();
            return;
        }

        const cell = cells[0];
        if (this.#coupledInterface?.handleSelection(cell)) {
            return;
        }
        if (cell.atomicObject instanceof Atomic) {
            this.#showAtomicView(cell.atomicObject);
        }
        else if (cell.atomicInstanceObject instanceof AtomicInstance) {
            this.#showInstanceView(cell.atomicInstanceObject);
        }
        else if (cell.portObject instanceof Port) {
            // Check whether the port belongs to an instance
            const parentCell = cell.getParent();
            if (parentCell && parentCell.atomicInstanceObject instanceof AtomicInstance) {
                this.#showInstancePortView(cell.portObject, parentCell.atomicInstanceObject);
            } else {
                this.#showPortView(cell.portObject);
            }
        }
        else {
            this.#showDefaultView();
        }
    }

    #showDefaultView() {
        document.getElementById('atomic-default-content').style.display = 'block';
        document.getElementById('atomic-properties-form').style.display = 'none';
        document.getElementById('port-properties-form').style.display = 'none';
        document.getElementById('code-default-content').style.display = 'block';
        document.getElementById('atomic-code-form').style.display = 'none';
        // Instance tab elements
        const instanceDefault = document.getElementById('instance-default-content');
        const instanceForm = document.getElementById('instance-properties-form');
        const instancePortForm = document.getElementById('instance-port-properties-form');
        if (instanceDefault) instanceDefault.style.display = 'block';
        if (instanceForm) instanceForm.style.display = 'none';
        if (instancePortForm) instancePortForm.style.display = 'none';
    }

    #showAtomicView(atomic) {
        // Show/hide forms
        document.getElementById('atomic-default-content').style.display = 'none';
        document.getElementById('atomic-properties-form').style.display = 'block';
        document.getElementById('port-properties-form').style.display = 'none';
        document.getElementById('code-default-content').style.display = 'none';
        document.getElementById('atomic-code-form').style.display = 'block';

        // Set up form fields
        const atomicNameInput = document.getElementById('atomic-name');
        const atomicDescInput = document.getElementById('atomic-description');
        
        atomicNameInput.value = atomic.getName();
        atomicDescInput.value = atomic.getDescription();
        atomicNameInput.classList.remove('is-invalid'); // Clear previous validation
        document.getElementById('code-class-title').textContent = 'Class ' + atomic.getName();
        document.getElementById('code-language').value = atomic.getCodeLanguage();

        // Set up the atomic form buttons
        document.getElementById('atomic-save').onclick = () => {
            const newName = atomicNameInput.value.trim();
            
            // Validate that the name is not empty
            if (!newName) {
                atomicNameInput.classList.add('is-invalid');
                atomicNameInput.focus();
                return;
            }
            atomicNameInput.classList.remove('is-invalid');
            
            const oldName = atomic.getName();
            
            atomic.setName(newName);
            atomic.setDescription(atomicDescInput.value);
            document.getElementById('code-class-title').textContent = 'Class ' + atomic.getName();
            
            // If the name has changed, update the code editors of specific methods
            if (oldName !== newName) {
                this.#updateSpecificMethodEditors(atomic);
                // Notify that the atomic was renamed
                this.#notifyAtomicRenamed(oldName, newName, atomic);
            }
            
            // Show success message
            this.#showSuccessMessage('Atomic properties saved successfully.');
        };

        // Configure Reset with confirmation modal
        document.getElementById('atomic-reset').onclick = () => {
            // Show confirmation modal
            const modalElement = document.getElementById('confirmAtomicResetModal');
            if (!modalElement) return;
            const confirmModal = new bootstrap.Modal(modalElement);
            
            // Configure the confirm reset button
            document.getElementById('confirm-atomic-reset-btn').onclick = () => {
                atomicNameInput.value = atomic.getName();
                atomicDescInput.value = atomic.getDescription();
                atomicNameInput.classList.remove('is-invalid');
                confirmModal.hide();
                
                // Show success message
                this.#showSuccessMessage('Atomic properties have been reset to their previous saved state.');
            };
            
            confirmModal.show();
        };
        
        // Set up the language selector (the language is per project: it applies to all atomics)
        document.getElementById('code-language').onchange = () => {
            const language = document.getElementById('code-language').value;
            document.dispatchEvent(new CustomEvent('code-language-change', { detail: { language } }));
        };

        // Configure View Code button
        document.getElementById('code-view').onclick = () => {
            this.viewGeneratedCode(atomic);
        };

        // Initialize code editors
        this.#initCodeEditors(atomic);
        
        // Update labels and card visibility according to the current language
        this.#updateLanguageSpecificLabels(atomic.getCodeLanguage());
    }

    #showPortView(port) {
        // Show/hide forms
        document.getElementById('atomic-default-content').style.display = 'none';
        document.getElementById('atomic-properties-form').style.display = 'none';
        document.getElementById('port-properties-form').style.display = 'block';
        document.getElementById('code-default-content').style.display = 'block';
        document.getElementById('atomic-code-form').style.display = 'none';

        // Get the parent Atomic name
        const parentCell = port.getVertex().getParent();
        const atomicName = (parentCell && parentCell.atomicObject instanceof Atomic) 
            ? parentCell.atomicObject.getName() 
            : '';

        // Set up form fields
        const portNameInput = document.getElementById('port-name');
        const portDataTypeInput = document.getElementById('port-data-type');
        const portDescInput = document.getElementById('port-description');
        
        document.getElementById('port-atomic-name').value = atomicName;
        document.getElementById('port-type').value = port.getPortType();
        portNameInput.value = port.getName();
        portDataTypeInput.value = port.getDataType();
        portDescInput.value = port.getDescription();
        
        // Clear previous validations
        portNameInput.classList.remove('is-invalid');
        portDataTypeInput.classList.remove('is-invalid');

        // Configure port form buttons
        document.getElementById('port-save').onclick = () => {
            const newName = portNameInput.value.trim();
            const newDataType = portDataTypeInput.value.trim();
            
            // Validate required fields
            let isValid = true;
            
            if (!newName) {
                portNameInput.classList.add('is-invalid');
                isValid = false;
            } else {
                portNameInput.classList.remove('is-invalid');
            }
            
            if (!newDataType) {
                portDataTypeInput.classList.add('is-invalid');
                isValid = false;
            } else {
                portDataTypeInput.classList.remove('is-invalid');
            }
            
            if (!isValid) {
                // Focus on the first invalid field
                if (!newName) portNameInput.focus();
                else if (!newDataType) portDataTypeInput.focus();
                return;
            }
            
            port.setName(newName);
            port.setDataType(newDataType);
            port.setDescription(portDescInput.value);
            
            // Notify the parent Atomic that the port changed
            const parentCell = port.getVertex().getParent();
            if (parentCell && parentCell.atomicObject instanceof Atomic) {
                parentCell.atomicObject.notifyPortChanged(port);
            }
            
            // Revalidate the edges connected to this port
            this.#revalidatePortEdges(port);
            
            // Show success message
            this.#showSuccessMessage('Port properties saved successfully.');
        };

        // Configure Reset with confirmation modal
        document.getElementById('port-reset').onclick = () => {
            const modalElement = document.getElementById('confirmPortResetModal');
            if (!modalElement) return;
            const confirmModal = new bootstrap.Modal(modalElement);
            
            document.getElementById('confirm-port-reset-btn').onclick = () => {
                portNameInput.value = port.getName();
                portDataTypeInput.value = port.getDataType();
                portDescInput.value = port.getDescription();
                portNameInput.classList.remove('is-invalid');
                portDataTypeInput.classList.remove('is-invalid');
                confirmModal.hide();
                
                this.#showSuccessMessage('Port properties have been reset to their previous saved state.');
            };
            
            confirmModal.show();
        };
    }

    /**
     * Shows the properties view of an AtomicInstance
     * @param {AtomicInstance} instance - The instance to show
     * @private
     */
    #showInstanceView(instance) {
        // Hide Atomic forms
        document.getElementById('atomic-default-content').style.display = 'none';
        document.getElementById('atomic-properties-form').style.display = 'none';
        document.getElementById('port-properties-form').style.display = 'none';
        document.getElementById('code-default-content').style.display = 'block';
        document.getElementById('atomic-code-form').style.display = 'none';

        // Show the Instance form
        const instanceDefault = document.getElementById('instance-default-content');
        const instanceForm = document.getElementById('instance-properties-form');
        const instancePortForm = document.getElementById('instance-port-properties-form');
        
        if (instanceDefault) instanceDefault.style.display = 'none';
        if (instanceForm) instanceForm.style.display = 'block';
        if (instancePortForm) instancePortForm.style.display = 'none';

        // Set up form fields
        const instanceNameInput = document.getElementById('instance-name');
        const instanceDescInput = document.getElementById('instance-description');
        
        instanceNameInput.value = instance.getName();
        document.getElementById('instance-model').value = instance.getAtomicModel().getName();
        instanceDescInput.value = instance.getDescription();
        
        // Clear previous validations
        instanceNameInput.classList.remove('is-invalid');

        // Show the port list
        this.#renderInstancePortsList(instance);

        // Set up buttons
        document.getElementById('instance-save').onclick = () => {
            const newName = instanceNameInput.value.trim();
            
            // Validate required field
            if (!newName) {
                instanceNameInput.classList.add('is-invalid');
                instanceNameInput.focus();
                return;
            }
            instanceNameInput.classList.remove('is-invalid');
            
            instance.setName(newName);
            instance.setDescription(instanceDescInput.value);
            
            // Show success message
            this.#showSuccessMessage('Instance properties saved successfully.');
        };

        // Configure Reset with confirmation modal
        document.getElementById('instance-reset').onclick = () => {
            const modalElement = document.getElementById('confirmInstanceResetModal');
            if (!modalElement) return;
            const confirmModal = new bootstrap.Modal(modalElement);
            
            document.getElementById('confirm-instance-reset-btn').onclick = () => {
                instanceNameInput.value = instance.getName();
                instanceDescInput.value = instance.getDescription();
                instanceNameInput.classList.remove('is-invalid');
                confirmModal.hide();
                
                this.#showSuccessMessage('Instance properties have been reset to their previous saved state.');
            };
            
            confirmModal.show();
        };

        document.getElementById('instance-sync').onclick = () => {
            instance.syncWithModel();
            this.#renderInstancePortsList(instance);
        };

        // Activate the Instance tab
        const instanceTab = document.getElementById('instance-tab');
        if (instanceTab) {
            const tab = new bootstrap.Tab(instanceTab);
            tab.show();
        }
    }

    /**
     * Renders the port list of an instance
     * @param {AtomicInstance} instance
     * @private
     */
    #renderInstancePortsList(instance) {
        const container = document.getElementById('instance-ports-list');
        if (!container) return;

        container.innerHTML = '';

        const inPorts = instance.getInPorts();
        const outPorts = instance.getOutPorts();

        // IN Ports
        if (inPorts.length > 0) {
            const inLabel = document.createElement('div');
            inLabel.className = 'text-muted small fw-bold';
            inLabel.textContent = 'IN Ports:';
            container.appendChild(inLabel);

            inPorts.forEach(port => {
                const portItem = document.createElement('div');
                portItem.className = 'small ps-2';
                portItem.innerHTML = `<span class="text-primary">→</span> ${port.getName()} <span class="text-muted">(${port.getDataType() || 'any'})</span>`;
                container.appendChild(portItem);
            });
        }

        // OUT Ports
        if (outPorts.length > 0) {
            const outLabel = document.createElement('div');
            outLabel.className = 'text-muted small fw-bold mt-1';
            outLabel.textContent = 'OUT Ports:';
            container.appendChild(outLabel);

            outPorts.forEach(port => {
                const portItem = document.createElement('div');
                portItem.className = 'small ps-2';
                portItem.innerHTML = `<span class="text-success">←</span> ${port.getName()} <span class="text-muted">(${port.getDataType() || 'any'})</span>`;
                container.appendChild(portItem);
            });
        }

        // If there are no ports
        if (inPorts.length === 0 && outPorts.length === 0) {
            container.innerHTML = '<span class="text-muted small">No ports defined</span>';
        }
    }

    /**
     * Shows the properties view of an instance port (read-only)
     * @param {Port} port - The port to show
     * @param {AtomicInstance} instance - The parent instance
     * @private
     */
    #showInstancePortView(port, instance) {
        // Hide Atomic forms
        document.getElementById('atomic-default-content').style.display = 'none';
        document.getElementById('atomic-properties-form').style.display = 'none';
        document.getElementById('port-properties-form').style.display = 'none';
        document.getElementById('code-default-content').style.display = 'block';
        document.getElementById('atomic-code-form').style.display = 'none';

        // Show the Instance port form
        const instanceDefault = document.getElementById('instance-default-content');
        const instanceForm = document.getElementById('instance-properties-form');
        const instancePortForm = document.getElementById('instance-port-properties-form');
        
        if (instanceDefault) instanceDefault.style.display = 'none';
        if (instanceForm) instanceForm.style.display = 'none';
        if (instancePortForm) instancePortForm.style.display = 'block';

        // Set up form fields (read-only)
        // Show "Atomic Model -> Instance Name"
        const atomicModelName = instance.getAtomicModel().getName();
        const instanceName = instance.getName();
        document.getElementById('instance-port-atomic-instance').value = `${atomicModelName} -> ${instanceName}`;
        document.getElementById('instance-port-type').value = port.getPortType();
        document.getElementById('instance-port-name').value = port.getName();
        document.getElementById('instance-port-data-type').value = port.getDataType();
        document.getElementById('instance-port-description').value = port.getDescription();

        // Check for data type errors in the connections of this port
        const edges = this.#graph.getEdges(port.getVertex());
        const errorAlert = document.getElementById('instance-port-datatype-error-alert');
        const errorMessage = document.getElementById('instance-port-error-message');
        
        let hasError = false;
        let errorDetails = [];
        
        if (edges && edges.length > 0) {
            edges.forEach(edge => {
                if (!this.#validateEdgeDataTypes(edge)) {
                    hasError = true;
                    
                    // Get connection error info
                    const source = edge.source;
                    const target = edge.target;
                    
                    if (source && target && source.portObject && target.portObject) {
                        const sourcePort = source.portObject;
                        const targetPort = target.portObject;
                        const sourceParent = source.getParent();
                        const targetParent = target.getParent();
                        
                        let otherPort = null;
                        let otherInstance = null;
                        
                        // Determine which is the other port (not the current one)
                        if (sourcePort === port) {
                            otherPort = targetPort;
                            otherInstance = targetParent.atomicInstanceObject || targetParent.atomicObject;
                        } else {
                            otherPort = sourcePort;
                            otherInstance = sourceParent.atomicInstanceObject || sourceParent.atomicObject;
                        }
                        
                        if (otherPort && otherInstance) {
                            const otherName = otherInstance.getName ? otherInstance.getName() : 'Unknown';
                            errorDetails.push(
                                `Connected to <strong>${otherPort.getPortType()} port "${otherPort.getName()}"</strong> ` +
                                `in <strong>${otherName}</strong> with type <strong>"${otherPort.getDataType()}"</strong>`
                            );
                        }
                    }
                }
            });
        }
        
        if (hasError && errorDetails.length > 0) {
            const currentType = port.getDataType();
            const portTypeName = port.getPortType() === Port.IN ? 'Input' : 'Output';
            
            errorMessage.innerHTML = 
                `This ${portTypeName} port has type <strong>"${currentType}"</strong> but is connected to:<br>` +
                errorDetails.map(detail => `• ${detail}`).join('<br>') +
                `<br><br><em>Please correct the port data types in the atomic models to match.</em>`;
            
            errorAlert.style.display = 'block';
        } else {
            errorAlert.style.display = 'none';
        }

        // Activate the Instance tab
        const instanceTab = document.getElementById('instance-tab');
        if (instanceTab) {
            const tab = new bootstrap.Tab(instanceTab);
            tab.show();
        }
    }

    #initCodeEditors(atomic) {
        const parts = Atomic.codeParts;
        const readOnlyMethods = ['deltint', 'deltext', 'lambda'];
        const language = atomic.getCodeLanguage();
        
        for (const part of parts) {
            const declareId = `${part}-declare`;
            if (document.getElementById(declareId)) {
                this.#initOrUpdateEditor(declareId, atomic.getCode(part, 'declare') || '', readOnlyMethods.includes(part));
            }
            if (part !== 'attributes' && part !== 'libraries') {
                const bodyId = `${part}-body`;
                if (document.getElementById(bodyId)) {
                    if (readOnlyMethods.includes(part)) {
                        // For special methods, generate code according to language
                        let codeContent = '';
                        
                        if (language === 'Python') {
                            if (part === 'deltint') {
                                codeContent = `# deltint implementation for Python
self.${this.#convertClassNameToSnakeCase(atomic.getName())}_imp.deltint(self)`;
                            } else if (part === 'deltext') {
                                codeContent = `# deltext implementation for Python
self.${this.#convertClassNameToSnakeCase(atomic.getName())}_imp.deltext(e, self)`;
                            } else if (part === 'lambda') {
                                codeContent = `# lambdaf implementation for Python
self.${this.#convertClassNameToSnakeCase(atomic.getName())}_imp.lambdaf(self)`;
                            }
                        } else if (language === 'Rust') {
                            if (part === 'deltint') {
                                codeContent = `// deltint implementation for Rust
${this.#convertClassNameToSnakeCase(atomic.getName())}_imp::delta_int(self);`;
                            } else if (part === 'deltext') {
                                codeContent = `// deltext implementation for Rust
${this.#convertClassNameToSnakeCase(atomic.getName())}_imp::delta_ext(self, e);`;
                            } else if (part === 'lambda') {
                                codeContent = `// lambda implementation for Rust
${this.#convertClassNameToSnakeCase(atomic.getName())}_imp::lambda(self);`;
                            }
                        } else if (language === 'Rust No-Std') {
                            if (part === 'deltint') {
                                codeContent = `${this.#convertClassNameToSnakeCase(atomic.getName())}_imp::delta_int(state);`;
                            } else if (part === 'deltext') {
                                codeContent = `${this.#convertClassNameToSnakeCase(atomic.getName())}_imp::delta_ext(state, x, e);`;
                            } else if (part === 'lambda') {
                                codeContent = `${this.#convertClassNameToSnakeCase(atomic.getName())}_imp::lambda(state, output);`;
                            }
                        } else {
                            if (part === 'deltint') {
                                codeContent = `// deltint implementation for Java
this.${this.#toLowerCamelCase(atomic.getName())}Imp.deltint(this);`;
                            } else if (part === 'deltext') {
                                codeContent = `// deltext implementation for Java
this.${this.#toLowerCamelCase(atomic.getName())}Imp.deltext(e, this);`;
                            } else if (part === 'lambda') {
                                codeContent = `// lambda implementation for Java
this.${this.#toLowerCamelCase(atomic.getName())}Imp.lambda(this);`;
                            }
                        }
                        
                        this.#initOrUpdateEditor(bodyId, codeContent, true);
                    } else {
                        this.#initOrUpdateEditor(bodyId, atomic.getCode(part, 'body') || '', false);
                    }
                }
            }
        }
        this.#setupCollapsibleHeaders();
    }
    
    // Method to specifically update the editors of deltint, deltext and lambda methods
    #updateSpecificMethodEditors(atomic) {
        const methodsToUpdate = ['deltint', 'deltext', 'lambda'];
        const language = atomic.getCodeLanguage();
        
        for (const method of methodsToUpdate) {
            const bodyId = `${method}-body`;
            if (document.getElementById(bodyId)) {
                let codeContent = '';
                
                if (language === 'Python') {
                    if (method === 'deltint') {
                        codeContent = `# deltint implementation for Python
self.${this.#convertClassNameToSnakeCase(atomic.getName())}_imp.deltint(self)`;
                    } else if (method === 'deltext') {
                        codeContent = `# deltext implementation for Python
self.${this.#convertClassNameToSnakeCase(atomic.getName())}_imp.deltext(e, self)`;
                    } else if (method === 'lambda') {
                        codeContent = `# lambdaf implementation for Python
self.${this.#convertClassNameToSnakeCase(atomic.getName())}_imp.lambdaf(self)`;
                    }
                } else if (language === 'Rust') {
                    if (method === 'deltint') {
                        codeContent = `// deltint implementation for Rust
${this.#convertClassNameToSnakeCase(atomic.getName())}_imp::delta_int(self);`;
                    } else if (method === 'deltext') {
                        codeContent = `// deltext implementation for Rust
${this.#convertClassNameToSnakeCase(atomic.getName())}_imp::delta_ext(self, e);`;
                    } else if (method === 'lambda') {
                        codeContent = `// lambda implementation for Rust
${this.#convertClassNameToSnakeCase(atomic.getName())}_imp::lambda(self);`;
                    }
                } else if (language === 'Rust No-Std') {
                    if (method === 'deltint') {
                        codeContent = `${this.#convertClassNameToSnakeCase(atomic.getName())}_imp::delta_int(state);`;
                    } else if (method === 'deltext') {
                        codeContent = `${this.#convertClassNameToSnakeCase(atomic.getName())}_imp::delta_ext(state, x, e);`;
                    } else if (method === 'lambda') {
                        codeContent = `${this.#convertClassNameToSnakeCase(atomic.getName())}_imp::lambda(state, output);`;
                    }
                } else {
                    if (method === 'deltint') {
                        codeContent = `// deltint implementation for Java
this.${this.#toLowerCamelCase(atomic.getName())}Imp.deltint(this);`;
                    } else if (method === 'deltext') {
                        codeContent = `// deltext implementation for Java
this.${this.#toLowerCamelCase(atomic.getName())}Imp.deltext(e, this);`;
                    } else if (method === 'lambda') {
                        codeContent = `// lambda implementation for Java
this.${this.#toLowerCamelCase(atomic.getName())}Imp.lambda(this);`;
                    }
                }
                
                this.#initOrUpdateEditor(bodyId, codeContent, true);
            }
        }
    }

    #initOrUpdateEditor(elementId, value, readOnly = false) {
        const atomic = this.getSelectedAtomic();
        const language = atomic ? atomic.getCodeLanguage() : 'Java';
        
        // Determine editor mode according to language
        let mode = 'text/x-java'; // Default Java
        if (language === 'Python') mode = 'python';
        else if (language === 'Rust' || language === 'Rust No-Std') mode = 'rust';
        
        if (this.#codeEditors[elementId]) {
            this.#codeEditors[elementId].setValue(value);
            this.#codeEditors[elementId].setOption('readOnly', readOnly);
            this.#codeEditors[elementId].setOption('mode', mode);
            
            if (readOnly) {
                this.#codeEditors[elementId].getWrapperElement().classList.add('cm-disabled');
            } else {
                this.#codeEditors[elementId].getWrapperElement().classList.remove('cm-disabled');
            }
            
            // Ensure the editor refreshes after updating its value
            setTimeout(() => {
                this.#codeEditors[elementId].refresh();
            }, 10);
            
            return;
        }
        const element = document.getElementById(elementId);
        if (element) {
            this.#codeEditors[elementId] = CodeMirror(element, {
                value: value,
                mode: mode,
                lineNumbers: true,
                indentUnit: 4,
                lineWrapping: false, // Disable line wrapping to allow horizontal scroll
                theme: 'default',
                readOnly: readOnly,
                scrollbarStyle: 'native' // Make sure the native scrollbars are shown
            });
            if (readOnly) {
                this.#codeEditors[elementId].getWrapperElement().classList.add('cm-disabled');
            }
            this.#codeEditors[elementId].refresh();
        }
    }

    #setupCollapsibleHeaders() {
        const collapsibleHeaders = document.querySelectorAll('.collapsible-header');
        collapsibleHeaders.forEach(header => {
            const targetId = header.getAttribute('data-bs-target');
            const contentElement = document.querySelector(targetId);
            const iconElement = header.querySelector('.collapse-icon');
            if (contentElement.classList.contains('show')) {
                iconElement.textContent = '-';
            } else {
                iconElement.textContent = '+';
            }
            contentElement.addEventListener('shown.bs.collapse', () => {
                iconElement.textContent = '-';
                const editors = contentElement.querySelectorAll('.CodeMirror');
                editors.forEach(editor => {
                    const cmInstance = editor.CodeMirror;
                    if (cmInstance) {
                        setTimeout(() => cmInstance.refresh(), 10);
                    }
                });
            });
            contentElement.addEventListener('hidden.bs.collapse', () => {
                iconElement.textContent = '+';
            });
        });
    }
    
    #updateLanguageSpecificLabels(language) {
        // Update language-specific labels
        const lambdaHeader = document.querySelector('[data-bs-target="#lambda-content"] h6');
        const generateImpBtn = document.getElementById('generate-imp');
        const generateImpDeltextBtn = document.getElementById('generate-imp-deltext');
        const generateImpLambdaBtn = document.getElementById('generate-imp-lambda');
        const editImpBtn = document.getElementById('edit-imp');
        const editImpDeltextBtn = document.getElementById('edit-imp-deltext');
        const editImpLambdaBtn = document.getElementById('edit-imp-lambda');
        const viewCodeBtn = document.getElementById('code-view');
        const initializeCard = document.getElementById('initialize-card');
        const exitCard = document.getElementById('exit-card');
        const constructorHeader = document.querySelector('[data-bs-target="#constructor-content"] h6');

        // In Rust No-Std the box builds the state struct instead of a class constructor
        if (constructorHeader) {
            constructorHeader.textContent = (language === 'Rust No-Std') ? 'Attribute implementation' : 'Constructor';
        }

        // Rust No-Std only uses the Body, so its Declare box is disabled
        const constructorDeclareEditor = this.#codeEditors['constructor-declare'];
        if (constructorDeclareEditor) {
            const declareDisabled = (language === 'Rust No-Std');
            constructorDeclareEditor.setOption('readOnly', declareDisabled);
            constructorDeclareEditor.getWrapperElement().classList.toggle('cm-disabled', declareDisabled);
        }
        
        // Show/hide initialize and exit cards according to language
        if (language === 'Rust' || language === 'Rust No-Std') {
            if (initializeCard) initializeCard.style.display = 'none';
            if (exitCard) exitCard.style.display = 'none';
        } else {
            if (initializeCard) initializeCard.style.display = '';
            if (exitCard) exitCard.style.display = '';
        }
        
        if (language === 'Python') {
            if (lambdaHeader) lambdaHeader.textContent = 'Method lambdaf';
            if (generateImpBtn) generateImpBtn.textContent = 'Generate new python implementation file';
            if (generateImpDeltextBtn) generateImpDeltextBtn.textContent = 'Generate new python implementation file';
            if (generateImpLambdaBtn) generateImpLambdaBtn.textContent = 'Generate new python implementation file';
            if (editImpBtn) editImpBtn.textContent = 'Edit current python implementation file';
            if (editImpDeltextBtn) editImpDeltextBtn.textContent = 'Edit current python implementation file';
            if (editImpLambdaBtn) editImpLambdaBtn.textContent = 'Edit current python implementation file';
            if (viewCodeBtn) viewCodeBtn.textContent = 'View Python Code';
            
            // Update method content for Python
            const atomic = this.getSelectedAtomic();
            if (atomic) {
                // Update the declare field of deltext for Python
                if (this.#codeEditors['deltext-declare']) {
                    this.#codeEditors['deltext-declare'].setValue('e');
                }
                
                // Update deltint for Python
                if (this.#codeEditors['deltint-body']) {
                    const pythonDeltint = `# deltint implementation for Python
self.${this.#convertClassNameToSnakeCase(atomic.getName())}_imp.deltint(self)`;
                    this.#codeEditors['deltint-body'].setValue(pythonDeltint);
                }
                
                // Update deltext for Python
                if (this.#codeEditors['deltext-body']) {
                    const pythonDeltext = `# deltext implementation for Python
self.${this.#convertClassNameToSnakeCase(atomic.getName())}_imp.deltext(e, self)`;
                    this.#codeEditors['deltext-body'].setValue(pythonDeltext);
                }
                
                // Update lambda for Python
                if (this.#codeEditors['lambda-body']) {
                    const pythonLambda = `# lambdaf implementation for Python
self.${this.#convertClassNameToSnakeCase(atomic.getName())}_imp.lambdaf(self)`;
                    this.#codeEditors['lambda-body'].setValue(pythonLambda);
                }
            }
        } else if (language === 'Rust') {
            if (lambdaHeader) lambdaHeader.textContent = 'Method lambda';
            if (generateImpBtn) generateImpBtn.textContent = 'Generate new rust implementation file';
            if (generateImpDeltextBtn) generateImpDeltextBtn.textContent = 'Generate new rust implementation file';
            if (generateImpLambdaBtn) generateImpLambdaBtn.textContent = 'Generate new rust implementation file';
            if (editImpBtn) editImpBtn.textContent = 'Edit current rust implementation file';
            if (editImpDeltextBtn) editImpDeltextBtn.textContent = 'Edit current rust implementation file';
            if (editImpLambdaBtn) editImpLambdaBtn.textContent = 'Edit current rust implementation file';
            if (viewCodeBtn) viewCodeBtn.textContent = 'View Rust Code';
            
            // Update method content for Rust
            const atomicRust = this.getSelectedAtomic();
            if (atomicRust) {
                // Update the declare field of deltext for Rust
                if (this.#codeEditors['deltext-declare']) {
                    this.#codeEditors['deltext-declare'].setValue('e: f64');
                }
                
                // Update deltint for Rust
                if (this.#codeEditors['deltint-body']) {
                    const rustDeltint = `// deltint implementation for Rust
${this.#convertClassNameToSnakeCase(atomicRust.getName())}_imp::delta_int(self);`;
                    this.#codeEditors['deltint-body'].setValue(rustDeltint);
                }
                
                // Update deltext for Rust
                if (this.#codeEditors['deltext-body']) {
                    const rustDeltext = `// deltext implementation for Rust
${this.#convertClassNameToSnakeCase(atomicRust.getName())}_imp::delta_ext(self, e);`;
                    this.#codeEditors['deltext-body'].setValue(rustDeltext);
                }
                
                // Update lambda for Rust
                if (this.#codeEditors['lambda-body']) {
                    const rustLambda = `// lambda implementation for Rust
${this.#convertClassNameToSnakeCase(atomicRust.getName())}_imp::lambda(self);`;
                    this.#codeEditors['lambda-body'].setValue(rustLambda);
                }
            }
        } else if (language === 'Rust No-Std') {
            if (lambdaHeader) lambdaHeader.textContent = 'Method lambda';
            if (generateImpBtn) generateImpBtn.textContent = 'Generate new rust no-std implementation file';
            if (generateImpDeltextBtn) generateImpDeltextBtn.textContent = 'Generate new rust no-std implementation file';
            if (generateImpLambdaBtn) generateImpLambdaBtn.textContent = 'Generate new rust no-std implementation file';
            if (editImpBtn) editImpBtn.textContent = 'Edit current rust no-std implementation file';
            if (editImpDeltextBtn) editImpDeltextBtn.textContent = 'Edit current rust no-std implementation file';
            if (editImpLambdaBtn) editImpLambdaBtn.textContent = 'Edit current rust no-std implementation file';
            if (viewCodeBtn) viewCodeBtn.textContent = 'View Rust No-Std Code';
            
            // Update method content for Rust No-Std
            const atomicNoStd = this.getSelectedAtomic();
            if (atomicNoStd) {
                // Update the declare field of deltext for Rust No-Std
                if (this.#codeEditors['deltext-declare']) {
                    this.#codeEditors['deltext-declare'].setValue('e: f64');
                }
                
                // Update deltint for Rust No-Std
                if (this.#codeEditors['deltint-body']) {
                    const noStdDeltint = `${this.#convertClassNameToSnakeCase(atomicNoStd.getName())}_imp::delta_int(state);`;
                    this.#codeEditors['deltint-body'].setValue(noStdDeltint);
                }
                
                // Update deltext for Rust No-Std
                if (this.#codeEditors['deltext-body']) {
                    const noStdDeltext = `${this.#convertClassNameToSnakeCase(atomicNoStd.getName())}_imp::delta_ext(state, x, e);`;
                    this.#codeEditors['deltext-body'].setValue(noStdDeltext);
                }
                
                // Update lambda for Rust No-Std
                if (this.#codeEditors['lambda-body']) {
                    const noStdLambda = `${this.#convertClassNameToSnakeCase(atomicNoStd.getName())}_imp::lambda(state, output);`;
                    this.#codeEditors['lambda-body'].setValue(noStdLambda);
                }
            }
        } else {
            if (lambdaHeader) lambdaHeader.textContent = 'Method lambda';
            if (generateImpBtn) generateImpBtn.textContent = 'Generate new java implementation file';
            if (generateImpDeltextBtn) generateImpDeltextBtn.textContent = 'Generate new java implementation file';
            if (generateImpLambdaBtn) generateImpLambdaBtn.textContent = 'Generate new java implementation file';
            if (editImpBtn) editImpBtn.textContent = 'Edit current java implementation file';
            if (editImpDeltextBtn) editImpDeltextBtn.textContent = 'Edit current java implementation file';
            if (editImpLambdaBtn) editImpLambdaBtn.textContent = 'Edit current java implementation file';
            if (viewCodeBtn) viewCodeBtn.textContent = 'View Java Code';
            
            // Update method content for Java
            const atomic = this.getSelectedAtomic();
            if (atomic) {
                // Update the declare field of deltext for Java
                if (this.#codeEditors['deltext-declare']) {
                    this.#codeEditors['deltext-declare'].setValue('double e');
                }
                
                // Update deltint for Java
                if (this.#codeEditors['deltint-body']) {
                    const javaDeltint = `// deltint implementation for Java
this.${this.#toLowerCamelCase(atomic.getName())}Imp.deltint(this);`;
                    this.#codeEditors['deltint-body'].setValue(javaDeltint);
                }
                
                // Update deltext for Java
                if (this.#codeEditors['deltext-body']) {
                    const javaDeltext = `// deltext implementation for Java
this.${this.#toLowerCamelCase(atomic.getName())}Imp.deltext(e, this);`;
                    this.#codeEditors['deltext-body'].setValue(javaDeltext);
                }
                
                // Update lambda for Java
                if (this.#codeEditors['lambda-body']) {
                    const javaLambda = `// lambda implementation for Java
this.${this.#toLowerCamelCase(atomic.getName())}Imp.lambda(this);`;
                    this.#codeEditors['lambda-body'].setValue(javaLambda);
                }
            }
        }
        
        // Update the CodeMirror mode for all editors
        for (const editorId in this.#codeEditors) {
            let mode = 'text/x-java'; // Default Java
            if (language === 'Python') mode = 'python';
            else if (language === 'Rust' || language === 'Rust No-Std') mode = 'rust';
            
            this.#codeEditors[editorId].setOption('mode', mode);
            this.#codeEditors[editorId].setOption('lineWrapping', false); // Ensure horizontal scroll is enabled
            this.#codeEditors[editorId].setOption('scrollbarStyle', 'native'); // Ensure scroll bars are visible
        }
    }

    // Public method to show the generated code
    viewGeneratedCode(atomic) {
        // Update the atomic code with the current values of the editors before generating
        const parts = Atomic.codeParts;
        
        for (const part of parts) {
            const declareId = `${part}-declare`;
            if (this.#codeEditors[declareId]) {
                const declareValue = this.#codeEditors[declareId].getValue();
                atomic.setCode(part, 'declare', declareValue);
            }
            if (part !== 'attributes' && part !== 'libraries') {
                const bodyId = `${part}-body`;
                if (this.#codeEditors[bodyId]) {
                    const bodyValue = this.#codeEditors[bodyId].getValue();
                    atomic.setCode(part, 'body', bodyValue);
                }
            }
        }
        
        const generatedCode = atomic.generateCode();
        const viewerElement = document.getElementById('generated-code');
        const language = atomic.getCodeLanguage();
        
        while (viewerElement.firstChild) {
            viewerElement.removeChild(viewerElement.firstChild);
        }
        
        // Determine editor mode according to language
        let editorMode = 'text/x-java'; // Default Java
        if (language === 'Python') editorMode = 'python';
        else if (language === 'Rust' || language === 'Rust No-Std') editorMode = 'rust';
        
        const codeViewer = CodeMirror(viewerElement, {
            value: generatedCode,
            mode: editorMode,
            lineNumbers: true,
            readOnly: true,
            theme: 'default',
            lineWrapping: false, // Disable line wrapping to allow horizontal scroll
            scrollbarStyle: 'native' // Ensure native scroll bars are shown
        });
        
        const modalElement = document.getElementById('codeViewModal');
        if (!modalElement) return;
        const codeViewModal = new bootstrap.Modal(modalElement);
        
        // Add event to resize CodeMirror when modal is fully visible
        modalElement.addEventListener('shown.bs.modal', function() {
            codeViewer.refresh();
            codeViewer.setSize('100%', '100%');
        }, { once: true });
        
        codeViewModal.show();
        
        // Generate file name according to language
        let fileExtension = '.java';
        let fileName = atomic.getName();
        let baseTitle = 'Generated Java Code';
        
        if (language === 'Python') {
            fileExtension = '.py';
            fileName = this.#convertClassNameToSnakeCase(atomic.getName());
            baseTitle = 'Generated Python Code';
        } else if (language === 'Rust') {
            fileExtension = '.rs';
            fileName = this.#convertClassNameToSnakeCase(atomic.getName());
            baseTitle = 'Generated Rust Code';
        } else if (language === 'Rust No-Std') {
            fileExtension = '.rs';
            fileName = this.#convertClassNameToSnakeCase(atomic.getName());
            baseTitle = 'Generated Rust No-Std Code';
        }
        
        fileName = `${fileName}${fileExtension}`;
        
        // Update modal title with file name
        document.getElementById('codeViewModalLabel').textContent = `${baseTitle} - ${fileName}`;
        
        // Configure the copy button
        const copyBtn = document.getElementById('copyCodeViewBtn');
        if (copyBtn) {
            // Remove the previous listener if it exists
            copyBtn.replaceWith(copyBtn.cloneNode(true));
            const newCopyBtn = document.getElementById('copyCodeViewBtn');
            
            newCopyBtn.onclick = () => {
                navigator.clipboard.writeText(generatedCode).then(() => {
                    // Temporarily change button text
                    const originalText = newCopyBtn.textContent;
                    newCopyBtn.textContent = 'Copied!';
                    newCopyBtn.classList.remove('btn-primary');
                    newCopyBtn.classList.add('btn-success');
                    
                    setTimeout(() => {
                        newCopyBtn.textContent = originalText;
                        newCopyBtn.classList.remove('btn-success');
                        newCopyBtn.classList.add('btn-primary');
                    }, 1500);
                }).catch(err => {
                    console.error('Error copying to clipboard:', err);
                });
            };
        }
            
        // Make sure the editor refreshes when the modal is shown
        document.getElementById('codeViewModal').addEventListener('shown.bs.modal', function() {
            codeViewer.refresh();
        }, { once: true });
    }

    #configureScroll() {
        const graph = this.#graph;
        graph.setGridSize(10);
        graph.view.getBackgroundPane().style.overflow = 'visible';
        graph.view.getDrawPane().style.overflow = 'visible';
        graph.addListener(mxEvent.CELLS_ADDED, () => this.#updateCanvasSize());
        graph.addListener(mxEvent.CELLS_REMOVED, () => this.#updateCanvasSize());
        graph.addListener(mxEvent.CELLS_MOVED, () => this.#updateCanvasSize());
        graph.addListener(mxEvent.CELLS_RESIZED, () => this.#updateCanvasSize());
        // Do not call updateCanvasSize() on initialization to avoid unnecessary scrolls
    }

    #updateCanvasSize() {
        const graph = this.#graph;
        const bounds = graph.getGraphBounds();
        
        // If there is no content (empty graph), do not create sizer
        if (bounds.width === 0 && bounds.height === 0) {
            const sizer = graph.container.querySelector('.graph-sizer');
            if (sizer) {
                sizer.remove();
            }
            return;
        }
        
        const margin = 100;
        const containerWidth = graph.container.clientWidth;
        const containerHeight = graph.container.clientHeight;
        const requiredWidth = Math.max(bounds.x + bounds.width + margin, 1);
        const requiredHeight = Math.max(bounds.y + bounds.height + margin, 1);
        
        // Only create/update the sizer if scrolling is really needed
        if (requiredWidth > containerWidth || requiredHeight > containerHeight) {
            let sizer = graph.container.querySelector('.graph-sizer');
            if (!sizer) {
                sizer = document.createElement('div');
                sizer.className = 'graph-sizer';
                sizer.style.position = 'absolute';
                sizer.style.visibility = 'hidden';
                graph.container.appendChild(sizer);
            }
            
            sizer.style.width = requiredWidth + 'px';
            sizer.style.height = requiredHeight + 'px';
        } else {
            // If the content fits, remove the sizer so there are no scrollbars
            const sizer = graph.container.querySelector('.graph-sizer');
            if (sizer) {
                sizer.remove();
            }
        }
    }

    #configureStyles() {
        let style = this.#graph.getStylesheet().getDefaultVertexStyle();
        style[mxConstants.STYLE_FILLCOLOR] = '#FFFFFF';
        style[mxConstants.STYLE_STROKECOLOR] = '#000000';
        style[mxConstants.STYLE_FONTCOLOR] = '#000000';
        let edgeStyle = this.#graph.getStylesheet().getDefaultEdgeStyle();
        edgeStyle[mxConstants.STYLE_ROUNDED] = true;
        edgeStyle[mxConstants.STYLE_STROKEWIDTH] = 2;
        edgeStyle[mxConstants.STYLE_STROKECOLOR] = '#333333';
        edgeStyle[mxConstants.STYLE_EDGE] = mxEdgeStyle.OrthConnector;
        edgeStyle[mxConstants.STYLE_ENDARROW] = mxConstants.ARROW_CLASSIC;
    }

    #configureConnectionConstraints() {
        // If connections are disabled, do not configure anything
        if (!this.#connectable) {
            this.#graph.setPortsEnabled(false);
            return;
        }
        
        const graph = this.#graph;
        const self = this; // Reference to 'this' for use in callbacks
        graph.connectionHandler.isValidTarget = function(cell) {
            return cell && cell.portObject instanceof Port;
        };
        graph.connectionHandler.isValidSource = function(cell) {
            return cell && cell.portObject instanceof Port;
        };
        graph.connectionHandler.validTargetColor = '#00FF00';
        graph.connectionHandler.invalidTargetColor = '#FF0000';
        graph.connectionHandler.createEdgeState = function(me) {
            const edge = graph.createEdge(null, null, null, null, null);
            const style = graph.getCellStyle(edge);
            style[mxConstants.STYLE_EDGE] = mxEdgeStyle.OrthConnector;
            style[mxConstants.STYLE_JETTY_SIZE] = 10;
            return new mxCellState(graph.view, edge, style);
        };
        graph.setEdgeLabelsMovable(false);
        graph.setPortsEnabled(true);
        graph.getView().updateEdgeBounds = function(state) {
            if (state.cell.isEdge() && state.absolutePoints != null && state.absolutePoints.length > 1) {
                mxGraphView.prototype.updateEdgeBounds.apply(this, arguments);
            }
        };
        new mxEdgeHandler(graph);
        graph.multiplicities.push(new mxMultiplicity(
            true, Port.IN, null, null, null, null, null
        ));
        graph.multiplicities.push(new mxMultiplicity(
            false, Port.OUT, null, null, null, null, null
        ));
        const oldConnectionAllowed = graph.isConnectionAllowed;
        graph.isConnectionAllowed = function(source, target, edge) {
            if (!oldConnectionAllowed.apply(this, arguments)) {
                return false;
            }
            if (!source || !source.portObject || !(source.portObject instanceof Port)) {
                return false;
            }
            if (!target || !target.portObject || !(target.portObject instanceof Port)) {
                return false;
            }
            return (source.portObject.getPortType() === Port.IN &&
                   target.portObject.getPortType() === Port.OUT) ||
                   (source.portObject.getPortType() === Port.OUT &&
                   target.portObject.getPortType() === Port.IN);
        };
        graph.addListener(mxEvent.CELLS_ADDED, function(sender, evt) {
            const cells = evt.getProperty('cells');
            for (let i = 0; i < cells.length; i++) {
                const cell = cells[i];
                if (cell.isEdge()) {
                    // Validate port data types and update the edge style
                    self.#validateAndUpdateEdgeStyle(cell);
                }
            }
        });
    }

    /**
     * Sets up the mouse cursor to show "pointer" when hovering over ports
     * and tooltips for edges with data type errors
     * @private
     */
    #configurePortCursor() {
        const graph = this.#graph;
        const container = this.#container;
        const self = this;
        
        // Create the tooltip element for edges with errors
        let tooltip = document.createElement('div');
        tooltip.id = 'edge-error-tooltip';
        tooltip.style.cssText = `
            position: absolute;
            background-color: #dc3545;
            color: white;
            padding: 8px 12px;
            padding-right: 30px;
            border-radius: 4px;
            font-size: 12px;
            z-index: 10000;
            pointer-events: auto;
            display: none;
            box-shadow: 0 2px 8px rgba(0,0,0,0.3);
            max-width: 300px;
        `;
        
        // Create close button
        let closeButton = document.createElement('span');
        closeButton.innerHTML = '&times;';
        closeButton.style.cssText = `
            position: absolute;
            top: 4px;
            right: 8px;
            font-size: 20px;
            font-weight: bold;
            cursor: pointer;
            line-height: 1;
            color: white;
            opacity: 0.8;
        `;
        closeButton.onmouseover = function() {
            this.style.opacity = '1';
        };
        closeButton.onmouseout = function() {
            this.style.opacity = '0.8';
        };
        closeButton.onclick = function() {
            tooltip.style.display = 'none';
        };
        tooltip.appendChild(closeButton);
        
        // Container for the message
        let messageContainer = document.createElement('div');
        messageContainer.id = 'edge-error-message';
        tooltip.appendChild(messageContainer);
        
        document.body.appendChild(tooltip);
        this.#tooltipElement = tooltip;
        
        // Add a mouse listener to change the cursor and show tooltips on click
        graph.addMouseListener({
            mouseDown: function(sender, me) {
                const cell = me.getCell();
                
                // If a selected edge with an error is clicked
                if (cell && cell.isEdge && cell.isEdge()) {
                    const errorInfo = self.#getEdgeDataTypeError(cell);
                    
                    if (errorInfo) {
                        // Check whether it is the currently selected cell and the tooltip has not been shown yet
                        if (self.#selectedEdgeWithTooltip === cell && !self.#tooltipShownForCurrentEdge) {
                            // First click on this selected edge
                            messageContainer.innerHTML = `<strong>⚠ Port Data Type Mismatch</strong><br>${errorInfo}`;
                            tooltip.style.display = 'block';
                            
                            // Get click position
                            const rect = container.getBoundingClientRect();
                            tooltip.style.left = (me.getEvent().clientX + 10) + 'px';
                            tooltip.style.top = (me.getEvent().clientY + 10) + 'px';
                            
                            // Mark the tooltip as already shown
                            self.#tooltipShownForCurrentEdge = true;
                        }
                    }
                }
            },
            mouseMove: function(sender, me) {
                const cell = me.getCell();
                if (cell && cell.portObject instanceof Port) {
                    container.style.cursor = 'pointer';
                } else if (cell && cell.isEdge && cell.isEdge()) {
                    // Check whether the edge has a data type error
                    const errorInfo = self.#getEdgeDataTypeError(cell);
                    if (errorInfo) {
                        container.style.cursor = 'help';
                    } else {
                        container.style.cursor = 'default';
                    }
                } else {
                    container.style.cursor = 'default';
                }
            },
            mouseUp: function(sender, me) {}
        });
    }

    /**
     * Validates whether the data types of the ports connected by an edge match
     * @param {mxCell} edge - The edge to validate
     * @returns {boolean} true if the types match or cannot be validated, false if they do not match
     * @private
     */
    #validateEdgeDataTypes(edge) {
        if (!edge || !edge.isEdge()) return true;
        
        const source = edge.source;
        const target = edge.target;
        
        if (!source || !target) return true;
        if (!source.portObject || !target.portObject) return true;
        
        const sourceDataType = source.portObject.getDataType();
        const targetDataType = target.portObject.getDataType();
        
        // If both types are defined, they must match
        if (sourceDataType && targetDataType) {
            return sourceDataType === targetDataType;
        }
        
        // If either is not defined, we consider it valid (for compatibility)
        return true;
    }

    /**
     * Gets the data type error information of an edge
     * @param {mxCell} edge - The edge to check
     * @returns {string|null} Error message or null if there is no error
     * @private
     */
    #getEdgeDataTypeError(edge) {
        if (!edge || !edge.isEdge()) return null;
        
        const source = edge.source;
        const target = edge.target;
        
        if (!source || !target) return null;
        if (!source.portObject || !target.portObject) return null;
        
        const sourceDataType = source.portObject.getDataType();
        const targetDataType = target.portObject.getDataType();
        
        if (sourceDataType && targetDataType && sourceDataType !== targetDataType) {
            // Determine which is OUT and which is IN for the message
            const sourcePort = source.portObject;
            const targetPort = target.portObject;
            const sourceParent = source.getParent();
            const targetParent = target.getParent();
            
            let outPortInfo = '';
            let inPortInfo = '';
            
            if (sourcePort.getPortType() === Port.OUT) {
                const sourceName = sourceParent.atomicInstanceObject 
                    ? `${sourceParent.atomicInstanceObject.getName()}`
                    : (sourceParent.atomicObject ? sourceParent.atomicObject.getName() : 'Unknown');
                outPortInfo = `OUT Port "${sourcePort.getName()}" (${sourceName}): ${sourceDataType}`;
            } else {
                const sourceName = sourceParent.atomicInstanceObject 
                    ? `${sourceParent.atomicInstanceObject.getName()}`
                    : (sourceParent.atomicObject ? sourceParent.atomicObject.getName() : 'Unknown');
                inPortInfo = `IN Port "${sourcePort.getName()}" (${sourceName}): ${sourceDataType}`;
            }
            
            if (targetPort.getPortType() === Port.OUT) {
                const targetName = targetParent.atomicInstanceObject 
                    ? `${targetParent.atomicInstanceObject.getName()}`
                    : (targetParent.atomicObject ? targetParent.atomicObject.getName() : 'Unknown');
                outPortInfo = `OUT Port "${targetPort.getName()}" (${targetName}): ${targetDataType}`;
            } else {
                const targetName = targetParent.atomicInstanceObject 
                    ? `${targetParent.atomicInstanceObject.getName()}`
                    : (targetParent.atomicObject ? targetParent.atomicObject.getName() : 'Unknown');
                inPortInfo = `IN Port "${targetPort.getName()}" (${targetName}): ${targetDataType}`;
            }
            
            return `${outPortInfo}<br>${inPortInfo}<br><em>Please correct the port data types in the atomic models.</em>`;
        }
        
        return null;
    }

    /**
     * Updates the style of an edge depending on whether there is a data type error
     * @param {mxCell} edge - The edge to update
     * @private
     */
    #validateAndUpdateEdgeStyle(edge) {
        if (!edge || !edge.isEdge()) return;
        
        const hasError = !this.#validateEdgeDataTypes(edge);
        const model = this.#graph.getModel();
        
        model.beginUpdate();
        try {
            if (hasError) {
                // Change the color to dark red
                this.#graph.setCellStyles(mxConstants.STYLE_STROKECOLOR, '#CC0000', [edge]);
                this.#graph.setCellStyles(mxConstants.STYLE_STROKEWIDTH, '3', [edge]);
                // Mark the edge as having an error
                edge.setAttribute('dataTypeError', 'true');
            } else {
                // Restore the default color (black)
                this.#graph.setCellStyles(mxConstants.STYLE_STROKECOLOR, '#333333', [edge]);
                this.#graph.setCellStyles(mxConstants.STYLE_STROKEWIDTH, '2', [edge]);
                // Remove the error mark
                edge.setAttribute('dataTypeError', 'false');
            }
        } finally {
            model.endUpdate();
        }
    }

    /**
     * Revalidates all edges connected to a port
     * Called when the data type of a port is updated
     * @param {Port} port - The port whose data type changed
     * @private
     */
    #revalidatePortEdges(port) {
        if (!port || !port.getVertex()) return;
        
        const edges = this.#graph.getEdges(port.getVertex());
        if (edges && edges.length > 0) {
            edges.forEach(edge => {
                this.#validateAndUpdateEdgeStyle(edge);
            });
        }
    }

    #setupContextMenu() {
        const self = this;
        this.#graph.popupMenuHandler.factoryMethod = function(menu, cell, evt) {
            if (!cell) return false;

            if (self.#coupledInterface?.buildContextMenu(menu, cell)) {
                return true;
            }

            // Menu for Atomic (Atomic mode)
            if (cell.atomicObject instanceof Atomic) {
                menu.addSeparator();
                menu.addItem('Add In Port', null, function() {
                    const atomic = cell.atomicObject;
                    if (atomic) atomic.addInPort();
                });
                menu.addSeparator();
                menu.addItem('Add Out Port', null, function() {
                    const atomic = cell.atomicObject;
                    if (atomic) atomic.addOutPort();
                });
                menu.addSeparator();
                menu.addItem('Delete Atomic', null, function() {
                    self.deleteAtomic(cell.atomicObject);
                });
                menu.addSeparator();
                return true;
            }

            // Menu for AtomicInstance (Coupled mode)
            if (cell.atomicInstanceObject instanceof AtomicInstance) {
                menu.addSeparator();
                menu.addItem('Delete Instance', null, function() {
                    self.removeAtomicInstance(cell.atomicInstanceObject);
                });
                menu.addSeparator();
                menu.addItem('Sync with Model', null, function() {
                    cell.atomicInstanceObject.syncWithModel();
                });
                menu.addSeparator();
                return true;
            }

            // Menu for ports
            if (cell.portObject instanceof Port) {
                const portObj = cell.portObject;
                const parentCell = cell.getParent();

                // Atomic ports (can be removed)
                if (parentCell && parentCell.atomicObject instanceof Atomic) {
                    const atomic = parentCell.atomicObject;
                    const portType = portObj.getPortType();
                    menu.addSeparator();
                    menu.addItem(`Delete ${portType} Port`, null, function() {
                        if (portType === Port.IN) {
                            atomic.removeInPort(portObj);
                        } else {
                            atomic.removeOutPort(portObj);
                        }
                    });
                    menu.addSeparator();
                    return true;
                }

                // AtomicInstance ports (read-only - cannot be removed)
                if (parentCell && parentCell.atomicInstanceObject instanceof AtomicInstance) {
                    // Do not show delete option, only info
                    menu.addSeparator();
                    menu.addItem('Port Info (read-only)', null, function() {
                        // Select the port to show its properties
                        self.#graph.setSelectionCell(cell);
                    });
                    menu.addSeparator();
                    return true;
                }
            }

            // Menu for connections (edges)
            if (cell.isEdge()) {
                menu.addSeparator();
                menu.addItem('Delete Connection', null, function() {
                    self.#graph.removeCells([cell]);
                });
                menu.addSeparator();
                return true;
            }
            return false;
        };
    }

    deleteAtomic(atomic) {
        if (!atomic) return false;
        const graph = this.#graph;
        const model = graph.getModel();
        const vertex = atomic.getVertex();
        try {
            model.beginUpdate();
            const inPorts = atomic.getInPorts();
            const outPorts = atomic.getOutPorts();
            const allPorts = [...inPorts, ...outPorts];
            for (const port of allPorts) {
                const edges = graph.getEdges(port.getVertex());
                if (edges && edges.length > 0) {
                    graph.removeCells(edges);
                }
            }
            graph.removeCells([vertex]);
            this.#atomicMap.delete(vertex.id);
            // Notify listeners that an atomic was removed
            this.#notifyAtomicRemoved(atomic);
        } finally {
            model.endUpdate();
        }
        return true;
    }

    registerAtomic(atomic) {
        if (atomic && atomic.getVertex()) {
            this.#atomicMap.set(atomic.getVertex().id, atomic);
            // Notify listeners that an atomic was added
            this.#notifyAtomicAdded(atomic);
        }
    }

    getAtomicById(id) {
        return this.#atomicMap.get(id);
    }

    /**
     * Gets all atomic models of the diagram
     * @returns {Array<Atomic>} Array with all Atomic objects
     */
    getAllAtomics() {
        return Array.from(this.#atomicMap.values());
    }

    /**
     * Revalidates the edges connected to a port (public method)
     * Called when the data type of a port is updated from instances
     * @param {Port} port - The port whose data type changed
     */
    revalidatePortEdges(port) {
        this.#revalidatePortEdges(port);
    }

    /**
     * Revalidates all edges of the coupled graph
     * Called after loading an XML model so the styles reflect the current state
     */
    revalidateAllEdges() {
        const model = this.#graph.getModel();
        const root = model.getRoot();
        
        // Iterate over all cells to find edges
        for (let i = 0; i < model.getChildCount(root); i++) {
            const layer = model.getChildAt(root, i);
            for (let j = 0; j < model.getChildCount(layer); j++) {
                const cell = model.getChildAt(layer, j);
                if (model.isEdge(cell)) {
                    this.#validateAndUpdateEdgeStyle(cell);
                }
            }
        }
    }

    /**
     * Registers a callback for when an atomic is added
     * @param {Function} callback - Function to run (receives the added atomic)
     * @returns {Function} Function to unregister the callback
     */
    onAtomicAdded(callback) {
        if (typeof callback === 'function') {
            this.#onAtomicAddedCallbacks.push(callback);
            return () => {
                const index = this.#onAtomicAddedCallbacks.indexOf(callback);
                if (index > -1) {
                    this.#onAtomicAddedCallbacks.splice(index, 1);
                }
            };
        }
        return () => {};
    }

    /**
     * Registers a callback for when an atomic is removed
     * @param {Function} callback - Function to run (receives the removed atomic)
     * @returns {Function} Function to unregister the callback
     */
    onAtomicRemoved(callback) {
        if (typeof callback === 'function') {
            this.#onAtomicRemovedCallbacks.push(callback);
            return () => {
                const index = this.#onAtomicRemovedCallbacks.indexOf(callback);
                if (index > -1) {
                    this.#onAtomicRemovedCallbacks.splice(index, 1);
                }
            };
        }
        return () => {};
    }

    /**
     * Notifies the callbacks that an atomic was added
     * @private
     */
    #notifyAtomicAdded(atomic) {
        this.#onAtomicAddedCallbacks.forEach(callback => {
            try {
                callback(atomic);
            } catch (error) {
                console.error('Error in atomic added callback:', error);
            }
        });
    }

    /**
     * Notifies the callbacks that an atomic was removed
     * @private
     */
    #notifyAtomicRemoved(atomic) {
        this.#onAtomicRemovedCallbacks.forEach(callback => {
            try {
                callback(atomic);
            } catch (error) {
                console.error('Error in atomic removed callback:', error);
            }
        });
    }

    /**
     * Notifies the callbacks that an atomic was renamed
     * @private
     */
    #notifyAtomicRenamed(oldName, newName, atomic) {
        this.#onAtomicRenamedCallbacks.forEach(callback => {
            try {
                callback(oldName, newName, atomic);
            } catch (error) {
                console.error('Error in atomic renamed callback:', error);
            }
        });
    }

    /**
     * Registers a callback for when an atomic is renamed
     * @param {Function} callback - Function to run (receives oldName, newName, atomic)
     * @returns {Function} Function to unregister the callback
     */
    onAtomicRenamed(callback) {
        if (typeof callback === 'function') {
            this.#onAtomicRenamedCallbacks.push(callback);
            return () => {
                const index = this.#onAtomicRenamedCallbacks.indexOf(callback);
                if (index > -1) {
                    this.#onAtomicRenamedCallbacks.splice(index, 1);
                }
            };
        }
        return () => {};
    }

    // ==================== Methods for AtomicInstance (Coupled mode) ====================

    /**
     * Registers an AtomicInstance in the diagram
     * @param {AtomicInstance} instance - The instance to register
     */
    registerAtomicInstance(instance) {
        if (instance && instance.getVertex()) {
            this.#instanceMap.set(instance.getVertex().getId(), instance);
            // Notify listeners that an instance was added
            this.#notifyInstanceAdded(instance);
        }
    }

    /**
     * Gets an AtomicInstance by its ID
     * @param {string} id - Vertex ID
     * @returns {AtomicInstance|undefined}
     */
    getInstanceById(id) {
        return this.#instanceMap.get(id);
    }

    /**
     * Gets all instances of the diagram
     * @returns {Array<AtomicInstance>}
     */
    getAllInstances() {
        return Array.from(this.#instanceMap.values());
    }

    /**
     * Removes an AtomicInstance from the diagram
     * @param {AtomicInstance} instance - The instance to remove
     * @returns {boolean} True if removed successfully
     */
    removeAtomicInstance(instance) {
        if (!instance) return false;

        const vertex = instance.getVertex();
        if (!vertex) return false;

        const model = this.#graph.getModel();

        try {
            model.beginUpdate();

            // Remove the instance (this also removes ports and connections)
            instance.remove();
            this.#instanceMap.delete(vertex.getId());

            // Notify the listeners
            this.#notifyInstanceRemoved(instance);

        } finally {
            model.endUpdate();
        }

        return true;
    }

    /**
     * Gets all instances of a specific Atomic model
     * @param {Atomic} atomicModel - The Atomic model
     * @returns {Array<AtomicInstance>}
     */
    getInstancesByAtomicModel(atomicModel) {
        return this.getAllInstances().filter(
            instance => instance.getAtomicModel() === atomicModel
        );
    }

    /**
     * Registers a callback for when an instance is added
     * @param {Function} callback - Function to run
     * @returns {Function} Function to unregister
     */
    onInstanceAdded(callback) {
        if (typeof callback === 'function') {
            this.#onInstanceAddedCallbacks.push(callback);
            return () => {
                const index = this.#onInstanceAddedCallbacks.indexOf(callback);
                if (index > -1) {
                    this.#onInstanceAddedCallbacks.splice(index, 1);
                }
            };
        }
        return () => {};
    }

    /**
     * Registers a callback for when an instance is removed
     * @param {Function} callback - Function to run
     * @returns {Function} Function to unregister
     */
    onInstanceRemoved(callback) {
        if (typeof callback === 'function') {
            this.#onInstanceRemovedCallbacks.push(callback);
            return () => {
                const index = this.#onInstanceRemovedCallbacks.indexOf(callback);
                if (index > -1) {
                    this.#onInstanceRemovedCallbacks.splice(index, 1);
                }
            };
        }
        return () => {};
    }

    /**
     * Notifies that an instance was added
     * @private
     */
    #notifyInstanceAdded(instance) {
        this.#onInstanceAddedCallbacks.forEach(callback => {
            try {
                callback(instance);
            } catch (error) {
                console.error('Error in instance added callback:', error);
            }
        });
    }

    /**
     * Notifies that an instance was removed
     * @private
     */
    #notifyInstanceRemoved(instance) {
        this.#onInstanceRemovedCallbacks.forEach(callback => {
            try {
                callback(instance);
            } catch (error) {
                console.error('Error in instance removed callback:', error);
            }
        });
    }

    /**
     * Gets the currently selected AtomicInstance
     * @returns {AtomicInstance|null}
     */
    getSelectedInstance() {
        const cells = this.#graph.getSelectionCells();
        if (!cells || cells.length === 0) return null;
        const cell = cells[0];
        if (cell.atomicInstanceObject instanceof AtomicInstance) {
            return cell.atomicInstanceObject;
        }
        return null;
    }

    getContainer() {
        return this.#container;
    }
    getCoupledInterface() {
        return this.#coupledInterface;
    }
    setCoupledInterface(value) {
        this.#coupledInterface = value;
    }
    setContainer(value) {
        this.#container = value;
    }
    getModel() {
        return this.#model;
    }
    setModel(value) {
        this.#model = value;
    }
    getGraph() {
        return this.#graph;
    }
    setGraph(value) {
        this.#graph = value;
    }
    getParent() {
        return this.#parent;
    }
    setParent(value) {
        this.#parent = value;
    }
    getTitle() {
        return this.#title;
    }
    setTitle(value) {
        this.#title = value;
    }
    getDescription() {
        return this.#description;
    }
    setDescription(value) {
        this.#description = value;
    }

    // Private method to get the selected Atomic
    #getSelectedAtomic() {
        const cells = this.#graph.getSelectionCells();
        if (!cells || cells.length === 0) return null;
        const cell = cells[0];
        if (cell.atomicObject instanceof Atomic) {
            return cell.atomicObject;
        }
        return null;
    }

    // Public method that uses the private method
    getSelectedAtomic() {
        return this.#getSelectedAtomic();
    }

    getCodeEditor(id) {
        return this.#codeEditors[id];
    }

    getCodeEditors() {
        return this.#codeEditors;
    }

    // Helper method for file name generation
    #convertClassNameToSnakeCase(className) {
        // Convert PascalCase/camelCase to snake_case for Python file names
        return className.replace(/([A-Z])/g, '_$1').toLowerCase().replace(/^_/, '');
    }

    // Helper method for Java attribute names (lowerCamelCase)
    #toLowerCamelCase(className) {
        // Convert first letter to lowercase, preserve rest (BloomModel -> bloomModel)
        return className.charAt(0).toLowerCase() + className.slice(1);
    }

    // Method to show success message
    #showSuccessMessage(message) {
        const modalElement = document.getElementById('successModal');
        if (!modalElement) {
            console.warn('Success modal element not found');
            return;
        }
        const successModal = new bootstrap.Modal(modalElement);
        document.getElementById('success-message').textContent = message;
        successModal.show();
    }

    #showErrorMessage(message) {
        console.error(message);
        alert(message);
    }

    // Methods to handle project data
    getProjectData() {
        // Read the current values from the form to ensure synchronization
        const codeFolderInput = document.getElementById('project-code-folder');
        const descriptionInput = document.getElementById('project-description');
        
        return {
            fileName: this.#projectData.fileName,
            codeFolder: codeFolderInput ? codeFolderInput.value.trim() : this.#projectData.codeFolder,
            description: descriptionInput ? descriptionInput.value : this.#projectData.description
        };
    }

    setProjectData(data) {
        if (data.fileName !== undefined) {
            this.#projectData.fileName = data.fileName;
        }
        if (data.codeFolder !== undefined) {
            this.#projectData.codeFolder = data.codeFolder;
            const codeFolderInput = document.getElementById('project-code-folder');
            if (codeFolderInput) {
                codeFolderInput.value = data.codeFolder;
            }
        }
        if (data.description !== undefined) {
            this.#projectData.description = data.description;
            const descriptionInput = document.getElementById('project-description');
            if (descriptionInput) {
                descriptionInput.value = data.description;
            }
        }
        this.updateProjectFileName();
    }

    updateProjectFileName() {
        const fileNameElement = document.getElementById('file-name-display');
        if (fileNameElement) {
            const textSpan = fileNameElement.querySelector('.file-name-text');
            const displayText = textSpan ? textSpan.textContent : 'File name: Undefined';
            const fileName = displayText.replace('File name: ', '').trim();
            this.#projectData.fileName = fileName;
            document.getElementById('project-file-name').value = fileName;
        }
    }

    getProjectCodeFolder() {
        // Read the current value from the form field to ensure it is synchronized
        const codeFolderInput = document.getElementById('project-code-folder');
        if (codeFolderInput) {
            return codeFolderInput.value.trim();
        }
        return this.#projectData.codeFolder || '';
    }

    // Method to clear the diagram
    clear() {
        const graph = this.#graph;
        const model = graph.getModel();
        
        try {
            model.beginUpdate();
            
            // Remove all cells
            graph.removeCells(graph.getChildCells(this.#parent));
            
            // Clear the atomics map
            this.#atomicMap.clear();
            
            // Clear the instances map (Coupled mode)
            this.#instanceMap.clear();

            this.#coupledInterface?.reset();
            
            // Clear code editors
            for (let editorId in this.#codeEditors) {
                this.#codeEditors[editorId].setValue('');
            }
            
            // Reset project data
            this.#projectData = {
                fileName: 'Undefined',
                codeFolder: '',
                description: ''
            };
            
            // Update the project form
            const codeFolderInput = document.getElementById('project-code-folder');
            const descriptionInput = document.getElementById('project-description');
            if (codeFolderInput) {
                codeFolderInput.value = '';
            }
            if (descriptionInput) {
                descriptionInput.value = '';
            }
            
            // Show the default view
            this.#showDefaultView();
            
        } finally {
            model.endUpdate();
        }
    }
}