import { Atomic } from "./Atomic.js";
import { Port } from "./Port.js";

export class Diagram {
    #container = null;
    #model = null;
    #graph = null;
    #parent = null;
    #title = 'Title';
    #description = 'Description';
    #atomicMap = new Map();
    #codeEditors = {};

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
            this.#init();
        }
    }

    #init() {
        new mxRubberband(this.#graph);
        this.#graph.setDropEnabled(true);
        this.#graph.setPanning(true);
        this.#graph.setConnectable(true);
        this.#configureStyles();
        this.#graph.isCellEditable = function(cell) {
            return !(cell.atomicObject instanceof Atomic || cell.portObject instanceof Port);
        };
        this.#graph.popupMenuHandler = new mxPopupMenuHandler(this.#graph);
        mxEvent.disableContextMenu(this.#container);
        this.#setupContextMenu();
        this.#configureConnectionConstraints();
        this.#configureScroll();
        this.#graph.getSelectionModel().addListener(mxEvent.CHANGE, this.#handleSelectionChange.bind(this));
        this.#graph.setConstrainChildren(true);
        this.#graph.setAllowDanglingEdges(false);
    }

    #handleSelectionChange() {
        const cells = this.#graph.getSelectionCells();
        const defaultContent = document.getElementById('structure-default-content');
        const atomicPropertiesForm = document.getElementById('atomic-properties-form');
        const portPropertiesForm = document.getElementById('port-properties-form');
        const codeDefaultContent = document.getElementById('code-default-content');
        const atomicCodeForm = document.getElementById('atomic-code-form');

        if (!cells || cells.length === 0) {
            this.#showDefaultView();
            return;
        }

        const cell = cells[0];
        if (cell.atomicObject instanceof Atomic) {
            this.#showAtomicView(cell.atomicObject);
        }
        else if (cell.portObject instanceof Port) {
            this.#showPortView(cell.portObject);
        }
        else {
            this.#showDefaultView();
        }
    }

    #showDefaultView() {
        document.getElementById('structure-default-content').style.display = 'block';
        document.getElementById('atomic-properties-form').style.display = 'none';
        document.getElementById('port-properties-form').style.display = 'none';
        document.getElementById('code-default-content').style.display = 'block';
        document.getElementById('atomic-code-form').style.display = 'none';
    }

    #showAtomicView(atomic) {
        // Mostrar/ocultar formularios
        document.getElementById('structure-default-content').style.display = 'none';
        document.getElementById('atomic-properties-form').style.display = 'block';
        document.getElementById('port-properties-form').style.display = 'none';
        document.getElementById('code-default-content').style.display = 'none';
        document.getElementById('atomic-code-form').style.display = 'block';

        // Configurar campos del formulario
        document.getElementById('atomic-name').value = atomic.getName();
        document.getElementById('atomic-description').value = atomic.getDescription();
        document.getElementById('code-class-title').textContent = 'Class ' + atomic.getName();
        document.getElementById('code-language').value = atomic.getCodeLanguage();

        // Configurar botones del formulario atomic
        document.getElementById('atomic-save').onclick = () => {
            const oldName = atomic.getName();
            const newName = document.getElementById('atomic-name').value;
            
            atomic.setName(newName);
            atomic.setDescription(document.getElementById('atomic-description').value);
            document.getElementById('code-class-title').textContent = 'Class ' + atomic.getName();
            
            // Si el nombre ha cambiado, actualizar los editores de código de los métodos específicos
            if (oldName !== newName) {
                this.#updateSpecificMethodEditors(atomic);
            }
        };

        document.getElementById('atomic-reset').onclick = () => {
            document.getElementById('atomic-name').value = atomic.getName();
            document.getElementById('atomic-description').value = atomic.getDescription();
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
    }

    #showPortView(port) {
        // Mostrar/ocultar formularios
        document.getElementById('structure-default-content').style.display = 'none';
        document.getElementById('atomic-properties-form').style.display = 'none';
        document.getElementById('port-properties-form').style.display = 'block';
        document.getElementById('code-default-content').style.display = 'block';
        document.getElementById('atomic-code-form').style.display = 'none';

        // Configurar campos del formulario
        document.getElementById('port-type').value = port.getPortType();
        document.getElementById('port-name').value = port.getName();
        document.getElementById('port-data-type').value = port.getDataType();
        document.getElementById('port-description').value = port.getDescription();

        // Configurar botones del formulario port
        document.getElementById('port-save').onclick = () => {
            port.setName(document.getElementById('port-name').value);
            port.setDataType(document.getElementById('port-data-type').value);
            port.setDescription(document.getElementById('port-description').value);
        };

        document.getElementById('port-reset').onclick = () => {
            document.getElementById('port-name').value = port.getName();
            document.getElementById('port-data-type').value = port.getDataType();
            document.getElementById('port-description').value = port.getDescription();
        };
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
self.${atomic.getName().toLowerCase()}_imp.deltint(self)`;
                            } else if (part === 'deltext') {
                                codeContent = `# deltext implementation for Python
self.${atomic.getName().toLowerCase()}_imp.deltext(e, self)`;
                            } else if (part === 'lambda') {
                                codeContent = `# lambdaf implementation for Python
self.${atomic.getName().toLowerCase()}_imp.lambdaf(self)`;
                            }
                        } else {
                            if (part === 'deltint') {
                                codeContent = `// deltint implementation for Java
this.${atomic.getName().toLowerCase()}Imp.deltint(this);`;
                            } else if (part === 'deltext') {
                                codeContent = `// deltext implementation for Java
this.${atomic.getName().toLowerCase()}Imp.deltext(e, this);`;
                            } else if (part === 'lambda') {
                                codeContent = `// lambda implementation for Java
