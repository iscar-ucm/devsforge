import { Diagram } from "./Diagram.js";
import { ToolBar } from "./ToolBar.js";
import { DiagramManager } from "./DiagramManager.js";
import { CodeGenerator } from "./CodeGenerator.js";
import { FileSimulation } from "./FileSimulation.js";
import { RunSimulation } from "./RunSimulation.js";
import { FullscreenToggle } from "./FullscreenToggle.js";
import { AiProjectWizard } from "./AiProjectWizard.js";

export class Application {
    // Private Attributes
    #diagramManager = null;
    #diagram = null; // Reference to active Atomic diagram (compatibility)
    #toolbar = null;
    #codeGenerator = null;
    #fileSimulation = null;
    #runSimulation = null;
    #currentFileName = null;
    #fullscreenToggle = null;
    #aiWizard = null;

    // Constructor
    constructor(idCanvas, idToolbar, typeToolbar, attrDiagram, attrToolbar) {
        // Configure canvas size
        this.#setupCanvasSize(idCanvas);
        
        // Initialize DiagramManager to handle Atomic and Coupled
        this.#diagramManager = new DiagramManager({
            atomic: {
                title: attrDiagram.title || 'Atomic Diagram',
                description: attrDiagram.description || 'Atomic DEVS modeling',
                toolbarTitle: attrToolbar.title || 'Atomic Toolbox',
                toolbarDescription: attrToolbar.description || 'Atomic tools'
            },
            coupled: {
                title: 'Coupled Diagram',
                description: 'Coupled DEVS modeling',
                toolbarTitle: 'Coupled Toolbox',
                toolbarDescription: 'Coupled tools'
            }
        });

        // Keep references for compatibility with existing code
        this.#diagram = this.#diagramManager.getAtomicDiagram();
        this.#toolbar = this.#diagramManager.getActiveToolbar();
        
        // Initialize components that depend on Atomic diagram
        this.#codeGenerator = new CodeGenerator(this.#diagram);
        this.#fileSimulation = new FileSimulation(this.#diagram, this.#diagramManager);
        this.#runSimulation = new RunSimulation(this.#diagram, this.#diagramManager);
        
        // Initialize fullscreen toggle
        this.#fullscreenToggle = new FullscreenToggle();
        
        // Initialize AI Project Wizard
        this.#aiWizard = new AiProjectWizard();
        
        // Register callback for mode change
        this.#diagramManager.onModeChange((newMode, previousMode) => {
            this.#handleModeChange(newMode, previousMode);
        });
        
        // Restore previous state after a brief delay
        setTimeout(() => {
            this.#fullscreenToggle.restoreState();
        }, 500);
    }

    /**
     * Handles mode change between Atomic and Coupled
     * @private
     */
    #handleModeChange(newMode, previousMode) {
        // Update reference to active diagram
        if (newMode === DiagramManager.MODE_ATOMIC) {
            this.#diagram = this.#diagramManager.getAtomicDiagram();
        } else {
            this.#diagram = this.#diagramManager.getCoupledDiagram();
        }
        
        // Additional actions can be added here when mode changes
        // For example, update properties panel, etc.
    }

    #setupCanvasSize(idCanvas) {
        const canvasElement = document.getElementById(idCanvas);
    }

    getCurrentFileName() {
        return this.#currentFileName;
    }

    setCurrentFileName(fileName) {
        this.#currentFileName = fileName;
    }

    // Get RunSimulation instance for external access
    getRunSimulation() {
        return this.#runSimulation;
    }

    getFileSimulation() {
        return this.#fileSimulation;
    }

    // Method to refresh Run Simulation after XML load
    refreshRunSimulation() {
        // Time inputs removed - no longer needed
    }

    /**
     * Gets the DiagramManager
     * @returns {DiagramManager}
     */
    getDiagramManager() {
        return this.#diagramManager;
    }

    /**
     * Gets the current active diagram
     * @returns {Diagram}
     */
    getActiveDiagram() {
        return this.#diagramManager.getActiveDiagram();
    }

    /**
     * Checks if in Atomic mode
     * @returns {boolean}
     */
    isAtomicMode() {
        return this.#diagramManager.isAtomicMode();
    }

    /**
     * Checks if in Coupled mode
     * @returns {boolean}
     */
    isCoupledMode() {
        return this.#diagramManager.isCoupledMode();
    }

    // Public Methods
    test() {
        let m = this.#diagram.getModel();
        let g = this.#diagram.getGraph();
        let p = this.#diagram.getParent();
        try{
            m.beginUpdate();
            const c1 = new Atomic(g, p, null, 'Hello', 20, 20, 80, 30);
            const v1 = c1.draw();
            const c2 = new Atomic(g, p, null, 'World', 240, 150, 80, 30);
            const v2 = c2.draw();
        } finally {
            m.endUpdate();
        }
    }

    // Getter for the fullscreen toggle
    getFullscreenToggle() {
        return this.#fullscreenToggle;
    }
}

// Initialize application when DOM is ready
document.addEventListener('DOMContentLoaded', () => {
    // Create a global instance for access from other parts of the code
    window.appInstance = new Application(
        'canvas_diagram',
        'toolbar_diagram',
        'structure',
        {title:'Diagram Title', description:'Diagram Description'},
        {title:'Toolbar Title', description:'Toolbar Description'}
    );
});