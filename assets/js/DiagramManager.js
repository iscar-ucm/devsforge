import { Diagram } from "./Diagram.js";
import { ToolBar } from "./ToolBar.js";

/**
 * DiagramManager - Gestiona múltiples diagramas y toolbars (Atomic/Coupled)
 * 
 * Esta clase implementa el patrón Strategy para manejar diferentes modos de diagrama.
 * Permite cambiar entre el modo Atomic y Coupled manteniendo estados independientes.
 * 
 * @class DiagramManager
 */
export class DiagramManager {
    // Constantes de modo
    static MODE_ATOMIC = 'atomic';
    static MODE_COUPLED = 'coupled';

    // Atributos privados
    #currentMode = DiagramManager.MODE_ATOMIC;
    #diagrams = {};
    #toolbars = {};
    #containers = {};
    #toolboxes = {};
    #toggleButtons = {};
    #onModeChangeCallbacks = [];

    /**
     * Constructor del DiagramManager
     * @param {Object} config - Configuración de los diagramas
     * @param {Object} config.atomic - Configuración para el diagrama Atomic
     * @param {Object} config.coupled - Configuración para el diagrama Coupled
     */
    constructor(config = {}) {
        this.#initContainers();
        this.#initDiagrams(config);
        this.#initToolbars(config);
        this.#initToggleButtons();
        this.#initAtomicSynchronization();
        this.#setupFileNameDisplays();
        this.#setMode(DiagramManager.MODE_ATOMIC);
    }

