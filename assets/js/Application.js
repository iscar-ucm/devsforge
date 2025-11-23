import { Diagram } from "./Diagram.js";
import { ToolBar } from "./ToolBar.js";
import { CodeGenerator } from "./CodeGenerator.js";
import { FileSimulation } from "./FileSimulation.js";
import { RunSimulation } from "./RunSimulation.js";
import { FullscreenToggle } from "./FullscreenToggle.js";

export class Application {
    // Private Attributes
    #diagram = null;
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
        
        // Inicializar el diagrama y la barra de herramientas
        this.#diagram = new Diagram(document.getElementById(idCanvas), attrDiagram);
        this.#toolbar = new ToolBar(this.#diagram, document.getElementById(idToolbar), typeToolbar, attrToolbar);
        this.#codeGenerator = new CodeGenerator(this.#diagram);
        this.#fileSimulation = new FileSimulation(this.#diagram);
        this.#runSimulation = new RunSimulation(this.#diagram);
        
        // Inicializar el toggle de fullscreen
        this.#fullscreenToggle = new FullscreenToggle();
        
        // Restaurar estado previo después de un breve delay
        setTimeout(() => {
            this.#fullscreenToggle.restoreState();
        }, 500);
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
        if (this.#runSimulation) {
            this.#runSimulation.forceUpdateAtomicModels();
        }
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