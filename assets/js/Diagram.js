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
    #instanceMap = new Map(); // Mapa de AtomicInstance para modo Coupled
    #codeEditors = {};
    #onAtomicAddedCallbacks = [];
    #onAtomicRemovedCallbacks = [];
    #onAtomicRenamedCallbacks = [];
    #onInstanceAddedCallbacks = [];
    #onInstanceRemovedCallbacks = [];
    #tooltipElement = null; // Elemento DOM del tooltip de error
    #selectedEdgeWithTooltip = null; // Arista seleccionada actualmente
    #tooltipShownForCurrentEdge = false; // Si el tooltip ya fue mostrado para la selección actual
    #projectData = {
        fileName: 'Undefined',
        codeFolder: '',
        description: ''
    }; // Datos del proyecto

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
            // Agregar referencia a este Diagram en el graph para que AtomicInstance pueda acceder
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
    }

    #setupProjectForm() {
        // Inicializar el campo File Name con el valor actual
        this.updateProjectFileName();
        
        // Configurar botón Save del proyecto
        document.getElementById('project-save').onclick = async () => {
            const codeFolder = document.getElementById('project-code-folder').value.trim();
            const description = document.getElementById('project-description').value;
            
            // Si hay un valor en Code Folder, crear la carpeta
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
                    
                    // Mostrar mensaje informativo sobre la carpeta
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
                // Sin carpeta específica, solo guardar datos
                this.#projectData.codeFolder = '';
                this.#projectData.description = description;
                this.#showSuccessMessage('Project properties saved successfully.');
            }
        };
        
        // Configurar botón Reset del proyecto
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

        // Detectar cambio de selección de arista para resetear tooltip
        if (cells && cells.length > 0) {
            const cell = cells[0];
            if (cell.isEdge && cell.isEdge()) {
                // Si es una arista diferente a la anterior, resetear estado
                if (this.#selectedEdgeWithTooltip !== cell) {
                    this.#selectedEdgeWithTooltip = cell;
                    this.#tooltipShownForCurrentEdge = false;
                    // Ocultar tooltip si estaba visible
                    if (this.#tooltipElement) {
                        this.#tooltipElement.style.display = 'none';
                    }
                }
            } else {
                // No es arista, resetear estado completamente
                if (this.#selectedEdgeWithTooltip !== null) {
                    this.#selectedEdgeWithTooltip = null;
                    this.#tooltipShownForCurrentEdge = false;
                    if (this.#tooltipElement) {
                        this.#tooltipElement.style.display = 'none';
                    }
                }
            }
        } else {
            // No hay selección, resetear estado
            if (this.#selectedEdgeWithTooltip !== null) {
                this.#selectedEdgeWithTooltip = null;
                this.#tooltipShownForCurrentEdge = false;
                if (this.#tooltipElement) {
                    this.#tooltipElement.style.display = 'none';
                }
            }
        }

        if (!cells || cells.length === 0) {
            this.#showDefaultView();
            return;
        }

        const cell = cells[0];
        if (cell.atomicObject instanceof Atomic) {
            this.#showAtomicView(cell.atomicObject);
        }
        else if (cell.atomicInstanceObject instanceof AtomicInstance) {
            this.#showInstanceView(cell.atomicInstanceObject);
        }
        else if (cell.portObject instanceof Port) {
            // Verificar si el puerto pertenece a una instancia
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
        // Mostrar/ocultar formularios
        document.getElementById('atomic-default-content').style.display = 'none';
        document.getElementById('atomic-properties-form').style.display = 'block';
        document.getElementById('port-properties-form').style.display = 'none';
        document.getElementById('code-default-content').style.display = 'none';
        document.getElementById('atomic-code-form').style.display = 'block';

        // Configurar campos del formulario
        const atomicNameInput = document.getElementById('atomic-name');
        const atomicDescInput = document.getElementById('atomic-description');
        
        atomicNameInput.value = atomic.getName();
        atomicDescInput.value = atomic.getDescription();
        atomicNameInput.classList.remove('is-invalid'); // Limpiar validación previa
        document.getElementById('code-class-title').textContent = 'Class ' + atomic.getName();
        document.getElementById('code-language').value = atomic.getCodeLanguage();

        // Configurar botones del formulario atomic
        document.getElementById('atomic-save').onclick = () => {
            const newName = atomicNameInput.value.trim();
            
            // Validar que el nombre no esté vacío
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
            
            // Si el nombre ha cambiado, actualizar los editores de código de los métodos específicos
            if (oldName !== newName) {
                this.#updateSpecificMethodEditors(atomic);
                // Notificar que se renombró el atómico
                this.#notifyAtomicRenamed(oldName, newName, atomic);
            }
            
            // Mostrar mensaje de éxito
            this.#showSuccessMessage('Atomic properties saved successfully.');
        };

        // Configurar Reset con modal de confirmación
        document.getElementById('atomic-reset').onclick = () => {
            // Mostrar modal de confirmación
            const confirmModal = new bootstrap.Modal(document.getElementById('confirmAtomicResetModal'));
            
            // Configurar el botón de confirmar reset
            document.getElementById('confirm-atomic-reset-btn').onclick = () => {
                atomicNameInput.value = atomic.getName();
                atomicDescInput.value = atomic.getDescription();
                atomicNameInput.classList.remove('is-invalid');
                confirmModal.hide();
                
                // Mostrar mensaje de éxito
                this.#showSuccessMessage('Atomic properties have been reset to their previous saved state.');
            };
            
            confirmModal.show();
        };
        
        // Configurar selector de lenguaje
        document.getElementById('code-language').onchange = () => {
            const language = document.getElementById('code-language').value;
            atomic.setCodeLanguage(language);
            this.#updateLanguageSpecificLabels(language);
            
            // Actualizar los editores de código con el nuevo lenguaje
            this.#updateSpecificMethodEditors(atomic);
        };

        // Configurar botón View Code
        document.getElementById('code-view').onclick = () => {
            this.viewGeneratedCode(atomic);
        };

        // Inicializar editores de código
        this.#initCodeEditors(atomic);
        
        // Actualizar las etiquetas y visibilidad de cards según el lenguaje actual
        this.#updateLanguageSpecificLabels(atomic.getCodeLanguage());
    }

    #showPortView(port) {
        // Mostrar/ocultar formularios
        document.getElementById('atomic-default-content').style.display = 'none';
        document.getElementById('atomic-properties-form').style.display = 'none';
        document.getElementById('port-properties-form').style.display = 'block';
        document.getElementById('code-default-content').style.display = 'block';
        document.getElementById('atomic-code-form').style.display = 'none';

        // Obtener el nombre del Atomic padre
        const parentCell = port.getVertex().getParent();
        const atomicName = (parentCell && parentCell.atomicObject instanceof Atomic) 
            ? parentCell.atomicObject.getName() 
            : '';

        // Configurar campos del formulario
        const portNameInput = document.getElementById('port-name');
        const portDataTypeInput = document.getElementById('port-data-type');
        const portDescInput = document.getElementById('port-description');
        
        document.getElementById('port-atomic-name').value = atomicName;
        document.getElementById('port-type').value = port.getPortType();
        portNameInput.value = port.getName();
        portDataTypeInput.value = port.getDataType();
        portDescInput.value = port.getDescription();
        
        // Limpiar validaciones previas
        portNameInput.classList.remove('is-invalid');
        portDataTypeInput.classList.remove('is-invalid');

        // Configurar botones del formulario port
        document.getElementById('port-save').onclick = () => {
            const newName = portNameInput.value.trim();
            const newDataType = portDataTypeInput.value.trim();
            
            // Validar campos obligatorios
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
                // Focus en el primer campo inválido
                if (!newName) portNameInput.focus();
                else if (!newDataType) portDataTypeInput.focus();
                return;
            }
            
            port.setName(newName);
            port.setDataType(newDataType);
            port.setDescription(portDescInput.value);
            
            // Notificar al Atomic padre que el puerto cambió
            const parentCell = port.getVertex().getParent();
            if (parentCell && parentCell.atomicObject instanceof Atomic) {
                parentCell.atomicObject.notifyPortChanged(port);
            }
            
            // Revalidar las aristas conectadas a este puerto
            this.#revalidatePortEdges(port);
            
            // Mostrar mensaje de éxito
            this.#showSuccessMessage('Port properties saved successfully.');
        };

        // Configurar Reset con modal de confirmación
        document.getElementById('port-reset').onclick = () => {
            const confirmModal = new bootstrap.Modal(document.getElementById('confirmPortResetModal'));
            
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
     * Muestra la vista de propiedades de una AtomicInstance
     * @param {AtomicInstance} instance - La instancia a mostrar
     * @private
     */
    #showInstanceView(instance) {
        // Ocultar formularios de Atomic
        document.getElementById('atomic-default-content').style.display = 'none';
        document.getElementById('atomic-properties-form').style.display = 'none';
        document.getElementById('port-properties-form').style.display = 'none';
        document.getElementById('code-default-content').style.display = 'block';
        document.getElementById('atomic-code-form').style.display = 'none';

        // Mostrar formulario de Instance
        const instanceDefault = document.getElementById('instance-default-content');
        const instanceForm = document.getElementById('instance-properties-form');
        const instancePortForm = document.getElementById('instance-port-properties-form');
        
        if (instanceDefault) instanceDefault.style.display = 'none';
        if (instanceForm) instanceForm.style.display = 'block';
        if (instancePortForm) instancePortForm.style.display = 'none';

        // Configurar campos del formulario
        const instanceNameInput = document.getElementById('instance-name');
        const instanceDescInput = document.getElementById('instance-description');
        
        instanceNameInput.value = instance.getName();
        document.getElementById('instance-model').value = instance.getAtomicModel().getName();
        instanceDescInput.value = instance.getDescription();
        
        // Limpiar validaciones previas
        instanceNameInput.classList.remove('is-invalid');

        // Mostrar lista de puertos
        this.#renderInstancePortsList(instance);

        // Configurar botones
        document.getElementById('instance-save').onclick = () => {
            const newName = instanceNameInput.value.trim();
            
            // Validar campo obligatorio
            if (!newName) {
                instanceNameInput.classList.add('is-invalid');
                instanceNameInput.focus();
                return;
            }
            instanceNameInput.classList.remove('is-invalid');
            
            instance.setName(newName);
            instance.setDescription(instanceDescInput.value);
            
            // Mostrar mensaje de éxito
            this.#showSuccessMessage('Instance properties saved successfully.');
        };

        // Configurar Reset con modal de confirmación
        document.getElementById('instance-reset').onclick = () => {
            const confirmModal = new bootstrap.Modal(document.getElementById('confirmInstanceResetModal'));
            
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

        // Activar la pestaña Instance
        const instanceTab = document.getElementById('instance-tab');
        if (instanceTab) {
            const tab = new bootstrap.Tab(instanceTab);
            tab.show();
        }
    }

    /**
     * Renderiza la lista de puertos de una instancia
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

        // Si no hay puertos
        if (inPorts.length === 0 && outPorts.length === 0) {
            container.innerHTML = '<span class="text-muted small">No ports defined</span>';
        }
    }

    /**
     * Muestra la vista de propiedades de un puerto de instancia (solo lectura)
     * @param {Port} port - El puerto a mostrar
     * @param {AtomicInstance} instance - La instancia padre
     * @private
     */
    #showInstancePortView(port, instance) {
        // Ocultar formularios de Atomic
        document.getElementById('atomic-default-content').style.display = 'none';
        document.getElementById('atomic-properties-form').style.display = 'none';
        document.getElementById('port-properties-form').style.display = 'none';
        document.getElementById('code-default-content').style.display = 'block';
        document.getElementById('atomic-code-form').style.display = 'none';

        // Mostrar formulario de puerto de Instance
        const instanceDefault = document.getElementById('instance-default-content');
        const instanceForm = document.getElementById('instance-properties-form');
        const instancePortForm = document.getElementById('instance-port-properties-form');
        
        if (instanceDefault) instanceDefault.style.display = 'none';
        if (instanceForm) instanceForm.style.display = 'none';
        if (instancePortForm) instancePortForm.style.display = 'block';

        // Configurar campos del formulario (solo lectura)
        // Mostrar "Atomic Model -> Instance Name"
        const atomicModelName = instance.getAtomicModel().getName();
        const instanceName = instance.getName();
        document.getElementById('instance-port-atomic-instance').value = `${atomicModelName} -> ${instanceName}`;
        document.getElementById('instance-port-type').value = port.getPortType();
        document.getElementById('instance-port-name').value = port.getName();
        document.getElementById('instance-port-data-type').value = port.getDataType();
        document.getElementById('instance-port-description').value = port.getDescription();

        // Verificar si hay errores de tipo de dato en las conexiones de este puerto
        const edges = this.#graph.getEdges(port.getVertex());
        const errorAlert = document.getElementById('instance-port-datatype-error-alert');
        const errorMessage = document.getElementById('instance-port-error-message');
        
        let hasError = false;
        let errorDetails = [];
        
        if (edges && edges.length > 0) {
            edges.forEach(edge => {
                if (!this.#validateEdgeDataTypes(edge)) {
                    hasError = true;
                    
                    // Obtener información de la conexión con error
                    const source = edge.source;
                    const target = edge.target;
                    
                    if (source && target && source.portObject && target.portObject) {
                        const sourcePort = source.portObject;
                        const targetPort = target.portObject;
                        const sourceParent = source.getParent();
                        const targetParent = target.getParent();
                        
                        let otherPort = null;
                        let otherInstance = null;
                        
                        // Determinar cual es el otro puerto (no el actual)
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

        // Activar la pestaña Instance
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
                        // Para los métodos especiales, generar el código según el lenguaje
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
    
    // Método para actualizar específicamente los editores de los métodos deltint, deltext y lambda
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
        
        // Determinar modo del editor según lenguaje
        let mode = 'text/x-java'; // Default Java
        if (language === 'Python') mode = 'python';
        else if (language === 'Rust') mode = 'rust';
        
        if (this.#codeEditors[elementId]) {
            this.#codeEditors[elementId].setValue(value);
            this.#codeEditors[elementId].setOption('readOnly', readOnly);
            this.#codeEditors[elementId].setOption('mode', mode);
            
            if (readOnly) {
                this.#codeEditors[elementId].getWrapperElement().classList.add('cm-disabled');
            } else {
                this.#codeEditors[elementId].getWrapperElement().classList.remove('cm-disabled');
            }
            
            // Asegurarse de que el editor se refresque después de actualizar su valor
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
                lineWrapping: false, // Deshabilitar el ajuste de línea para permitir el scroll horizontal
                theme: 'default',
                readOnly: readOnly,
                scrollbarStyle: 'native' // Asegurar que se muestren las barras de desplazamiento nativas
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
        // Actualizar etiquetas específicas del lenguaje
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
        
        // Mostrar/ocultar cards de initialize y exit según el lenguaje
        if (language === 'Rust') {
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
            
            // Actualizar el contenido de los métodos para Python
            const atomic = this.getSelectedAtomic();
            if (atomic) {
                // Actualizar el campo declare de deltext para Python
                if (this.#codeEditors['deltext-declare']) {
                    this.#codeEditors['deltext-declare'].setValue('e');
                }
                
                // Actualizar deltint para Python
                if (this.#codeEditors['deltint-body']) {
                    const pythonDeltint = `# deltint implementation for Python
self.${this.#convertClassNameToSnakeCase(atomic.getName())}_imp.deltint(self)`;
                    this.#codeEditors['deltint-body'].setValue(pythonDeltint);
                }
                
                // Actualizar deltext para Python
                if (this.#codeEditors['deltext-body']) {
                    const pythonDeltext = `# deltext implementation for Python
self.${this.#convertClassNameToSnakeCase(atomic.getName())}_imp.deltext(e, self)`;
                    this.#codeEditors['deltext-body'].setValue(pythonDeltext);
                }
                
                // Actualizar lambda para Python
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
            
            // Actualizar el contenido de los métodos para Rust
            const atomicRust = this.getSelectedAtomic();
            if (atomicRust) {
                // Actualizar el campo declare de deltext para Rust
                if (this.#codeEditors['deltext-declare']) {
                    this.#codeEditors['deltext-declare'].setValue('e: f64');
                }
                
                // Actualizar deltint para Rust
                if (this.#codeEditors['deltint-body']) {
                    const rustDeltint = `// deltint implementation for Rust
${this.#convertClassNameToSnakeCase(atomicRust.getName())}_imp::delta_int(self);`;
                    this.#codeEditors['deltint-body'].setValue(rustDeltint);
                }
                
                // Actualizar deltext para Rust
                if (this.#codeEditors['deltext-body']) {
                    const rustDeltext = `// deltext implementation for Rust
${this.#convertClassNameToSnakeCase(atomicRust.getName())}_imp::delta_ext(self, e);`;
                    this.#codeEditors['deltext-body'].setValue(rustDeltext);
                }
                
                // Actualizar lambda para Rust
                if (this.#codeEditors['lambda-body']) {
                    const rustLambda = `// lambda implementation for Rust
${this.#convertClassNameToSnakeCase(atomicRust.getName())}_imp::lambda(self);`;
                    this.#codeEditors['lambda-body'].setValue(rustLambda);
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
            
            // Actualizar el contenido de los métodos para Java
            const atomic = this.getSelectedAtomic();
            if (atomic) {
                // Actualizar el campo declare de deltext para Java
                if (this.#codeEditors['deltext-declare']) {
                    this.#codeEditors['deltext-declare'].setValue('double e');
                }
                
                // Actualizar deltint para Java
                if (this.#codeEditors['deltint-body']) {
                    const javaDeltint = `// deltint implementation for Java
this.${this.#toLowerCamelCase(atomic.getName())}Imp.deltint(this);`;
                    this.#codeEditors['deltint-body'].setValue(javaDeltint);
                }
                
                // Actualizar deltext para Java
                if (this.#codeEditors['deltext-body']) {
                    const javaDeltext = `// deltext implementation for Java
this.${this.#toLowerCamelCase(atomic.getName())}Imp.deltext(e, this);`;
                    this.#codeEditors['deltext-body'].setValue(javaDeltext);
                }
                
                // Actualizar lambda para Java
                if (this.#codeEditors['lambda-body']) {
                    const javaLambda = `// lambda implementation for Java
this.${this.#toLowerCamelCase(atomic.getName())}Imp.lambda(this);`;
                    this.#codeEditors['lambda-body'].setValue(javaLambda);
                }
            }
        }
        
        // Actualizar el modo de CodeMirror para todos los editores
        for (const editorId in this.#codeEditors) {
            let mode = 'text/x-java'; // Default Java
            if (language === 'Python') mode = 'python';
            else if (language === 'Rust') mode = 'rust';
            
            this.#codeEditors[editorId].setOption('mode', mode);
            this.#codeEditors[editorId].setOption('lineWrapping', false); // Asegurar que el scroll horizontal esté habilitado
            this.#codeEditors[editorId].setOption('scrollbarStyle', 'native'); // Asegurar que las barras de desplazamiento sean visibles
        }
    }

    // Método público para mostrar el código generado
    viewGeneratedCode(atomic) {
        // Actualizar el código del atomic con los valores actuales de los editores antes de generar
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
        
        // Determinar modo del editor según lenguaje
        let editorMode = 'text/x-java'; // Default Java
        if (language === 'Python') editorMode = 'python';
        else if (language === 'Rust') editorMode = 'rust';
        
        const codeViewer = CodeMirror(viewerElement, {
            value: generatedCode,
            mode: editorMode,
            lineNumbers: true,
            readOnly: true,
            theme: 'default',
            lineWrapping: false, // Deshabilitar el ajuste de línea para permitir el scroll horizontal
            scrollbarStyle: 'native' // Asegurar que se muestren las barras de desplazamiento nativas
        });
        
        const codeViewModal = new bootstrap.Modal(document.getElementById('codeViewModal'));
        
        // Agregar evento para redimensionar CodeMirror cuando el modal esté completamente visible
        const modalElement = document.getElementById('codeViewModal');
        modalElement.addEventListener('shown.bs.modal', function() {
            codeViewer.refresh();
            codeViewer.setSize('100%', '100%');
        }, { once: true });
        
        codeViewModal.show();
        
        // Generar nombre del archivo según lenguaje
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
        }
        
        fileName = `${fileName}${fileExtension}`;
        
        // Actualizar el título del modal con nombre del archivo
        document.getElementById('codeViewModalLabel').textContent = `${baseTitle} - ${fileName}`;
        
        // Configurar el botón de copiar
        const copyBtn = document.getElementById('copyCodeViewBtn');
        if (copyBtn) {
            // Remover listener anterior si existe
            copyBtn.replaceWith(copyBtn.cloneNode(true));
            const newCopyBtn = document.getElementById('copyCodeViewBtn');
            
            newCopyBtn.onclick = () => {
                navigator.clipboard.writeText(generatedCode).then(() => {
                    // Cambiar temporalmente el texto del botón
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
            
        // Asegurar que el editor se refresque cuando el modal se muestre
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
        // No llamar updateCanvasSize() en la inicialización para evitar scrolls innecesarios
    }

    #updateCanvasSize() {
        const graph = this.#graph;
        const bounds = graph.getGraphBounds();
        
        // Si no hay contenido (gráfico vacío), no crear sizer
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
        
        // Solo crear/actualizar sizer si realmente se necesita scroll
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
            // Si el contenido cabe, remover el sizer para que no haya scrolls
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
        // Si las conexiones están deshabilitadas, no configurar nada
        if (!this.#connectable) {
            this.#graph.setPortsEnabled(false);
            return;
        }
        
        const graph = this.#graph;
        const self = this; // Referencia a 'this' para usar en callbacks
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
                    // Validar tipos de datos de puertos y actualizar estilo de la arista
                    self.#validateAndUpdateEdgeStyle(cell);
                }
            }
        });
    }

    /**
     * Configura el cursor del mouse para mostrar "pointer" al pasar sobre puertos
     * y tooltips para aristas con errores de tipo de dato
     * @private
     */
    #configurePortCursor() {
        const graph = this.#graph;
        const container = this.#container;
        const self = this;
        
        // Crear elemento tooltip para aristas con error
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
        
        // Crear botón de cierre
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
        
        // Contenedor para el mensaje
        let messageContainer = document.createElement('div');
        messageContainer.id = 'edge-error-message';
        tooltip.appendChild(messageContainer);
        
        document.body.appendChild(tooltip);
        this.#tooltipElement = tooltip;
        
        // Agregar listener de mouse para cambiar el cursor y mostrar tooltips al hacer click
        graph.addMouseListener({
            mouseDown: function(sender, me) {
                const cell = me.getCell();
                
                // Si se hace click en una arista seleccionada con error
                if (cell && cell.isEdge && cell.isEdge()) {
                    const errorInfo = self.#getEdgeDataTypeError(cell);
                    
                    if (errorInfo) {
                        // Verificar si es la celda actualmente seleccionada y si no se ha mostrado el tooltip
                        if (self.#selectedEdgeWithTooltip === cell && !self.#tooltipShownForCurrentEdge) {
                            // Primera vez que se hace click en esta arista seleccionada
                            messageContainer.innerHTML = `<strong>⚠ Port Data Type Mismatch</strong><br>${errorInfo}`;
                            tooltip.style.display = 'block';
                            
                            // Obtener posición del click
                            const rect = container.getBoundingClientRect();
                            tooltip.style.left = (me.getEvent().clientX + 10) + 'px';
                            tooltip.style.top = (me.getEvent().clientY + 10) + 'px';
                            
                            // Marcar que el tooltip ya fue mostrado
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
                    // Verificar si la arista tiene error de tipo de dato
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
     * Valida si los tipos de datos de los puertos conectados por una arista coinciden
     * @param {mxCell} edge - La arista a validar
     * @returns {boolean} true si los tipos coinciden o si no se puede validar, false si no coinciden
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
        
        // Si ambos tipos están definidos, deben coincidir
        if (sourceDataType && targetDataType) {
            return sourceDataType === targetDataType;
        }
        
        // Si alguno no está definido, consideramos que es válido (por compatibilidad)
        return true;
    }

    /**
     * Obtiene información del error de tipo de dato de una arista
     * @param {mxCell} edge - La arista a verificar
     * @returns {string|null} Mensaje de error o null si no hay error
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
            // Determinar cual es OUT y cual es IN para el mensaje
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
     * Actualiza el estilo de una arista según si hay error de tipo de dato
     * @param {mxCell} edge - La arista a actualizar
     * @private
     */
    #validateAndUpdateEdgeStyle(edge) {
        if (!edge || !edge.isEdge()) return;
        
        const hasError = !this.#validateEdgeDataTypes(edge);
        const model = this.#graph.getModel();
        
        model.beginUpdate();
        try {
            if (hasError) {
                // Cambiar color a rojo oscuro
                this.#graph.setCellStyles(mxConstants.STYLE_STROKECOLOR, '#CC0000', [edge]);
                this.#graph.setCellStyles(mxConstants.STYLE_STROKEWIDTH, '3', [edge]);
                // Marcar la arista como con error
                edge.setAttribute('dataTypeError', 'true');
            } else {
                // Restaurar color por defecto (negro)
                this.#graph.setCellStyles(mxConstants.STYLE_STROKECOLOR, '#333333', [edge]);
                this.#graph.setCellStyles(mxConstants.STYLE_STROKEWIDTH, '2', [edge]);
                // Quitar marca de error
                edge.setAttribute('dataTypeError', 'false');
            }
        } finally {
            model.endUpdate();
        }
    }

    /**
     * Revalida todas las aristas conectadas a un puerto
     * Se llama cuando se actualiza el tipo de dato de un puerto
     * @param {Port} port - El puerto cuyo tipo de dato cambió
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

            // Menú para Atomic (modo Atomic)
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

            // Menú para AtomicInstance (modo Coupled)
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

            // Menú para puertos
            if (cell.portObject instanceof Port) {
                const portObj = cell.portObject;
                const parentCell = cell.getParent();

                // Puertos de Atomic (pueden ser eliminados)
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

                // Puertos de AtomicInstance (solo lectura - no se pueden eliminar)
                if (parentCell && parentCell.atomicInstanceObject instanceof AtomicInstance) {
                    // No mostrar opción de eliminar, solo info
                    menu.addSeparator();
                    menu.addItem('Port Info (read-only)', null, function() {
                        // Seleccionar el puerto para mostrar sus propiedades
                        self.#graph.setSelectionCell(cell);
                    });
                    menu.addSeparator();
                    return true;
                }
            }

            // Menú para conexiones (aristas)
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
            // Notificar a los listeners que se eliminó un atómico
            this.#notifyAtomicRemoved(atomic);
        } finally {
            model.endUpdate();
        }
        return true;
    }

    registerAtomic(atomic) {
        if (atomic && atomic.getVertex()) {
            this.#atomicMap.set(atomic.getVertex().id, atomic);
            // Notificar a los listeners que se agregó un atómico
            this.#notifyAtomicAdded(atomic);
        }
    }

    getAtomicById(id) {
        return this.#atomicMap.get(id);
    }

    /**
     * Obtiene todos los modelos atómicos del diagrama
     * @returns {Array<Atomic>} Array con todos los objetos Atomic
     */
    getAllAtomics() {
        return Array.from(this.#atomicMap.values());
    }

    /**
     * Revalida las aristas conectadas a un puerto (método público)
     * Se llama cuando se actualiza el tipo de dato de un puerto desde instancias
     * @param {Port} port - El puerto cuyo tipo de dato cambió
     */
    revalidatePortEdges(port) {
        this.#revalidatePortEdges(port);
    }

    /**
     * Revalida todas las aristas del grafo acoplado
     * Se llama después de cargar un modelo XML para asegurar que los estilos reflejen el estado actual
     */
    revalidateAllEdges() {
        const model = this.#graph.getModel();
        const root = model.getRoot();
        
        // Recorrer todas las celdas para encontrar aristas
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
     * Registra un callback para cuando se agrega un atómico
     * @param {Function} callback - Función a ejecutar (recibe el atomic agregado)
     * @returns {Function} Función para desregistrar el callback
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
     * Registra un callback para cuando se elimina un atómico
     * @param {Function} callback - Función a ejecutar (recibe el atomic eliminado)
     * @returns {Function} Función para desregistrar el callback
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
     * Notifica a los callbacks que se agregó un atómico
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
     * Notifica a los callbacks que se eliminó un atómico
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
     * Notifica a los callbacks que se renombró un atómico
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
     * Registra un callback para cuando se renombra un atómico
     * @param {Function} callback - Función a ejecutar (recibe oldName, newName, atomic)
     * @returns {Function} Función para desregistrar el callback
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

    // ==================== Métodos para AtomicInstance (modo Coupled) ====================

    /**
     * Registra una instancia de AtomicInstance en el diagrama
     * @param {AtomicInstance} instance - La instancia a registrar
     */
    registerAtomicInstance(instance) {
        if (instance && instance.getVertex()) {
            this.#instanceMap.set(instance.getVertex().getId(), instance);
            // Notificar a los listeners que se agregó una instancia
            this.#notifyInstanceAdded(instance);
        }
    }

    /**
     * Obtiene una AtomicInstance por su ID
     * @param {string} id - ID del vértice
     * @returns {AtomicInstance|undefined}
     */
    getInstanceById(id) {
        return this.#instanceMap.get(id);
    }

    /**
     * Obtiene todas las instancias del diagrama
     * @returns {Array<AtomicInstance>}
     */
    getAllInstances() {
        return Array.from(this.#instanceMap.values());
    }

    /**
     * Elimina una AtomicInstance del diagrama
     * @param {AtomicInstance} instance - La instancia a eliminar
     * @returns {boolean} True si se eliminó exitosamente
     */
    removeAtomicInstance(instance) {
        if (!instance) return false;

        const vertex = instance.getVertex();
        if (!vertex) return false;

        const model = this.#graph.getModel();

        try {
            model.beginUpdate();

            // Eliminar la instancia (esto también elimina puertos y conexiones)
            instance.remove();
            this.#instanceMap.delete(vertex.getId());

            // Notificar a los listeners
            this.#notifyInstanceRemoved(instance);

        } finally {
            model.endUpdate();
        }

        return true;
    }

    /**
     * Obtiene todas las instancias de un modelo Atomic específico
     * @param {Atomic} atomicModel - El modelo Atomic
     * @returns {Array<AtomicInstance>}
     */
    getInstancesByAtomicModel(atomicModel) {
        return this.getAllInstances().filter(
            instance => instance.getAtomicModel() === atomicModel
        );
    }

    /**
     * Registra un callback para cuando se agrega una instancia
     * @param {Function} callback - Función a ejecutar
     * @returns {Function} Función para desregistrar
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
     * Registra un callback para cuando se elimina una instancia
     * @param {Function} callback - Función a ejecutar
     * @returns {Function} Función para desregistrar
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
     * Notifica que se agregó una instancia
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
     * Notifica que se eliminó una instancia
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
     * Obtiene la AtomicInstance seleccionada actualmente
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

    // Método privado para obtener el Atomic seleccionado
    #getSelectedAtomic() {
        const cells = this.#graph.getSelectionCells();
        if (!cells || cells.length === 0) return null;
        const cell = cells[0];
        if (cell.atomicObject instanceof Atomic) {
            return cell.atomicObject;
        }
        return null;
    }

    // Método público que usa el método privado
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

    // Método para mostrar mensaje de éxito
    #showSuccessMessage(message) {
        const successModal = new bootstrap.Modal(document.getElementById('successModal'));
        document.getElementById('success-message').textContent = message;
        successModal.show();
    }

    #showErrorMessage(message) {
        console.error(message);
        alert(message);
    }

    // Métodos para manejar datos del proyecto
    getProjectData() {
        // Leer los valores actuales del formulario para asegurar sincronización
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
        // Leer el valor actual del campo del formulario para asegurar que está sincronizado
        const codeFolderInput = document.getElementById('project-code-folder');
        if (codeFolderInput) {
            return codeFolderInput.value.trim();
        }
        return this.#projectData.codeFolder || '';
    }

    // Método para limpiar el diagrama
    clear() {
        const graph = this.#graph;
        const model = graph.getModel();
        
        try {
            model.beginUpdate();
            
            // Remover todas las células
            graph.removeCells(graph.getChildCells(this.#parent));
            
            // Limpiar el mapa de atómicos
            this.#atomicMap.clear();
            
            // Limpiar el mapa de instancias (modo Coupled)
            this.#instanceMap.clear();
            
            // Limpiar los editores de código
            for (let editorId in this.#codeEditors) {
                this.#codeEditors[editorId].setValue('');
            }
            
            // Resetear datos del proyecto
            this.#projectData = {
                fileName: 'Undefined',
                codeFolder: '',
                description: ''
            };
            
            // Actualizar formulario del proyecto
            const codeFolderInput = document.getElementById('project-code-folder');
            const descriptionInput = document.getElementById('project-description');
            if (codeFolderInput) {
                codeFolderInput.value = '';
            }
            if (descriptionInput) {
                descriptionInput.value = '';
            }
            
            // Mostrar la vista por defecto
            this.#showDefaultView();
            
        } finally {
            model.endUpdate();
        }
    }
}