this.${atomic.getName().toLowerCase()}Imp.lambda(this);`;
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
self.${atomic.getName().toLowerCase()}_imp.deltint(self)`;
                    } else if (method === 'deltext') {
                        codeContent = `# deltext implementation for Python
self.${atomic.getName().toLowerCase()}_imp.deltext(e, self)`;
                    } else if (method === 'lambda') {
                        codeContent = `# lambdaf implementation for Python
self.${atomic.getName().toLowerCase()}_imp.lambdaf(self)`;
                    }
                } else {
                    if (method === 'deltint') {
                        codeContent = `// deltint implementation for Java
this.${atomic.getName().toLowerCase()}Imp.deltint(this);`;
                    } else if (method === 'deltext') {
                        codeContent = `// deltext implementation for Java
this.${atomic.getName().toLowerCase()}Imp.deltext(e, this);`;
                    } else if (method === 'lambda') {
                        codeContent = `// lambda implementation for Java
this.${atomic.getName().toLowerCase()}Imp.lambda(this);`;
                    }
                }
                
                this.#initOrUpdateEditor(bodyId, codeContent, true);
            }
        }
    }

    #initOrUpdateEditor(elementId, value, readOnly = false) {
        const atomic = this.getSelectedAtomic();
        const language = atomic ? atomic.getCodeLanguage() : 'Java';
        const mode = language === 'Python' ? 'python' : 'text/x-java';
        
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
self.${atomic.getName().toLowerCase()}_imp.deltint(self)`;
                    this.#codeEditors['deltint-body'].setValue(pythonDeltint);
                }
                
                // Actualizar deltext para Python
                if (this.#codeEditors['deltext-body']) {
                    const pythonDeltext = `# deltext implementation for Python
self.${atomic.getName().toLowerCase()}_imp.deltext(e, self)`;
                    this.#codeEditors['deltext-body'].setValue(pythonDeltext);
                }
                
                // Actualizar lambda para Python
                if (this.#codeEditors['lambda-body']) {
                    const pythonLambda = `# lambdaf implementation for Python
self.${atomic.getName().toLowerCase()}_imp.lambdaf(self)`;
                    this.#codeEditors['lambda-body'].setValue(pythonLambda);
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
this.${atomic.getName().toLowerCase()}Imp.deltint(this);`;
                    this.#codeEditors['deltint-body'].setValue(javaDeltint);
                }
                
                // Actualizar deltext para Java
                if (this.#codeEditors['deltext-body']) {
                    const javaDeltext = `// deltext implementation for Java
this.${atomic.getName().toLowerCase()}Imp.deltext(e, this);`;
                    this.#codeEditors['deltext-body'].setValue(javaDeltext);
                }
                
                // Actualizar lambda para Java
                if (this.#codeEditors['lambda-body']) {
                    const javaLambda = `// lambda implementation for Java
this.${atomic.getName().toLowerCase()}Imp.lambda(this);`;
                    this.#codeEditors['lambda-body'].setValue(javaLambda);
                }
            }
        }
        
        // Actualizar el modo de CodeMirror para todos los editores
        for (const editorId in this.#codeEditors) {
            this.#codeEditors[editorId].setOption('mode', language === 'Python' ? 'python' : 'text/x-java');
            this.#codeEditors[editorId].setOption('lineWrapping', false); // Asegurar que el scroll horizontal esté habilitado
            this.#codeEditors[editorId].setOption('scrollbarStyle', 'native'); // Asegurar que las barras de desplazamiento sean visibles
        }
    }

    // Método público para mostrar el código generado
    viewGeneratedCode(atomic) {
        const generatedCode = atomic.generateCode();
        const viewerElement = document.getElementById('generated-code');
        const language = atomic.getCodeLanguage();
        
        while (viewerElement.firstChild) {
            viewerElement.removeChild(viewerElement.firstChild);
        }
        
        const codeViewer = CodeMirror(viewerElement, {
            value: generatedCode,
            mode: language === 'Python' ? 'python' : 'text/x-java',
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
        
        // Generar nombre del archivo
        const fileExtension = language === 'Python' ? '.py' : '.java';
        const fileName = language === 'Python' ? 
            `${this.#convertClassNameToSnakeCase(atomic.getName())}${fileExtension}` : 
            `${atomic.getName()}${fileExtension}`;
        
        // Actualizar el título del modal con nombre del archivo
        const baseTitle = language === 'Python' ? 'Generated Python Code' : 'Generated Java Code';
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
        const graph = this.#graph;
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
        graph.setConnectable(true);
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
                    const style = graph.getCellStyle(cell);
                    style[mxConstants.STYLE_SHADOW] = true;
                }
            }
        });
    }

    #setupContextMenu() {
        const self = this;
        this.#graph.popupMenuHandler.factoryMethod = function(menu, cell, evt) {
            if (!cell) return false;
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
            if (cell.portObject instanceof Port) {
                const portObj = cell.portObject;
                const parentCell = cell.getParent();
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
            }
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
        } finally {
            model.endUpdate();
        }
        return true;
    }

    registerAtomic(atomic) {
        if (atomic && atomic.getVertex()) {
            this.#atomicMap.set(atomic.getVertex().id, atomic);
        }
    }

    getAtomicById(id) {
        return this.#atomicMap.get(id);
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
            
            // Limpiar los editores de código
            for (let editorId in this.#codeEditors) {
                this.#codeEditors[editorId].setValue('');
            }
            
            // Mostrar la vista por defecto
            this.#showDefaultView();
            
        } finally {
            model.endUpdate();
        }
    }
}