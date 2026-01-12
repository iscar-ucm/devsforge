import { Atomic } from "./Atomic.js";
import { DragShapeTool } from "./DragShapeTool.js";

export class ToolBar {
    // Private Attributes
    #graph = null;
    #toolbar = null;
    #type = 'atomic'; // values: 'atomic', 'state', 'coupled'
    #title = 'Title';
    #description = 'Description';
    #atomicIcons = new Map(); // Mapa para guardar los iconos de los atómicos (name -> element)

    // Constructor
    constructor(graph, toolbar, type = null, attrToolbar = {}) {
        this.#graph = graph||this.#graph;
        this.#toolbar = toolbar||this.#toolbar;
        this.#type = type||this.#type;
        this.#title = attrToolbar.title||this.#title;
        this.#description = attrToolbar.description||this.#description;   
        this.#init();
    }

    // Private Methods
    #init() {
        let shapes = null;        
        if (this.#type === 'atomic') { // Atomic
            shapes = [
                {  
                    name: Atomic.type,
                    icon: this.#createIcon(0, 'A'), // Normal rectangle icon
                    style: 'shape=rectangle;' 
                }
                // ,{ 
                //     icon: this.#createIcon(1, 'C'), // Rounded rectangle icon
                //     style: 'shape=rectangle;rounded=1;arcSize=10;' 
                // }
            ];
        } else if (this.#type === 'coupled') { // coupled - Dinámico
            // En modo coupled, los iconos se agregan dinámicamente
            // desde los modelos atómicos creados
            this.#showEmptyMessage();
            return;
        } else if (this.#type === 'state') { // state
            shapes = [
                { 
                    icon: this.createIcon(2,'S'), // State icon
                    style: 'shape=rectangle;' 
                }
            ];
        } else {
            mxUtils.error('Invalid toolbar type:', this.#type);
        }
        
        // Create the toolbar elements   
        if (shapes) {
            shapes.forEach(shape => {
                const shapeTool = new DragShapeTool(this.#graph, shape.name, shape.icon, shape.style);
                this.#toolbar.appendChild(shapeTool.getElement());
            });
        }
    }

    /**
     * Agrega un icono de modelo atómico al toolbox
     * @param {string} atomicName - Nombre del modelo atómico
     * @param {Atomic} atomicObject - Objeto Atomic para referencia (requerido para crear instancias)
     */
    addAtomicIcon(atomicName, atomicObject) {
        if (this.#type !== 'coupled') return;
        
        // Si ya existe un icono con este nombre, no agregarlo
        if (this.#atomicIcons.has(atomicName)) return;

        // Si no se proporciona el objeto Atomic, no podemos crear instancias
        if (!atomicObject) {
            console.warn(`addAtomicIcon: No se proporcionó objeto Atomic para "${atomicName}"`);
            return;
        }
        
        // Remover mensaje de vacío si existe
        this.#removeEmptyMessage();
        
        // Crear el icono con las letras del nombre (primera mayúscula, última minúscula)
        const iconText = this.#getAtomicIconText(atomicName);
        const iconDataUrl = this.#createAtomicModelIcon(iconText);
        
        // Crear el elemento del icono - pasar atomicObject para crear instancias
        const shapeTool = new DragShapeTool(
            this.#graph, 
            atomicName, // El nombre completo del atomic
            iconDataUrl, 
            'shape=rectangle;rounded=1;arcSize=20;', // Estilo objeto UML (esquinas redondeadas)
            atomicObject // Pasar el objeto Atomic para crear AtomicInstance
        );
        
        const element = shapeTool.getElement();
        element.dataset.atomicName = atomicName; // Guardar referencia al nombre
        
        this.#toolbar.appendChild(element);
        this.#atomicIcons.set(atomicName, { element, atomicObject });

        // Reordenar iconos alfabéticamente
        this.#sortAtomicIcons();
    }

    /**
     * Elimina un icono de modelo atómico del toolbox
     * @param {string} atomicName - Nombre del modelo atómico a eliminar
     */
    removeAtomicIcon(atomicName) {
        if (this.#type !== 'coupled') return;
        
        const iconData = this.#atomicIcons.get(atomicName);
        if (iconData && iconData.element && iconData.element.parentNode) {
            iconData.element.parentNode.removeChild(iconData.element);
            this.#atomicIcons.delete(atomicName);
        }
        
        // Si no quedan iconos, mostrar mensaje de vacío
        if (this.#atomicIcons.size === 0) {
            this.#showEmptyMessage();
        }
    }

    /**
     * Actualiza un icono cuando cambia el nombre del atómico
     * @param {string} oldName - Nombre anterior del atómico
     * @param {string} newName - Nuevo nombre del atómico
     */
    updateAtomicIcon(oldName, newName) {
        if (this.#type !== 'coupled') return;
        
        // Obtener el objeto Atomic antes de eliminar
        const iconData = this.#atomicIcons.get(oldName);
        const atomicObject = iconData ? iconData.atomicObject : null;
        
        // Remover el icono antiguo
        this.removeAtomicIcon(oldName);
        
        // Agregar el nuevo icono con el objeto Atomic
        if (atomicObject) {
            this.addAtomicIcon(newName, atomicObject);
        }
    }

    /**
     * Actualiza el toolbox con todos los atómicos actuales
     * @param {Array<Atomic>} atomics - Array de objetos Atomic
     */
    updateFromAtomics(atomics) {
        if (this.#type !== 'coupled') return;
        
        // Limpiar iconos existentes
        this.clearAtomicIcons();
        
        // Agregar iconos para cada atómico
        atomics.forEach(atomic => {
            this.addAtomicIcon(atomic.getName(), atomic);
        });
    }

    /**
     * Limpia todos los iconos de modelos atómicos
     */
    clearAtomicIcons() {
        if (this.#type !== 'coupled') return;
        
        this.#atomicIcons.forEach((iconData, name) => {
            if (iconData.element && iconData.element.parentNode) {
                iconData.element.parentNode.removeChild(iconData.element);
            }
        });
        this.#atomicIcons.clear();
    }

    /**
     * Ordena los iconos de modelos atómicos alfabéticamente por nombre
     * @private
     */
    #sortAtomicIcons() {
        if (this.#type !== 'coupled' || this.#atomicIcons.size <= 1) return;

        // Obtener nombres ordenados alfabéticamente (case-insensitive)
        const sortedNames = Array.from(this.#atomicIcons.keys()).sort((a, b) => 
            a.toLowerCase().localeCompare(b.toLowerCase())
        );

        // Reordenar elementos en el DOM
        sortedNames.forEach(name => {
            const iconData = this.#atomicIcons.get(name);
            if (iconData && iconData.element) {
                this.#toolbar.appendChild(iconData.element);
            }
        });
    }

    /**
     * Genera el texto del icono basado en el nombre del modelo atómico
     * - Si tiene 1 carácter: muestra solo esa letra (mayúscula)
     * - Si tiene más de 1 carácter: primera letra mayúscula + última letra minúscula
     * Ej: G -> G, GENERATOR -> Gr, PROCESSOR -> Pr, Transducer -> Tr
     * @param {string} name - Nombre del modelo atómico
     * @returns {string} Texto para el icono (1 o 2 caracteres)
     */
    #getAtomicIconText(name) {
        if (!name || name.length === 0) return 'At';
        
        // Si es un solo carácter, mostrar solo esa letra
        if (name.length === 1) {
            return name.toUpperCase();
        }
        
        const firstLetter = name.charAt(0).toUpperCase();
        const lastLetter = name.charAt(name.length - 1).toLowerCase();
        
        return firstLetter + lastLetter;
    }

    /**
     * Crea un icono específico para modelos atómicos en el toolbox Coupled
     * @param {string} text - Texto a mostrar en el icono (2 caracteres)
     * @returns {string} Data URL del icono
     */
    #createAtomicModelIcon(text) {
        const canvas = document.createElement('canvas');
        canvas.width = 40;
        canvas.height = 40;
        const ctx = canvas.getContext('2d');
        
        // Fondo blanco con borde
        ctx.fillStyle = '#E3F2FD'; // Azul claro para distinguir de los iconos del toolbox atomic
        ctx.strokeStyle = '#1976D2'; // Azul oscuro
        ctx.lineWidth = 2;
        
        // Rectángulo con esquinas redondeadas (estilo objeto UML)
        const x = 5, y = 10, width = 30, height = 20, radius = 5;
        ctx.beginPath();
        ctx.moveTo(x + radius, y);
        ctx.lineTo(x + width - radius, y);
        ctx.quadraticCurveTo(x + width, y, x + width, y + radius);
        ctx.lineTo(x + width, y + height - radius);
        ctx.quadraticCurveTo(x + width, y + height, x + width - radius, y + height);
        ctx.lineTo(x + radius, y + height);
        ctx.quadraticCurveTo(x, y + height, x, y + height - radius);
        ctx.lineTo(x, y + radius);
        ctx.quadraticCurveTo(x, y, x + radius, y);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();

        // Texto centrado
        ctx.font = 'bold 12px Arial';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillStyle = '#1976D2';
        ctx.fillText(text, 20, 20);
        
        return canvas.toDataURL();
    }

    /**
     * Muestra un mensaje cuando el toolbox está vacío
     * @private
     */
    #showEmptyMessage() {
        // Verificar si ya existe el mensaje
        if (this.#toolbar.querySelector('.toolbox-empty-message')) return;
        
        const emptyMsg = document.createElement('div');
        emptyMsg.className = 'toolbox-empty-message';
        emptyMsg.innerHTML = `
            <div style="text-align:center;color:#6c757d;font-size:10px;padding:10px;">
                <i class="fas fa-cube" style="font-size:20px;margin-bottom:5px;display:block;opacity:0.5;"></i>
                <span>Create Atomic models first</span>
            </div>
        `;
        this.#toolbar.appendChild(emptyMsg);
    }

    /**
     * Remueve el mensaje de vacío si existe
     * @private
     */
    #removeEmptyMessage() {
        const emptyMsg = this.#toolbar.querySelector('.toolbox-empty-message');
        if (emptyMsg) {
            emptyMsg.parentNode.removeChild(emptyMsg);
        }
    }
    
    #createIcon(type, title) {
        const canvas = document.createElement('canvas');
        canvas.width = 40;
        canvas.height = 40;
        const ctx = canvas.getContext('2d');
        
        ctx.fillStyle = '#FFFFFF';
        ctx.strokeStyle = '#000000';
        ctx.lineWidth = 2;

        if (type === 1) {
            // Draw rounded rectangle
            const radius = 5;
            ctx.beginPath();
            ctx.moveTo(5 + radius, 10);
            ctx.lineTo(35 - radius, 10);
            ctx.quadraticCurveTo(35, 10, 35, 10 + radius);
            ctx.lineTo(35, 30 - radius);
            ctx.quadraticCurveTo(35, 30, 35 - radius, 30);
            ctx.lineTo(5 + radius, 30);
            ctx.quadraticCurveTo(5, 30, 5, 30 - radius);
            ctx.lineTo(5, 10 + radius);
            ctx.quadraticCurveTo(5, 10, 5 + radius, 10);
            ctx.closePath();
        } else if (type === 0) {
            // Draw normal rectangle
            ctx.beginPath();
            ctx.rect(5, 10, 30, 20);
        }
        
        ctx.fill();
        ctx.stroke();

        // Agregar letra centrada
        ctx.font = 'bold 14px Arial';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillStyle = '#000000';
        ctx.fillText(title, 20, 20);
        
        return canvas.toDataURL();
    }

    /**
     * Obtiene el tipo de toolbar
     * @returns {string}
     */
    getType() {
        return this.#type;
    }

    /**
     * Obtiene el mapa de iconos atómicos
     * @returns {Map}
     */
    getAtomicIcons() {
        return this.#atomicIcons;
    }
}