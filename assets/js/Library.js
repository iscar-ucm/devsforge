export class Library {
    // Private properties
    #tabsContainer = null;
    #resizeHandle = null;
    #canvas = null;
    #isResizing = false;
    #startY = 0;
    #startHeight = 400;
    #minHeight = 300;
    #maxHeight = 700;

    constructor() {
        this.#initialize();
    }

    #initialize() {
        // Initialize after DOM is loaded
        if (document.readyState === 'loading') {
            document.addEventListener('DOMContentLoaded', () => this.#setup());
        } else {
            this.#setup();
        }
    }

    #setup() {
        this.#initializeElements();
        this.#setupCollapsibleSections();
        this.#setupResizeTabSpace();
    }

    #initializeElements() {
        this.#tabsContainer = document.getElementById('tabs-container');
        this.#resizeHandle = document.getElementById('resize-handle');
        this.#canvas = document.getElementById('canvas_diagram');
    }

    // Collapsible sections functionality
    #setupCollapsibleSections() {
        // Listen for tab changes to refresh CodeMirror
        document.querySelectorAll('button[data-bs-toggle="tab"]').forEach(tabEl => {
            tabEl.addEventListener('shown.bs.tab', (event) => {
                // Refresh all visible CodeMirror instances
                document.querySelectorAll('.collapse.show .CodeMirror').forEach(editor => {
                    if (editor.CodeMirror) {
                        editor.CodeMirror.refresh();
                    }
                });
            });
        });
        
        // Configure interaction with collapsible headers
        document.querySelectorAll('.collapsible-header').forEach(header => {
            header.addEventListener('click', () => {
                // Icon update is handled automatically by listeners
                // in the setupCollapsibleHeaders method of Diagram.js
            });
        });
    }

    // Resize tab space functionality
    #setupResizeTabSpace() {
        if (!this.#tabsContainer || !this.#resizeHandle || !this.#canvas) {
            console.warn('Library: Required elements not found for resize functionality');
            return;
        }

        // Set initial height usando el valor configurado con !important para sobrescribir CSS
        this.#tabsContainer.style.setProperty('height', this.#startHeight + 'px', 'important');
        this.#tabsContainer.style.setProperty('min-height', this.#minHeight + 'px', 'important');
        this.#tabsContainer.style.setProperty('max-height', this.#maxHeight + 'px', 'important');
        this.#updateCanvasHeight();

        // Event handlers for resizing
        this.#resizeHandle.addEventListener('mousedown', (e) => this.#handleMouseDown(e));
        document.addEventListener('mousemove', (e) => this.#handleMouseMove(e));
        document.addEventListener('mouseup', () => this.#handleMouseUp());

        // Update canvas height when window resizes
        window.addEventListener('resize', () => this.#updateCanvasHeight());
        
        // Observar cambios en los estilos inline del canvas y eliminarlos
        this.#observeCanvasStyles();
    }

    #updateCanvasHeight() {
        if (!this.#tabsContainer || !this.#canvas) return;
        
        // Remover cualquier estilo inline que interfiera con el comportamiento natural del scroll
        this.#canvas.style.removeProperty('height');
        this.#canvas.style.removeProperty('touch-action');
        this.#canvas.style.removeProperty('overflow');
        
        // No forzar estilos, dejar que CSS maneje el comportamiento natural
        // El CSS ya tiene: overflow: auto, min-height: 0, flex-grow: 1
        
        // No interferir con el graph-sizer ya que ahora Diagram.js lo maneja inteligentemente
    }

    #observeCanvasStyles() {
        if (!this.#canvas) return;
        
        // Usar MutationObserver para detectar cambios en los atributos de estilo
        const observer = new MutationObserver((mutations) => {
            mutations.forEach((mutation) => {
                if (mutation.type === 'attributes' && mutation.attributeName === 'style') {
                    // Eliminar estilos inline que interfieran con el comportamiento natural
                    if (this.#canvas.style.height && this.#canvas.style.height !== '') {
                        this.#canvas.style.removeProperty('height');
                    }
                    if (this.#canvas.style.touchAction) {
                        this.#canvas.style.removeProperty('touch-action');
                    }
                    if (this.#canvas.style.overflow && this.#canvas.style.overflow !== '') {
                        this.#canvas.style.removeProperty('overflow');
                    }
                }
            });
        });
        
        // Observar cambios en atributos del canvas
        observer.observe(this.#canvas, {
            attributes: true,
            attributeFilter: ['style']
        });
    }

    #handleMouseDown(e) {
        this.#isResizing = true;
        this.#startY = e.clientY;
        this.#startHeight = this.#tabsContainer.offsetHeight;
        document.body.style.cursor = 'ns-resize';
        e.preventDefault();
    }

    #handleMouseMove(e) {
        if (!this.#isResizing) return;
        
        let newHeight = this.#startHeight - (e.clientY - this.#startY);
        newHeight = Math.max(this.#minHeight, Math.min(this.#maxHeight, newHeight));
        this.#tabsContainer.style.setProperty('height', newHeight + 'px', 'important');
        
        this.#updateCanvasHeight();
        e.preventDefault();
    }

    #handleMouseUp() {
        if (this.#isResizing) {
            this.#isResizing = false;
            document.body.style.cursor = '';
        }
    }

    // Public methods for external access if needed
    refreshCodeMirrorEditors() {
        document.querySelectorAll('.collapse.show .CodeMirror').forEach(editor => {
            if (editor.CodeMirror) {
                editor.CodeMirror.refresh();
            }
        });
    }

    updateCanvasHeight() {
        this.#updateCanvasHeight();
    }

    getTabsContainerHeight() {
        return this.#tabsContainer ? this.#tabsContainer.offsetHeight : 0;
    }

    setTabsContainerHeight(height) {
        if (this.#tabsContainer) {
            const constrainedHeight = Math.min(this.#maxHeight, Math.max(this.#minHeight, height));
            this.#tabsContainer.style.setProperty('height', constrainedHeight + 'px', 'important');
            this.#updateCanvasHeight();
        }
    }
}