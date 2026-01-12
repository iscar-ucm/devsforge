import { Atomic } from "./Atomic.js";
import { AtomicInstance } from "./AtomicInstance.js";

export class DragShapeTool {
    // Private Attributes
    #diagram = null;
    #name = 'Element';
    #icon = null;
    #style = '';
    #element = null;
    #atomicModel = null; // Referencia al modelo Atomic (solo para modo Coupled)
    
    // Constructor
    /**
     * @param {Diagram} diagram - Diagrama donde se crearán las formas
     * @param {string} name - Nombre del elemento
     * @param {string} icon - Icono a mostrar
     * @param {string} style - Estilo mxGraph
     * @param {Atomic} atomicModel - (Opcional) Modelo Atomic para crear instancias en modo Coupled
     */
    constructor(diagram, name, icon, style, atomicModel = null) {
        this.#diagram = diagram||this.#diagram;
        this.#name = name||this.#name;
        this.#icon = icon||this.#icon;
        this.#style = style||this.#style;
        this.#atomicModel = atomicModel;
        this.#element = this.#createToolElement();
        this.#setupDrag();
        this.#setupClick(); // Nueva línea: configurar el evento de clic
    }
    
    // Private Methods
    #createToolElement() {
        const img = document.createElement('img');
        img.src = this.#icon;
        img.title = this.#name;
        img.alt = this.#name;
        return img;
    }
    
    // Nuevo método para manejar el evento de clic
    #setupClick() {
        mxEvent.addListener(this.#element, 'click', evt => {
            // Crear el vértice en el centro del lienzo
            this.#createShapeAtCenter();
            mxEvent.consume(evt);
        });
    }
    
    #setupDrag() {
        mxEvent.addListener(this.#element, 'mousedown', evt => {
            // Si es solo un clic (sin arrastre), no hacer nada aquí
            // Ya está manejado por #setupClick
            if (evt.button === 0) { // Solo el botón izquierdo
                const initialX = mxEvent.getClientX(evt);
                const initialY = mxEvent.getClientY(evt);
                
                const dragPreview = this.#createDragPreview();
                // Posicionar inicialmente el preview en la posición del mouse
                dragPreview.style.left = (initialX - 20) + 'px';
                dragPreview.style.top = (initialY - 20) + 'px';
                document.body.appendChild(dragPreview);
                
                let isDragging = false;
                
                let canvasElement = null;
                let canvasRect = null;
                let lastCanvasCheck = 0;
                
                const moveHandler = mxUtils.bind(this, evt => {
                    const currentX = mxEvent.getClientX(evt);
                    const currentY = mxEvent.getClientY(evt);
                    
                    // Verificar si se está arrastrando (movimiento mínimo)
                    if (!isDragging) {
                        const dx = Math.abs(currentX - initialX);
                        const dy = Math.abs(currentY - initialY);
                        if (dx > 5 || dy > 5) {
                            isDragging = true;
                        }
                    }
                    
                    if (isDragging) {
                        // Actualizar posición del preview inmediatamente
                        dragPreview.style.left = (currentX - 20) + 'px';
                        dragPreview.style.top = (currentY - 20) + 'px';
                        
                        // Optimizar verificación del canvas - solo cada 100ms
                        const now = Date.now();
                        if (now - lastCanvasCheck > 100) {
                            if (!canvasElement) {
                                // Usar el container del diagrama asociado
                                canvasElement = this.#diagram.getGraph().container;
                            }
                            if (canvasElement) {
                                canvasRect = canvasElement.getBoundingClientRect();
                            }
                            lastCanvasCheck = now;
                        }
                        
                        // Verificar si está sobre el canvas
                        if (canvasElement && canvasRect) {
                            const isOverCanvas = currentX >= canvasRect.left && 
                                               currentX <= canvasRect.right && 
                                               currentY >= canvasRect.top && 
                                               currentY <= canvasRect.bottom;
                            
                            if (isOverCanvas) {
                                dragPreview.style.border = '2px solid #28a745';
                                canvasElement.style.backgroundColor = 'rgba(40,167,69,0.1)';
                            } else {
                                dragPreview.style.border = '2px solid #007bff';
                                canvasElement.style.backgroundColor = '';
                            }
                        }
                    }
                });
                
                const dropHandler = mxUtils.bind(this, evt => {
                    mxEvent.removeListener(document, 'mousemove', moveHandler);
                    mxEvent.removeListener(document, 'mouseup', dropHandler);
                    
                    // Limpiar el estilo del canvas - usar el container del diagrama
                    const canvasElement = this.#diagram.getGraph().container;
                    if (canvasElement) {
                        canvasElement.style.backgroundColor = '';
                    }
                    
                    if (isDragging) {
                        // Verificar si se soltó sobre el canvas
                        const currentX = mxEvent.getClientX(evt);
                        const currentY = mxEvent.getClientY(evt);
                        
                        if (canvasElement) {
                            const canvasRect = canvasElement.getBoundingClientRect();
                            const isOverCanvas = currentX >= canvasRect.left && 
                                               currentX <= canvasRect.right && 
                                               currentY >= canvasRect.top && 
                                               currentY <= canvasRect.bottom;
                            
                            if (isOverCanvas) {
                                // Efecto de confirmación antes de crear el shape
                                dragPreview.style.animation = 'none';
                                dragPreview.style.width = '48px';
                                dragPreview.style.height = '48px';
                                dragPreview.style.opacity = '1';
                                dragPreview.style.border = '2px solid #28a745';
                                
                                setTimeout(() => {
                                    if (document.body.contains(dragPreview)) {
                                        document.body.removeChild(dragPreview);
                                    }
                                    this.#createShapeAtPosition(currentX, currentY);
                                }, 150);
                                
                                return;
                            }
                        }
                    }
                    
                    // Si no se soltó sobre el canvas o no se arrastró, solo remover el preview
                    if (document.body.contains(dragPreview)) {
                        document.body.removeChild(dragPreview);
                    }
                });
                
                mxEvent.addListener(document, 'mousemove', moveHandler);
                mxEvent.addListener(document, 'mouseup', dropHandler);
                
                mxEvent.consume(evt);
            }
        });
    }
    
    #createDragPreview() {
        const preview = document.createElement('div');
        preview.style.position = 'fixed';
        preview.style.width = '40px';
        preview.style.height = '40px';
        preview.style.background = `url('${this.#icon}')`;
        preview.style.backgroundSize = 'contain';
        preview.style.backgroundRepeat = 'no-repeat';
        preview.style.backgroundPosition = 'center';
        preview.style.backgroundColor = 'rgba(255,255,255,0.9)';
        preview.style.opacity = '0.9';
        preview.style.pointerEvents = 'none';
        preview.style.zIndex = '9999';
        preview.style.border = '2px solid #007bff';
        preview.style.borderRadius = '8px';
        preview.style.boxShadow = '0 4px 8px rgba(0,0,0,0.3)';
        // Agregar animación ligera
        preview.style.animation = 'dragPulse 0.8s ease-in-out infinite alternate';
        
        return preview;
    }
    
    // Nuevo método para crear el vértice en el centro del lienzo
    #createShapeAtCenter() {
        const model = this.#diagram.getModel();
        const graph = this.#diagram.getGraph();
        const parent = this.#diagram.getParent();
        
        // Obtener las dimensiones del contenedor del lienzo
        const container = graph.container;
        const containerWidth = container.offsetWidth;
        const containerHeight = container.offsetHeight;
        
        // Calcular el centro del lienzo en coordenadas del gráfico
        const centerX = containerWidth / 2;
        const centerY = containerHeight / 2;
        
        try {
            model.beginUpdate();
            
            // Si tenemos referencia a un modelo Atomic, crear una instancia (modo Coupled)
            if (this.#atomicModel) {
                const instance = new AtomicInstance(
                    graph,
                    parent,
                    this.#atomicModel,
                    null, // id auto-generado
                    centerX - (AtomicInstance.DEFAULT_WIDTH / 2),
                    centerY - (AtomicInstance.DEFAULT_HEIGHT / 2),
                    this.#style
                );
                
                // Registrar la instancia en el diagrama
                this.#diagram.registerAtomicInstance(instance);
            } else {
                // Crear Atomic normal (modo Atomic)
                const atomic = new Atomic(
                    graph,
                    parent,
                    null, // id
                    this.#name,
                    centerX - (Atomic.DEFAULT_WIDTH / 2),
                    centerY - (Atomic.DEFAULT_HEIGHT / 2),
                    Atomic.DEFAULT_WIDTH,
                    Atomic.DEFAULT_HEIGHT,
                    this.#style
                );
                
                // Registrar la instancia Atomic en el diagrama
                this.#diagram.registerAtomic(atomic);
            }
        } finally {
            graph.getModel().endUpdate();
        }
    }
    
    #createShapeAtPosition(clientX, clientY) {
        const model = this.#diagram.getModel();
        const graph = this.#diagram.getGraph();
        const parent = this.#diagram.getParent();

        const pt = mxUtils.convertPoint(
            graph.container, clientX, clientY);
        
        try {
            model.beginUpdate();
            
            // Si tenemos referencia a un modelo Atomic, crear una instancia (modo Coupled)
            if (this.#atomicModel) {
                const instance = new AtomicInstance(
                    graph,
                    parent,
                    this.#atomicModel,
                    null, // id auto-generado
                    pt.x - 30,
                    pt.y - 30,
                    this.#style
                );
                
                // Registrar la instancia en el diagrama
                this.#diagram.registerAtomicInstance(instance);
            } else {
                // Crear Atomic normal (modo Atomic)
                const atomic = new Atomic(
                    graph,
                    parent,
                    null, // id
                    this.#name,
                    pt.x - 30,
                    pt.y - 30,
                    Atomic.DEFAULT_WIDTH,
                    Atomic.DEFAULT_HEIGHT,
                    this.#style
                );
                
                // Register the Atomic instance in the diagram
                this.#diagram.registerAtomic(atomic);
            }

        } finally {
            graph.getModel().endUpdate();
        }
    }

    // Public Methods
    getElement() {
        return this.#element;
    }
}