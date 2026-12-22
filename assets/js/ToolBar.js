import { Atomic } from "./Atomic.js";
import { DragShapeTool } from "./DragShapeTool.js";

export class ToolBar {
    // Full inner width of the 60px toolbox; must match .toolbox-section img in style.css
    static SECTION_ICON_WIDTH = 52;

    // Private Attributes
    #graph = null;
    #toolbar = null;
    #type = 'atomic'; // values: 'atomic', 'state', 'coupled'
    #title = 'Title';
    #description = 'Description';
    #atomicIcons = new Map(); // Map to store atomic icons (name -> element)
    #abbreviationMap = new Map(); // Map to store abbreviations (abbreviation -> atomicName)
    #iconContainer = null; // Where atomic instance icons go (the "Atomics" section in Coupled mode)

    // Titled group of tools, shared by every section of the Coupled toolbox
    static createSection(title) {
        const section = document.createElement('div');
        section.className = 'toolbox-section';
        const heading = document.createElement('div');
        heading.className = 'toolbox-section-title';
        heading.textContent = title;
        section.appendChild(heading);
        return section;
    }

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
        this.#iconContainer = this.#toolbar;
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
            this.#iconContainer = ToolBar.createSection('Atomics');
            this.#toolbar.appendChild(this.#iconContainer);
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
     * Adds an atomic model icon to the toolbox
     * @param {string} atomicName - Atomic model name
     * @param {Atomic} atomicObject - Atomic object for reference (required to create instances)
     */
    addAtomicIcon(atomicName, atomicObject) {
        if (this.#type !== 'coupled') return;
        
        // Skip if an icon with this name already exists
        if (this.#atomicIcons.has(atomicName)) return;

        // Without the Atomic object we cannot create instances
        if (!atomicObject) {
            console.warn(`addAtomicIcon: no Atomic object provided for "${atomicName}"`);
            return;
        }
        
        // Remove empty message if exists
        this.#removeEmptyMessage();
        
        // Create icon with name letters (3-letter abbreviation with smart generation)
        const iconText = this.#getAtomicIconText(atomicName);
        const iconDataUrl = this.#createAtomicModelIcon(iconText);
        
        // Create the icon element - pass atomicObject to create instances
        const shapeTool = new DragShapeTool(
            this.#graph, 
            atomicName, // Full atomic name
            iconDataUrl, 
            'shape=rectangle;rounded=1;arcSize=20;', // UML object style (rounded corners)
            atomicObject // Pass the Atomic object to create AtomicInstance
        );
        
        const element = shapeTool.getElement();
        element.dataset.atomicName = atomicName; // Store the name reference
        
        this.#iconContainer.appendChild(element);
        this.#atomicIcons.set(atomicName, { element, atomicObject });
        
        // Register the generated abbreviation
        this.#abbreviationMap.set(iconText, atomicName);

        // Reorder icons alphabetically
        this.#sortAtomicIcons();
    }

    /**
     * Removes an atomic model icon from the toolbox
     * @param {string} atomicName - Name of the atomic model to remove
     */
    removeAtomicIcon(atomicName) {
        if (this.#type !== 'coupled') return;
        
        const iconData = this.#atomicIcons.get(atomicName);
        if (iconData && iconData.element && iconData.element.parentNode) {
            iconData.element.parentNode.removeChild(iconData.element);
            this.#atomicIcons.delete(atomicName);
            
            // Remove the abbreviation from the map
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
     * Updates an icon when the atomic name changes
     * @param {string} oldName - Previous atomic name
     * @param {string} newName - New atomic name
     */
    updateAtomicIcon(oldName, newName) {
        if (this.#type !== 'coupled') return;
        
        // Get the Atomic object before removing
        const iconData = this.#atomicIcons.get(oldName);
        const atomicObject = iconData ? iconData.atomicObject : null;
        
        // Remove the old icon
        this.removeAtomicIcon(oldName);
        
        // Add the new icon with the Atomic object
        if (atomicObject) {
            this.addAtomicIcon(newName, atomicObject);
        }
    }

    /**
     * Updates the toolbox with all current atomics
     * @param {Array<Atomic>} atomics - Array of Atomic objects
     */
    updateFromAtomics(atomics) {
        if (this.#type !== 'coupled') return;
        
        // Clear existing icons
        this.clearAtomicIcons();
        
        // Add icons for each atomic
        atomics.forEach(atomic => {
            this.addAtomicIcon(atomic.getName(), atomic);
        });
    }

    /**
     * Clears all atomic model icons
     */
    clearAtomicIcons() {
        if (this.#type !== 'coupled') return;
        
        this.#atomicIcons.forEach((iconData, name) => {
            if (iconData.element && iconData.element.parentNode) {
                iconData.element.parentNode.removeChild(iconData.element);
            }
        });
        this.#atomicIcons.clear();
        this.#abbreviationMap.clear(); // Also clear the abbreviations
    }

    /**
     * Sorts the atomic model icons alphabetically by name
     * @private
     */
    #sortAtomicIcons() {
        if (this.#type !== 'coupled' || this.#atomicIcons.size <= 1) return;

        // Get alphabetically sorted names (case-insensitive)
        const sortedNames = Array.from(this.#atomicIcons.keys()).sort((a, b) => 
            a.toLowerCase().localeCompare(b.toLowerCase())
        );

        // Reorder the DOM elements
        sortedNames.forEach(name => {
            const iconData = this.#atomicIcons.get(name);
            if (iconData && iconData.element) {
                this.#iconContainer.appendChild(iconData.element);
            }
        });
    }

    /**
     * Generates the icon text from the atomic model name
     * Rules:
     * - Up to 4 characters: the full name (Led -> Led)
     * - More than 4: 2-letter prefix + ".." + last 2 letters
     *   - PascalCase: first letters of the first 2 words (LightSensor -> LS..or)
     *   - Single word: first + second letter (Controller -> Co..er)
     * - Conflicts: the ending shifts towards earlier letters of the name
     * @param {string} name - Atomic model name
     * @returns {string} Icon text (max. 6 characters)
     */
    #getAtomicIconText(name) {
        if (!name || name.length === 0) return 'Ato';
        if (name.length <= 4) return name;

        const prefix = this.#generateBasePrefix(name) + '..';
        for (let end = name.length; end - 2 >= 2; end--) {
            const abbreviation = prefix + name.slice(end - 2, end).toLowerCase();
            if (!this.#hasAbbreviationConflict(abbreviation, name)) return abbreviation;
        }
        let variant = 1;
        while (this.#hasAbbreviationConflict(prefix + variant, name)) variant++;
        return prefix + variant;
    }

    /**
     * Generates the 2-letter prefix according to the name format
     * @param {string} name - Atomic model name
     * @returns {string} Prefix (2 characters)
     * @private
     */
    #generateBasePrefix(name) {
        // Detect uppercase letter positions (to identify PascalCase)
        const upperCasePositions = [];
        for (let i = 0; i < name.length; i++) {
            if (name[i] === name[i].toUpperCase() && name[i] !== name[i].toLowerCase()) {
                upperCasePositions.push(i);
            }
        }
        
        // PascalCase with 2 or more words: first letters of the first 2 (LightYellow -> LY)
        if (upperCasePositions.length >= 2) {
            return name.charAt(upperCasePositions[0]) + name.charAt(upperCasePositions[1]);
        }
        
        // Single word: first + second (Generator -> Ge)
        return name.charAt(0).toUpperCase() + name.charAt(1).toLowerCase();
    }

    /**
     * Checks whether an abbreviation is already used by another atomic
     * @param {string} abbr - Abbreviation to check
     * @param {string} currentName - Current atomic name (to exclude it)
     * @returns {boolean} true if there is a conflict
     * @private
     */
    #hasAbbreviationConflict(abbr, currentName) {
        const existingName = this.#abbreviationMap.get(abbr);
        return existingName && existingName !== currentName;
    }

    /**
     * Creates an icon specific to atomic models in the Coupled toolbox
     * @param {string} text - Text to show in the icon (max. 6 characters)
     * @returns {string} Icon data URL
     */
    #createAtomicModelIcon(text) {
        const canvas = document.createElement('canvas');
        canvas.width = ToolBar.SECTION_ICON_WIDTH;
        canvas.height = 40;
        const ctx = canvas.getContext('2d');
        
        // White background with border
        ctx.fillStyle = '#E3F2FD'; // Light blue to distinguish from the atomic toolbox icons
        ctx.strokeStyle = '#1976D2'; // Dark blue
        ctx.lineWidth = 2;
        
        // Rectangle with rounded corners (UML object style)
        const x = 3, y = 10, width = canvas.width - 6, height = 20, radius = 5;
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

        // Centered text
        ctx.font = 'bold 11px Arial';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillStyle = '#1976D2';
        ctx.fillText(text, canvas.width / 2, 20);
        
        return canvas.toDataURL();
    }

    /**
     * Shows a message when the toolbox is empty
     * @private
     */
    #showEmptyMessage() {
        // Check whether the message already exists
        if (this.#toolbar.querySelector('.toolbox-empty-message')) return;
        
        const emptyMsg = document.createElement('div');
        emptyMsg.className = 'toolbox-empty-message';
        emptyMsg.innerHTML = `
            <div style="text-align:center;color:#6c757d;font-size:10px;padding:10px;">
                <i class="fas fa-cube" style="font-size:20px;margin-bottom:5px;display:block;opacity:0.5;"></i>
                <span>Create Atomic models first</span>
            </div>
        `;
        this.#iconContainer.appendChild(emptyMsg);
    }

    /**
     * Removes the empty message if it exists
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

        // Add centered letter
        ctx.font = 'bold 14px Arial';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillStyle = '#000000';
        ctx.fillText(title, 20, 20);
        
        return canvas.toDataURL();
    }

    /**
     * Gets the toolbar type
     * @returns {string}
     */
    getType() {
        return this.#type;
    }

    /**
     * Gets the map of atomic icons
     * @returns {Map}
     */
    getAtomicIcons() {
        return this.#atomicIcons;
    }
}