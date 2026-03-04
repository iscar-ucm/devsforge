import { Atomic } from "./Atomic.js";
import { DragShapeTool } from "./DragShapeTool.js";

export class ToolBar {
    // Private Attributes
    #graph = null;
    #toolbar = null;
    #type = 'atomic'; // values: 'atomic', 'state', 'coupled'
    #title = 'Title';
    #description = 'Description';
    #atomicIcons = new Map(); // Map to store atomic icons (name -> element)
    #abbreviationMap = new Map(); // Map to store abbreviations (abbreviation -> atomicName)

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
        } else if (this.#type === 'coupled') { // coupled - Dynamic
            // In coupled mode, icons are added dynamically
            // from created atomic models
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
        
        // Remove empty message if exists
        this.#removeEmptyMessage();
        
        // Create icon with name letters (3-letter abbreviation with smart generation)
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
        
        // Registrar la abreviatura generada
        this.#abbreviationMap.set(iconText, atomicName);

        // Reorder icons alphabetically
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
            
            // Eliminar la abreviatura del mapa
            for (const [abbr, name] of this.#abbreviationMap.entries()) {
                if (name === atomicName) {
                    this.#abbreviationMap.delete(abbr);
                    break;
                }
            }
        }
        
        // If no icons remain, show empty message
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
        
        // Add icons for each atomic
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
        this.#abbreviationMap.clear(); // Limpiar también las abreviaturas
    }

    /**
     * Ordena los iconos de modelos atómicos alfabéticamente por nombre
     * @private
     */
    #sortAtomicIcons() {
        if (this.#type !== 'coupled' || this.#atomicIcons.size <= 1) return;

        // Get alphabetically sorted names (case-insensitive)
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
     * Genera el texto del icono basado en el nombre del modelo atómico (3 letras)
     * Reglas:
     * - PascalCase con múltiples palabras: Primera letra de las primeras 3 palabras (LightYellow -> LYw)
     * - Una palabra: Primera + Segunda + Última letra (Generator -> Ger)
     * - Conflictos: Variar la última letra con caracteres anteriores del nombre
     * @param {string} name - Nombre del modelo atómico
     * @returns {string} Texto para el icono (3 caracteres)
     */
    #getAtomicIconText(name) {
        if (!name || name.length === 0) return 'Ato';
        
        // Si es un solo carácter, repetirlo 3 veces
        if (name.length === 1) {
            return (name + name + name).toUpperCase();
        }
        
        // Si tiene 2 caracteres
        if (name.length === 2) {
            return (name.charAt(0) + name.charAt(1) + name.charAt(1)).toUpperCase();
        }
        
        // Intentar generar abreviatura base
        let abbreviation = this.#generateBaseAbbreviation(name);
        
        // Si hay conflicto, intentar variantes
        let finalAbbreviation = abbreviation;
        let variant = 0;
        while (this.#hasAbbreviationConflict(finalAbbreviation, name)) {
            variant++;
            finalAbbreviation = this.#generateVariantAbbreviation(name, abbreviation, variant);
            // Prevenir bucle infinito
            if (variant > 20) {
                finalAbbreviation = abbreviation + variant;
                break;
            }
        }
        
        return finalAbbreviation;
    }

    /**
     * Genera la abreviatura base según el formato del nombre
     * @param {string} name - Nombre del modelo atómico
     * @returns {string} Abreviatura base (3 caracteres)
     * @private
     */
    #generateBaseAbbreviation(name) {
        // Detectar posiciones de letras mayúsculas (para identificar PascalCase)
        const upperCasePositions = [];
        for (let i = 0; i < name.length; i++) {
            if (name[i] === name[i].toUpperCase() && name[i] !== name[i].toLowerCase()) {
                upperCasePositions.push(i);
            }
        }
        
        // Si hay 3 o más mayúsculas (múltiples palabras en PascalCase)
        // Ejemplo: LightYellow (L, Y), TotalCommanderWindow (T, C, W)
        if (upperCasePositions.length >= 3) {
            // Tomar las primeras 3 letras mayúsculas
            return name.charAt(upperCasePositions[0]) +
                   name.charAt(upperCasePositions[1]) +
                   name.charAt(upperCasePositions[2]);
        }
        
        // Si hay exactamente 2 mayúsculas (2 palabras en PascalCase)
        // Ejemplo: LightYellow -> LYw (L de Light, Y de Yellow, w última de Yellow)
        if (upperCasePositions.length === 2) {
            const secondWordStart = upperCasePositions[1];
            const secondWord = name.substring(secondWordStart);
            return name.charAt(upperCasePositions[0]) + 
                   name.charAt(upperCasePositions[1]) + 
                   secondWord.charAt(secondWord.length - 1).toLowerCase();
        }
        
        // Una sola palabra: primera + segunda + última
        // Ejemplo: Generator -> Ger, Processor -> Prr
        return name.charAt(0).toUpperCase() + 
               name.charAt(1).toLowerCase() + 
               name.charAt(name.length - 1).toLowerCase();
    }

    /**
     * Genera una variante de la abreviatura para resolver conflictos
     * @param {string} name - Nombre del modelo atómico
     * @param {string} baseAbbr - Abreviatura base original
     * @param {number} variant - Número de variante (1, 2, 3...)
     * @returns {string} Abreviatura variante (3 caracteres)
     * @private
     */
    #generateVariantAbbreviation(name, baseAbbr, variant) {
        // Detectar formato del nombre
        const upperCasePositions = [];
        for (let i = 0; i < name.length; i++) {
            if (name[i] === name[i].toUpperCase() && name[i] !== name[i].toLowerCase()) {
                upperCasePositions.push(i);
            }
        }
        
        // Para múltiples palabras (ej: TomateConWawa vs TotalCommanderWindow)
        // Variar la última letra: TCW -> TCa (última), TCw (antepenúltima), etc.
        if (upperCasePositions.length >= 3) {
            const thirdWordStart = upperCasePositions[2];
            const thirdWord = name.substring(thirdWordStart);
            
            // variant 1: última letra, variant 2: penúltima, variant 3: antepenúltima...
            const charIndex = thirdWord.length - 1 - variant;
            if (charIndex >= 0) {
                return name.charAt(upperCasePositions[0]) + 
                       name.charAt(upperCasePositions[1]) + 
                       thirdWord.charAt(charIndex).toLowerCase();
            }
        }
        
        // Para 2 palabras, variar el último carácter de la segunda palabra
        if (upperCasePositions.length === 2) {
            const secondWordStart = upperCasePositions[1];
            const secondWord = name.substring(secondWordStart);
            
            const charIndex = secondWord.length - 1 - variant;
            if (charIndex >= 0) {
                return name.charAt(upperCasePositions[0]) + 
                       name.charAt(upperCasePositions[1]) + 
                       secondWord.charAt(charIndex).toLowerCase();
            }
        }
        
        // Para palabras simples (ej: Programmer -> Prr, luego Pre, Prm, etc.)
        // variant 1: primera + segunda + penúltima
        // variant 2: primera + segunda + antepenúltima
        const charIndex = name.length - 1 - variant;
        if (charIndex > 1) {
            return name.charAt(0).toUpperCase() + 
                   name.charAt(1).toLowerCase() + 
                   name.charAt(charIndex).toLowerCase();
        }
        
        // Si nos quedamos sin variantes, usar números
        return baseAbbr.substring(0, 2) + variant;
    }

    /**
     * Verifica si una abreviatura ya está en uso por otro atómico
     * @param {string} abbr - Abreviatura a verificar
     * @param {string} currentName - Nombre del atómico actual (para excluirlo)
     * @returns {boolean} true si hay conflicto
     * @private
     */
    #hasAbbreviationConflict(abbr, currentName) {
        const existingName = this.#abbreviationMap.get(abbr);
        return existingName && existingName !== currentName;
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
        
        // Rectangle with rounded corners (UML object style)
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

        // Texto centrado (fuente ajustada para 3 letras)
        ctx.font = 'bold 10px Arial';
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