import { Diagram } from "./Diagram.js";
import { ToolBar } from "./ToolBar.js";
import { DiagramManager } from "./DiagramManager.js";
import { CodeGenerator } from "./CodeGenerator.js";
import { FileSimulation } from "./FileSimulation.js";
import { RunSimulation } from "./RunSimulation.js";
import { FullscreenToggle } from "./FullscreenToggle.js";

export class Application {
    // Private Attributes
    #diagramManager = null;
    #diagram = null; // Referencia al diagrama Atomic activo (compatibilidad)
    #toolbar = null;
    #codeGenerator = null;
    #fileSimulation = null;
    #runSimulation = null;
    #currentFileName = null;
    #fullscreenToggle = null;

    // Constructor
    constructor(idCanvas, idToolbar, typeToolbar, attrDiagram, attrToolbar) {
        // Configurar el tamaño del lienzo
        this.#setupCanvasSize(idCanvas);
        
        // Inicializar el DiagramManager para manejar Atomic y Coupled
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

        // Mantener referencias para compatibilidad con código existente
        this.#diagram = this.#diagramManager.getAtomicDiagram();
        this.#toolbar = this.#diagramManager.getActiveToolbar();
        
        // Inicializar componentes que dependen del diagrama Atomic
        this.#codeGenerator = new CodeGenerator(this.#diagram);
        this.#fileSimulation = new FileSimulation(this.#diagram, this.#diagramManager);
        this.#runSimulation = new RunSimulation(this.#diagram, this.#diagramManager);
        
        // Inicializar el toggle de fullscreen
        this.#fullscreenToggle = new FullscreenToggle();
        
        // Registrar callback para cambio de modo
        this.#diagramManager.onModeChange((newMode, previousMode) => {
            this.#handleModeChange(newMode, previousMode);
        });
        
        // Restaurar estado previo después de un breve delay
        setTimeout(() => {
            this.#fullscreenToggle.restoreState();
        }, 500);
    }

    /**
     * Maneja el cambio de modo entre Atomic y Coupled
     * @private
     */
    #handleModeChange(newMode, previousMode) {
        console.log(`Mode changed from ${previousMode} to ${newMode}`);
        
        // Actualizar referencia al diagrama activo
        if (newMode === DiagramManager.MODE_ATOMIC) {
            this.#diagram = this.#diagramManager.getAtomicDiagram();
        } else {
            this.#diagram = this.#diagramManager.getCoupledDiagram();
        }
        
        // Aquí se pueden agregar más acciones cuando cambie el modo
        // Por ejemplo, actualizar el panel de propiedades, etc.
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

    // Method to refresh Run Simulation after XML load
    refreshRunSimulation() {
        // Time inputs removed - no longer needed
    }

    /**
     * Obtiene el DiagramManager
     * @returns {DiagramManager}
     */
    getDiagramManager() {
        return this.#diagramManager;
    }

    /**
     * Obtiene el diagrama activo actual
     * @returns {Diagram}
     */
    getActiveDiagram() {
        return this.#diagramManager.getActiveDiagram();
    }

    /**
     * Verifica si está en modo Atomic
     * @returns {boolean}
     */
    isAtomicMode() {
        return this.#diagramManager.isAtomicMode();
    }

    /**
     * Verifica si está en modo Coupled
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

    // Getter para acceso al fullscreen toggle
    getFullscreenToggle() {
        return this.#fullscreenToggle;
    }
}

// Inicializar la aplicación cuando el DOM esté listo
document.addEventListener('DOMContentLoaded', () => {
    // Crear una instancia global para acceso desde otras partes del código
    window.appInstance = new Application(
        'canvas_diagram',
        'toolbar_diagram',
        'structure',
        {title:'Diagram Title', description:'Diagram Description'},
        {title:'Toolbar Title', description:'Toolbar Description'}
    );
});