    /**
     * Inicializa las referencias a los contenedores del DOM
     * @private
     */
    #initContainers() {
        // Contenedores de canvas
        this.#containers = {
            atomic: document.getElementById('canvas_diagram'),
            coupled: document.getElementById('canvas_coupled_diagram')
        };

        // Contenedores de toolbox
        this.#toolboxes = {
            atomic: document.getElementById('atomic_toolbox'),
            coupled: document.getElementById('coupled_toolbox')
        };

        // Botones de toggle
        this.#toggleButtons = {
            atomic: document.getElementById('btn-atomic'),
            coupled: document.getElementById('btn-coupled')
        };
    }

    /**
     * Inicializa los diagramas Atomic y Coupled
     * @private
     * @param {Object} config - Configuración de los diagramas
     */
    #initDiagrams(config) {
        // Diagrama Atomic (sin conexiones entre puertos)
        if (this.#containers.atomic) {
            this.#diagrams.atomic = new Diagram(this.#containers.atomic, {
                title: config.atomic?.title || 'Atomic Diagram',
                description: config.atomic?.description || 'Atomic DEVS modeling diagram',
                connectable: false // Desactivar conexiones en modo Atomic
            });
        }

        // Diagrama Coupled (con conexiones entre puertos habilitadas)
        if (this.#containers.coupled) {
            this.#diagrams.coupled = new Diagram(this.#containers.coupled, {
                title: config.coupled?.title || 'Coupled Diagram',
                description: config.coupled?.description || 'Coupled DEVS modeling diagram',
                connectable: true // Habilitar conexiones en modo Coupled
            });
        }
    }

    /**
     * Inicializa las toolbars para cada modo
     * @private
     * @param {Object} config - Configuración de las toolbars
     */
    #initToolbars(config) {
        // Toolbar Atomic
        if (this.#toolboxes.atomic && this.#diagrams.atomic) {
            this.#toolbars.atomic = new ToolBar(
                this.#diagrams.atomic,
                this.#toolboxes.atomic,
                'atomic',
                {
                    title: config.atomic?.toolbarTitle || 'Atomic Toolbox',
                    description: config.atomic?.toolbarDescription || 'Tools for Atomic modeling'
                }
            );
        }

        // Toolbar Coupled (vacía por ahora, se poblará más adelante)
        if (this.#toolboxes.coupled && this.#diagrams.coupled) {
            this.#toolbars.coupled = new ToolBar(
                this.#diagrams.coupled,
                this.#toolboxes.coupled,
                'coupled', // Nuevo tipo para coupled
                {
                    title: config.coupled?.toolbarTitle || 'Coupled Toolbox',
                    description: config.coupled?.toolbarDescription || 'Tools for Coupled modeling'
                }
            );
        }
    }

    /**
     * Inicializa la sincronización entre el diagrama Atomic y el toolbox Coupled
     * Cuando se agrega/elimina un modelo atómico, se actualiza el toolbox Coupled
     * @private
     */
    #initAtomicSynchronization() {
        const atomicDiagram = this.#diagrams.atomic;
        const coupledToolbar = this.#toolbars.coupled;

        if (!atomicDiagram || !coupledToolbar) return;

        // Escuchar cuando se agrega un atómico
        atomicDiagram.onAtomicAdded((atomic) => {
            coupledToolbar.addAtomicIcon(atomic.getName(), atomic);
        });

        // Escuchar cuando se elimina un atómico
        atomicDiagram.onAtomicRemoved((atomic) => {
            coupledToolbar.removeAtomicIcon(atomic.getName());
        });

        // Escuchar cuando se renombra un atómico
        atomicDiagram.onAtomicRenamed((oldName, newName, atomic) => {
            coupledToolbar.updateAtomicIcon(oldName, newName);
        });

        // Cargar los atómicos existentes (si hay alguno)
        const existingAtomics = atomicDiagram.getAllAtomics();
        if (existingAtomics.length > 0) {
            coupledToolbar.updateFromAtomics(existingAtomics);
        }
    }

    /**
     * Inicializa los event listeners para los botones de toggle
     * @private
     */
    #initToggleButtons() {
        const toggleContainer = document.getElementById('diagram-mode-toggle');
        if (!toggleContainer) return;

        toggleContainer.addEventListener('click', (event) => {
            const button = event.target.closest('.mode-btn');
            if (!button || button.classList.contains('active')) return;

            const mode = button.dataset.mode;
            if (mode && this.#isValidMode(mode)) {
                this.#setMode(mode);
            }
        });
    }

    /**
     * Valida si el modo es válido
     * @private
     * @param {string} mode - Modo a validar
     * @returns {boolean}
     */
    #isValidMode(mode) {
        return mode === DiagramManager.MODE_ATOMIC || mode === DiagramManager.MODE_COUPLED;
    }

    /**
     * Establece el modo activo
     * @private
     * @param {string} mode - Modo a establecir
     */
    #setMode(mode) {
        if (!this.#isValidMode(mode)) return;
        
        const previousMode = this.#currentMode;
        this.#currentMode = mode;

        // Limpiar selección en ambos canvas
        this.#clearAllSelections();

        // Actualizar UI de botones
        this.#updateToggleButtons();

        // Actualizar visibilidad de canvas
        this.#updateCanvasVisibility();

        // Actualizar visibilidad de toolbox
        this.#updateToolboxVisibility();

        // Actualizar visibilidad de pestañas según el modo
        this.#updateTabVisibility();

        // Notificar callbacks
        this.#notifyModeChange(mode, previousMode);
    }

    /**
     * Actualiza el estado visual de los botones toggle
     * @private
     */
    #updateToggleButtons() {
        Object.keys(this.#toggleButtons).forEach(mode => {
            const button = this.#toggleButtons[mode];
            if (button) {
                if (mode === this.#currentMode) {
                    button.classList.add('active');
                } else {
                    button.classList.remove('active');
                }
            }
        });
    }

    /**
     * Actualiza la visibilidad de los canvas
     * @private
     */
    #updateCanvasVisibility() {
        Object.keys(this.#containers).forEach(mode => {
            const container = this.#containers[mode];
            if (container) {
                if (mode === this.#currentMode) {
                    container.style.display = 'block';
                    container.classList.add('active');
                    // Mostrar file-name-display cuando se cambia al modo
                    this.#showFileNameDisplay(mode);
                } else {
                    container.style.display = 'none';
                    container.classList.remove('active');
                }
            }
        });
    }

    /**
     * Actualiza la visibilidad de los toolboxes
     * @private
     */
    #updateToolboxVisibility() {
        Object.keys(this.#toolboxes).forEach(mode => {
            const toolbox = this.#toolboxes[mode];
            if (toolbox) {
                toolbox.style.display = mode === this.#currentMode ? 'flex' : 'none';
            }
        });
    }

    /**
     * Limpia la selección en ambos canvas
     * @private
     */
    #clearAllSelections() {
        // Limpiar selección en canvas Atomic
        if (this.#diagrams.atomic && this.#diagrams.atomic.getGraph()) {
            this.#diagrams.atomic.getGraph().clearSelection();
        }
        
        // Limpiar selección en canvas Coupled
        if (this.#diagrams.coupled && this.#diagrams.coupled.getGraph()) {
            this.#diagrams.coupled.getGraph().clearSelection();
        }
    }

    /**
     * Actualiza la visibilidad de las pestañas según el modo actual
     * Modo Atomic: muestra Atomic, Code, Run
     * Modo Coupled: muestra Instance, Run
     * @private
     */
    #updateTabVisibility() {
        // Obtener elementos de las pestañas
        const atomicTab = document.getElementById('atomic-tab');
        const instanceTab = document.getElementById('instance-tab');
        const codeTab = document.getElementById('code-tab');
        const runTab = document.getElementById('run-tab');

        // Obtener elementos li padre para ocultar/mostrar
        const atomicTabItem = atomicTab?.parentElement;
        const instanceTabItem = instanceTab?.parentElement;
        const codeTabItem = codeTab?.parentElement;

        if (this.#currentMode === DiagramManager.MODE_ATOMIC) {
            // Modo Atomic: mostrar Atomic, Code, Run - ocultar Instance
            if (atomicTabItem) atomicTabItem.style.display = '';
            if (instanceTabItem) instanceTabItem.style.display = 'none';
            if (codeTabItem) codeTabItem.style.display = '';
            
            // Activar pestaña Atomic por defecto si Instance estaba activa
            if (instanceTab?.classList.contains('active')) {
                instanceTab.classList.remove('active');
                document.getElementById('instance-tab-pane')?.classList.remove('show', 'active');
                atomicTab?.classList.add('active');
                document.getElementById('atomic-tab-pane')?.classList.add('show', 'active');
            }
        } else {
            // Modo Coupled: mostrar Instance, Run - ocultar Atomic, Code
            if (atomicTabItem) atomicTabItem.style.display = 'none';
            if (instanceTabItem) instanceTabItem.style.display = '';
            if (codeTabItem) codeTabItem.style.display = 'none';
            
            // Activar pestaña Instance por defecto si Atomic o Code estaba activa
            if (atomicTab?.classList.contains('active') || codeTab?.classList.contains('active')) {
                atomicTab?.classList.remove('active');
                codeTab?.classList.remove('active');
                document.getElementById('atomic-tab-pane')?.classList.remove('show', 'active');
                document.getElementById('code-tab-pane')?.classList.remove('show', 'active');
                instanceTab?.classList.add('active');
                document.getElementById('instance-tab-pane')?.classList.add('show', 'active');
            }
        }
    }

    /**
     * Notifica a los callbacks registrados sobre el cambio de modo
     * @private
     * @param {string} newMode - Nuevo modo
     * @param {string} previousMode - Modo anterior
     */
    #notifyModeChange(newMode, previousMode) {
        this.#onModeChangeCallbacks.forEach(callback => {
            try {
                callback(newMode, previousMode);
            } catch (error) {
                console.error('Error in mode change callback:', error);
            }
        });
    }

    // ==================== Métodos Públicos ====================

    /**
     * Obtiene el modo actual
     * @returns {string} Modo actual ('atomic' o 'coupled')
     */
    getCurrentMode() {
        return this.#currentMode;
    }

    /**
     * Obtiene el diagrama activo actualmente
     * @returns {Diagram} Instancia del diagrama activo
     */
    getActiveDiagram() {
        return this.#diagrams[this.#currentMode];
    }

    /**
     * Obtiene un diagrama específico por modo
     * @param {string} mode - Modo del diagrama ('atomic' o 'coupled')
     * @returns {Diagram|null} Instancia del diagrama o null
     */
    getDiagram(mode) {
        return this.#diagrams[mode] || null;
    }

    /**
     * Obtiene el diagrama Atomic
     * @returns {Diagram} Instancia del diagrama Atomic
     */
    getAtomicDiagram() {
        return this.#diagrams.atomic;
    }

    /**
     * Obtiene el diagrama Coupled
     * @returns {Diagram} Instancia del diagrama Coupled
     */
    getCoupledDiagram() {
        return this.#diagrams.coupled;
    }

    /**
     * Obtiene la toolbar activa actualmente
     * @returns {ToolBar} Instancia de la toolbar activa
     */
    getActiveToolbar() {
        return this.#toolbars[this.#currentMode];
    }

    /**
     * Obtiene la toolbar del modo Coupled
     * @returns {ToolBar} Instancia de la toolbar Coupled
     */
    getCoupledToolbar() {
        return this.#toolbars.coupled;
    }

    /**
     * Obtiene la toolbar del modo Atomic
     * @returns {ToolBar} Instancia de la toolbar Atomic
     */
    getAtomicToolbar() {
        return this.#toolbars.atomic;
    }

    /**
     * Cambia al modo Atomic
     */
    switchToAtomic() {
        this.#setMode(DiagramManager.MODE_ATOMIC);
    }

    /**
     * Cambia al modo Coupled
     */
    switchToCoupled() {
        this.#setMode(DiagramManager.MODE_COUPLED);
    }

    /**
     * Alterna entre modos
     */
    toggleMode() {
        const newMode = this.#currentMode === DiagramManager.MODE_ATOMIC 
            ? DiagramManager.MODE_COUPLED 
            : DiagramManager.MODE_ATOMIC;
        this.#setMode(newMode);
    }

    /**
     * Configura los event listeners para los botones de cerrar de file-name-display
     * @private
     */
    #setupFileNameDisplays() {
        const atomicDisplay = document.getElementById('file-name-display');
        const coupledDisplay = document.getElementById('coupled-file-name-display');

        if (atomicDisplay) {
            const closeBtn = atomicDisplay.querySelector('.file-name-close');
            if (closeBtn) {
                closeBtn.addEventListener('click', () => {
                    atomicDisplay.classList.add('hidden');
                });
            }
        }

        if (coupledDisplay) {
            const closeBtn = coupledDisplay.querySelector('.file-name-close');
            if (closeBtn) {
                closeBtn.addEventListener('click', () => {
                    coupledDisplay.classList.add('hidden');
                });
            }
        }
    }

    /**
     * Muestra el file-name-display del modo correspondiente
     * @param {string} mode - Modo actual
     * @private
     */
    #showFileNameDisplay(mode) {
        if (mode === DiagramManager.MODE_ATOMIC) {
            const atomicDisplay = document.getElementById('file-name-display');
            if (atomicDisplay) {
                atomicDisplay.classList.remove('hidden');
            }
        } else if (mode === DiagramManager.MODE_COUPLED) {
            const coupledDisplay = document.getElementById('coupled-file-name-display');
            if (coupledDisplay) {
                coupledDisplay.classList.remove('hidden');
            }
        }
    }

    /**
     * Registra un callback para cuando cambie el modo
     * @param {Function} callback - Función a ejecutar (recibe newMode, previousMode)
     * @returns {Function} Función para desregistrar el callback
     */
    onModeChange(callback) {
        if (typeof callback === 'function') {
            this.#onModeChangeCallbacks.push(callback);
            
            // Retorna función para desregistrar
            return () => {
                const index = this.#onModeChangeCallbacks.indexOf(callback);
                if (index > -1) {
                    this.#onModeChangeCallbacks.splice(index, 1);
                }
            };
        }
        return () => {};
    }

    /**
     * Verifica si el modo actual es Atomic
     * @returns {boolean}
     */
    isAtomicMode() {
        return this.#currentMode === DiagramManager.MODE_ATOMIC;
    }

    /**
     * Verifica si el modo actual es Coupled
     * @returns {boolean}
     */
    isCoupledMode() {
        return this.#currentMode === DiagramManager.MODE_COUPLED;
    }
}
