import { Diagram } from "./Diagram.js";
import { ToolBar } from "./ToolBar.js";
import { CoupledInterface } from "./CoupledInterface.js";

/**
 * DiagramManager - Manages multiple diagrams and toolbars (Atomic/Coupled)
 *
 * This class implements the Strategy pattern to handle different diagram modes.
 * It allows switching between Atomic and Coupled mode while keeping independent states.
 * 
 * @class DiagramManager
 */
export class DiagramManager {
    // Mode constants
    static MODE_ATOMIC = 'atomic';
    static MODE_COUPLED = 'coupled';

    // Private attributes
    #currentMode = DiagramManager.MODE_ATOMIC;
    #diagrams = {};
    #toolbars = {};
    #containers = {};
    #toolboxes = {};
    #toggleButtons = {};
    #onModeChangeCallbacks = [];

    /**
     * DiagramManager constructor
     * @param {Object} config - Diagram configuration
     * @param {Object} config.atomic - Configuration for the Atomic diagram
     * @param {Object} config.coupled - Configuration for the Coupled diagram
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
     * Initializes the references to the DOM containers
     * @private
     */
    #initContainers() {
        // Canvas containers
        this.#containers = {
            atomic: document.getElementById('canvas_diagram'),
            coupled: document.getElementById('canvas_coupled_diagram')
        };

        // Toolbox containers
        this.#toolboxes = {
            atomic: document.getElementById('atomic_toolbox'),
            coupled: document.getElementById('coupled_toolbox')
        };

        // Toggle buttons
        this.#toggleButtons = {
            atomic: document.getElementById('btn-atomic'),
            coupled: document.getElementById('btn-coupled')
        };
    }

    /**
     * Initializes the Atomic and Coupled diagrams
     * @private
     * @param {Object} config - Diagram configuration
     */
    #initDiagrams(config) {
        // Atomic diagram (no connections between ports)
        if (this.#containers.atomic) {
            this.#diagrams.atomic = new Diagram(this.#containers.atomic, {
                title: config.atomic?.title || 'Atomic Diagram',
                description: config.atomic?.description || 'Atomic DEVS modeling diagram',
                connectable: false // Disable connections in Atomic mode
            });
        }

        // Coupled diagram (with port connections enabled)
        if (this.#containers.coupled) {
            this.#diagrams.coupled = new Diagram(this.#containers.coupled, {
                title: config.coupled?.title || 'Coupled Diagram',
                description: config.coupled?.description || 'Coupled DEVS modeling diagram',
                connectable: true // Enable connections in Coupled mode
            });
            this.#diagrams.coupled.setCoupledInterface(new CoupledInterface(this.#diagrams.coupled));
        }
    }

    /**
     * Initializes the toolbars for each mode
     * @private
     * @param {Object} config - Toolbar configuration
     */
    #initToolbars(config) {
        // Atomic toolbar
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

        // Coupled toolbar (empty for now, will be populated later)
        if (this.#toolboxes.coupled && this.#diagrams.coupled) {
            this.#toolbars.coupled = new ToolBar(
                this.#diagrams.coupled,
                this.#toolboxes.coupled,
                'coupled', // New type for coupled
                {
                    title: config.coupled?.toolbarTitle || 'Coupled Toolbox',
                    description: config.coupled?.toolbarDescription || 'Tools for Coupled modeling'
                }
            );
            this.#diagrams.coupled.getCoupledInterface()?.createToolboxSection(this.#toolboxes.coupled);
        }
    }

    /**
     * Initializes the synchronization between the Atomic diagram and the Coupled toolbox
     * When an atomic model is added/removed, the Coupled toolbox is updated
     * @private
     */
    #initAtomicSynchronization() {
        const atomicDiagram = this.#diagrams.atomic;
        const coupledToolbar = this.#toolbars.coupled;

        if (!atomicDiagram || !coupledToolbar) return;

        // Listen when an atomic is added
        atomicDiagram.onAtomicAdded((atomic) => {
            coupledToolbar.addAtomicIcon(atomic.getName(), atomic);
        });

        // Listen when an atomic is removed; its Coupled instances, their connections and broken handler chains go too
        atomicDiagram.onAtomicRemoved((atomic) => {
            coupledToolbar.removeAtomicIcon(atomic.getName());
            const coupledDiagram = this.#diagrams.coupled;
            if (coupledDiagram) {
                coupledDiagram.getInstancesByAtomicModel(atomic)
                    .forEach(instance => coupledDiagram.removeAtomicInstance(instance));
            }
        });

        // Listen when an atomic is renamed
        atomicDiagram.onAtomicRenamed((oldName, newName, atomic) => {
            coupledToolbar.updateAtomicIcon(oldName, newName);
            this.#diagrams.coupled?.getInstancesByAtomicModel(atomic)
                .forEach(instance => instance.refreshLabel());
        });

        // Load existing atomics (if any)
        const existingAtomics = atomicDiagram.getAllAtomics();
        if (existingAtomics.length > 0) {
            coupledToolbar.updateFromAtomics(existingAtomics);
        }
    }

    /**
     * Initializes the event listeners for the toggle buttons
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
     * Validates whether the mode is valid
     * @private
     * @param {string} mode - Mode to validate
     * @returns {boolean}
     */
    #isValidMode(mode) {
        return mode === DiagramManager.MODE_ATOMIC || mode === DiagramManager.MODE_COUPLED;
    }

    /**
     * Sets the active mode
     * @private
     * @param {string} mode - Mode to set
     */
    #setMode(mode) {
        if (!this.#isValidMode(mode)) return;
        
        const previousMode = this.#currentMode;
        this.#currentMode = mode;

        // Clear selection in both canvas
        this.#clearAllSelections();

        // Update button UI
        this.#updateToggleButtons();

        // Update canvas visibility
        this.#updateCanvasVisibility();

        // Update toolbox visibility
        this.#updateToolboxVisibility();

        // Update tab visibility according to mode
        this.#updateTabVisibility();

        // Notify callbacks
        this.#notifyModeChange(mode, previousMode);
    }

    /**
     * Updates the visual state of the toggle buttons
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
     * Updates the canvas visibility
     * @private
     */
    #updateCanvasVisibility() {
        Object.keys(this.#containers).forEach(mode => {
            const container = this.#containers[mode];
            if (container) {
                if (mode === this.#currentMode) {
                    container.style.display = 'block';
                    container.classList.add('active');
                    // Show file-name-display when switching to the mode
                    this.#showFileNameDisplay(mode);
                } else {
                    container.style.display = 'none';
                    container.classList.remove('active');
                }
            }
        });
    }

    /**
     * Updates the toolbox visibility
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
     * Clears the selection in both canvases
     * @private
     */
    #clearAllSelections() {
        // Clear selection in Atomic canvas
        if (this.#diagrams.atomic && this.#diagrams.atomic.getGraph()) {
            this.#diagrams.atomic.getGraph().clearSelection();
        }
        
        // Clear selection in Coupled canvas
        if (this.#diagrams.coupled && this.#diagrams.coupled.getGraph()) {
            this.#diagrams.coupled.getGraph().clearSelection();
        }
    }

    /**
     * Updates the tab visibility according to the current mode
     * Atomic mode: shows Atomic, Code, Run
     * Coupled mode: shows Instance, Run
     * @private
     */
    #updateTabVisibility() {
        // Get tab elements
        const atomicTab = document.getElementById('atomic-tab');
        const instanceTab = document.getElementById('instance-tab');
        const codeTab = document.getElementById('code-tab');
        const runTab = document.getElementById('run-tab');

        // Get parent li elements to hide/show
        const atomicTabItem = atomicTab?.parentElement;
        const instanceTabItem = instanceTab?.parentElement;
        const codeTabItem = codeTab?.parentElement;
        const handlerTab = document.getElementById('handler-tab');
        const handlerTabItem = handlerTab?.parentElement;

        if (this.#currentMode === DiagramManager.MODE_ATOMIC) {
            // Atomic mode: show Atomic, Code, Run - hide Instance
            if (atomicTabItem) atomicTabItem.style.display = '';
            if (instanceTabItem) instanceTabItem.style.display = 'none';
            if (codeTabItem) codeTabItem.style.display = '';
            if (handlerTabItem) handlerTabItem.style.display = 'none';

            if (handlerTab?.classList.contains('active')) {
                handlerTab.classList.remove('active');
                document.getElementById('handler-tab-pane')?.classList.remove('show', 'active');
                atomicTab?.classList.add('active');
                document.getElementById('atomic-tab-pane')?.classList.add('show', 'active');
            }
            
            // Activate Atomic tab by default if Instance was active
            if (instanceTab?.classList.contains('active')) {
                instanceTab.classList.remove('active');
                document.getElementById('instance-tab-pane')?.classList.remove('show', 'active');
                atomicTab?.classList.add('active');
                document.getElementById('atomic-tab-pane')?.classList.add('show', 'active');
            }
        } else {
            // Coupled mode: show Instance, Run - hide Atomic, Code
            if (atomicTabItem) atomicTabItem.style.display = 'none';
            if (instanceTabItem) instanceTabItem.style.display = '';
            if (codeTabItem) codeTabItem.style.display = 'none';
            if (handlerTabItem) handlerTabItem.style.display = '';
            
            // Activate Instance tab by default if Atomic or Code was active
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
     * Notifies the registered callbacks about the mode change
     * @private
     * @param {string} newMode - New mode
     * @param {string} previousMode - Previous mode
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

    // ==================== Public Methods ====================

    /**
     * Gets the current mode
     * @returns {string} Current mode ('atomic' or 'coupled')
     */
    getCurrentMode() {
        return this.#currentMode;
    }

    /**
     * Gets the currently active diagram
     * @returns {Diagram} Active diagram instance
     */
    getActiveDiagram() {
        return this.#diagrams[this.#currentMode];
    }

    /**
     * Gets a specific diagram by mode
     * @param {string} mode - Diagram mode ('atomic' or 'coupled')
     * @returns {Diagram|null} Diagram instance or null
     */
    getDiagram(mode) {
        return this.#diagrams[mode] || null;
    }

    /**
     * Gets the Atomic diagram
     * @returns {Diagram} Atomic diagram instance
     */
    getAtomicDiagram() {
        return this.#diagrams.atomic;
    }

    /**
     * Gets the Coupled diagram
     * @returns {Diagram} Coupled diagram instance
     */
    getCoupledDiagram() {
        return this.#diagrams.coupled;
    }

    /**
     * Gets the currently active toolbar
     * @returns {ToolBar} Active toolbar instance
     */
    getActiveToolbar() {
        return this.#toolbars[this.#currentMode];
    }

    /**
     * Gets the Coupled mode toolbar
     * @returns {ToolBar} Coupled toolbar instance
     */
    getCoupledToolbar() {
        return this.#toolbars.coupled;
    }

    /**
     * Gets the Atomic mode toolbar
     * @returns {ToolBar} Atomic toolbar instance
     */
    getAtomicToolbar() {
        return this.#toolbars.atomic;
    }

    /**
     * Switches to Atomic mode
     */
    switchToAtomic() {
        this.#setMode(DiagramManager.MODE_ATOMIC);
    }

    /**
     * Switches to Coupled mode
     */
    switchToCoupled() {
        this.#setMode(DiagramManager.MODE_COUPLED);
    }

    /**
     * Toggles between modes
     */
    toggleMode() {
        const newMode = this.#currentMode === DiagramManager.MODE_ATOMIC 
            ? DiagramManager.MODE_COUPLED 
            : DiagramManager.MODE_ATOMIC;
        this.#setMode(newMode);
    }

    /**
     * Sets up the event listeners for the file-name-display close buttons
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
     * Shows the file-name-display of the corresponding mode
     * @param {string} mode - Current mode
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
     * Registers a callback for when the mode changes
     * @param {Function} callback - Function to run (receives newMode, previousMode)
     * @returns {Function} Function to unregister the callback
     */
    onModeChange(callback) {
        if (typeof callback === 'function') {
            this.#onModeChangeCallbacks.push(callback);
            
            // Returns function to unregister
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
     * Checks whether the current mode is Atomic
     * @returns {boolean}
     */
    isAtomicMode() {
        return this.#currentMode === DiagramManager.MODE_ATOMIC;
    }

    /**
     * Checks whether the current mode is Coupled
     * @returns {boolean}
     */
    isCoupledMode() {
        return this.#currentMode === DiagramManager.MODE_COUPLED;
    }
}
